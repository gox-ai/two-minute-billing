/**
 * RazorPay embedded Checkout, for the buyer surfaces (portal add-card, hosted
 * checkout, and the "Pay now" / first-charge authentication challenge). Card and UPI
 * mandates — and a 3DS challenge on a charge — are authorized in their modal, which we
 * open over our own page.
 *
 * ⚠️ This is NOT every rail. The netbanking e-mandate never reaches this file:
 * `checkout/embedded` offers no methods for that rail, so the adapter registers it
 * through a hosted auth link and answers `mode: 'redirect'` instead — the caller
 * navigates away and the return leg completes it, exactly like a PayPal approval.
 * See the rail table and `createEmandateAuthLink` in `src/providers/razorpay.ts`.
 *
 * The card fields live inside RazorPay's iframe — the PAN never reaches us
 * (PCI SAQ-A), exactly like Stripe Elements on the other branch.
 *
 * What comes back is a PAYMENT id (`pay_…`), not the `token_…` the vault stores;
 * the adapter resolves one to the other server-side (see
 * `src/providers/razorpay.ts:tokenIdForMandatePayment`).
 */
import { contactBusiness, razorpayClientReason, type RazorpayClientError } from "./gateway-errors";
import { clearActiveIntent, reportBuyerError, setActiveGateway } from "./buyer-error-report";

/** `checkout` block of a vault_setup response (mode: 'checkout'). */
export interface RazorpayCheckoutDescriptor {
  provider: string;
  keyId: string;
  orderId: string;
  customerId: string;
  recurring: boolean;
  /** Rail the auth order is already bound to (card | upi | emandate). */
  method?: string;
  /** One-off orders: the order's amount, for a UPI app payment the page starts itself. */
  amountMinor?: number;
  currency?: string;
}

export type RazorpayResult =
  /** `clientResult`: the TM Test dialog's answer, sent back with the next call. */
  | { status: "authorized"; paymentId: string; clientResult?: Record<string, string> }
  /** A payment RazorPay reported done without naming it: the engine reads it from the order. */
  | { status: "unconfirmed" }
  | { status: "dismissed" }
  /** `paymentId`: the last payment RazorPay refused, when it created one. */
  | { status: "failed"; message: string; paymentId?: string };

interface RazorpayInstance {
  open(): void;
  on(event: string, handler: (payload: { error?: RazorpayClientError }) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<void> | null = null;

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = SCRIPT_SRC;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      loading = null; // let a later attempt retry the load
      reject(new Error("We could not load the payment form. Reload the page. Then try again."));
    };
    document.head.appendChild(el);
  });
  return loading;
}

/**
 * The caption RazorPay prints under the business name for a VAULT SETUP, per rail.
 *
 * Exported so the two setup call sites (portal add-card, hosted checkout) say the same
 * honest thing without a third copy of the string. A charge — "Pay now", a first-charge
 * 3DS challenge — is not a setup and must pass its own caption instead.
 */
export function vaultSetupDescription(method?: string): string {
  if (method === "upi") return "Approve UPI Autopay for future payments";
  if (method === "emandate") return "Approve auto-debit for future payments";
  return "Save this card for future payments";
}

