/**
 * verify:metric-restate-skip — the nightly restate with `changedOnly` (and lanes in parallel)
 * leaves exactly the `metric_daily` rows a full serial restate writes: after no change, a
 * backdated payment, a refund in the window, a fact written with no event, a leftover row and
 * a missing day. Each case runs the skip pass FIRST, then the full pass, and compares. The
 * split pass (`METRICS_NIGHTLY_SPLIT_DAYS`) must write the unsplit rows and isolate a failing part.
 *
 *   pnpm verify:metric-restate-skip
 */
import { and, eq, gt, sql } from "drizzle-orm";
import { closeDb, systemDb, withTenant } from "@/platform/db";
import { createBusiness } from "@/modules/tenancy/service";
import { createCustomer } from "@/modules/customers/service";
import { vaultPaymentMethod } from "@/modules/payment-methods/service";
import { createProduct, createPrice } from "@/modules/catalog/service";
import { createSubscription } from "@/modules/subscriptions/service";
import { recordTransaction } from "@/modules/transactions/service";
import { restateTrailingDays } from "@/modules/metrics/daily/maintenance";
import {
  businessesTodayMayHaveMoved,
  businessesWithBillingActivity,
  writeMetricDayForToday,
  writeMetricDayForYesterday,
} from "@/modules/metrics/daily/cron";
import { computeMetricPeriod } from "@/modules/metrics/daily/compute";
import { refreshRollingWindows, ROLLING_WINDOWS } from "@/modules/metrics/daily/windows";
import { resolveWindow } from "@/modules/metrics/daily/public-query";
import { events, metricDaily, metricWindows } from "@db/schema";
import { seedLifetimeHistory } from "./lib/lifetime-carry-fixture";

let pass = 0;
let fail = 0;
function ok(label: string, cond: boolean, detail?: unknown) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "✓" : "✗", label, cond ? "" : (detail ?? ""));
}
const DAY = 86_400_000;
const now = new Date();
const today = now.toISOString().slice(0, 10);
const shift = (day: string, n: number) =>
  new Date(new Date(`${day}T00:00:00.000Z`).getTime() + n * DAY).toISOString().slice(0, 10);

// A: two currencies, orders, credits and prepaid postings over 60 days, plus a subscription.
const seeded = await seedLifetimeHistory({
  days: 60,
  end: new Date(`${today}T00:00:00.000Z`),
  label: "restate skip",
});
const orgId = seeded.organizationId;
const bizA = seeded.businessId;
const bizB = (
  await createBusiness({
    organizationId: orgId,
    name: "Restate Skip B",
    defaultCurrency: "USD",
    livemode: "test",
  })
).id;
const subscribe = async (businessId: string, email: string) => {
  const ids = { organizationId: orgId, businessId };
  const customer = await createCustomer({ ...ids, email });
  await vaultPaymentMethod({ ...ids, customer, token: "tok_4242" });
  const product = await createProduct({ ...ids, name: "Pro" });
  const price = await createPrice({
    ...ids,
    productId: product.id,
    type: "recurring",
    model: "flat",
    currency: "USD",
    amountMinor: 10000,
    interval: "month",
  });
  await createSubscription({
    ...ids,
    customerId: customer.id,
    now: new Date(now.getTime() - 50 * DAY),
    items: [{ price, quantity: 1 }],
  });
  return customer;
};
const custA = await subscribe(bizA, "restate-skip-a@example.com");
await subscribe(bizB, "restate-skip-b@example.com");
const both = [bizA, bizB];

type Snap = Map<string, { value: string; at: number }>;
async function snap(businessId: string): Promise<Snap> {
  const rows = await withTenant(orgId, (tx) =>
    tx.select().from(metricDaily).where(eq(metricDaily.businessId, businessId)),
  );
  return new Map(
    rows.map((r) => [
      `${r.grain}|${r.periodEnd}|${r.measure}|${r.dim}|${r.dimValue}|${r.currency}`,
      { value: `${r.value ?? "null"}|${r.denominator ?? "-"}`, at: r.computedAt.getTime() },
    ]),
  );
}
const diff = (a: Snap, b: Snap) => {
  const out: string[] = [];
  for (const [k, v] of a)
    if (b.get(k)?.value !== v.value) out.push(`${k}: ${v.value} vs ${b.get(k)?.value}`);
  for (const k of b.keys()) if (!a.has(k)) out.push(`${k}: absent vs ${b.get(k)!.value}`);
  return out;
};
const untouched = (a: Snap, b: Snap) =>
  a.size === b.size && [...a].every(([k, v]) => b.get(k)?.at === v.at);

const skipPass = (extra: { maxAgeMs?: number } = {}) =>
  restateTrailingDays(now, {
    businessIds: both,
    concurrency: 4,
    changedOnly: true,
    // A gate runs serially, so nothing commits under a fill; production keeps the 6 h lag.
    skip: { lagMs: 0, ...extra },
  });
