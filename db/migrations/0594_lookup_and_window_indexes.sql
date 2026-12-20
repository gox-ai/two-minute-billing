-- Reads that missed an index (scale test 2026-12-08, 1M subscriptions, pg_stat_statements).
-- Production: build these first with `pnpm tsx scripts/build-0594-indexes.ts --write`
-- (CREATE INDEX CONCURRENTLY, writes keep running); this file then finds them and does nothing.
-- On a fresh or small database it builds them here.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Customer timeline: events of a business by resource id, any resource type (395 ms × 2 per page).
CREATE INDEX IF NOT EXISTS events_biz_resource_idx ON events (business_id, resource_id);
--> statement-breakpoint
-- Case-insensitive subscription id filter (550 ms, 303k blocks per lookup).
CREATE INDEX IF NOT EXISTS subscriptions_biz_public_id_lower_idx
  ON subscriptions (business_id, lower(public_id));
--> statement-breakpoint
-- Cards expiring in a window, any status (`payment_method_expiring`, 1.8 s).
CREATE INDEX IF NOT EXISTS payment_methods_expiry_idx
  ON payment_methods (exp_year, exp_month) INCLUDE (customer_id);
--> statement-breakpoint
-- Credit balances per account over a window or to a date (metrics daily, 7,558 × 90 ms).
CREATE INDEX IF NOT EXISTS ledger_business_account_created_idx
  ON ledger_entries (business_id, account, created_at);
--> statement-breakpoint
-- Customer list total, capped count by active status (9,955 × 36 ms, ~10k heap rows per page).
CREATE INDEX IF NOT EXISTS customers_biz_active_idx ON customers (business_id, active);
--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
