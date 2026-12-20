/**
 * Which businesses the nightly restate may skip (`METRIC_RESTATE_CHANGED_ONLY`).
 *
 * A skip must leave the rows a restate would write. That holds when every period the restate
 * rewrites (each trailing day, each coarse period containing one) is stored, came whole from
 * one write, and nothing that feeds it changed since the OLDEST of those writes. The rule is
 * per business, not per day: a day reads the whole book (running totals, distinct counts over
 * a coarse period), so one change can move any of them.
 *
 * "Changed" = a domain event, a created or updated row in a fact table the figures read, or an
 * import (imports write no events). Meters always count (usage events write no events), and so
 * does a business on a test clock (its rows carry simulated timestamps). A write that does none
 * of these (hand-run SQL, a deploy that changes a rule) waits for the max age.
 *
 * A skip moves nothing, so the next night compares against the same old rows: a change landing
 * while a pass runs is found the next night.
 */
import { sql } from "drizzle-orm";
import { systemDb, withTenant } from "@/platform/db";
import { config } from "@/platform/config";
import { uuidFloorSql } from "@/modules/metering/usage-sql";
import { timeTravelledBusinessIds } from "@/modules/time-travel/service";
import { computedMeasures, coarsePeriodSet } from "./bulk-fill";
import type { CronBusiness } from "./cron";
import type { Grain } from "./measures";

const HOUR = 3_600_000;
/**
 * A stored row reflects the book as read when its business's fill began (cached reads, running
 * totals), not when it was written. Covers that run and a fact's commit after its event id.
 */
export const RESTATE_CHANGE_LAG_MS = 6 * HOUR;
/** A running period is the nightly close's; older than this, the close did not reach it. */
const RUNNING_MAX_AGE_MS = 6 * HOUR;
/** Exact: two writes a microsecond apart must not read as one. */
const MICROS = (expr: string) => sql.raw(`(extract(epoch from ${expr}) * 1000000)::bigint::text`);

export interface SkipContext {
  /** Newest domain event per business, epoch ms. */
  newestEvent: Map<string, number>;
  /** Businesses with meters or a test clock: always restated. */
  always: Map<string, string>;
  lagMs: number;
  maxAgeMs: number;
}

/** One pass's shared reads: a single scan of the events since the oldest mark that can skip. */
export async function loadSkipContext(
  businesses: readonly CronBusiness[],
  opts: { lagMs?: number; maxAgeMs?: number } = {},
): Promise<SkipContext> {
  const lagMs = opts.lagMs ?? RESTATE_CHANGE_LAG_MS;
  const maxAgeMs = opts.maxAgeMs ?? config.METRIC_RESTATE_MAX_AGE_DAYS * 24 * HOUR;
  const newestEvent = new Map<string, number>();
  const always = new Map<string, string>();
  if (businesses.length === 0) return { newestEvent, always, lagMs, maxAgeMs };
  const ids = `{${businesses.map((b) => b.id).join(",")}}`;
  // A mark older than maxAge restates anyway, so no skip can need an older event.
  const floor = sql`(now() - ${`${maxAgeMs + lagMs} milliseconds`}::interval)`;
  // The id bound is for the index; ids from before uuid v7 are random, so `created_at` decides.
  const ev = (await systemDb.execute(sql`
    select business_id::text as id, max(created_at) as newest from events
     where id >= ${uuidFloorSql(floor)} and created_at >= ${floor}
       and business_id = any(${ids}::uuid[])
     group by 1`)) as unknown as Array<{ id: string; newest: string | Date }>;
  for (const r of ev) newestEvent.set(r.id, new Date(r.newest).getTime());
  const metered = (await systemDb.execute(sql`
    select distinct business_id::text as id from meters
     where business_id = any(${ids}::uuid[])`)) as unknown as Array<{ id: string }>;
  for (const r of metered) always.set(r.id, "meters");
  for (const id of await timeTravelledBusinessIds()) always.set(id, "test_clock");
  return { newestEvent, always, lagMs, maxAgeMs };
}

interface Period {
  grain: Grain;
  end: string;
  running: boolean;
  measures: Set<string>;
}

/** The periods `restateTrailingDays` rewrites for `days`, each with the measures it owns. */
function restatedPeriods(b: CronBusiness, days: readonly string[], today: string): Period[] {
  const owned = (grain: Grain, end: string) =>
    new Set(computedMeasures({ grain, periodEnd: end, today, onlyNonAdditive: grain !== "day" }));
  const out: Period[] = days.map((d) => ({
    grain: "day",
    end: d,
    running: false,
    measures: owned("day", d),
  }));
  for (const [grain, ends] of coarsePeriodSet(days, b.calendar))
    for (const end of ends)
      out.push({ grain, end, running: end >= today, measures: owned(grain, end) });
  return out;
}

