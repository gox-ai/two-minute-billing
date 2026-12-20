-- The raw tail of a usage read: a customer's events of one event name received at or after the
-- fold watermark, in receive order. Folded reads (rollups, unique days) read their tail as an id
-- range on this index; on the timestamp index they read every event of the window.
--
-- Migrations run in one transaction, and a CREATE INDEX on the partitioned parent would hold a
-- SHARE lock on every partition until COMMIT: ingest would wait. So the parent index is made ON
-- ONLY (no partition is touched) and each partition gets its own index, attached to it:
--   · here, partitions under 8 MB (a fresh install, future months): the build is short;
--   · the rest by `pnpm tsx scripts/build-usage-tail-index.ts` after db:migrate, out of any
--     transaction (CREATE INDEX CONCURRENTLY + ATTACH PARTITION). Reads are exact meanwhile, only
--     slower on those partitions. The parent index is valid once every partition is attached.
-- Partitions made later (usage_create_partition) get the index when they are created.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS usage_events_customer_event_id_idx
  ON ONLY usage_events (business_id, customer_id, event_name, id);
--> statement-breakpoint
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'public.usage_events'::regclass
      AND pg_relation_size(c.oid) < 8 * 1024 * 1024
      AND NOT EXISTS (SELECT 1 FROM pg_inherits x JOIN pg_class ix ON ix.oid = x.inhrelid
        JOIN pg_index pi ON pi.indexrelid = ix.oid
        WHERE x.inhparent = 'public.usage_events_customer_event_id_idx'::regclass
          AND pi.indrelid = c.oid)
  LOOP
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (business_id, customer_id, event_name, id)',
      p.relname || '_tail_idx', p.relname);
    EXECUTE format('ALTER INDEX public.usage_events_customer_event_id_idx ATTACH PARTITION public.%I',
      p.relname || '_tail_idx');
  END LOOP;
END $$;
--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
