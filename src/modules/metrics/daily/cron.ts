/**
 * The cron bodies for `metric_daily` (0267): yesterday's close and today's running value.
 *
 * Per business: one business's failure is logged and skipped, not allowed to cost the
 * estate its day (or its current value).
 */
import { exists, or, sql } from "drizzle-orm";
import { systemDb, withTenant } from "@/platform/db";
import { config } from "@/platform/config";
import { isFailure, runBounded } from "@/platform/concurrency";
import { uuidFloorSql } from "@/modules/metering/usage-sql";
import { businesses, creditGrants, invoices, subscriptions, usageEvents } from "@db/schema";
import { createLogger } from "@/platform/logger";
import { computeMetricPeriod } from "./compute";
import { writeMetricDay } from "./write";
import type { Grain } from "./measures";
import { zonedDayString } from "@/platform/timezones";
import { calendarOf, periodEndOf, type BusinessCalendar } from "@/platform/business-calendar";

const log = createLogger("metrics.daily.cron");

/** A business this pass writes: its tenant, and the zone its calendar days are cut on. */
export interface CronBusiness {
  id: string;
  organizationId: string;
  /** null means UTC — the column's default, and what such a business has always used. */
  timezone: string | null;
  /** Where its weeks, quarters and years are cut (0293). */
  calendar: BusinessCalendar;
}

/**
 * Every business with billing activity of any model: subscriptions, one-time invoices,
 * metered usage or credit grants. A business with none of these writes nothing anyway.
 */
export async function businessesWithBillingActivity(): Promise<CronBusiness[]> {
  const any = (
    table: typeof subscriptions | typeof invoices | typeof usageEvents | typeof creditGrants,
  ) =>
    exists(
      systemDb
        .select({ one: sql`1` })
        .from(table)
        .where(sql`${table.businessId} = ${businesses.id}`),
    );
  const rows = await systemDb
    .select({
      id: businesses.id,
      organizationId: businesses.organizationId,
      timezone: businesses.timezone,
      weekStart: businesses.weekStart,
      fiscalYearStartMonth: businesses.fiscalYearStartMonth,
    })
    .from(businesses)
    .where(or(any(subscriptions), any(invoices), any(usageEvents), any(creditGrants)));
  return rows.map(({ weekStart, fiscalYearStartMonth, ...b }) => ({
    ...b,
    calendar: calendarOf({ weekStart, fiscalYearStartMonth }),
  }));
}

/**
 * THE DAY IS PER BUSINESS, not per pass.
 *
 * `now` is one instant; the calendar date it falls on is not. At 20:00 UTC it is already
 * tomorrow in Asia/Kolkata and still today in America/Chicago, so a single global day
 * string writes one of them under the wrong key — and either side of the date line, always
 * the wrong one. Each business is asked which day it is for IT.
 */
export const dayFor = (b: CronBusiness, at: Date): string => zonedDayString(at, b.timezone);

async function writeMetricDayForAll(
  dayOf: (b: CronBusiness) => string,
  event: string,
  pick: (rows: CronBusiness[]) => Promise<CronBusiness[]> = async (rows) => rows,
  concurrency = 1,
): Promise<{ businesses: number; failed: number }> {
  const rows = await pick(await businessesWithBillingActivity());
  let failed = 0;
  await forEachBusiness(rows, concurrency, async (b) => {
    const day = dayOf(b);
    try {
      const metricRows = await withTenant(b.organizationId, (tx) =>
        computeMetricPeriod(tx, b.id, "day", day, new Date(), { timezone: b.timezone }),
      );
      await writeMetricDay({
        organizationId: b.organizationId,
        businessId: b.id,
        grain: "day",
        periodEnd: day,
        rows: metricRows,
      });
    } catch (e) {
      failed++;
      log.error("metric_daily write failed for one business", {
        event: `${event}_failed`,
        businessId: b.id,
        day,
        error_message: (e as Error).message,
      });
    }
  });
  const fields = { event, businesses: rows.length - failed, failed };
  // Today's pass runs every 5 minutes; a clean one is `debug`. The nightly pass and any
  // failure stay `info`.
  if (failed > 0 || event !== "metric_daily_today_written")
    log.info("metric_daily written", fields);
  else log.debug("metric_daily written", fields);
  return { businesses: rows.length - failed, failed };
}

