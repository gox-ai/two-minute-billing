-- Metrics reads that scanned a business's whole history per window (scale test 2026-12-06,
-- pg_stat_statements): the invoice measures (13,821 × 278 ms), stopped usage customers
-- (948 × 2.1 s) and the currencies-seen lookups (invoices 3,290 × 140 ms, payments 7,558 × 64 ms).
--
-- invoices: paid_at in a window, and the open invoices for receivables. The paid_at index is
-- partial (most rows are null until paid); the open index holds only still-owed invoices.
-- currency indexes: a loose scan (one probe per currency) instead of a distinct over every row.
-- Write cost: one entry per insert. status and paid_at change with a payment, which is already
-- a non-HOT update (invoices_status_idx); written_off changes rarely.
CREATE INDEX IF NOT EXISTS invoices_business_paid_at_idx
  ON invoices (business_id, paid_at) WHERE paid_at IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS invoices_business_owed_idx
  ON invoices (business_id)
  WHERE status IN ('posted', 'payment_due', 'not_paid') AND NOT written_off;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS invoices_business_currency_idx
  ON invoices (business_id, currency, created_at) INCLUDE (customer_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS payments_business_currency_idx
  ON payments (business_id, currency, created_at) INCLUDE (customer_id);
--> statement-breakpoint
-- usage_rollups: each customer's rollups in order, so stopped customers step customer to
-- customer instead of grouping every rollup. Same build as 0588: ON ONLY parent, small
-- partitions here, the rest by `pnpm tsx scripts/build-usage-rollups-business-index.ts --write`
-- after db:migrate. New partitions get it from usage_create_partition.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS usage_rollups_business_customer_idx
  ON ONLY usage_rollups (business_id, customer_id, bucket_start);
--> statement-breakpoint
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'public.usage_rollups'::regclass
      AND pg_relation_size(c.oid) < 8 * 1024 * 1024
      AND NOT EXISTS (SELECT 1 FROM pg_inherits x JOIN pg_index pi ON pi.indexrelid = x.inhrelid
        WHERE x.inhparent = 'public.usage_rollups_business_customer_idx'::regclass
          AND pi.indrelid = c.oid)
  LOOP
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON public.%I (business_id, customer_id, bucket_start)',
      p.relname || '_cust_idx', p.relname);
    EXECUTE format('ALTER INDEX public.usage_rollups_business_customer_idx ATTACH PARTITION public.%I',
      p.relname || '_cust_idx');
  END LOOP;
END $$;
--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
