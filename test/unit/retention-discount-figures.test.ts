import { describe, expect, it } from "vitest";
import { discountFigures } from "@/modules/customer-portal/retention";

const c = (o: Partial<Parameters<typeof discountFigures>[0]>) => ({
  percentOffBps: null,
  amountOffMinor: null,
  currency: null,
  durationType: "repeating",
  durationInPeriods: 3,
  ...o,
});

describe("cancel-flow discount figures", () => {
  it("states a percent off for N payments, with the total saved", () => {
    const f = discountFigures(c({ percentOffBps: 3000 }), "USD", 4900);
    expect(f).toMatchObject({
      percent_off: 30,
      payments: 3,
      free: false,
      price_minor: 4900,
      discounted_minor: 3430,
      saving_minor: 4410,
    });
  });

  it("an amount off in another currency is not stated", () => {
    const f = discountFigures(c({ amountOffMinor: 1000, currency: "EUR" }), "USD", 4900);
    expect(f.amount_off_minor).toBeNull();
    expect(f.discounted_minor).toBeNull();
  });

  it("an amount off never goes below zero", () => {
    const f = discountFigures(c({ amountOffMinor: 9900, currency: "USD" }), "USD", 4900);
    expect(f.discounted_minor).toBe(0);
    expect(f.free).toBe(true);
  });

  it("100% off reads as free payments", () => {
    const f = discountFigures(c({ percentOffBps: 10_000, durationInPeriods: 2 }), "USD", 4900);
    expect(f).toMatchObject({ free: true, payments: 2, saving_minor: 9800 });
  });

  it("forever has no payment count and no total saved", () => {
    const f = discountFigures(c({ percentOffBps: 2000, durationType: "forever" }), "USD", 4900);
    expect(f.payments).toBeNull();
    expect(f.saving_minor).toBeNull();
  });

  it("an unknown price keeps the percent but no figures", () => {
    const f = discountFigures(c({ percentOffBps: 3000, durationType: "once" }), "USD", null);
    expect(f).toMatchObject({ percent_off: 30, payments: 1, discounted_minor: null });
  });
});
