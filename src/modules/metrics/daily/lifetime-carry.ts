import type { RevenueLifetime } from "./revenue-measures";
import type { OrderLifetime } from "./order-measures";
import type { CreditLifetime } from "./credit-measures";

/**
 * Running all-time totals for ONE business across one restate or backfill, so a day reads
 * only its own window instead of the whole history again.
 *
 * A slot holds everything BEFORE `at` (ms, exclusive). A day whose window starts at or after
 * `at` extends the slot by the gap and then by its own window; any other day (first in the
 * run, out of order, overlapping) rebuilds from the start. So the result never depends on
 * the order days arrive in, only the cost does: ascending days read each window once.
 */
export interface PrefixSlot<S> {
  at: number;
  state: S | null;
  /**
   * Periods that share an END (the rolling windows), read in ascending START: the slot keeps
   * the prefix and each period folds its window into a copy, so the next start extends it.
   */
  pinned?: boolean;
}

export interface LifetimeCarry {
  revenue: PrefixSlot<RevenueLifetime>;
  orders: PrefixSlot<OrderLifetime>;
  credits: PrefixSlot<CreditLifetime>;
}

export const newSlot = <S>(): PrefixSlot<S> => ({ at: Number.NEGATIVE_INFINITY, state: null });

export const newLifetimeCarry = (opts: { pinned?: boolean } = {}): LifetimeCarry => ({
  revenue: { ...newSlot(), pinned: opts.pinned },
  orders: { ...newSlot(), pinned: opts.pinned },
  credits: { ...newSlot(), pinned: opts.pinned },
});

/** The state a period folds its own window into: the slot's, or a copy if it is pinned. */
export const periodState = <S>(s: PrefixSlot<S>, prefix: S): S =>
  s.pinned ? structuredClone(prefix) : prefix;

/** After the window is folded: an unpinned slot now covers everything before the period's end. */
export function closePeriod<S>(s: PrefixSlot<S>, toExclusive: Date): void {
  if (!s.pinned) s.at = toExclusive.getTime();
}

/**
 * The state covering everything before `from`. `read(state, lo, hi)` folds the facts in
 * `[lo, hi)` into `state` (`lo` null = from the start of history).
 */
export async function stateBefore<S>(
  s: PrefixSlot<S>,
  from: Date,
  empty: () => S,
  read: (state: S, lo: Date | null, hi: Date) => Promise<void>,
): Promise<S> {
  const f = from.getTime();
  try {
    if (s.state && s.at <= f) {
      if (s.at < f) await read(s.state, new Date(s.at), from);
    } else {
      s.state = empty();
      await read(s.state, null, from);
    }
  } catch (e) {
    // A half-folded state would poison every later day.
    s.state = null;
    s.at = Number.NEGATIVE_INFINITY;
    throw e;
  }
  s.at = f;
  return s.state!;
}
