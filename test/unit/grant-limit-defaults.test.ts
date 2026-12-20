import { describe, expect, it } from "vitest";
import { defaultGrantLimit, effectiveGrantLimit } from "@/modules/credits/grant-limit-defaults";

describe("free-credit grant limit default", () => {
  it("is US$5,000 for one grant, alert above US$500, in minor units", () => {
    expect(defaultGrantLimit("usd")).toEqual({ maxMinor: 500_000, alertAboveMinor: 50_000 });
  });
  it("scales by the currency's minor units", () => {
    expect(defaultGrantLimit("JPY")).toEqual({ maxMinor: 750_000, alertAboveMinor: 75_000 });
    expect(defaultGrantLimit("KWD")).toEqual({ maxMinor: 1_500_000, alertAboveMinor: 150_000 });
    expect(defaultGrantLimit("INR")?.maxMinor).toBe(40_000_000);
  });
  it("has none for a currency not in the table", () => {
    expect(defaultGrantLimit("XAF")).toBeNull();
  });
  it("a stored field wins; a missing or malformed one takes the default", () => {
    expect(effectiveGrantLimit({ max_minor: 100 }, "USD")).toEqual({
      maxMinor: 100,
      alertAboveMinor: 50_000,
    });
    expect(effectiveGrantLimit({ max_minor: -1, alert_above_minor: null }, "USD")).toEqual({
      maxMinor: 500_000,
      alertAboveMinor: 50_000,
    });
    expect(effectiveGrantLimit(undefined, "XAF")).toEqual({
      maxMinor: null,
      alertAboveMinor: null,
    });
  });
});
