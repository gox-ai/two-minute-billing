/**
 * The proration calculator's arithmetic, a pure copy of what the billing engine does when it
 * previews a plan change or a cancellation (src/modules/subscriptions: proration.ts `prorate`
 * and `nonResetItemProration`, billing-mode.ts `prorationWindowStart` and `prorationBoundary`).
 * All times are UTC and the period starts at midnight, so a billing day is a calendar day.
 * test/unit/proration-calculator.test.ts pins the figures.
 */
export type ProrationMode = "exact" | "whole_day";
export type PeriodUnit = "month" | "year";
export type ProrationEvent = "change" | "cancel";

const DAY_MS = 86_400_000;

/** The unused share of `amountMinor`, rounded half-up to a minor unit. Engine: `prorate`. */
export function prorateMinor(amountMinor: bigint, remainingMs: number, totalMs: number): bigint {
  if (totalMs <= 0 || remainingMs <= 0) return 0n;
  const rem = BigInt(Math.floor(remainingMs));
  const tot = BigInt(Math.floor(totalMs));
  return (amountMinor * rem + tot / 2n) / tot;
}

const startOfUtcDay = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** One period after `start`: the same day next month or year, clamped to the month's last day. */
export function periodEnd(start: Date, unit: PeriodUnit): Date {
  const months = unit === "year" ? 12 : 1;
  const first = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1);
  const target = new Date(first);
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      target.getUTCFullYear(),
      target.getUTCMonth(),
      Math.min(start.getUTCDate(), last),
      start.getUTCHours(),
      start.getUTCMinutes(),
    ),
  );
}

/**
 * The instant the unused time is measured from.
 *  - exact: the moment of the change.
 *  - whole_day, plan change: the start of the billing day of the change (that day still counts
 *    as unused time).
 *  - whole_day, cancellation: the start of the next billing day (the customer keeps the day
 *    they cancel in).
 */
export function measuredFrom(change: Date, mode: ProrationMode, event: ProrationEvent): Date {
  if (mode === "exact") return change;
  const day = startOfUtcDay(change);
  return event === "cancel" ? new Date(day.getTime() + DAY_MS) : day;
}

export interface ProrationInput {
  oldMinor: number;
  newMinor: number;
  periodStart: Date;
  unit: PeriodUnit;
  change: Date;
  mode: ProrationMode;
  event: ProrationEvent;
}

export interface ProrationResult {
  periodEnd: Date;
  measuredFrom: Date;
  totalMs: number;
  remainingMs: number;
  /** Unused time, in days (may be fractional in exact mode). */
  daysLeft: number;
  periodDays: number;
  creditMinor: number;
  chargeMinor: number;
  /** charge - credit. Positive: due now. Negative: credit for the customer. */
  netMinor: number;
}

export function estimateProration(i: ProrationInput): ProrationResult {
  const end = periodEnd(i.periodStart, i.unit);
  const from = measuredFrom(i.change, i.mode, i.event);
  const totalMs = end.getTime() - i.periodStart.getTime();
  // Before the period starts the whole period is unused; after it ends, nothing is.
  const clamped = Math.max(from.getTime(), i.periodStart.getTime());
  const remainingMs = end.getTime() - clamped;
  const credit = Number(prorateMinor(BigInt(i.oldMinor), remainingMs, totalMs));
  const charge =
    i.event === "cancel" ? 0 : Number(prorateMinor(BigInt(i.newMinor), remainingMs, totalMs));
  return {
    periodEnd: end,
    measuredFrom: from,
    totalMs,
    remainingMs: Math.max(0, remainingMs),
    daysLeft: Math.max(0, remainingMs) / DAY_MS,
    periodDays: totalMs / DAY_MS,
    creditMinor: credit,
    chargeMinor: charge,
    netMinor: charge - credit,
  };
}
