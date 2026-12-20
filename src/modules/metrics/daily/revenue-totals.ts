import { inArray } from "drizzle-orm";
import type { Tx } from "@/platform/db";
import { invoiceBilledRevenue } from "@db/schema";
import { billedRevenueByInvoice } from "@/modules/payments/attribution";

/**
 * NET billed revenue per invoice (the `revenue_billed` rule: discounts and credits off, credit
 * notes not, since a note is dated by its own issue date).
 *
 * A billed invoice's lines do not change, so its total is fixed: read from
 * `invoice_billed_revenue` when stored (`billed-revenue.ts` fills it), else computed and
 * memoised per process. Never writes, so a read-only transaction may call it. Only ids that a
 * billed-status query returned may be passed in.
 */
const MAX_CACHED = 300_000;
const ID_CHUNK = 5000;
const totals = new Map<string, bigint>();

/** The rule itself, with no store and no memo. */
export async function computeRevenueTotals(
  tx: Tx,
  invoiceIds: readonly string[],
): Promise<Map<string, bigint>> {
  const folded = await billedRevenueByInvoice(tx, invoiceIds);
  const out = new Map<string, bigint>();
  for (const id of invoiceIds) {
    out.set(
      id,
      (folded.get(id)?.lines ?? []).reduce((s, l) => s + l.amountMinor, 0n),
    );
  }
  return out;
}

export async function revenueTotalsByInvoice(
  tx: Tx,
  invoiceIds: readonly string[],
): Promise<Map<string, bigint>> {
  const out = new Map<string, bigint>();
  let missing: string[] = [];
  for (const id of invoiceIds) {
    const v = totals.get(id);
    if (v === undefined) missing.push(id);
    else out.set(id, v);
  }
  if (missing.length === 0) return out;
  for (let i = 0; i < missing.length; i += ID_CHUNK) {
    const stored = await tx
      .select({ id: invoiceBilledRevenue.invoiceId, v: invoiceBilledRevenue.revenueMinor })
      .from(invoiceBilledRevenue)
      .where(inArray(invoiceBilledRevenue.invoiceId, missing.slice(i, i + ID_CHUNK)));
    for (const r of stored) out.set(r.id, r.v);
  }
  missing = missing.filter((id) => !out.has(id));
  if (missing.length === 0) return out;
  const computed = await computeRevenueTotals(tx, missing);
  for (const [id, v] of computed) {
    out.set(id, v);
    if (totals.size < MAX_CACHED) totals.set(id, v);
  }
  return out;
}
