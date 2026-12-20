-- Distinct values of `unique` meters (not recurring) per customer, UTC day, group values, currency
-- and value, folded from events like usage_rollups: a usage read counts the whole days inside its
-- window from here and reads only the edges and the unfolded tail raw. Derived data: rebuilt from
-- events by the backfill. `key` = 'v' || value, or 'h' || sha-256 past 200 characters; the
-- same for `group_key` over the group values' array text (an index row has a size limit).
-- No foreign keys, as on usage_rollups: rows go with a meter restart, the retention job and a
-- test-business reset (every table with business_id).
CREATE TABLE IF NOT EXISTS usage_unique_days (
  organization_id uuid NOT NULL,
  business_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  meter_id uuid NOT NULL,
  day_start timestamptz NOT NULL,
  group_values text[] NOT NULL DEFAULT '{}'::text[],
  group_key text NOT NULL,
  -- The events' currency; '' = the event named none.
  currency text NOT NULL DEFAULT '',
  key text NOT NULL,
  event_count bigint NOT NULL DEFAULT 0,
  amount_sum numeric NOT NULL DEFAULT 0,
  cost_sum numeric NOT NULL DEFAULT 0,
  CONSTRAINT usage_unique_days_pkey
    PRIMARY KEY (customer_id, meter_id, day_start, group_key, currency, key)
);
--> statement-breakpoint
-- A test-business reset deletes by business.
CREATE INDEX IF NOT EXISTS usage_unique_days_business_day_idx
  ON usage_unique_days (business_id, day_start);
--> statement-breakpoint
-- The retention job deletes a whole month across businesses. An index, not monthly partitions:
-- that delete runs once a month in the background, and partitions would need the partition
-- functions, the month-ahead job and the archive to learn a third table.
CREATE INDEX IF NOT EXISTS usage_unique_days_day_idx ON usage_unique_days (day_start);
--> statement-breakpoint
REVOKE ALL ON usage_unique_days FROM tmbilling_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON usage_unique_days TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE usage_unique_days ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'usage_unique_days' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON usage_unique_days
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
--> statement-breakpoint
-- Existing unique meters fold from the current watermark and backfill what came before; their
-- reads stay raw until the backfill ends. The state rows are locked so no fold step interleaves.
DO $$
BEGIN
  PERFORM 1 FROM usage_rollup_state FOR UPDATE;
  UPDATE meters m
    SET folded_from = s.watermark, backfilled_at = NULL
    FROM usage_rollup_state s
    WHERE s.business_id = m.business_id AND m.aggregation = 'unique' AND NOT m.recurring;
END $$;
