/**
 * Equivalence gate for the 0593 metrics read rewrites: each new read must return exactly what
 * the query it replaced returned. The replaced SQL is kept here verbatim as the oracle.
 *
 *   - invoice measures: windowed flows + receivables vs the old all-history grouped read
 *   - stopped usage customers: loose scan vs `group by customer having max(bucket_start)`
 *   - currencies seen (invoices, payments): loose scan vs `distinct` over every row
 *   - plan shape: each new read can use its 0593 index; every rollup partition has it
 *
 * Fixture edges: pending (unbilled) invoices, voids, write-offs, partial / failed / over-payments, a null
 * amount_due, an excluded customer, a payment with no customer, a rollup whose customer row
 * is gone, a rollup exactly at the 30-day cutoff, and currencies that open late.
 *
 *   pnpm verify:metric-hot-reads
 */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { closeDb, withTenant, type Tx } from "@/platform/db";
import { createOrganization, createBusiness } from "@/modules/tenancy/service";
import { createCustomer } from "@/modules/customers/service";
import { ensureUsageMonth } from "@/modules/metering/partitions";
import { computeInvoiceMeasures } from "@/modules/metrics/daily/invoice-measures";
import { stoppedCustomers } from "@/modules/metrics/daily/usage-measures";
import { currenciesBefore } from "@/modules/metrics/daily/seen-currencies";
import { customers, invoices, meters, payments } from "@db/schema";