/**
 * `fn` per business, `concurrency` at a time. `fn` catches its own per-business failure;
 * anything that escapes it is rethrown once every business has run.
 */
async function forEachBusiness(
  rows: readonly CronBusiness[],
  concurrency: number,
  fn: (b: CronBusiness) => Promise<void>,
): Promise<void> {
  const { settled } = await runBounded(rows, concurrency, fn);
  const escaped = settled.find(isFailure);
  if (escaped) throw escaped.error;
}

const COARSE = ["week", "month", "quarter", "year"] as const satisfies readonly Grain[];

/**
 * The END of the period of each coarser grain that contains `day`, on the business's own
 * calendar (week start, fiscal year). The end may be in the FUTURE while the period is still
 * running — that is the point: the row sits at the key a reader will ask for, and every night
 * restates it until it closes.
 */
export function coarsePeriodEnds(day: string, calendar: BusinessCalendar): Array<[Grain, string]> {
  return COARSE.map((g) => [g, periodEndOf(g, day, calendar)]);
}

/**
 * THE PER-GRAIN WRITE — the path a distinct count cannot do without.
 *
 * Everything additive is stored once, daily, and folded up at read. A head count cannot be:
 * an account present in January and in February is one account over the two months, so the
 * week, month, quarter and year have to be COMPUTED, each over its own window, and stored
 * under their own `grain`. `onlyNonAdditive` limits the pass to exactly those measures.
 *
 * Run nightly rather than on the five-minute pass: four extra windows per business is real
 * work, and the coarse periods are for charts, not for a live tile. A period still running
 * is restated every night under the key it will close on.
 */
async function writeCoarseGrains(
  day: string,
  b: CronBusiness,
  grains: readonly Grain[] = COARSE,
): Promise<void> {
  for (const [grain, periodEnd] of coarsePeriodEnds(day, b.calendar)) {
    if (!grains.includes(grain)) continue;
    const rows = await withTenant(b.organizationId, (tx) =>
      computeMetricPeriod(tx, b.id, grain, periodEnd, new Date(), {
        onlyNonAdditive: true,
        timezone: b.timezone,
      }),
    );
    if (rows.length === 0) continue;
    await writeMetricDay({
      organizationId: b.organizationId,
      businessId: b.id,
      grain,
      periodEnd,
      rows,
    });
  }
}

/**
 * Businesses ordered by subscription count, largest first: in a split pass their parts start
 * first, so the biggest book does not start last and run alone.
 */
export async function largestFirst(rows: readonly CronBusiness[]): Promise<CronBusiness[]> {
  if (rows.length < 2) return [...rows];
  const ids = `{${rows.map((b) => b.id).join(",")}}`;
  const counts = (await systemDb.execute(sql`
    select business_id::text as id, count(*)::bigint::text as n from subscriptions
     where business_id = any(${ids}::uuid[])
     group by 1`)) as unknown as Array<{ id: string; n: string }>;
  const size = new Map(counts.map((r) => [r.id, Number(r.n)]));
  return [...rows].sort((a, b) => (size.get(b.id) ?? 0) - (size.get(a.id) ?? 0));
}

/**
 * YESTERDAY's close — the nightly job's addition to the snapshot write.
 *
 * "Yesterday" is the day before TODAY IN THIS BUSINESS'S ZONE, not `now - 24h` read in UTC.
 * Subtracting a fixed 86,400,000 ms would also name the wrong day on the two days a year
 * the local day is 23 or 25 hours long.
 */
