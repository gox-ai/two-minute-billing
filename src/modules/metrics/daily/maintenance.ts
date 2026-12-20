/**
 * Keeping stored history true after the day it describes has closed.
 *
 * The nightly close writes only yesterday, but older days legitimately move: a backdated
 * cancellation, a refund of an old payment, a dunning outcome on last week's invoice. Two
 * scheduled passes cover that without a full backfill:
 *
 *  - `restateTrailingDays` recomputes the last 35 days, and the coarse periods containing
 *    them, so anything touching the past month repairs itself overnight. An OLDER day that
 *    received a backdated transaction or MRR movement since it was stored is restated too.
 *  - The same pass restates the daily usage cost fold (`usage_cost_daily`) over those days:
 *    an event may arrive up to 35 days late, so the trailing window holds every late event.
 *  - `scanMetricDrift` recomputes a few OLDER sampled days and records where the headline
 *    figures no longer match what is stored — history the restatement does not reach.
 *    `metric_daily_reproducible` (ops invariants) reads that record.
 */
import { and, eq, desc, sql } from "drizzle-orm";
import { systemDb, withTenant } from "@/platform/db";
import { opsInvariantResults, metricDaily } from "@db/schema";
import { createLogger } from "@/platform/logger";
import { config } from "@/platform/config";
import { isFailure, runBounded } from "@/platform/concurrency";
import { computeMetricPeriod } from "./compute";
import { bulkFillMetricDays, bulkFillCoarseGrains, COARSE_GRAINS } from "./bulk-fill";
import { businessesWithBillingActivity, dayFor, largestFirst, type CronBusiness } from "./cron";
import type { Grain } from "./measures";
import { foldUsageCostDays } from "@/modules/metering/cost-fold";
import { loadSkipContext, restateSkipReason, type SkipContext } from "./restate-skip";

const log = createLogger("metrics.daily.maintenance");

export const TRAILING_DAYS = 35;
/** Well under the 1.6 GB a full backfill peaks at, on a box shared with billing. */
const MAX_CACHED_ROWS = 400_000;

const scoped = async (ids?: readonly string[]) => {
  const all = await businessesWithBillingActivity();
  return ids ? all.filter((b) => ids.includes(b.id)) : all;
};