const fullPass = () =>
  restateTrailingDays(now, { businessIds: both, concurrency: 1, changedOnly: false });

/** Skip pass, then full pass: the skip pass's rows must be the full pass's. */
async function compare(label: string, expectSkipped: readonly string[]) {
  const before = { a: await snap(bizA), b: await snap(bizB) };
  const r = await skipPass();
  const on = { a: await snap(bizA), b: await snap(bizB) };
  const f = await fullPass();
  const off = { a: await snap(bizA), b: await snap(bizB) };
  ok(`${label}: no business failed`, r.failed === 0 && f.failed === 0, { r, f });
  ok(`${label}: ${expectSkipped.length} skipped`, r.skipped === expectSkipped.length, r);
  for (const [name, id] of [
    ["A", bizA],
    ["B", bizB],
  ] as const) {
    const key = name === "A" ? "a" : "b";
    const d = diff(on[key], off[key]);
    ok(
      `${label}: ${name} after the skip pass equals a full restate`,
      d.length === 0,
      d.slice(0, 8),
    );
    if (expectSkipped.includes(id))
      ok(`${label}: ${name} was not rewritten`, untouched(before[key], on[key]));
  }
  return { before, on, off };
}

// ── 0. baseline ────────────────────────────────────────────────────────────────────────
const base = await fullPass();
ok("baseline restate ran", base.failed === 0 && base.skipped === 0, base);
const baseA = await snap(bizA);
ok(
  "baseline wrote the trailing days",
  [...baseA.keys()].some((k) => k.startsWith(`day|${shift(today, -35)}|`)),
);

// ── 1. no change ───────────────────────────────────────────────────────────────────────
await compare("no change", both);

// ── 2. a backdated payment in the window ───────────────────────────────────────────────
await recordTransaction({
  organizationId: orgId,
  businessId: bizA,
  customerId: custA.id,
  type: "payment",
  status: "succeeded",
  amountMinor: 3300n,
  currency: "USD",
  gatewayKey: "offline_other",
  occurredAt: new Date(`${shift(today, -10)}T12:00:00.000Z`),
});
const pay = await compare("backdated payment", [bizB]);
ok("backdated payment: A's figures moved", diff(pay.before.a, pay.off.a).length > 0);

// ── 3. a refund in the window ──────────────────────────────────────────────────────────
await recordTransaction({
  organizationId: orgId,
  businessId: bizA,
  customerId: custA.id,
  type: "refund",
  status: "succeeded",
  amountMinor: 1200n,
  currency: "USD",
  gatewayKey: "offline_other",
  occurredAt: new Date(`${shift(today, -5)}T12:00:00.000Z`),
});
const refund = await compare("refund", [bizB]);
ok("refund: A's figures moved", diff(refund.before.a, refund.off.a).length > 0);

// ── 4. a fact written with no event, dated 20 days back ────────────────────────────────
const t4 = new Date();
await seeded.addLate(20);
const [counted] = await systemDb
  .select({ n: sql<number>`count(*)::int` })
  .from(events)
  .where(and(eq(events.businessId, bizA), gt(events.createdAt, t4)));
const quiet = counted?.n ?? -1;
ok("no event: the insert wrote no event", quiet === 0, quiet);
const silent = await compare("no event", [bizB]);
ok("no event: A's figures moved", diff(silent.before.a, silent.off.a).length > 0);

// ── 5. a leftover row a restate would delete ───────────────────────────────────────────
// Just older than the day's own write and newer than any change, so only its age gives it away.
const strayDay = shift(today, -7);
await systemDb.execute(sql`
  insert into metric_daily (organization_id, business_id, grain, period_end, measure, dim,
                            dim_value, currency, value, computed_at)
  select ${orgId}, ${bizB}, 'day', ${strayDay}::date, 'billing_gross', '', '', 'GBP', 999,
         min(computed_at) - interval '1 millisecond'
    from metric_daily where business_id = ${bizB} and grain = 'day' and period_end = ${strayDay}::date`);
const stray = await compare("leftover row", [bizA]);
ok("leftover row: the restate removed it", !stray.on.b.has(`day|${strayDay}|billing_gross|||GBP`));

// ── 6. a day with no rows ──────────────────────────────────────────────────────────────
await systemDb.execute(sql`
  delete from metric_daily where business_id = ${bizB} and grain = 'day'
     and period_end = ${shift(today, -3)}::date`);
await compare("missing day", [bizA]);

// ── 7. the max age restates everyone ───────────────────────────────────────────────────
const aged = await skipPass({ maxAgeMs: 0 });
ok("max age: nothing skipped", aged.skipped === 0 && aged.failed === 0, aged);

