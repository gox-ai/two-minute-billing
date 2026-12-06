/**
 * Payer wording for a payment challenge and for a refused portal card setup. What regresses
 * without it: ops is told our own 402 sentence leaked, a buyer reads "Add a phone number to
 * the customer" in the portal, or a payer sentence (a rail not for their country) is hidden.
 */
import { describe, it, expect } from "vitest";
import { buyerTextLeaks } from "@/modules/ops/buyer-error-leak";
import {
  ACTION_REQUIRED_TEXT,
  PAYER_CLIENT_REASON,
  PAYER_LEAD,
  PAYER_NEXT_STEP,
  notForPayerCountryText,
} from "@/providers/payer-wording";

describe("challenge wording", () => {
  it("the engine's 402 sentences are payer wording", () => {
    for (const t of Object.values(ACTION_REQUIRED_TEXT))
      expect([t, buyerTextLeaks(t)]).toEqual([t, false]);
  });

  it("the checkout page's refusal for an unfinished challenge is payer wording", () => {
    const text = `${PAYER_LEAD.payment} ${PAYER_CLIENT_REASON.authorizationUnfinished} ${PAYER_NEXT_STEP.otherPaymentMethod}`;
    expect(buyerTextLeaks(text)).toBe(false);
  });
});

describe("portal card setup refusal", () => {
  it("an operator sentence is replaced", () => {
    expect(
      buyerTextLeaks(
        "Razorpay requires a phone number for recurring payments. Add a phone number to the customer. Then try to add a card again.",
      ),
    ).toBe(true);
    expect(
      buyerTextLeaks(
        "Razorpay requires the customer's name for recurring payments. Add a name to the customer. Then try to add a payment method again.",
      ),
    ).toBe(true);
  });

  it("a payer sentence passes through", () => {
    expect(buyerTextLeaks(notForPayerCountryText("UPI", "India"))).toBe(false);
  });
});
