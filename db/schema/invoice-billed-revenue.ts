import { pgTable, uuid, bigint, timestamp, index } from "drizzle-orm/pg-core";
import { organizations, businesses } from "./tenancy";
import { invoices } from "./invoices";

/**
 * Net billed revenue per invoice (0592), filled on demand by the metrics compute
 * (`daily/billed-revenue.ts`). Only the value: status, currency, customer and issue date are
 * read from the invoice at query time.
 */
export const invoiceBilledRevenue = pgTable(
  "invoice_billed_revenue",
  {
    invoiceId: uuid("invoice_id")
      .primaryKey()
      .references(() => invoices.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    revenueMinor: bigint("revenue_minor", { mode: "bigint" }).notNull(),
    computedAt: timestamp("computed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("invoice_billed_revenue_business_idx").on(t.businessId)],
);
