/**
 * The guide's proration calculator (docs-site/app/utils/proration.ts) must give the figures the
 * engine gives. Each expected value is worked by hand from the engine's rule: credit and charge
 * are `price x remaining / total`, rounded half-up to a minor unit (subscriptions/proration.ts
 * `prorate`); whole-day mode measures a plan change from the start of the change day and a
 * cancellation from the start of the next day (billing-mode.ts).
 */
import { describe, expect, it } from "vitest";
import { crossoverMinor, percentFeeMinor, planAt } from "../../docs-site/app/utils/guide-cost";
import {
  estimateProration,
  periodEnd,
  prorateMinor,
  type ProrationInput,
} from "../../docs-site/app/utils/proration";

const utc = (s: string) => new Date(`${s}Z`);
const base: ProrationInput = {
  oldMinor: 6000,
  newMinor: 15000,
  periodStart: utc("2026-06-01T00:00:00"),
  unit: "month",
  change: utc("2026-06-16T00:00:00"),
  mode: "exact",
  event: "change",
};

describe("prorateMinor", () => {
  it("rounds half-up to the minor unit", () => {
    expect(prorateMinor(12900n, 30, 31)).toBe(12484n); // 12483.87
    expect(prorateMinor(1n, 1, 2)).toBe(1n); // 0.5 up
    expect(prorateMinor(3n, 1, 2)).toBe(2n); // 1.5 up
    expect(prorateMinor(1n, 1, 3)).toBe(0n); // 0.33
    expect(prorateMinor(2n, 1, 3)).toBe(1n); // 0.67
  });
  it("is zero with no time left or no period", () => {
    expect(prorateMinor(5000n, 0, 100)).toBe(0n);
    expect(prorateMinor(5000n, -5, 100)).toBe(0n);
    expect(prorateMinor(5000n, 5, 0)).toBe(0n);
  });
});

describe("period length", () => {
  it("is the real number of days in the period", () => {
    const days = (start: string, unit: "month" | "year") =>
      estimateProration({ ...base, periodStart: utc(start), unit }).periodDays;
    expect(days("2026-06-01T00:00:00", "month")).toBe(30);
    expect(days("2026-01-01T00:00:00", "month")).toBe(31);
    expect(days("2026-02-01T00:00:00", "month")).toBe(28);
    expect(days("2028-02-01T00:00:00", "month")).toBe(29);
    expect(days("2026-01-01T00:00:00", "year")).toBe(365);
    expect(days("2028-01-01T00:00:00", "year")).toBe(366);
  });
  it("clamps to the last day of a shorter month", () => {
    expect(periodEnd(utc("2026-01-31T00:00:00"), "month").toISOString()).toBe(
      "2026-02-28T00:00:00.000Z",
    );
    expect(periodEnd(utc("2024-02-29T00:00:00"), "year").toISOString()).toBe(
      "2025-02-28T00:00:00.000Z",
    );
  });
});

describe("plan change", () => {
  it("exact, half the period left: 15 of 30 days", () => {
    const r = estimateProration(base);
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([3000, 7500, 4500]);
    expect(r.daysLeft).toBe(15);
  });
  it("exact, mid-day: 14.25 of 30 days", () => {
    const r = estimateProration({ ...base, change: utc("2026-06-16T18:00:00") });
    // 6000 x 0.475 = 2850; 15000 x 0.475 = 7125
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([2850, 7125, 4275]);
  });
  it("whole day measures from the start of the change day", () => {
    const r = estimateProration({
      ...base,
      mode: "whole_day",
      change: utc("2026-06-16T18:00:00"),
    });
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([3000, 7500, 4500]);
  });
  it("whole day, same day as the period start: the whole period", () => {
    const r = estimateProration({
      ...base,
      mode: "whole_day",
      oldMinor: 12900,
      newMinor: 12900,
      periodStart: utc("2026-01-01T00:00:00"),
      change: utc("2026-01-01T12:00:00"),
    });
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([12900, 12900, 0]);
  });
  it("a downgrade nets to a credit", () => {
    const r = estimateProration({ ...base, oldMinor: 15000, newMinor: 6000 });
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([7500, 3000, -4500]);
  });
  it("a change after the period ends prorates nothing", () => {
    const r = estimateProration({ ...base, change: utc("2026-07-02T00:00:00") });
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([0, 0, 0]);
  });
});

describe("cancellation", () => {
  const cancel = {
    ...base,
    event: "cancel" as const,
    oldMinor: 12900,
    periodStart: utc("2026-01-01T00:00:00"),
  };
  it("exact: credits 30 of 31 days, rounded half-up", () => {
    const r = estimateProration({ ...cancel, change: utc("2026-01-02T00:00:00") });
    expect([r.creditMinor, r.chargeMinor, r.netMinor]).toEqual([12484, 0, -12484]);
  });
  it("whole day: the customer keeps the day they cancel in", () => {
    const r = estimateProration({
      ...cancel,
      mode: "whole_day",
      change: utc("2026-01-01T12:00:00"),
    });
    expect(r.creditMinor).toBe(12484);
  });
  it("whole day in February: 28 days, cancel on day 10 credits 18", () => {
    const r = estimateProration({
      ...cancel,
      mode: "whole_day",
      oldMinor: 2800,
      periodStart: utc("2026-02-01T00:00:00"),
      change: utc("2026-02-10T09:00:00"),
    });
    expect(r.creditMinor).toBe(1800);
  });
});

describe("cost comparison", () => {
  const plans = [
    { name: "B", amountMinor: 9900, bandMinor: 5_000_000 },
    { name: "A", amountMinor: 2900, bandMinor: 1_000_000 },
  ];
  it("percentage model: share plus base", () => {
    expect(percentFeeMinor(1_000_000, 0.7)).toBe(7000);
    expect(percentFeeMinor(1_000_000, 0.65, 9900)).toBe(16400);
  });
  it("picks Free, then the smallest plan that covers the volume", () => {
    expect(planAt(99_999, 100_000, plans)).toEqual({ name: "Free", minor: 0 });
    expect(planAt(100_000, 100_000, plans)).toEqual({ name: "A", minor: 2900 });
    expect(planAt(1_000_001, 100_000, plans)).toEqual({ name: "B", minor: 9900 });
    expect(planAt(5_000_001, 100_000, plans)).toBeNull();
  });
  it("crossover: the volume where the share equals the flat price", () => {
    expect(crossoverMinor(2900, 0.7)).toBe(414_286);
    expect(crossoverMinor(2900, 0, 0)).toBeNull();
    expect(crossoverMinor(2900, 0.7, 2900)).toBeNull();
  });
});