// ── 8. the nightly close in lanes writes what the serial close writes ──────────────────
const yesterday = shift(today, -1);
const dayRows = async () => {
  const out: string[] = [];
  for (const id of both)
    for (const [k, v] of await snap(id))
      if (k.startsWith(`day|${yesterday}|`)) out.push(`${id}|${k}=${v.value}`);
  return out.sort().join("\n");
};
const serial = await writeMetricDayForYesterday(now, 1);
const serialRows = await dayRows();
const laned = await writeMetricDayForYesterday(now, 4);
ok("close: no business failed", serial.failed === 0 && laned.failed === 0, { serial, laned });
ok("close: lanes write the serial rows", serialRows.length > 0 && (await dayRows()) === serialRows);

// ── 9. rolling windows: lanes and a shared all-time total write what each window alone gives ──
const windowRows = async (id: string) =>
  (
    await withTenant(orgId, (tx) =>
      tx.select().from(metricWindows).where(eq(metricWindows.businessId, id)),
    )
  )
    .map(
      (r) =>
        `${r.windowName}|${r.periodStart}|${r.periodEnd}|${r.measure}|${r.dim}|${r.dimValue}|${r.currency}=${r.value}|${r.denominator ?? "-"}`,
    )
    .sort()
    .join("\n");
const alone = async (id: string) => {
  const out: string[] = [];
  for (const name of ROLLING_WINDOWS) {
    const w = resolveWindow({ range: name, timezone: "UTC", timezoneSource: "business" });
    const rows = await withTenant(orgId, (tx) =>
      computeMetricPeriod(tx, id, "day", w.end, now, {
        timezone: "UTC",
        periodStart: w.start,
        onlyNonAdditive: true,
      }),
    );
    for (const r of rows)
      out.push(
        `${name}|${w.start}|${w.end}|${r.measure}|${r.dim}|${r.dimValue}|${r.currency}=${r.value}|${r.denominator ?? "-"}`,
      );
  }
  return out.sort().join("\n");
};
const winSerial = await refreshRollingWindows(now, { businessIds: both, concurrency: 1 });
const serialWin = await windowRows(bizA);
const winLaned = await refreshRollingWindows(now, { businessIds: both, concurrency: 4 });
ok("windows: no business failed", winSerial.failed === 0 && winLaned.failed === 0);
ok("windows: lanes write the serial rows", (await windowRows(bizA)) === serialWin);
const aloneA = await alone(bizA);
ok(
  "windows: A holds the order and revenue rows the carry feeds",
  /\|returning_buyers\|/.test(aloneA) && /\|paying_customers_all\|/.test(aloneA),
);
ok("windows: A equals each window computed alone", serialWin === aloneA);
ok(
  "windows: B equals each window computed alone",
  (await windowRows(bizB)) === (await alone(bizB)),
);

// ── 10. today's pass: lanes, and the changed-only filter ──────────────────────────────
const todayRows = async () => {
  const out: string[] = [];
  for (const id of both)
    for (const [k, v] of await snap(id))
      if (k.startsWith(`day|${today}|`)) out.push(`${id}|${k}=${v.value}`);
  return out.sort().join("\n");
};
const live1 = await writeMetricDayForToday(now, 1);
const liveSerial = await todayRows();
const live4 = await writeMetricDayForToday(now, 4);
ok("today: no business failed", live1.failed === 0 && live4.failed === 0, { live1, live4 });
ok(
  "today: lanes write the serial rows",
  liveSerial.length > 0 && (await todayRows()) === liveSerial,
);
// 15 minutes on, no event is inside the 10-minute lookback; skipped near UTC midnight.
const later = new Date(Date.now() + 15 * 60_000);
if (later.toISOString().slice(0, 10) === today) {
  const pair = (await businessesWithBillingActivity()).filter((b) => both.includes(b.id));
  const age = (id: string, hours: number) =>
    systemDb.execute(sql`update metric_daily set computed_at = now() - ${`${hours} hours`}::interval
      where business_id = ${id} and grain = 'day' and period_end = ${today}::date`);
  // A pre-v7 event id sorts above every v7 floor; only its created_at shows it is old.
  await systemDb.insert(events).values({
    id: "ffffffff-ffff-4fff-bfff-ffffffffffff",
    organizationId: orgId,
    businessId: bizB,
    publicId: "evt_restateskiplegacy01",
    type: "customer.updated",
    data: {},
    source: "system",
    createdAt: new Date(Date.now() - 30 * DAY),
  });
  ok(
    "today filter: fresh rows and an old random-id event pick no one",
    (await businessesTodayMayHaveMoved(pair, later)).length === 0,
  );
  await age(bizA, 3);
  await age(bizB, 2);
  const picked = (await businessesTodayMayHaveMoved(pair, later)).map((b) => b.id);
  ok(
    "today filter: rows over an hour old are taken oldest first, a share per pass",
    picked.length === 1 && picked[0] === bizA,
    picked,
  );
} else console.log("· today filter checks skipped: 15 minutes from now is tomorrow in UTC");