const shift = (day: string, n: number): string => {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** How far back a late row's WRITE is looked for; older misses are the drift scan's. */
export const LATE_LOOKBACK_DAYS = 30;
/** Late days restated per business per night; the rest are found again the next night. */
export const MAX_LATE_DAYS = 60;

/**
 * Days older than the trailing window that changed after they were stored: an offline refund
 * or payment with a past date, a backdated cancel or reactivation, or an invoice voided or
 * closed from draft long after it was created. Invoice measures are dated by `created_at`, so
 * a late void or close moves that day's billing. A write-off has no timestamp to look at.
 */
export async function lateDays(b: CronBusiness, now: Date): Promise<string[]> {
  const oldestTrailing = shift(dayFor(b, now), -TRAILING_DAYS);
  const since = new Date(now.getTime() - LATE_LOOKBACK_DAYS * 86_400_000).toISOString();
  const zone = b.timezone ?? "UTC";
  const rows = (await withTenant(b.organizationId, (tx) =>
    tx.execute(sql`
      with late as (
        select (occurred_at at time zone ${zone})::date as day, max(created_at) as written
        from transactions
        where business_id = ${b.id} and created_at >= ${since}::timestamptz
        group by 1
        union all
        select (occurred_at at time zone ${zone})::date, max(created_at)
        from mrr_movements
        where business_id = ${b.id} and created_at >= ${since}::timestamptz
        group by 1
        union all
        select (created_at at time zone ${zone})::date, max(voided_at)
        from invoices
        where business_id = ${b.id} and voided_at >= ${since}::timestamptz
        group by 1
        union all
        select (created_at at time zone ${zone})::date, max(finalized_at)
        from invoices
        where business_id = ${b.id} and finalized_at >= ${since}::timestamptz
        group by 1
      )
      select l.day::text as day
      from late l
      where l.day < ${oldestTrailing}::date
        and exists (
          select 1 from metric_daily md
          where md.business_id = ${b.id} and md.grain = 'day' and md.period_end = l.day
            and md.dim = '' and md.computed_at < l.written
        )
      group by l.day
      order by l.day desc
      limit ${MAX_LATE_DAYS}::int`),
  )) as unknown as Array<{ day: string }>;
  return rows.map((r) => r.day).sort();
}

/** Restate the late days of one business, and the coarse periods that contain them. */
async function restateLateDays(b: CronBusiness, now: Date, maxCachedRows = MAX_CACHED_ROWS) {
  const days = await lateDays(b, now);
  if (days.length === 0) return { days: 0, rows: 0 };
  const day = await bulkFillMetricDays({
    organizationId: b.organizationId,
    businessId: b.id,
    grain: "day",
    days,
    write: true,
    now,
    sliceDays: MAX_LATE_DAYS,
    maxCachedRows,
    timezone: b.timezone,
    replaceComputed: true,
  });
  const coarse = await bulkFillCoarseGrains({
    organizationId: b.organizationId,
    businessId: b.id,
    days,
    write: true,
    now,
    maxCachedRows,
    timezone: b.timezone,
    calendar: b.calendar,
    replaceComputed: true,
  });
  log.info("metric_daily late days restated", {
    event: "metric_daily_late_restated",
    businessId: b.id,
    days,
    rows: day.rows,
    coarseRows: coarse.rows,
  });
  return { days: days.length, rows: day.rows + coarse.rows };
}

/**
 * Yesterday and the 34 days before it, per business, in its own calendar — plus any older
 * day that received a backdated row since it was stored (`lateDays`).
 *
 * Businesses run `METRICS_NIGHTLY_CONCURRENCY` at a time; each is independent (its own
 * transactions, its own running totals), so only the counters below are shared. With
 * `METRIC_RESTATE_CHANGED_ONLY` a business with no change since its rows were written skips
 * the day and coarse fill (`restate-skip.ts`); the cost fold and late days still run. With
 * `METRICS_NIGHTLY_SPLIT_DAYS` each business's work is split into parts (`restateSplit`).
 */
export async function restateTrailingDays(
  now: Date = new Date(),
  /** Tests scope the pass; the cron runs it for every business. */
  opts: {
    businessIds?: readonly string[];
    concurrency?: number;
    changedOnly?: boolean;
    /** Gate overrides of the skip's lag and max age. */
    skip?: { lagMs?: number; maxAgeMs?: number };
    /** Overrides `METRICS_NIGHTLY_SPLIT_DAYS`. */
    splitDays?: number;
  } = {},
) {
  const counts: PassCounts = { failed: 0, late: 0, skipped: 0, reasons: {} };
  const list = await scoped(opts.businessIds);
  const concurrency = opts.concurrency ?? config.METRICS_NIGHTLY_CONCURRENCY;
  const lanes = Math.max(1, Math.min(concurrency, list.length));
  const changedOnly = opts.changedOnly ?? config.METRIC_RESTATE_CHANGED_ONLY === "TRUE";
  const skipCtx = changedOnly ? await loadSkipContext(list, opts.skip ?? {}) : null;
  const splitDays = opts.splitDays ?? config.METRICS_NIGHTLY_SPLIT_DAYS;

  if (splitDays > 0) {
    await restateSplit(list, now, concurrency, splitDays, skipCtx, counts);
  } else {
    // One memory ceiling for the pass, not one per lane.
    const maxCachedRows = Math.floor(MAX_CACHED_ROWS / lanes);
    const pass = await runBounded(list, lanes, async (b) => {
      const plan = await planRestate(b, now, skipCtx, counts);
      if (plan.restate) {
        const t0 = Date.now();
        try {
          const r = await restateParts(b, plan.days, maxCachedRows, now, {
            days: plan.days,
            grains: COARSE_GRAINS,
          });
          logRestated(b, plan.days, r.rows, r.coarseRows, Date.now() - t0);
        } catch (e) {
          counts.failed++;
          logRestateFailed(b, e);
        }
      }
      await restateTail(b, plan.days, now, maxCachedRows, counts);
    });
    // Each step above catches its own failure; anything else failed the serial pass too.
    const escaped = pass.settled.find(isFailure);
    if (escaped) throw escaped.error;
  }
  if (skipCtx) {
    log.info("metric_daily restate pass", {
      event: "metric_daily_restate_pass",
      businesses: list.length,
      skipped: counts.skipped,
      reasons: counts.reasons,
    });
  }
  return { failed: counts.failed, late: counts.late, skipped: counts.skipped };
}

interface PassCounts {
  failed: number;
  late: number;
  skipped: number;
  reasons: Record<string, number>;
}

/** The trailing days, and whether the skip lets this business keep its rows. */
async function planRestate(
  b: CronBusiness,
  now: Date,
  skipCtx: SkipContext | null,
  counts: PassCounts,
): Promise<{ days: string[]; restate: boolean }> {
  const today = dayFor(b, now);
  const days = Array.from({ length: TRAILING_DAYS }, (_, i) => shift(today, -(i + 1)));
  if (!skipCtx) return { days, restate: true };
  const reason = await restateSkipReason(b, days, today, skipCtx).catch((e: Error) => {
    log.warn("metric_daily restate skip check failed; restating", {
      event: "metric_daily_restate_skip_check_failed",
      businessId: b.id,
      error_message: e.message,
    });
    return "check_failed";
  });
  counts.reasons[reason ?? "unchanged"] = (counts.reasons[reason ?? "unchanged"] ?? 0) + 1;
  if (reason !== null) return { days, restate: true };
  counts.skipped++;
  return { days, restate: false };
}

/**
 * Restate `dayChunk` at the day grain and `coarse.grains` over every coarse period containing
 * `coarse.days`. Either may be empty. Writes replace whole (business, grain, period) measure
 * sets, so parts with disjoint days and grains never touch each other's rows.
 */
async function restateParts(
  b: CronBusiness,
  dayChunk: readonly string[],
  maxCachedRows: number,
  now: Date,
  coarse: { days: readonly string[]; grains: readonly Grain[] },
): Promise<{ rows: number; coarseRows: number }> {
  let rows = 0;
  let coarseRows = 0;
  if (dayChunk.length > 0) {
    rows = (
      await bulkFillMetricDays({
        organizationId: b.organizationId,
        businessId: b.id,
        grain: "day",
        days: dayChunk,
        write: true,
        now,
        sliceDays: TRAILING_DAYS,
        maxCachedRows,
        timezone: b.timezone,
        replaceComputed: true,
      })
    ).rows;
  }
  if (coarse.grains.length > 0) {
    coarseRows = (
      await bulkFillCoarseGrains({
        organizationId: b.organizationId,
        businessId: b.id,
        days: coarse.days,
        grains: coarse.grains,
        write: true,
        now,
        maxCachedRows,
        timezone: b.timezone,
        calendar: b.calendar,
        replaceComputed: true,
      })
    ).rows;
  }
  return { rows, coarseRows };
}

function logRestated(
  b: CronBusiness,
  days: readonly string[],
  rows: number,
  coarseRows: number,
  ms: number,
) {
  log.info("metric_daily trailing days restated", {
    event: "metric_daily_restated",
    businessId: b.id,
    days: days.length,
    rows,
    coarseRows,
    ms,
  });
}

function logRestateFailed(b: CronBusiness, e: unknown, part?: string) {
  log.error("metric_daily restatement failed for one business", {
    event: "metric_daily_restate_failed",
    businessId: b.id,
    ...(part ? { part } : {}),
    error_message: (e as Error).message,
  });
}

/** The cost fold and the late days: each catches and counts its own failure. */
async function restateTail(
  b: CronBusiness,
  days: readonly string[],
  now: Date,
  maxCachedRows: number,
  counts: PassCounts,
) {
  try {
    const t1 = Date.now();
    const fold = await foldUsageCostDays({
      organizationId: b.organizationId,
      businessId: b.id,
      days,
      timezone: b.timezone,
    });
    log.info("usage cost fold restated", {
      event: "usage_cost_fold_restated",
      businessId: b.id,
      rows: fold.rows,
      ms: Date.now() - t1,
    });
  } catch (e) {
    counts.failed++;
    log.error("usage cost fold failed for one business", {
      event: "usage_cost_fold_failed",
      businessId: b.id,
      error_message: (e as Error).message,
    });
  }
  try {
    counts.late += (await restateLateDays(b, now, maxCachedRows)).days;
  } catch (e) {
    counts.failed++;
    log.error("metric_daily late-day restatement failed for one business", {
      event: "metric_daily_late_restate_failed",
      businessId: b.id,
      error_message: (e as Error).message,
    });
  }
}

type SplitItem =
  | { kind: "days"; b: CronBusiness; days: string[] }
  | { kind: "coarse"; b: CronBusiness; grain: Grain }
  | { kind: "tail"; b: CronBusiness };

/**
 * The restate as one pool of parts, largest business first. Per restated business: chunks of
 * `splitDays` trailing days, then one part per coarse grain; after every business's parts,
 * each business's cost fold and late days, which wait for that business's parts (a late day's
 * coarse periods can be the trailing ones).
 *
 * Every day chunk builds its own running totals from the start of history (the carry rebuilds
 * on its first day), so a chunk's rows are the unsplit fill's; the cost is one more history
 * read per chunk. The skip is decided per business before any part exists. One business still
 * logs one `metric_daily_restated` or one `metric_daily_restate_failed`, and counts once.
 */
async function restateSplit(
  list: readonly CronBusiness[],
  now: Date,
  concurrency: number,
  splitDays: number,
  skipCtx: SkipContext | null,
  counts: PassCounts,
) {
  const planLanes = Math.max(1, Math.min(concurrency, list.length));
  const planned = await runBounded(list, planLanes, (b) => planRestate(b, now, skipCtx, counts));
  const escapedPlan = planned.settled.find(isFailure);
  if (escapedPlan) throw escapedPlan.error;
  const plans = new Map(planned.settled.map((s) => [s.item.id, s.ok ? s.value : null]));

  const ordered = await largestFirst(list);
  const items: SplitItem[] = [];
  const state = new Map<
    string,
    {
      pending: number;
      rows: number;
      coarseRows: number;
      t0: number | null;
      error: { part: string; e: unknown } | null;
      done: Promise<void>;
      resolve: () => void;
    }
  >();
  for (const b of ordered) {
    const plan = plans.get(b.id)!;
    if (!plan.restate) continue;
    const before = items.length;
    for (let i = 0; i < plan.days.length; i += splitDays) {
      items.push({ kind: "days", b, days: plan.days.slice(i, i + splitDays) });
    }
    for (const grain of COARSE_GRAINS) items.push({ kind: "coarse", b, grain });
    let resolve!: () => void;
    const done = new Promise<void>((r) => (resolve = r));
    state.set(b.id, {
      pending: items.length - before,
      rows: 0,
      coarseRows: 0,
      t0: null,
      error: null,
      done,
      resolve,
    });
  }
  for (const b of ordered) items.push({ kind: "tail", b });

  const lanes = Math.max(1, Math.min(concurrency, items.length));
  // One memory ceiling for the pass, not one per lane.
  const maxCachedRows = Math.floor(MAX_CACHED_ROWS / lanes);
  const pass = await runBounded(items, lanes, async (item) => {
    const { b } = item;
    const days = plans.get(b.id)!.days;
    const st = state.get(b.id);
    if (item.kind === "tail") {
      // Every part before this one has started, so this wait always ends.
      if (st) await st.done;
      await restateTail(b, days, now, maxCachedRows, counts);
      return;
    }
    st!.t0 ??= Date.now();
    try {
      const r =
        item.kind === "days"
          ? await restateParts(b, item.days, maxCachedRows, now, { days, grains: [] })
          : await restateParts(b, [], maxCachedRows, now, { days, grains: [item.grain] });
      st!.rows += r.rows;
      st!.coarseRows += r.coarseRows;
    } catch (e) {
      const part = item.kind === "days" ? `days ${item.days.at(-1)}..${item.days[0]}` : item.grain;
      st!.error ??= { part, e };
    } finally {
      if (--st!.pending === 0) {
        if (st!.error) {
          counts.failed++;
          logRestateFailed(b, st!.error.e, st!.error.part);
        } else logRestated(b, days, st!.rows, st!.coarseRows, Date.now() - st!.t0!);
        st!.resolve();
      }
    }
  });
  const escaped = pass.settled.find(isFailure);
  if (escaped) throw escaped.error;
}

/** The figures a person reads first; drift in these is worth an alert. */
export const DRIFT_MEASURES = [
  "mrr",
  "cmrr",
  "active_subscriptions",
  "paying_subscriptions",
  "billing_gross",
  "cash_collected",
  "payments_net",
] as const;
/** Days back, all older than the trailing restatement reaches. */
export const DRIFT_SAMPLE_DAYS = [45, 90, 180, 365, 730] as const;
/** Where the scan records itself; the invariant of the same family reads it. */
export const DRIFT_SCAN_KEY = "metric_daily_drift_scan";

export interface DriftRow {
  business: string;
  day: string;
  measure: string;
  currency: string;
  stored: string | null;
  fresh: string | null;
}

/**
 * Recompute sampled older days and compare the headline figures with what is stored. A day
 * with no stored row for a measure is not drift — it was never written, which coverage
 * already reports.
 */
export async function scanMetricDrift(
  now: Date = new Date(),
  opts: { businessIds?: readonly string[]; record?: boolean } = {},
): Promise<DriftRow[]> {
  const t0 = Date.now();
  const drift: DriftRow[] = [];
  for (const b of await scoped(opts.businessIds)) {
    const today = dayFor(b, now);
    for (const back of DRIFT_SAMPLE_DAYS) {
      const day = shift(today, -back);
      const stored = await withTenant(b.organizationId, (tx) =>
        tx
          .select({
            measure: metricDaily.measure,
            currency: metricDaily.currency,
            value: metricDaily.value,
          })
          .from(metricDaily)
          .where(
            and(
              eq(metricDaily.businessId, b.id),
              eq(metricDaily.grain, "day"),
              eq(metricDaily.periodEnd, day),
              eq(metricDaily.dim, ""),
            ),
          ),
      );
      if (stored.length === 0) continue;
      const fresh = await withTenant(b.organizationId, (tx) =>
        computeMetricPeriod(tx, b.id, "day", day, now, { timezone: b.timezone }),
      );
      const freshBy = new Map(
        fresh.filter((r) => r.dim === "").map((r) => [`${r.measure}|${r.currency}`, r.value]),
      );
      for (const s of stored) {
        if (!(DRIFT_MEASURES as readonly string[]).includes(s.measure)) continue;
        const f = freshBy.get(`${s.measure}|${s.currency}`) ?? null;
        const sv = s.value == null ? null : String(s.value);
        const fv = f == null ? null : String(f);
        if (sv !== fv) {
          drift.push({
            business: b.id,
            day,
            measure: s.measure,
            currency: s.currency,
            stored: sv,
            fresh: fv,
          });
        }
      }
    }
  }
  // A scoped test run must not stand in for the estate-wide scan the invariant reads.
  if (opts.record === false || opts.businessIds) return drift;
  await systemDb.insert(opsInvariantResults).values({
    checkKey: DRIFT_SCAN_KEY,
    severity: "warn",
    violations: drift.length,
    sample: drift.slice(0, 50),
    sampleTruncated: drift.length > 50,
    durationMs: Date.now() - t0,
  });
  log.info("metric_daily drift scanned", {
    event: "metric_daily_drift_scanned",
    drifted: drift.length,
    ms: Date.now() - t0,
  });
  return drift;
}

/** The latest scan, for the invariant that surfaces it. */
export async function latestDriftScan() {
  const [row] = await systemDb
    .select()
    .from(opsInvariantResults)
    .where(eq(opsInvariantResults.checkKey, DRIFT_SCAN_KEY))
    .orderBy(desc(opsInvariantResults.ranAt))
    .limit(1);
  return row ?? null;
}
