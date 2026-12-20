import { sql } from "drizzle-orm";
import type { Tx } from "@/platform/db";
import { invoiceBilledRevenue } from "@db/schema";
import { computeRevenueTotals } from "./revenue-totals";

/**
 * Fills `invoice_billed_revenue` (0592): the net billed revenue of each invoice, computed once.
 * The window measures then sum it in SQL instead of re-deriving every invoice's lines.
 */

const BILLED = sql`('posted', 'payment_due', 'not_paid', 'paid')`;
const CHUNK = 2000;

/** Billed, reportable invoices of a business issued in `[lo, hi)`. Alias `i`. */
export const billedInvoicesIn = (businessId: string, lo: string | null, hi: string) => sql`
  i.business_id = ${businessId} and i.status in ${BILLED}
  and ${lo == null ? sql`true` : sql`i.created_at >= ${lo}::timestamptz`}
  and i.created_at < ${hi}::timestamptz
  and not exists (select 1 from customers rx where rx.id = i.customer_id and rx.exclude_from_reporting)`;

/**
 * Store the value of every invoice in `billedInvoicesIn(…)` that has none. Ascending ids, so
 * two runs filling the same invoices take their row locks in the same order.
 */
export async function fillBilledRevenue(
  tx: Tx,
  businessId: string,
  lo: string | null,
  hi: string,
): Promise<number> {
  const missing = (await tx.execute(sql`
    select i.id, i.organization_id
    from invoices i
    where ${billedInvoicesIn(businessId, lo, hi)}
      and not exists (select 1 from invoice_billed_revenue r where r.invoice_id = i.id)
    order by i.id`)) as unknown as Array<{ id: string; organization_id: string }>;
  if (missing.length === 0) return 0;
  const [ro] = (await tx.execute(
    sql`select current_setting('transaction_read_only') as v`,
  )) as unknown as Array<{ v: string }>;
  if (ro?.v === "on") throw new Error("invoice_billed_revenue needs a writable transaction");
  for (let i = 0; i < missing.length; i += CHUNK) {
    const part = missing.slice(i, i + CHUNK);
    const values = await computeRevenueTotals(
      tx,
      part.map((m) => m.id),
    );
    await tx
      .insert(invoiceBilledRevenue)
      .values(
        part.map((m) => ({
          invoiceId: m.id,
          organizationId: m.organization_id,
          businessId,
          revenueMinor: values.get(m.id) ?? 0n,
        })),
      )
      .onConflictDoNothing();
  }
  return missing.length;
}

/**
 * Run a read that sums the store over `[lo, hi)` and reports how many invoices it lacked;
 * fill those and read again. A second miss means invoices landed meanwhile: fill again.
 */
export async function withStoredRevenue<T extends { missing: number | string }>(
  tx: Tx,
  businessId: string,
  lo: string | null,
  hi: string,
  read: () => Promise<T[]>,
): Promise<T[]> {
  for (let attempt = 0; ; attempt++) {
    const rows = await read();
    if (!rows.some((r) => Number(r.missing) > 0)) return rows;
    if (attempt === 3) throw new Error("invoice_billed_revenue is still missing invoices");
    await fillBilledRevenue(tx, businessId, lo, hi);
  }
}
