import { describe, expect, it } from "vitest";
import {
  BILLING_MODELS,
  normalizeChoice,
  stepsFor,
  type SetupStepId,
} from "@/modules/tenancy/setup-readiness";

const none = {
  ambiguous: null,
  gateway: false,
  price: false,
  plan: false,
  one_time_price: false,
  meter: false,
  usage_price: false,
  credit_unit: false,
  credit_pack: false,
  customer: false,
  first_bill: false,
  subscription: false,
  sale: false,
  usage_event: false,
  credit_grant: false,
};
const ids = (s: Array<{ id: SetupStepId }>) => s.map((x) => x.id);

describe("stepsFor", () => {
  it("keeps the generic list when the models are not answered", () => {
    expect(ids(stepsFor(null, none))).toEqual(["gateway", "price", "customer", "first_bill"]);
  });

  it("subscriptions: a plan, a customer and a subscription", () => {
    expect(ids(stepsFor(["subscriptions"], none))).toEqual([
      "gateway",
      "plan",
      "customer",
      "subscription",
    ]);
  });

  it("one-time only: no customer step, a sale instead of a subscription", () => {
    expect(ids(stepsFor(["one_time"], none))).toEqual(["gateway", "one_time_price", "sale"]);
  });

  it("usage bills through a subscription", () => {
    expect(ids(stepsFor(["usage"], none))).toEqual([
      "gateway",
      "meter",
      "usage_price",
      "customer",
      "subscription",
      "usage_event",
    ]);
  });

  it("credits: a unit, a pack and a grant", () => {
    expect(ids(stepsFor(["credits"], none))).toEqual([
      "gateway",
      "credit_unit",
      "credit_pack",
      "customer",
      "credit_grant",
    ]);
  });

  it("lists each step once for a mix, catalog before billing", () => {
    expect(ids(stepsFor([...BILLING_MODELS], none))).toEqual([
      "gateway",
      "plan",
      "one_time_price",
      "meter",
      "usage_price",
      "credit_unit",
      "credit_pack",
      "customer",
      "subscription",
      "sale",
      "usage_event",
      "credit_grant",
    ]);
  });

  it("lists the default-gateway step only when several accounts match", () => {
    expect(ids(stepsFor(null, none))).not.toContain("gateway_default");
    const open = stepsFor(null, { ...none, ambiguous: true });
    expect(open.find((s) => s.id === "gateway_default")?.done).toBe(false);
    const set = stepsFor(null, { ...none, ambiguous: false });
    expect(set.find((s) => s.id === "gateway_default")?.done).toBe(true);
  });

  it("reads done from the facts, never from the model answer", () => {
    const s = stepsFor(["subscriptions"], { ...none, gateway: true, plan: true });
    expect(s.filter((x) => x.done).map((x) => x.id)).toEqual(["gateway", "plan"]);
  });
});

describe("normalizeChoice", () => {
  it("dedupes into the canonical order and treats empty as not answered", () => {
    expect(normalizeChoice(BILLING_MODELS, ["usage", "subscriptions", "usage"])).toEqual([
      "subscriptions",
      "usage",
    ]);
    expect(normalizeChoice(BILLING_MODELS, [])).toBeNull();
    expect(normalizeChoice(BILLING_MODELS, null)).toBeNull();
  });
});
