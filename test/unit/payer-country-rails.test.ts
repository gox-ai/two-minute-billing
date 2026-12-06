/**
 * Rails only payers in some countries can complete (`countryBoundMethods`). What regresses
 * without it: a buyer billed outside India is offered UPI or an Indian bank mandate, picks
 * it, and cannot finish at the gateway.
 */
import { describe, it, expect } from "vitest";
import { methodReachesPayer } from "@/providers/gateway-catalog";
import { effectiveMethodTypes } from "@/modules/gateway/service";
import {
  assertVaultPreconditions,
  PaymentMethodConfigError,
} from "@/modules/payment-methods/service";
import { buyerTextLeaks } from "@/modules/ops/buyer-error-leak";
import { notForPayerCountryText } from "@/providers/payer-wording";

const INDIAN = ["razorpay", "cashfree", "payu"] as const;

describe("offer", () => {
  it("drops UPI and bank mandates for a payer outside India, on every Indian gateway", () => {
    for (const key of INDIAN) {
      const row = { gatewayKey: key, methodTypes: null };
      const abroad = effectiveMethodTypes(row, "INR", "setup", {}, "ID");
      expect([key, abroad.filter((m) => m === "upi" || m === "bank_transfer")]).toEqual([key, []]);
      expect(abroad).toContain("card");
      const home = effectiveMethodTypes(row, "INR", "setup", {}, "IN");
      expect([key, home.includes("upi")]).toEqual([key, true]);
    }
  });

  it("an unknown country hides nothing, and other gateways are untouched", () => {
    const rzp = { gatewayKey: "razorpay", methodTypes: null };
    expect(effectiveMethodTypes(rzp, "INR", "setup", {}, null)).toEqual(
      effectiveMethodTypes(rzp, "INR", "setup", {}),
    );
    expect(methodReachesPayer("stripe", "bank_transfer", "ID")).toBe(true);
    expect(methodReachesPayer("razorpay", "card", "ID")).toBe(true);
    expect(methodReachesPayer("razorpay", "upi", " in ")).toBe(true);
  });
});

describe("setup gate", () => {
  const account = {
    gatewayKey: "razorpay",
    livemode: false,
    methodTypes: null,
    label: "Razorpay",
    publicId: "gwa_test",
  } as unknown as Parameters<typeof assertVaultPreconditions>[0]["account"];
  const customer = (country: string | null) =>
    ({
      country,
      phone: "+620000000000",
      name: "Payer",
      email: "payer@example.com",
    }) as unknown as Parameters<typeof assertVaultPreconditions>[0]["customer"];

  it("refuses a named India-only rail for a payer outside India, in our words", async () => {
    const e = await assertVaultPreconditions({
      account,
      customer: customer("ID"),
      methodTypes: ["bank_transfer"],
      pendingMethods: {},
    }).catch((err: unknown) => err);
    expect(e).toBeInstanceOf(PaymentMethodConfigError);
    expect((e as Error).message).toMatch(/It works only for a billing address in India\./);
    expect(buyerTextLeaks((e as Error).message)).toBe(false);
  });

  it("with no rail named, asks only for the ones the payer can complete", async () => {
    const asked = await assertVaultPreconditions({
      account,
      customer: customer("ID"),
      pendingMethods: {},
    });
    expect(asked).not.toContain("upi");
    expect(asked).not.toContain("bank_transfer");
    expect(asked).toContain("card");
  });

  it("a payer in India keeps every rail", async () => {
    const asked = await assertVaultPreconditions({
      account,
      customer: customer("IN"),
      methodTypes: ["upi"],
      pendingMethods: {},
    });
    expect(asked).toEqual(["upi"]);
  });
});

it("the refusal text is all payer wording", () => {
  expect(buyerTextLeaks(notForPayerCountryText("UPI, Netbanking", "India"))).toBe(false);
});
