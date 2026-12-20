import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { StripeProvider } from "@/providers/stripe";
import { payerDeclineMessage } from "@/providers/decline-codes";
import { withoutRequestId } from "@/platform/gateway-text";
import type { ChargeInput } from "@/providers/types";

// stripe-node 23.2+ prefixes every error message with "[req_…] ". The id must never reach
// stored decline text, the dashboard or a payer.

describe("withoutRequestId", () => {
  it("drops a leading request id and keeps the sentence", () => {
    expect(withoutRequestId("[req_XXXXXXXXXXXX01] Your card was declined.")).toBe(
      "Your card was declined.",
    );
  });
  it("leaves other text alone", () => {
    expect(withoutRequestId("Your card was declined.")).toBe("Your card was declined.");
    expect(withoutRequestId("See [req_XXXXXXXXXXXX01] here")).toBe("See [req_XXXXXXXXXXXX01] here");
    expect(withoutRequestId(null)).toBeNull();
  });
});

describe("Stripe decline text", () => {
  const input = {
    amountMinor: 1500n,
    currency: "USD",
    customer: { providerCustomerId: "cus_XXXXXXXXXXXX01" },
    paymentMethod: { providerPaymentMethodId: "pm_XXXXXXXXXXXX01" },
    idempotencyKey: "inv_test_attempt_1_pm_test",
    ownershipRef: "inv_test",
    description: "Subscription charge",
  } as unknown as ChargeInput;

  it("a card error is stored without the request id", async () => {
    const err = new Stripe.errors.StripeCardError({
      type: "card_error",
      code: "card_declined",
      decline_code: "a_reason_no_rule_names",
      message: "Your card was declined.",
      requestId: "req_XXXXXXXXXXXX01",
      statusCode: 402,
      payment_intent: { id: "pi_XXXXXXXXXXXX01" },
    } as unknown as ConstructorParameters<typeof Stripe.errors.StripeCardError>[0]);
    expect(err.message.startsWith("[req_")).toBe(true);
    const p = new StripeProvider("sk_test_unit", "whsec_unit");
    (p as unknown as { stripe: unknown }).stripe = {
      paymentIntents: {
        create: async () => {
          throw err;
        },
      },
    };
    const result = await p.charge(input);
    expect(result.status).toBe("failed");
    expect(result.failure?.message ?? "").not.toContain("req_");
  });

  it("a stored message with the prefix reaches the payer without it", () => {
    const text = payerDeclineMessage(
      { code: "card_declined", message: "[req_XXXXXXXXXXXX01] Your card was declined." },
      "We could not take the payment.",
    );
    expect(text).not.toContain("req_");
  });
});