const checks: Array<[string, boolean, string?]> = [];
const ok = (n: string, c: boolean, detail?: string) => checks.push([n, c, detail]);
const stamp = Date.now();
const t = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00.000Z` : iso);

const org = await createOrganization({ name: "Hot Reads Oracle Org" });
const orgId = org.organization.id;
const biz = await createBusiness({
  organizationId: orgId,
  name: "Hot Reads Oracle Biz",
  defaultCurrency: "USD",
  livemode: "test",
  timezone: "UTC",
});
const bizId = biz.id;
const mk = (k: string) =>
  createCustomer({
    organizationId: orgId,
    businessId: bizId,
    email: `hot-${k}-${stamp}@example.test`,
  });
const [a, b, c, d, x] = [await mk("a"), await mk("b"), await mk("c"), await mk("d"), await mk("x")];
const tx = <T>(fn: (tx: Tx) => Promise<T>) => withTenant(orgId, fn);
await tx((q) =>
  q
    .update(customers)
    .set({ excludeFromReporting: true })
    .where(sql`${customers.id} = ${x.id}`),
);

// ── Invoices and payments ─────────────────────────────────────────────────────────────
let seq = 0;
async function inv(v: {
  customer: string;
  status: string;
  currency?: string;
  total: number;
  due?: number | null;
  created: string;
  paid?: string;
  dueDate?: string;
  voided?: string;
  writtenOff?: boolean;
  dunning?: string;
  exhausted?: string;
  promo?: number;
}) {
  const [row] = await tx((q) =>
    q
      .insert(invoices)
      .values({
        organizationId: orgId,
        businessId: bizId,
        customerId: v.customer,
        publicId: `inv_hot_${++seq}_${stamp}`,
        status: v.status,
        currency: v.currency ?? "USD",
        subtotalMinor: BigInt(v.total),
        totalMinor: BigInt(v.total),
        amountDueMinor:
          v.due === undefined ? BigInt(v.total) : v.due == null ? null : BigInt(v.due),
        promotionalCreditsAppliedMinor: BigInt(v.promo ?? 0),
        createdAt: t(v.created),
        paidAt: v.paid ? t(v.paid) : null,
        dueDate: v.dueDate ? t(v.dueDate) : null,
        voidedAt: v.voided ? t(v.voided) : null,
        writtenOff: v.writtenOff ?? false,
        dunningStatus: v.dunning ?? null,
        dunningExhaustedAt: v.exhausted ? t(v.exhausted) : null,
      })
      .returning({ id: invoices.id }),
  );
  return row!.id;
}
async function pay(v: {
  customer: string;
  invoice?: string | null;
  status?: string;
  amount: number;
  currency?: string;
  created: string;
}) {
  await tx((q) =>
    q.insert(payments).values({
      organizationId: orgId,
      businessId: bizId,
      customerId: v.customer,
      invoiceId: v.invoice ?? null,
      publicId: `pay_hot_${++seq}_${stamp}`,
      status: v.status ?? "succeeded",
      amountMinor: BigInt(v.amount),
      currency: v.currency ?? "USD",
      providerKey: "offline",
      providerChargeId: `hot_${seq}_${stamp}`,
      createdAt: t(v.created),
    }),
  );
}

const paidLate = await inv({
  customer: a.id,
  status: "paid",
  total: 1200,
  created: "2026-01-10",
  dueDate: "2026-01-20",
  paid: "2026-02-25T10:00:00Z",
  dunning: "succeeded",
  promo: 200,
});
await pay({ customer: a.id, invoice: paidLate, amount: 1200, created: "2026-02-25T10:00:00Z" });
await inv({ customer: a.id, status: "pending", total: 900, created: "2026-01-15" });
await inv({
  customer: b.id,
  status: "voided",
  total: 300,
  created: "2026-01-03",
  voided: "2026-03-03",
});
await inv({
  customer: b.id,
  status: "not_paid",
  total: 450,
  created: "2026-02-02",
  writtenOff: true,
});
const partial = await inv({ customer: b.id, status: "posted", total: 1000, created: "2026-03-01" });
await pay({ customer: b.id, invoice: partial, amount: 400, created: "2026-03-05" });
await pay({
  customer: b.id,
  invoice: partial,
  amount: 300,
  status: "failed",
  created: "2026-03-06",
});
const over = await inv({
  customer: c.id,
  status: "payment_due",
  total: 500,
  created: "2026-02-14",
});
await pay({ customer: c.id, invoice: over, amount: 700, created: "2026-02-20" });
await inv({
  customer: c.id,
  status: "not_paid",
  total: 650,
  created: "2026-02-01",
  dunning: "exhausted",
  exhausted: "2026-03-10",
});
await inv({
  customer: d.id,
  status: "posted",
  currency: "INR",
  total: 8000,
  due: null,
  created: "2026-04-05",
});
await inv({
  customer: d.id,
  status: "pending",
  currency: "JPY",
  total: 500,
  created: "2026-02-10",
});
await inv({ customer: d.id, status: "posted", currency: "GBP", total: 70, created: "2026-06-01" });
await inv({ customer: x.id, status: "posted", currency: "EUR", total: 999, created: "2026-01-05" });
await inv({ customer: x.id, status: "posted", total: 999, created: "2026-03-02" });
await pay({ customer: d.id, amount: 50, currency: "AUD", created: "2026-02-11" });
await pay({ customer: x.id, amount: 50, currency: "CAD", created: "2026-01-11" });
await pay({ customer: d.id, amount: 20, currency: "SGD", status: "failed", created: "2026-05-01" });

// ── Rollups ───────────────────────────────────────────────────────────────────────────
for (const m of ["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01"])
  await ensureUsageMonth(t(m));
const [meter] = await tx((q) =>
  q
    .insert(meters)
    .values({
      organizationId: orgId,
      businessId: bizId,
      key: `hot-${stamp}`,
      name: "Hot",
      eventName: "hot",
      aggregation: "count",
    })
    .returning({ id: meters.id }),
);
const orphan = randomUUID();
async function rollup(customerId: string, at: string) {
  await tx((q) =>
    q.execute(sql`insert into usage_rollups
      (organization_id, business_id, customer_id, meter_id, bucket_start, generation, event_count, value_sum)
      values (${orgId}, ${bizId}, ${customerId}, ${meter!.id}, ${at}::timestamptz, 0, 1, 1)`),
  );
}
await rollup(a.id, "2026-01-05T00:00:00Z");
await rollup(b.id, "2026-01-01T00:00:00Z");
await rollup(b.id, "2026-03-20T00:00:00Z");
await rollup(c.id, "2026-02-10T00:00:00Z");
await rollup(d.id, "2026-02-23T12:00:00Z"); // exactly 30 days before 25 Mar 12:00
await rollup(x.id, "2026-01-01T00:00:00Z");
await rollup(orphan, "2026-01-02T00:00:00Z");

// ── The oracles: the replaced SQL, verbatim ───────────────────────────────────────────
async function oldDocs(q: Tx, lo: string, hi: string) {
  const s = sql`${lo}::timestamptz`;
  const e = sql`${hi}::timestamptz`;
  const issued = sql`i.created_at >= ${s} and i.created_at < ${e}`;
  const billed = sql`i.status in ('posted','payment_due','not_paid','paid') and ${issued}`;
  const paidOn = sql`coalesce((select sum(p.amount_minor) from payments p
    where p.invoice_id = i.id and p.status = 'succeeded'), 0)`;
  const remaining = sql`greatest(coalesce(i.amount_due_minor, i.total_minor) - ${paidOn}, 0)`;
  const stillOwed = sql`i.status in ('posted','payment_due','not_paid') and not i.written_off`;
  return (await q.execute(sql`
    select upper(i.currency) as currency,
      count(*) filter (where i.created_at < ${e})::text as held,
      coalesce(sum(i.total_minor - i.promotional_credits_applied_minor - i.grant_credits_pre_tax_minor) filter (where ${billed}), 0)::text as billed,
      coalesce(sum(i.total_minor) filter (where i.voided_at >= ${s} and i.voided_at < ${e}), 0)::text as voided,
      coalesce(sum(i.total_minor) filter (where i.written_off and ${issued}), 0)::text as written_off,
      coalesce(sum(i.total_minor) filter (where i.dunning_status = 'succeeded' and i.paid_at >= ${s} and i.paid_at < ${e}), 0)::text as recovered,
      coalesce(sum(i.total_minor) filter (where i.dunning_exhausted_at >= ${s} and i.dunning_exhausted_at < ${e}), 0)::text as exhausted,
      count(*) filter (where i.dunning_status = 'succeeded' and i.paid_at >= ${s} and i.paid_at < ${e})::text as recovered_n,
      count(*) filter (where i.dunning_exhausted_at >= ${s} and i.dunning_exhausted_at < ${e})::text as exhausted_n,
      coalesce(sum(i.total_minor) filter (where i.status = 'paid' and i.paid_at >= ${s} and i.paid_at < ${e}), 0)::text as paid_in_window,
      coalesce(sum(${remaining}) filter (where ${stillOwed}), 0)::text as outstanding,
      count(*) filter (where ${stillOwed} and ${remaining} > 0)::text as open_n
    from invoices i
    where i.business_id = ${bizId}
      and not exists (select 1 from customers rx where rx.id = i.customer_id and rx.exclude_from_reporting)
    group by 1`)) as unknown as Array<Record<string, string>>;
}
const oldStopped = async (q: Tx, now: Date) =>
  BigInt(
    (
      (await q.execute(sql`
    select count(*)::text as stopped from (
      select r.customer_id from usage_rollups r
      where r.business_id = ${bizId}
        and not exists (select 1 from customers rx where rx.id = r.customer_id and rx.exclude_from_reporting)
      group by 1
      having max(r.bucket_start) <= ${now.toISOString()}::timestamptz - make_interval(days => 30)
    ) s`)) as unknown as Array<{ stopped: string }>
    )[0]!.stopped,
  );
const oldInvoiceCurrencies = async (q: Tx, hi: string) =>
  (
    (await q.execute(sql`
    select distinct upper(i.currency) as currency from invoices i
    where i.business_id = ${bizId} and i.created_at < ${hi}::timestamptz
      and not exists (select 1 from customers rx where rx.id = i.customer_id and rx.exclude_from_reporting)`)) as unknown as Array<{
      currency: string;
    }>
  ).map((r) => r.currency);
const oldPaymentCurrencies = async (q: Tx, hi: string) =>
  (
    (await q.execute(sql`
    select currency::text as currency from payments
    where business_id = ${bizId}
      and not exists (select 1 from customers rx where rx.id = payments.customer_id and rx.exclude_from_reporting)
      and created_at < ${hi}::timestamptz
    group by currency`)) as unknown as Array<{ currency: string }>
  ).map((r) => r.currency.toUpperCase());
const sameSet = (p: string[], q: string[]) =>
  [...new Set(p)].sort().join(",") === [...new Set(q)].sort().join(",");

// ── Invoice measures, window by window ────────────────────────────────────────────────
const windows: Array<[string, string, string]> = [
  ["2026-01-01", "2026-01-02", "2026-01-01T12:00:00Z"],
  ["2026-02-01", "2026-03-01", "2026-02-15T00:00:00Z"],
  ["2026-02-25", "2026-02-26", "2026-02-25T18:00:00Z"],
  ["2026-03-01", "2026-04-01", "2026-03-25T12:00:00Z"],
  ["2026-03-01", "2026-04-01", "2026-07-01T00:00:00Z"],
  ["2026-01-01", "2027-01-01", "2026-06-15T00:00:00Z"],
  ["2025-01-01", "2026-01-01", "2026-06-15T00:00:00Z"],
];
const FLOW: Record<string, string> = {
  billing_gross: "billed",
  invoice_voided: "voided",
  invoice_written_off: "written_off",
  amount_recovered: "recovered",
  amount_exhausted: "exhausted",
  dunning_recovered_invoices: "recovered_n",
  dunning_exhausted_invoices: "exhausted_n",
  recovery_paid_late: "paid_in_window",
};
for (const [lo, hi, nowIso] of windows) {
  const from = t(lo);
  const to = t(hi);
  const now = t(nowIso);
  const label = `${lo}..${hi} now ${nowIso.slice(0, 10)}`;
  await tx(async (q) => {
    const old = await oldDocs(q, from.toISOString(), to.toISOString());
    const rows = await computeInvoiceMeasures({
      tx: q,
      businessId: bizId,
      from,
      toExclusive: to,
      now,
    });
    const live = now >= from && now < to;
    const held = old.filter((r) => BigInt(r.held!) > 0n).map((r) => r.currency!);
    const got = rows
      .filter((r) => r.measure === "billing_gross" && r.dim === "")
      .map((r) => r.currency);
    ok(`${label}: currencies with a row`, sameSet(held, got), `old ${held} new ${got}`);
    const diffs: string[] = [];
    for (const cur of held) {
      const o = old.find((r) => r.currency === cur)!;
      const val = (m: string) =>
        rows.find((r) => r.measure === m && r.dim === "" && r.currency === cur);
      for (const [m, col] of Object.entries(FLOW)) {
        if (val(m)?.value !== BigInt(o[col]!))
          diffs.push(`${cur} ${m} ${val(m)?.value} vs ${o[col]}`);
      }
      const rate = val("dunning_recovery_rate");
      if (rate?.denominator !== BigInt(o.recovered!) + BigInt(o.exhausted!))
        diffs.push(`${cur} rate denominator`);
      if (live) {
        if (val("receivables_outstanding")?.value !== BigInt(o.outstanding!))
          diffs.push(
            `${cur} outstanding ${val("receivables_outstanding")?.value} vs ${o.outstanding}`,
          );
        if (val("receivables_invoices")?.value !== BigInt(o.open_n!))
          diffs.push(`${cur} open ${val("receivables_invoices")?.value} vs ${o.open_n}`);
      } else if (val("receivables_outstanding")) diffs.push(`${cur} receivables outside now`);
    }
    ok(`${label}: flows and receivables equal`, diffs.length === 0, diffs.join("; "));
    const perGrain = await computeInvoiceMeasures({
      tx: q,
      businessId: bizId,
      from,
      toExclusive: to,
      now,
      perGrainOnly: true,
    });
    const pg = perGrain.filter((r) => r.measure === "billed_customers").map((r) => r.currency);
    ok(`${label}: per-grain currencies`, sameSet(held, pg), `old ${held} new ${pg}`);
  });
}

// A hand-checked anchor, so the oracle itself cannot drift: 25 Mar, USD.
await tx(async (q) => {
  const rows = await computeInvoiceMeasures({
    tx: q,
    businessId: bizId,
    from: t("2026-03-01"),
    toExclusive: t("2026-04-01"),
    now: t("2026-03-25T12:00:00Z"),
  });
  const v = (m: string, cur = "USD") =>
    rows.find((r) => r.measure === m && r.dim === "" && r.currency === cur)?.value;
  // partial 1000 − 400 (failed 300 ignored) + exhausted 650; overpaid is 0 and not open;
  // the write-off and the excluded customer's invoice are out.
  ok(
    "anchor: USD outstanding 1250 on 2 invoices",
    v("receivables_outstanding") === 1250n && v("receivables_invoices") === 2n,
  );
  ok(
    "anchor: USD voided 300, exhausted 650",
    v("invoice_voided") === 300n && v("amount_exhausted") === 650n,
  );
});

// ── Stopped usage customers ──────────────────────────────────────────────────────────
for (const nowIso of [
  "2026-01-01T00:00:00Z",
  "2026-02-20T00:00:00Z",
  "2026-03-25T12:00:00Z",
  "2026-03-25T12:00:01Z",
  "2026-03-25T11:59:59Z",
  "2026-06-01T00:00:00Z",
]) {
  const now = t(nowIso);
  await tx(async (q) => {
    const [o, n] = [await oldStopped(q, now), await stoppedCustomers(q, bizId, now)];
    ok(`stopped as of ${nowIso}: ${n}`, o === n, `old ${o} new ${n}`);
  });
}
// a 5 Jan, c 10 Feb, d at the cutoff, orphan; b used 20 Mar, x excluded.
ok(
  "anchor: 4 stopped on 25 Mar 12:00",
  (await tx((q) => stoppedCustomers(q, bizId, t("2026-03-25T12:00:00Z")))) === 4n,
);

// ── Currencies seen ──────────────────────────────────────────────────────────────────
for (const hi of [
  "2026-01-01",
  "2026-01-12",
  "2026-02-11",
  "2026-02-12",
  "2026-04-06",
  "2026-06-02",
  "2027-01-01",
]) {
  const iso = t(hi).toISOString();
  await tx(async (q) => {
    const [oi, ni] = [
      await oldInvoiceCurrencies(q, iso),
      await currenciesBefore(q, "invoices", bizId, iso),
    ];
    ok(
      `invoice currencies before ${hi}: ${ni.join(",") || "none"}`,
      sameSet(
        oi,
        ni.map((s) => s.toUpperCase()),
      ),
      `old ${oi}`,
    );
    const [op, np] = [
      await oldPaymentCurrencies(q, iso),
      await currenciesBefore(q, "payments", bizId, iso),
    ];
    ok(
      `payment currencies before ${hi}: ${np.join(",") || "none"}`,
      sameSet(
        op,
        np.map((s) => s.toUpperCase()),
      ),
      `old ${op}`,
    );
  });
}

// ── Plan shape: the new reads can reach their indexes ─────────────────────────────────
async function plan(q: Tx, query: ReturnType<typeof sql>) {
  await q.execute(sql`set local enable_seqscan = off`);
  const rows = (await q.execute(sql`explain ${query}`)) as unknown as Array<Record<string, string>>;
  return rows.map((r) => Object.values(r)[0]).join("\n");
}
await tx(async (q) => {
  const stoppedPlan = await plan(
    q,
    sql`select r.customer_id from usage_rollups r where r.business_id = ${bizId} and r.customer_id > ${orphan} order by r.customer_id limit 1`,
  );
  ok(
    "plan: rollup customer step uses the customer index",
    /_cust_idx|business_customer_idx/.test(stoppedPlan),
    stoppedPlan,
  );
  const curPlan = await plan(
    q,
    sql`select min(x.currency) from invoices x where x.business_id = ${bizId} and x.currency > 'AAA'`,
  );
  ok(
    "plan: invoice currency step uses the currency index",
    curPlan.includes("invoices_business_currency_idx"),
    curPlan,
  );
  const payPlan = await plan(
    q,
    sql`select min(x.currency) from payments x where x.business_id = ${bizId} and x.currency > 'AAA'`,
  );
  ok(
    "plan: payment currency step uses the currency index",
    payPlan.includes("payments_business_currency_idx"),
    payPlan,
  );
  const owedPlan = await plan(
    q,
    sql`select i.id from invoices i where i.business_id = ${bizId}
      and i.status in ('posted', 'payment_due', 'not_paid') and not i.written_off`,
  );
  ok(
    "plan: open invoices use the partial index",
    owedPlan.includes("invoices_business_owed_idx"),
    owedPlan,
  );
});
// paid_at is not plan-checked: on a fixture this small every business index costs the same.
const valid = (await tx((q) =>
  q.execute(sql`
    select c.relname::text as name from pg_index pi join pg_class c on c.oid = pi.indexrelid
    where pi.indisvalid and c.relname in ('invoices_business_paid_at_idx',
      'invoices_business_owed_idx', 'invoices_business_currency_idx',
      'payments_business_currency_idx', 'usage_rollups_business_customer_idx')`),
)) as unknown as Array<{ name: string }>;
ok(
  "all five 0593 indexes exist and are valid",
  valid.length === 5,
  valid.map((v) => v.name).join(","),
);
const [unindexed] = (await tx((q) =>
  q.execute(sql`
    select count(*)::int as n from pg_inherits i
    where i.inhparent = 'public.usage_rollups'::regclass
      and not exists (select 1 from pg_inherits x join pg_index pi on pi.indexrelid = x.inhrelid
        where x.inhparent = 'public.usage_rollups_business_customer_idx'::regclass
          and pi.indrelid = i.inhrelid)`),
)) as unknown as Array<{ n: number }>;
ok(
  "every rollup partition has the customer index",
  unindexed?.n === 0,
  `missing on ${unindexed?.n}`,
);

let failed = 0;
for (const [name, pass, detail] of checks) {
  console.log(`  ${pass ? "✓" : "✗"} ${name}${!pass && detail ? ` — ${detail}` : ""}`);
  if (!pass) failed++;
}
console.log("");
console.log(
  failed === 0
    ? `✅ METRIC-HOT-READS: PASS (${checks.length}/${checks.length})`
    : `❌ METRIC-HOT-READS: FAIL (${failed}/${checks.length} failed)`,
);
await closeDb();
process.exit(failed === 0 ? 0 : 1);
