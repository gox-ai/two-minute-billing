import { sql } from "drizzle-orm";
import type { Tx } from "@/platform/db";

/**
 * The raw currencies a business has a reportable invoice or payment in, created before `hi`.
 *
 * A loose index scan on `(business_id, currency, created_at) INCLUDE (customer_id)` (0593):
 * one probe per currency, then the earliest reportable row of each. Same set as
 * `select distinct currency … where created_at < hi and <reportable>`, without reading every
 * row of the business's history.
 */
export async function currenciesBefore(
  tx: Tx,
  table: "invoices" | "payments",
  businessId: string,
  hi: string,
): Promise<string[]> {
  const t = sql.raw(table);
  const rows = (await tx.execute(sql`
    with recursive c(cur) as (
      select min(x.currency) from ${t} x where x.business_id = ${businessId}
      union all
      select (select min(x.currency) from ${t} x
              where x.business_id = ${businessId} and x.currency > c.cur)
      from c where c.cur is not null
    )
    select c.cur::text as currency from c
    where c.cur is not null and exists (
      select 1 from ${t} i
      where i.business_id = ${businessId} and i.currency = c.cur
        and i.created_at < ${hi}::timestamptz
        and not exists (select 1 from customers rx where rx.id = i.customer_id and rx.exclude_from_reporting))`)) as unknown as Array<{
    currency: string;
  }>;
  return rows.map((r) => r.currency);
}
