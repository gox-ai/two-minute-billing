/**
 * Cards a gateway takes once but cannot charge automatically (Razorpay: American Express).
 * The brand read off a failed attempt decides whether the checkout offers to take it once.
 */
import { describe, it, expect } from "vitest";
import { RazorpayProvider, razorpayCardBrand } from "@/providers/razorpay";
import { resolveStorefrontConfig } from "@/modules/checkout/storefront-config";

function provider(api: (op: string, method: string, path: string) => Promise<unknown>) {
  const p = new RazorpayProvider({
    keyId: "rzp_test_unit",
    keySecret: "unit",
    apiBase: "https://api.invalid",
  });
  (p as unknown as { api: unknown }).api = api;
  return p;
}

describe("razorpayCardBrand", () => {
  it("maps Razorpay network names to brand names", () => {
    expect(razorpayCardBrand("American Express")).toBe("amex");
    expect(razorpayCardBrand("MasterCard")).toBe("mastercard");
    expect(razorpayCardBrand("RuPay")).toBe("rupay");
    expect(razorpayCardBrand("Diners Club")).toBe("diners");
    expect(razorpayCardBrand("")).toBeNull();
    expect(razorpayCardBrand(null)).toBeNull();
  });
});

describe("razorpay cards without autopay", () => {
  it("declares amex", () => {
    const p = provider(async () => ({ status: 200, json: {} }));
    expect(p.capabilities.cardBrandsWithoutAutopay).toEqual(["amex"]);
  });

  it("reads the brand and the order of a failed card payment", async () => {
    let asked = "";
    const p = provider(async (_op, _m, path) => {
      asked = path;
      return {
        status: 200,
        json: {
          method: "card",
          order_id: "order_XXXXXXXXXXXX01",
          card: { network: "American Express" },
        },
      };
    });
    expect(await p.paymentCardBrand("pay_XXXXXXXXXXXX01")).toEqual({
      brand: "amex",
      intentAtGateway: "order_XXXXXXXXXXXX01",
    });
    expect(asked).toBe("/payments/pay_XXXXXXXXXXXX01?expand[]=card");
  });

  it("has no brand for a payment that is not a card", async () => {
    const p = provider(async () => ({
      status: 200,
      json: { method: "upi", order_id: "order_XXXXXXXXXXXX01" },
    }));
    expect(await p.paymentCardBrand("pay_XXXXXXXXXXXX01")).toEqual({
      brand: null,
      intentAtGateway: "order_XXXXXXXXXXXX01",
    });
  });

  it("never asks the gateway about a value that is not a payment id", async () => {
    let called = false;
    const p = provider(async () => {
      called = true;
      return { status: 200, json: {} };
    });
    expect(await p.paymentCardBrand("../orders/x")).toBeNull();
    expect(called).toBe(false);
  });

  it("is null when the payment is not found", async () => {
    const p = provider(async () => ({ status: 404, json: { error: {} } }));
    expect(await p.paymentCardBrand("pay_XXXXXXXXXXXX01")).toBeNull();
  });
});

describe("storefront_config.cards_without_autopay", () => {
  it("defaults to pay_each_invoice", () => {
    expect(resolveStorefrontConfig(null).cardsWithoutAutopay).toBe("pay_each_invoice");
  });
  it("keeps refuse and ignores anything else", () => {
    const of = (v: unknown) =>
      resolveStorefrontConfig({ storefrontConfig: { cards_without_autopay: v } } as never)
        .cardsWithoutAutopay;
    expect(of("refuse")).toBe("refuse");
    expect(of("pay_each_invoice")).toBe("pay_each_invoice");
    expect(of("sometimes")).toBe("pay_each_invoice");
  });
});
