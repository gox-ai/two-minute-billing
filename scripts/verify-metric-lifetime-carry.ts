/**
 * The lifetime measures (`customer_revenue_lifetime`, `buyer_lifetime_revenue` and the credit
 * stocks) keep a running all-time total across a restate (`lifetime-carry.ts`). A day must
 * come out the SAME however it is reached: alone, after the day before, out of order, or
 * across a gap.
 *
 *   pnpm verify:metric-lifetime-carry
 */
import { closeDb, withTenant } from "@/platform/db";
import { assertRegistryImplemented, computeMetricPeriod } from "@/modules/metrics/daily/compute";
import { newLifetimeCarry } from "@/modules/metrics/daily/lifetime-carry";
import type { Grain } from "@/modules/metrics/daily/measures";
import { seedLifetimeHistory } from "./lib/lifetime-carry-fixture";

const checks: Array<[string, boolean]> = [];
const ok = (n: string, c: boolean) => checks.push([n, c]);
assertRegistryImplemented();

const END = new Date("2026-06-30T00:00:00.000Z");
const NOW = new Date("2026-06-29T12:00:00.000Z");
const seeded = await seedLifetimeHistory({ days: 120, end: END, label: "gate" });
const { organizationId: org, businessId: biz } = seeded;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const days: string[] = [];
for (let t = seeded.start.getTime(); t < END.getTime(); t += 86_400_000)
  days.push(iso(new Date(t)));

type Row = Record<string, unknown>;
const key = (r: Row) =>
  `${r.measure}|${r.dim}|${r.dimValue}|${r.currency}|${r.value}|${r.denominator ?? "-"}`;
const canon = (rows: Row[]) => rows.map(key).sort().join("\n");

async function run(grain: Grain, order: readonly string[], carry: boolean) {
  const shared = carry ? newLifetimeCarry() : null;
  const out = new Map<string, string>();
  await withTenant(org, async (tx) => {
    for (const d of order) {
      const rows = await computeMetricPeriod(tx, biz, grain, d, NOW, {
        timezone: "UTC",
        ...(grain === "day" ? {} : { onlyNonAdditive: true }),
        // Without a shared carry every day rebuilds from the start of history.
        ...(shared ? { carry: shared } : {}),
      });
      out.set(d, canon(rows as unknown as Row[]));
    }
  });
  return out;
}
const same = (a: Map<string, string>, b: Map<string, string>) =>
  [...a].every(([d, v]) => b.get(d) === v);
const lifetime =
  /customer_revenue_lifetime|buyer_lifetime_revenue|credits_outstanding|credit_customers|prepaid_balance/;

const alone = await run("day", days, false);
const asc = await run("day", days, true);
const desc = await run("day", [...days].reverse(), true);
const gaps = days.filter((_, i) => i % 4 !== 1);
const gapped = await run("day", gaps, true);
const shuffled = await run(
  "day",
  [...days].sort((a, b) => (a.slice(-1) < b.slice(-1) ? -1 : 1)),
  true,
);
ok("ascending with a running total equals each day alone", same(alone, asc));
ok("descending equals each day alone", same(alone, desc));
ok(
  "a gap in the days equals each day alone",
  gaps.every((d) => gapped.get(d) === alone.get(d)),
);
ok("scrambled order equals each day alone", same(alone, shuffled));

const lastDay = days[days.length - 1]!;
const rowsLast = alone.get(lastDay)!;
ok(
  "the fixture holds revenue lifetime",
  /customer_revenue_lifetime\|\|\|USD\|[1-9]/.test(rowsLast),
);
ok(
  "the fixture holds buyer lifetime revenue",
  /buyer_lifetime_revenue\|\|\|EUR\|[1-9]/.test(rowsLast),
);
ok("the fixture holds credit stocks", /credits_outstanding\|\|\|USD/.test(rowsLast));
ok("the lifetime rows move over the history", alone.get(days[10]!) !== alone.get(lastDay));
ok("the lifetime rows exist at all", lifetime.test([...alone.values()].join("\n")));

// A fact that arrives late is picked up by the next run, never by a stale total.
await seeded.addLate(60);
const lateAlone = await run("day", days, false);
const lateAsc = await run("day", days, true);
ok("a late order moves the days after it", lateAlone.get(lastDay) !== alone.get(lastDay));
ok("a late order is carried the same way", same(lateAlone, lateAsc));

for (const grain of ["week", "month"] as const) {
  const ends: string[] = [];
  for (const d of days) {
    const dt = new Date(`${d}T00:00:00.000Z`);
    const next = new Date(dt.getTime() + 86_400_000);
    if (grain === "week" ? dt.getUTCDay() === 0 : next.getUTCDate() === 1) ends.push(d);
  }
  const a = await run(grain, ends, false);
  const b = await run(grain, ends, true);
  const c = await run(grain, [...ends].reverse(), true);
  ok(`${grain}: running total equals each period alone`, ends.length >= 3 && same(a, b));
  ok(`${grain}: newest first equals each period alone`, same(a, c));
}

let bad = 0;
for (const [n, c] of checks) {
  if (!c) bad++;
  console.log(`${c ? "PASS" : "FAIL"}  ${n}`);
}
await closeDb();
console.log(bad === 0 ? `\nall ${checks.length} checks passed` : `\n${bad} FAILED`);
process.exit(bad === 0 ? 0 : 1);
