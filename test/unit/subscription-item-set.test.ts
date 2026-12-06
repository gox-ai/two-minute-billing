import { describe, it, expect } from "vitest";
import { repeatedProduct, repeatedProductMessage } from "@/modules/subscriptions/item-set";
import { cycleNoun, foldMultiple } from "../../dashboard/lib/cadence";

const line = (productId: string, kind: string, pricePublicId = `price_${productId}`) => ({
  productId,
  kind,
  pricePublicId,
});

describe("repeatedProduct", () => {
  it("refuses a second price of one add-on", () => {
    const r = repeatedProduct([
      line("plan", "plan"),
      line("conn", "addon", "conn-yearly"),
      line("conn", "addon", "conn-monthly"),
    ]);
    expect(r?.pricePublicId).toBe("conn-monthly");
    expect(repeatedProductMessage(r!)).toMatch(/already on this subscription/);
  });

  it("refuses a second line of one plan", () => {
    expect(repeatedProduct([line("p", "plan"), line("p", "plan")])?.kind).toBe("plan");
  });

  it("allows repeated one-time charges and lines of unknown kind", () => {
    expect(repeatedProduct([line("c", "charge"), line("c", "charge")])).toBeNull();
    expect(repeatedProduct([line("x", ""), line("x", "")])).toBeNull();
  });

  it("keeps a repeat the subscription already had, and refuses a new one", () => {
    const before = [{ productId: "conn" }, { productId: "conn" }];
    const kept = [line("plan", "plan"), line("conn", "addon"), line("conn", "addon")];
    expect(repeatedProduct(kept, before)).toBeNull();
    expect(repeatedProduct([...kept, line("conn", "addon", "third")], before)?.pricePublicId).toBe(
      "third",
    );
  });

  it("lets metered prices sit beside the plan's base fee on one product", () => {
    const usage = { ...line("plan", "plan", "plan-usage"), metered: true };
    expect(
      repeatedProduct([line("plan", "plan"), usage, { ...usage, pricePublicId: "u2" }]),
    ).toBeNull();
    // A metered line on the before side does not excuse a second licensed price.
    expect(
      repeatedProduct(
        [line("plan", "plan"), line("plan", "plan", "plan-yearly")],
        [{ productId: "plan" }, { productId: "plan", metered: true }],
      )?.pricePublicId,
    ).toBe("plan-yearly");
  });

  it("allows a line to move to another price of its own product", () => {
    expect(
      repeatedProduct(
        [line("plan", "plan"), line("conn", "addon", "conn-monthly")],
        [{ productId: "plan" }, { productId: "conn" }],
      ),
    ).toBeNull();
  });
});

describe("foldMultiple", () => {
  const yearly = { interval: "year", interval_count: 1 };
  const monthly = (model = "per_unit") => ({
    interval: "month",
    interval_count: 1,
    model,
    type: "recurring",
  });

  it("folds a monthly flat or per-unit add-on 12 times into a yearly cycle", () => {
    expect(foldMultiple(yearly, monthly())).toBe(12);
    expect(foldMultiple(yearly, monthly("flat"))).toBe(12);
  });

  it("does not fold tiers, one-time prices, the same cadence, or with no plan", () => {
    expect(foldMultiple(yearly, monthly("tiered"))).toBe(1);
    expect(foldMultiple(yearly, { ...monthly(), type: "one_time" })).toBe(1);
    expect(foldMultiple({ interval: "month", interval_count: 1 }, monthly())).toBe(1);
    expect(foldMultiple(undefined, monthly())).toBe(1);
  });

  it("names the cycle", () => {
    expect(cycleNoun(yearly)).toBe("year");
    expect(cycleNoun({ interval: "month", interval_count: 3 })).toBe("3 months");
  });
});