export async function openRazorpayCheckout(
  descriptor: RazorpayCheckoutDescriptor,
  context: {
    businessName: string;
    /** A charge can be read back from its order; a setup cannot. */
    purpose?: "payment" | "setup";
    /**
     * The line RazorPay prints under the business name, inside their sheet.
     *
     * OPTIONAL, and omitted means RazorPay prints nothing — deliberately, because the
     * only wrong answer here is a confident one. This file used to hardcode "Save this
     * card for future payments" for every caller, so a buyer clearing an invoice through
     * "Pay now" read a caption about saving a card at the moment they paid. Setup callers
     * pass `vaultSetupDescription(...)`; a charge passes its own.
     */
    description?: string;
    prefill?: { name?: string | null; email?: string | null; contact?: string | null };
    /**
     * The page already offered UPI (app buttons or a QR) and the buyer chose another method:
     * open on the card form. UPI stays in the sheet's list.
     */
    startOnCard?: boolean;
    /** The business's icon. Without it the window shows the gateway account's own logo. */
    logoUrl?: string | null;
  },
): Promise<RazorpayResult> {
  // TM Test simulates this rail. Its own dialog answers; the real sheet would open with a
  // key that does not exist and always fail.
  if (descriptor.provider === "tmtest") {
    const { openGatewaySdk } = await import("./gateway-sdk");
    const r = await openGatewaySdk(
      { provider: "tmtest", params: { intent: descriptor.orderId } },
      { businessName: context.businessName, purpose: context.purpose ?? "setup" },
    );
    return r.status === "completed"
      ? { status: "authorized", paymentId: descriptor.orderId, clientResult: r.clientResult }
      : r;
  }
  setActiveGateway("razorpay");
  try {
    await loadCheckoutScript();
  } catch (e) {
    return {
      status: "failed",
      message:
        e instanceof Error
          ? e.message
          : "We could not load the payment form. Reload the page. Then try again.",
    };
  }
  const Razorpay = window.Razorpay;
  if (!Razorpay)
    return { status: "failed", message: "We could not open the payment form. Try again." };

  return new Promise<RazorpayResult>((resolve) => {
    let settled = false;
    const done = (r: RazorpayResult) => {
      if (settled) return;
      settled = true;
      // Authorized or closed: the flow is over. A failure keeps the intent for its report.
      if (r.status !== "failed") clearActiveIntent();
      resolve(r);
    };
    /**
     * The last refusal RazorPay reported, HELD rather than resolved.
     *
     * `payment.failed` is not the end of the sheet. We pass no `retry: { enabled: false }`,
     * so RazorPay keeps its modal open on a failure and offers the buyer another go —
     * which is the right behaviour and the reason it is left on. Resolving the promise
     * there made the retry unreachable: a buyer whose second attempt SUCCEEDED hit a
     * `handler` whose `done()` was already a no-op, so the authorization never reached our
     * code and the caller had, one failure earlier, thrown away the setup stash it needed.
     * That is the mechanism behind "it succeeds inside the sheet, nothing happens, only a
     * manual refresh shows it" (reported 2026-08-28; the refresh works because
     * `harvestSetupIntent` vaulted it server-side).
     *
     * So a failure only records its reason. The sheet decides when it is over — via
     * `handler` (a later attempt succeeded) or `ondismiss` (the buyer closed it) — and the
     * dismissal reports this message when there is one, so a genuine failure still reads
     * as a failure rather than as a shrug.
     */
    let lastFailure: string | null = null;
    let lastFailedPayment: string | undefined;
    const rzp = new Razorpay({
      key: descriptor.keyId,
      order_id: descriptor.orderId,
      // Only a mandate needs the customer. On a one-off payment it makes Checkout list the
      // customer's auto-debit cards under "Saved Cards", and a mandate token cannot pay
      // on-session: RazorPay refuses it with "Invalid Token" (sandbox, 2026-11-18).
      ...(descriptor.recurring ? { customer_id: descriptor.customerId } : {}),
      // Registers a mandate instead of a one-off charge. Without it RazorPay
      // authorizes the small auth amount and mints NO recurring token — which
      // reads as a success that vaulted nothing.
      ...(descriptor.recurring ? { recurring: 1 } : {}),
      name: context.businessName,
      ...(context.logoUrl ? { image: context.logoUrl } : {}),
      ...(context.description ? { description: context.description } : {}),
      // The rail is fixed by the auth order server-side, so Checkout offers only
      // what that order allows — we deliberately don't re-specify it here.
      prefill: {
        ...(context.prefill?.name ? { name: context.prefill.name } : {}),
        ...(context.prefill?.email ? { email: context.prefill.email } : {}),
        ...(context.prefill?.contact ? { contact: context.prefill.contact } : {}),
        ...(context.startOnCard && !descriptor.recurring ? { method: "card" } : {}),
      },
      handler: (response: { razorpay_payment_id?: string }) =>
        response.razorpay_payment_id
          ? done({ status: "authorized", paymentId: response.razorpay_payment_id })
          : context.purpose === "payment"
            ? done({ status: "unconfirmed" })
            : done({
                status: "failed",
                // The provider reported a completed payment that we cannot read: a second
                // try could pay twice, so the buyer is not sent to one.
                message: `We could not confirm the result. It is possible that the payment is complete. Do not pay again. ${contactBusiness(context.businessName)}`,
              }),
      // The sheet closed. That is the ONLY terminal signal short of a success, and it
      // carries the last refusal when there was one — otherwise the buyer simply left.
      modal: {
        ondismiss: () =>
          done(
            lastFailure
              ? {
                  status: "failed",
                  message: lastFailure,
                  ...(lastFailedPayment ? { paymentId: lastFailedPayment } : {}),
                }
              : { status: "dismissed" },
          ),
      },
    });
    rzp.on("payment.failed", (e) => {
      lastFailure = razorpayClientReason(e?.error);
      lastFailedPayment = e?.error?.metadata?.payment_id ?? lastFailedPayment;
      // Every refusal is reported as it happens: the sheet stays open for a retry, and a
      // later success or dismissal must not hide the refusals before it.
      reportBuyerError(lastFailure, { gateway: "razorpay", step: "sheet_failed" });
    });
    rzp.open();
  });
}