export async function writeMetricDayForYesterday(
  now: Date,
  /** Businesses at once; one compute connection each. */
  concurrency: number = config.METRICS_NIGHTLY_CONCURRENCY,
  /** > 0: the day and each coarse grain run as separate parts (`METRICS_NIGHTLY_SPLIT_DAYS`). */
  splitDays: number = config.METRICS_NIGHTLY_SPLIT_DAYS,
) {
  const yesterdayFor = (b: CronBusiness): string => {
    const today = dayFor(b, now);
    const d = new Date(`${today}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  };
  if (splitDays > 0) return writeYesterdaySplit(yesterdayFor, concurrency);
  const result = await writeMetricDayForAll(
    yesterdayFor,
    "metric_daily_yesterday_written",
    undefined,
    concurrency,
  );
  let coarseFailed = 0;
  await forEachBusiness(await businessesWithBillingActivity(), concurrency, async (b) => {
    const day = yesterdayFor(b);
    try {
      await writeCoarseGrains(day, b);
    } catch (e) {
      coarseFailed++;
      log.error("metric_daily coarse grains failed for one business", {
        event: "metric_daily_coarse_failed",
        businessId: b.id,
        day,
        error_message: (e as Error).message,
      });
    }
  });
  log.info("metric_daily coarse grains written", {
    event: "metric_daily_coarse_written",
    failed: coarseFailed,
  });
  return result;
}

/**
 * The close as one pool of parts: each business's day and each coarse grain, largest business
 * first. The parts write disjoint keys (one grain each) and none reads another's rows. Same
 * events and counts as the unsplit close; a business counts once however many parts failed.
 */
async function writeYesterdaySplit(yesterdayFor: (b: CronBusiness) => string, concurrency: number) {
  const event = "metric_daily_yesterday_written";
  const rows = await largestFirst(await businessesWithBillingActivity());
  const dayFailed = new Set<string>();
  const coarseFailed = new Set<string>();
  const parts = rows.flatMap((b) => (["day", ...COARSE] as const).map((grain) => ({ b, grain })));
  const { settled } = await runBounded(parts, concurrency, async ({ b, grain }) => {
    const day = yesterdayFor(b);
    try {
      if (grain === "day") {
        const metricRows = await withTenant(b.organizationId, (tx) =>
          computeMetricPeriod(tx, b.id, "day", day, new Date(), { timezone: b.timezone }),
        );
        await writeMetricDay({
          organizationId: b.organizationId,
          businessId: b.id,
          grain: "day",
          periodEnd: day,
          rows: metricRows,
        });
      } else await writeCoarseGrains(day, b, [grain]);
    } catch (e) {
      if (grain === "day") dayFailed.add(b.id);
      else coarseFailed.add(b.id);
      log.error(
        grain === "day"
          ? "metric_daily write failed for one business"
          : "metric_daily coarse grains failed for one business",
        {
          event: grain === "day" ? `${event}_failed` : "metric_daily_coarse_failed",
          businessId: b.id,
          day,
          ...(grain === "day" ? {} : { grain }),
          error_message: (e as Error).message,
        },
      );
    }
  });
  const escaped = settled.find(isFailure);
  if (escaped) throw escaped.error;
  const result = { businesses: rows.length - dayFailed.size, failed: dayFailed.size };
  log.info("metric_daily written", { event, ...result });
  log.info("metric_daily coarse grains written", {
    event: "metric_daily_coarse_written",
    failed: coarseFailed.size,
  });
  return result;
}

/** TODAY, recomputed — still moving, so every 5-minute pass restates it. */
export async function writeMetricDayForToday(
  now: Date,
  /**
   * Businesses at once; one connection each. Queue `metrics_live` takes turns with the
   * windows refresh, so beside the nightly pair the worker holds
   * 3 × METRICS_NIGHTLY_CONCURRENCY + max(this, METRIC_WINDOWS_CONCURRENCY).
   */
  concurrency: number = config.METRICS_NIGHTLY_CONCURRENCY,
) {
  return writeMetricDayForAll(
    (b) => dayFor(b, now),
    "metric_daily_today_written",
    async (rows) =>
      config.METRIC_LIVE_CHANGED_ONLY === "TRUE" ? businessesTodayMayHaveMoved(rows, now) : rows,
    concurrency,
  );
}

/** Twice the pass interval: covers commit order (ids are taken at insert) and one missed pass. */
const LIVE_LOOKBACK = sql`interval '10 minutes'`;
/** A today row older than this is recomputed anyway: FX moves, and anything no event marks. */
const LIVE_MAX_AGE_MS = 60 * 60_000;
/** The cron's cadence for this pass. */
const LIVE_PASS_MS = 5 * 60_000;

/**
 * The businesses whose TODAY may differ from its stored row: an event in the lookback (every
 * billing change writes one in its own transaction), usage meters (usage events write none),
 * or a today row that is missing (local midnight) or older than an hour. Everyone else's row
 * is still exact, so recomputing it only re-reads the day's invoices, taxes and payments.
 *
 * Rows over the age limit are taken oldest first, twice the share that keeps every row under
 * an hour. Rows written by one pass all age out together, and a pass held up behind the
 * windows refresh found every row over an hour old at once: the whole estate in one pass,
 * every hour, on a book with no activity (scale test 2026-12-07: 718 s against a 5-minute
 * cadence).
 */
export async function businessesTodayMayHaveMoved(
  rows: CronBusiness[],
  now: Date,
): Promise<CronBusiness[]> {
  if (rows.length === 0) return rows;
  const ids = rows.map((b) => b.id);
  const idList = sql`array[${sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  )}]`;
  const since = sql`(${now.toISOString()}::timestamptz - ${LIVE_LOOKBACK})`;
  // The id bound is for the index; ids from before uuid v7 are random, so `created_at` decides.
  const recent = (await systemDb.execute(sql`
    select distinct business_id::text id from events
     where id >= ${uuidFloorSql(since)} and created_at >= ${since}
       and business_id = any(${idList})
    union
    select distinct business_id::text from meters where business_id = any(${idList})`)) as unknown as Array<{
    id: string;
  }>;
  const moved = new Set(recent.map((r) => r.id));
  const stored = (await systemDb.execute(sql`
    select business_id::text as id, period_end::text as day, max(computed_at) as at from metric_daily
     where grain = 'day' and business_id = any(${idList})
       and period_end >= (${now.toISOString()}::timestamptz - interval '2 days')::date
     group by 1, 2`)) as unknown as Array<{ id: string; day: string; at: string | Date }>;
  const fresh = new Map(stored.map((r) => [`${r.id}|${r.day}`, new Date(r.at).getTime()]));
  const aged: Array<{ id: string; age: number }> = [];
  const take = new Set<string>();
  for (const b of rows) {
    const at = fresh.get(`${b.id}|${dayFor(b, now)}`);
    if (moved.has(b.id) || at == null) take.add(b.id);
    else if (now.getTime() - at > LIVE_MAX_AGE_MS) aged.push({ id: b.id, age: now.getTime() - at });
  }
  const share = Math.ceil((rows.length * 2 * LIVE_PASS_MS) / LIVE_MAX_AGE_MS);
  for (const a of aged.sort((x, y) => y.age - x.age).slice(0, share)) take.add(a.id);
  return rows.filter((b) => take.has(b.id));
}

/** Rolling windows of 90 days or more: a figure over months barely moves within hours. */
export const LONG_WINDOWS: ReadonlySet<string> = new Set(["90d", "6m", "12m"]);
/** The cron's cadence for the windows refresh. */
const WINDOW_PASS_MS = 30 * 60_000;
/** An unchanged business's windows are rewritten after this anyway: the backstop for anything no event marks. */
const WINDOW_MAX_AGE_MS = 2 * 60 * 60_000;
/** Events are read this far back: the age limit plus commit slack. */
const WINDOW_LOOKBACK = sql`interval '130 minutes'`;
/** An event committed late can carry an earlier `created_at` than the row it changes. */
const COMMIT_SLACK_MS = 10 * 60_000;

export interface WindowPlan {
  preset: string;
  start: string;
  end: string;
}

/**
 * The windows each business's refresh must write. A window with no stored row (the first pass
 * after local midnight moves every window's dates) is always written. With
 * `METRIC_LONG_WINDOWS_EVERY_MIN`, a long window is rewritten only once its row is that old. With
 * `METRIC_WINDOWS_CHANGED_ONLY`, the others are rewritten when the business has an event since
 * the row (or has meters), and unchanged rows past the age limit oldest first, at twice the
 * share that keeps every row under it, so rows written together do not all age out in one pass.
 */
export async function windowsDueForRefresh(
  plans: ReadonlyArray<{ business: CronBusiness; windows: readonly WindowPlan[] }>,
  now: Date,
  opts: { changedOnly: boolean; longEveryMs: number } = {
    changedOnly: config.METRIC_WINDOWS_CHANGED_ONLY === "TRUE",
    longEveryMs: config.METRIC_LONG_WINDOWS_EVERY_MIN * 60_000,
  },
): Promise<Map<string, Set<string>>> {
  const every = new Map(
    plans.map((p) => [p.business.id, new Set(p.windows.map((w) => w.preset))] as const),
  );
  if (plans.length === 0 || (!opts.changedOnly && opts.longEveryMs === 0)) return every;
  const idList = sql`array[${sql.join(
    plans.map((p) => sql`${p.business.id}::uuid`),
    sql`, `,
  )}]`;
  const stored = (await systemDb.execute(sql`
    select business_id::text as id, period_start::text as s, period_end::text as e,
           max(computed_at) as at
      from metric_windows
     where business_id = any(${idList})
       and period_end >= (${now.toISOString()}::timestamptz - interval '3 days')::date
     group by 1, 2, 3`)) as unknown as Array<{
    id: string;
    s: string;
    e: string;
    at: string | Date;
  }>;
  const writtenAt = new Map(stored.map((r) => [`${r.id}|${r.s}|${r.e}`, new Date(r.at).getTime()]));
  const lastEvent = new Map<string, number>();
  const metered = new Set<string>();
  if (opts.changedOnly) {
    const since = sql`(${now.toISOString()}::timestamptz - ${WINDOW_LOOKBACK})`;
    // The id bound is for the index; ids from before uuid v7 are random, so `created_at` decides.
    const events = (await systemDb.execute(sql`
      select business_id::text as id, max(created_at) as at from events
       where id >= ${uuidFloorSql(since)} and created_at >= ${since}
         and business_id = any(${idList})
       group by 1`)) as unknown as Array<{ id: string; at: string | Date }>;
    for (const r of events) lastEvent.set(r.id, new Date(r.at).getTime());
    const meters = (await systemDb.execute(sql`
      select distinct business_id::text as id from meters
       where business_id = any(${idList})`)) as unknown as Array<{ id: string }>;
    for (const r of meters) metered.add(r.id);
  }
  const t = now.getTime();
  const due = new Map<string, Set<string>>();
  const aged: Array<{ id: string; presets: string[]; age: number }> = [];
  for (const { business: b, windows } of plans) {
    const take = new Set<string>();
    const stale: string[] = [];
    let oldest = 0;
    for (const w of windows) {
      const at = writtenAt.get(`${b.id}|${w.start}|${w.end}`);
      if (at == null) {
        take.add(w.preset);
        continue;
      }
      const age = t - at;
      if (opts.longEveryMs > 0 && LONG_WINDOWS.has(w.preset)) {
        if (age >= opts.longEveryMs) take.add(w.preset);
        continue;
      }
      if (!opts.changedOnly) {
        take.add(w.preset);
        continue;
      }
      const event = lastEvent.get(b.id);
      if (metered.has(b.id) || (event != null && event >= at - COMMIT_SLACK_MS)) take.add(w.preset);
      else if (age > WINDOW_MAX_AGE_MS) {
        stale.push(w.preset);
        oldest = Math.max(oldest, age);
      }
    }
    due.set(b.id, take);
    if (stale.length > 0) aged.push({ id: b.id, presets: stale, age: oldest });
  }
  const share = Math.ceil((plans.length * 2 * WINDOW_PASS_MS) / WINDOW_MAX_AGE_MS);
  for (const a of aged.sort((x, y) => y.age - x.age).slice(0, share)) {
    for (const p of a.presets) due.get(a.id)!.add(p);
  }
  return due;
}
