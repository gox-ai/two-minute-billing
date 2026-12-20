-- Business-scoped reads of the nightly metrics run that had no index to range on (scale test
-- 2026-12-06: 25 months, 1M subscriptions, one day's snapshot took 88 min).
--
-- usage_rollups: the PK leads with customer_id, so `business_id = $1 and bucket_start in [a, b)`
-- read the whole PK of every partition in range (~835 MB a call). customer_id and meter_id are
-- included for index-only distinct-customer counts and per-meter filters; neither is ever
-- updated, so fold upserts keep their HOT eligibility.
--
-- Same build as 0584: ON ONLY parent, small partitions here, the rest by
-- `pnpm tsx scripts/build-usage-rollups-business-index.ts --write` after db:migrate (CREATE INDEX
-- CONCURRENTLY + ATTACH). New partitions get the index when usage_create_partition makes them.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS usage_rollups_business_bucket_idx
  ON ONLY usage_rollups (business_id, bucket_start) INCLUDE (customer_id, meter_id);
--> statement-breakpoint
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'public.usage_rollups'::regclass
      AND pg_relation_size(c.oid) < 8 * 1024 * 1024
      AND NOT EXISTS (SELECT 1 FROM pg_inherits x JOIN pg_index pi ON pi.indexrelid = x.inhrelid
        WHERE x.inhparent = 'public.usage_rollups_business_bucket_idx'::regclass
          AND pi.indrelid = c.oid)
  LOOP
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON public.%I (business_id, bucket_start) INCLUDE (customer_id, meter_id)',
      p.relname || '_biz_idx', p.relname);
    EXECUTE format('ALTER INDEX public.usage_rollups_business_bucket_idx ATTACH PARTITION public.%I',
      p.relname || '_biz_idx');
  END LOOP;
END $$;
--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
--> statement-breakpoint
-- payments: no business_id-leading index (the provider-charge unique is partial), so paying
-- customers in a window, currencies seen and the attribution read were parallel seq scans of
-- the table. One entry per payment insert; customer_id and currency are never updated, so a
-- status change stays a HOT update.
CREATE INDEX IF NOT EXISTS payments_business_created_idx
  ON payments (business_id, created_at) INCLUDE (customer_id, currency);
