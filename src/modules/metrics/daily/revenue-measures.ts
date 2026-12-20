import { sql } from "drizzle-orm";
import type { Tx } from "@/platform/db";
import { billedInvoicesIn, withStoredRevenue } from "./billed-revenue";
import { closePeriod, newSlot, periodState, stateBefore, type PrefixSlot } from "./lifetime-carry";
import type { DimensionId } from "./measures";
import type { MetricDailyRow } from "./write";

/**
 * Revenue of every type, per customer: subscriptions, usage, one-time sales and credit
 * packs. The revenue of an invoice is the `revenue_billed` rule (billed status, dated by the
 * issue date, before tax, net of discounts and credits); a credit pack counts when it is sold.
 * Credit notes are dated by the note, not the invoice, so they stay out of these per-invoice
 * totals.
 *
 * Every figure here is per currency: a customer billed in two currencies counts in each.
 */
/** A ratio of two stocks at the period's end. */
export const REVENUE_RATIOS = ["customer_revenue_lifetime"] as const;
/** Window figures over distinct customers: computed at every grain, never summed. */
export const REVENUE_PER_GRAIN = [
  "revenue_retention_all",
  "revenue_top10_share",
  "paying_customers_all",
] as const;
export const REVENUE_MEASURES = [...REVENUE_RATIOS, ...REVENUE_PER_GRAIN] as const;

export const REVENUE_MEASURE_DIMS: Record<string, readonly DimensionId[]> = Object.fromEntries(
  REVENUE_MEASURES.map((id) => [id, [] as readonly DimensionId[]]),
);

const TOP = 10;
const reportable = (col: string) =>
  sql.raw(
    `not exists (select 1 from customers rx where rx.id = ${col} and rx.exclude_from_reporting)`,
  );

/** Per currency, everything billed before an instant: the revenue and who paid it. */
export type RevenueLifetime = Map<string, { lifetime: bigint; customers: Set<string> }>;

export async function computeRevenueMeasures(input: {
  tx: Tx;
  businessId: string;
  from: Date;
  toExclusive: Date;
  carry?: PrefixSlot<RevenueLifetime>;
}): Promise<MetricDailyRow[]> {
  const { tx, businessId, from, toExclusive } = input;
  const startsAt = from.toISOString();
  const prevFrom = new Date(
    from.getTime() - (toExclusive.getTime() - from.getTime()),
  ).toISOString();
  const endsAt = toExclusive.toISOString();

  // Per currency and customer: the stored revenue of billed invoices issued in `[lo, hi)`,
  // split at `split` (before = `prev`, from it = `now`).
  const customerSums = (lo: string | null, split: string, hi: string) =>
    withStoredRevenue(
      tx,
      businessId,
      lo,
      hi,
      async () =>
        (await tx.execute(sql`
        select upper(i.currency) as currency, i.customer_id::text as customer,
          coalesce(sum(r.revenue_minor) filter (where i.created_at < ${split}::timestamptz), 0)::text as prev,
          coalesce(sum(r.revenue_minor) filter (where i.created_at >= ${split}::timestamptz), 0)::text as now,
          count(*) filter (where i.created_at >= ${split}::timestamptz)::int as now_docs,
          count(*) filter (where r.invoice_id is null)::int as missing
        from invoices i left join invoice_billed_revenue r on r.invoice_id = i.id
        where ${billedInvoicesIn(businessId, lo, hi)}
        group by 1, 2`)) as unknown as Array<{
          currency: string;
          customer: string;
          prev: string;
          now: string;
          now_docs: number;
          missing: number;
        }>,
    );
  const add = (state: RevenueLifetime, currency: string, customer: string, v: bigint) => {
    let a = state.get(currency);
    if (!a) state.set(currency, (a = { lifetime: 0n, customers: new Set() }));
    a.lifetime += v;
    a.customers.add(customer);
  };

  // Everything before the window comes from the running total; only the window and the
  // window before it are read per day.
  const slot = input.carry ?? newSlot<RevenueLifetime>();
  const prefix = await stateBefore(
    slot,
    from,
    () => new Map(),
    async (state, lo, hi) => {
      const end = hi.toISOString();
      for (const r of await customerSums(lo?.toISOString() ?? null, end, end)) {
        add(state, r.currency, r.customer, BigInt(r.prev));
      }
    },
  );
  const ever = periodState(slot, prefix);
  const window = await customerSums(prevFrom, startsAt, endsAt);
  const paid = (await tx.execute(sql`
    select upper(p.currency) as currency, count(distinct p.customer_id)::text as customers
    from payments p
    where p.business_id = ${businessId} and p.status = 'succeeded' and p.amount_minor > 0
      and p.created_at >= ${startsAt}::timestamptz and p.created_at < ${endsAt}::timestamptz
      and p.customer_id is not null and ${reportable("p.customer_id")}
    group by 1`)) as unknown as Array<{ currency: string; customers: string }>;
  for (const r of window) if (r.now_docs > 0) add(ever, r.currency, r.customer, BigInt(r.now));
  closePeriod(slot, toExclusive);
  if (ever.size === 0 && paid.length === 0) return [];

  interface Acc {
    lifetime: bigint;
    everCustomers: Set<string>;
    /** customer → [previous window, current window] */
    byCustomer: Map<string, [bigint, bigint]>;
  }
  const accs = new Map<string, Acc>();
  const accOf = (currency: string): Acc => {
    let a = accs.get(currency);
    if (!a) {
      a = { lifetime: 0n, everCustomers: new Set(), byCustomer: new Map() };
      accs.set(currency, a);
    }
    return a;
  };
  for (const [currency, e] of ever) {
    const a = accOf(currency);
    a.lifetime = e.lifetime;
    a.everCustomers = e.customers;
  }
  for (const r of window) {
    accOf(r.currency).byCustomer.set(r.customer, [BigInt(r.prev), BigInt(r.now)]);
  }
  for (const p of paid) accOf(p.currency);

  const rows: MetricDailyRow[] = [];
  const push = (measure: string, currency: string, value: bigint, denominator?: bigint) =>
    rows.push({
      measure,
      dim: "",
      dimValue: "",
      currency,
      value,
      ...(denominator != null ? { denominator } : {}),
    });
  for (const [currency, a] of accs) {
    push("customer_revenue_lifetime", currency, a.lifetime, BigInt(a.everCustomers.size));

    let retained = 0n;
    let opening = 0n;
    const current: bigint[] = [];
    for (const [prev, now] of a.byCustomer.values()) {
      if (now !== 0n) current.push(now);
      if (prev <= 0n) continue;
      opening += prev;
      retained += now;
    }
    push("revenue_retention_all", currency, retained, opening);

    const total = current.reduce((s, v) => s + v, 0n);
    const top = [...current]
      .sort((x, y) => (y > x ? 1 : y < x ? -1 : 0))
      .slice(0, TOP)
      .reduce((s, v) => s + v, 0n);
    push("revenue_top10_share", currency, top, total);

    push(
      "paying_customers_all",
      currency,
      BigInt(paid.find((p) => p.currency === currency)?.customers ?? 0),
    );
  }
  return rows;
}
