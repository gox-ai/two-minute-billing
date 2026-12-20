/**
 * UPI app buttons for a RazorPay one-off charge (`upi_app_buttons`): the page starts the
 * payment itself with RazorPay's custom-checkout script, and razorpay.js opens the buyer's
 * UPI app. No RazorPay window. Cards and every other rail keep `openRazorpayCheckout`.
 *
 * Phones only: RazorPay supports the intent flow on mobile web, and a computer has no UPI
 * app to open. The in-page QR for computers is a feature RazorPay enables per account; it is
 * not built until an account has it (computers keep the window, which shows a QR).
 *
 * razorpay.js and checkout.js both define `window.Razorpay`. This file keeps its own
 * constructor and puts the global back, so the sheet (`razorpay-checkout.ts`) still loads
 * and finds checkout.js's.
 */
import { razorpayClientReason, type RazorpayClientError } from "./gateway-errors";
import { clearActiveIntent, reportBuyerError, setActiveGateway } from "./buyer-error-report";
import type { RazorpayCheckoutDescriptor, RazorpayResult } from "./razorpay-checkout";

/**
 * The apps we offer, as RazorPay names them (`createPayment(…, { app })`), with the
 * `PaymentMark` each button shows.
 */
export const UPI_APPS = [
  { app: "gpay", label: "GPay", mark: "gpay" },
  { app: "phonepe", label: "PhonePe", mark: "phonepe" },
  { app: "paytm", label: "Paytm", mark: "paytm" },
  { app: "bhim", label: "BHIM", mark: "bhim" },
  { app: "cred", label: "CRED", mark: "cred" },
  // Android's own app picker (RazorPay's `any`): BHIM, CRED, a bank's app… Not on iPhone.
  { app: "any", label: "Other UPI apps", mark: "upi" },
] as const;
export type UpiApp = (typeof UPI_APPS)[number]["app"];

interface CustomRazorpay {
  createPayment(data: Record<string, unknown>, options?: Record<string, unknown>): void;
  on(event: string, handler: (payload: Record<string, unknown>) => void): void;
  emit(event: string): void;
  getSupportedUpiIntentApps?: () => Promise<unknown>;
}
type CustomRazorpayCtor = new (options: Record<string, unknown>) => CustomRazorpay;

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/razorpay.js";
let ctor: Promise<CustomRazorpayCtor> | null = null;

function loadCustomScript(): Promise<CustomRazorpayCtor> {
  ctor ??= new Promise<CustomRazorpayCtor>((resolve, reject) => {
    const w = window as unknown as { Razorpay?: unknown };
    const before = w.Razorpay;
    const el = document.createElement("script");
    el.src = SCRIPT_SRC;
    el.async = true;
    el.onload = () => {
      const mine = w.Razorpay as CustomRazorpayCtor | undefined;
      // Put checkout.js's constructor back (or none, so the sheet's loader still loads it).
      if (before) w.Razorpay = before;
      else delete w.Razorpay;
      if (mine && mine !== before) resolve(mine);
      else {
        ctor = null;
        reject(new Error("razorpay.js defined no constructor"));
      }
    };
    el.onerror = () => {
      ctor = null;
      reject(new Error("razorpay.js did not load"));
    };
    document.head.appendChild(el);
  });
  return ctor;
}

/** A phone browser: the only place a UPI app can open. */
export function isPhone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent;
  return /Android|iPhone/i.test(ua) && window.matchMedia("(pointer: coarse)").matches;
}

/**
 * The apps this phone can pay through, asked of razorpay.js (it lists shortcodes from the
 * browser it runs in; a computer gets none). `keyId` is the business's public RazorPay key.
 * Empty on any doubt: the page then keeps the window.
 */
export async function availableUpiApps(keyId: string): Promise<UpiApp[]> {
  if (!isPhone()) return [];
  try {
    const Razorpay = await loadCustomScript();
    const rzp = new Razorpay({ key: keyId });
    const listed = await rzp.getSupportedUpiIntentApps?.();
    if (!Array.isArray(listed)) return [];
    return UPI_APPS.filter((a) => listed.includes(a.app)).map((a) => a.app);
  } catch {
    return [];
  }
}

/**
 * Start the order's payment in `app`. Resolves when RazorPay reports the payment done or
 * refused, or the buyer cancels (`cancel()` from the waiting panel).
 *
 * `null` = this order cannot take a page-started payment (no amount, no phone or email);
 * the caller opens the window instead.
 */
/** How often a UPI app payment asks our engine whether it is done. */
const UPI_APP_CHECK_MS = 4000;

export async function payWithUpiApp(
  descriptor: RazorpayCheckoutDescriptor,
  app: UpiApp,
  buyer: { email?: string | null; contact?: string | null },
  onCancelReady?: (cancel: () => void) => void,
  /**
   * Asked while the buyer is in the app, every few seconds and when the tab is shown again:
   * true = our engine has the payment (the gateway's webhook finished it). After the app
   * switch razorpay.js often never reports back, so this is what ends the wait.
   */
  isPaid?: () => Promise<boolean>,
): Promise<RazorpayResult | null> {
  if (
    descriptor.provider !== "razorpay" ||
    descriptor.recurring ||
    descriptor.amountMinor == null ||
    !descriptor.currency ||
    !buyer.email ||
    !buyer.contact
  )
    return null;
  setActiveGateway("razorpay");
  let Razorpay: CustomRazorpayCtor;
  try {
    Razorpay = await loadCustomScript();
  } catch {
    return null;
  }
  return new Promise<RazorpayResult>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let asking = false;
    const ask = async () => {
      if (settled || asking || !isPaid) return;
      asking = true;
      try {
        if (await isPaid()) done({ status: "unconfirmed" });
      } catch {
        // A failed check is not an answer: the next one asks again.
      } finally {
        asking = false;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void ask();
    };
    const done = (r: RazorpayResult) => {
      if (settled) return;
      settled = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      if (r.status !== "failed") clearActiveIntent();
      resolve(r);
    };
    if (isPaid) {
      timer = setInterval(() => void ask(), UPI_APP_CHECK_MS);
      document.addEventListener("visibilitychange", onVisible);
    }
    const rzp = new Razorpay({ key: descriptor.keyId });
    rzp.on("payment.success", (p) => {
      const id = typeof p.razorpay_payment_id === "string" ? p.razorpay_payment_id : null;
      done(id ? { status: "authorized", paymentId: id } : { status: "unconfirmed" });
    });
    rzp.on("payment.error", (p) => {
      const message = razorpayClientReason(p.error as RazorpayClientError | undefined);
      reportBuyerError(message, { gateway: "razorpay", step: "upi_app_failed" });
      done({ status: "failed", message });
    });
    onCancelReady?.(() => {
      rzp.emit("payment.cancel");
      done({ status: "dismissed" });
    });
    rzp.createPayment(
      {
        amount: descriptor.amountMinor,
        currency: descriptor.currency,
        order_id: descriptor.orderId,
        method: "upi",
        email: buyer.email,
        contact: buyer.contact,
      },
      { app },
    );
  });
}

export function upiAppLabel(app: UpiApp): string {
  if (app === "any") return "your UPI app";
  return UPI_APPS.find((a) => a.app === app)?.label ?? "your UPI app";
}