// ── 11. split restate (METRICS_NIGHTLY_SPLIT_DAYS): the unsplit rows, every grain ─────────
const unsplit = await restateTrailingDays(now, { businessIds: both, concurrency: 1, splitDays: 0 });
const whole = { a: await snap(bizA), b: await snap(bizB) };
const split = await restateTrailingDays(now, { businessIds: both, concurrency: 4, splitDays: 7 });
const parts = { a: await snap(bizA), b: await snap(bizB) };
ok("split: no business failed", unsplit.failed === 0 && split.failed === 0, { unsplit, split });
const rewritten = (a: Snap, b: Snap, grain: string) =>
  [...a].filter(([k, v]) => k.startsWith(`${grain}|`) && b.get(k)!.at > v.at).length;
for (const [name, key] of [
  ["A", "a"],
  ["B", "b"],
] as const) {
  const d = diff(whole[key], parts[key]);
  ok(`split: ${name} equals the unsplit restate`, d.length === 0, d.slice(0, 8));
  for (const grain of ["day", "week", "month", "quarter", "year"])
    ok(`split: ${name} rewrote its ${grain} rows`, rewritten(whole[key], parts[key], grain) > 0);
}
const splitSkip = await restateTrailingDays(now, {
  businessIds: both,
  concurrency: 4,
  changedOnly: true,
  skip: { lagMs: 0 },
  splitDays: 7,
});
const afterSkip = { a: await snap(bizA), b: await snap(bizB) };
ok("split: the skip still decides per business", splitSkip.skipped === 2, splitSkip);
ok(
  "split: skipped businesses were not rewritten",
  untouched(parts.a, afterSkip.a) && untouched(parts.b, afterSkip.b),
);

// ── 12. split: one failing part costs only its own rows ───────────────────────────────
const badDay = shift(today, -10);
await systemDb.execute(
  sql.raw(`
  create or replace function verify_split_fail() returns trigger language plpgsql as $$
  begin
    if new.business_id = '${bizA}' and new.grain = 'day' and new.period_end = '${badDay}' then
      raise exception 'injected split-part failure';
    end if;
    return new;
  end $$;
  create trigger split_fail before insert on metric_daily
    for each row execute function verify_split_fail();`),
);
try {
  const hurt = await restateTrailingDays(now, { businessIds: both, concurrency: 4, splitDays: 7 });
  const after = { a: await snap(bizA), b: await snap(bizB) };
  ok("split failure: one business failed", hurt.failed === 1, hurt);
  ok("split failure: B still restated", rewritten(afterSkip.b, after.b, "day") > 0);
  ok(
    "split failure: A's other parts still restated",
    rewritten(afterSkip.a, after.a, "month") > 0 &&
      [...afterSkip.a].some(
        ([k, v]) => k.startsWith(`day|${shift(today, -1)}|`) && after.a.get(k)!.at > v.at,
      ),
  );
  ok(
    "split failure: the failed day kept its rows",
    [...afterSkip.a].every(
      ([k, v]) => !k.startsWith(`day|${badDay}|`) || after.a.get(k)?.at === v.at,
    ),
  );
} finally {
  await systemDb.execute(
    sql.raw(`
    drop trigger if exists split_fail on metric_daily;
    drop function if exists verify_split_fail();`),
  );
}

// ── 13. split close: the day and each coarse grain apart write the unsplit rows ───────────
await writeMetricDayForYesterday(now, 1, 0);
const closeWhole = { a: await snap(bizA), b: await snap(bizB) };
const closeSplit = await writeMetricDayForYesterday(now, 4, 7);
const closeParts = { a: await snap(bizA), b: await snap(bizB) };
ok(
  "split close: no business failed",
  closeSplit.failed === 0 && closeSplit.businesses >= 2,
  closeSplit,
);
for (const [name, key] of [
  ["A", "a"],
  ["B", "b"],
] as const) {
  const d = diff(closeWhole[key], closeParts[key]);
  ok(`split close: ${name} equals the unsplit close`, d.length === 0, d.slice(0, 8));
  ok(
    `split close: ${name} rewrote yesterday and its month`,
    [...closeWhole[key]].some(
      ([k, v]) => k.startsWith(`day|${shift(today, -1)}|`) && closeParts[key].get(k)!.at > v.at,
    ) && rewritten(closeWhole[key], closeParts[key], "month") > 0,
  );
}

console.log(
  `\n${fail === 0 ? "✅" : "❌"} METRIC RESTATE SKIP: ${fail === 0 ? "PASS" : "FAIL"} (${pass}/${pass + fail})`,
);
await closeDb();
process.exit(fail === 0 ? 0 : 1);