/**
 * Why the business must be restated, or null when it may skip. `days` and `today` are the
 * restate's own, in the business's calendar.
 */
export async function restateSkipReason(
  b: CronBusiness,
  days: readonly string[],
  today: string,
  ctx: SkipContext,
): Promise<string | null> {
  const always = ctx.always.get(b.id);
  if (always) return always;
  const periods = restatedPeriods(b, days, today);
  const coarse = periods.filter((p) => p.grain !== "day");
  const oldest = days.reduce((a, d) => (d < a ? d : a));
  const newest = days.reduce((a, d) => (d > a ? d : a));
  const stored = (await withTenant(b.organizationId, (tx) =>
    tx.execute(sql`
      select grain, period_end::text as end, measure,
             ${MICROS("min(computed_at)")} as lo, ${MICROS("max(computed_at)")} as hi,
             ${MICROS("now()")} as db_now
        from metric_daily
       where business_id = ${b.id}
         and ((grain = 'day' and period_end between ${oldest}::date and ${newest}::date)
           or (grain, period_end) in (
                select * from unnest(${`{${coarse.map((p) => p.grain).join(",")}}`}::text[],
                                     ${`{${coarse.map((p) => p.end).join(",")}}`}::date[])))
       group by 1, 2, 3`),
  )) as unknown as Array<{
    grain: string;
    end: string;
    measure: string;
    lo: string;
    hi: string;
    db_now: string;
  }>;
  if (stored.length === 0) return "missing";
  const dbNow = BigInt(stored[0]!.db_now);
  const byPeriod = new Map<string, typeof stored>();
  for (const r of stored) {
    const k = `${r.grain}|${r.end}`;
    const list = byPeriod.get(k);
    if (list) list.push(r);
    else byPeriod.set(k, [r]);
  }
  let mark: bigint | null = null;
  for (const p of periods) {
    const rows = (byPeriod.get(`${p.grain}|${p.end}`) ?? []).filter((r) =>
      p.measures.has(r.measure),
    );
    if (rows.length === 0) return "missing";
    let lo = BigInt(rows[0]!.lo);
    let hi = BigInt(rows[0]!.hi);
    for (const r of rows) {
      if (BigInt(r.lo) < lo) lo = BigInt(r.lo);
      if (BigInt(r.hi) > hi) hi = BigInt(r.hi);
    }
    // One write stamps all its rows with one now(). An older row survives only where the
    // latest write did not produce it; a restate replaces the measure and drops it.
    if (lo !== hi) return "partial";
    if (p.running && dbNow - lo > BigInt(RUNNING_MAX_AGE_MS) * 1000n) return "running_stale";
    if (mark === null || lo < mark) mark = lo;
  }
  if (mark === null) return "missing";
  if (dbNow - mark > BigInt(ctx.maxAgeMs) * 1000n) return "max_age";
  // Rounded down to the millisecond, so every comparison below errs toward restating.
  const since = Number(mark / 1000n) - ctx.lagMs;
  if ((ctx.newestEvent.get(b.id) ?? Number.NEGATIVE_INFINITY) >= since) return "events";

  const s = new Date(since).toISOString();
  const after = (table: string, col: string) =>
    sql`exists (select 1 from ${sql.raw(table)} where business_id = ${b.id} and ${sql.raw(col)} >= ${s}::timestamptz)`;
  // Indexed checks first; OR stops at the first hit.
  const [hit] = (await withTenant(b.organizationId, (tx) =>
    tx.execute(sql`select (
        ${after("transactions", "created_at")} or ${after("mrr_movements", "created_at")}
        or ${after("invoices", "created_at")} or ${after("subscriptions", "created_at")}
        or ${after("customers", "created_at")} or ${after("credit_notes", "created_at")}
        or ${after("credit_notes", "voided_at")} or ${after("payment_attempts", "created_at")}
        or ${after("disputes", "created_at")} or ${after("import_runs", "created_at")}
        or exists (select 1 from businesses where id = ${b.id} and updated_at >= ${s}::timestamptz)
        or ${after("products", "greatest(created_at, updated_at)")}
        or ${after("prices", "greatest(created_at, updated_at)")}
        or ${after("coupons", "greatest(created_at, updated_at)")}
        or ${after("credit_grants", "greatest(created_at, updated_at)")}
        or ${after("invoices", "updated_at")} or ${after("transactions", "updated_at")}
        or ${after("subscriptions", "updated_at")} or ${after("customers", "updated_at")}
        or ${after("payment_attempts", "updated_at")}
        or ${after("import_runs", "greatest(updated_at, started_at, finished_at, undone_at, heartbeat_at)")}
        or ${after("import_records", "created_at")} or ${after("ledger_entries", "created_at")}
      ) as changed`),
  )) as unknown as Array<{ changed: boolean }>;
  if (hit?.changed) return "facts";
  return null;
}
