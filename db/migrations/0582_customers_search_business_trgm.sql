-- Customer search, scoped to its business. The old index covered the six columns on their own,
-- so a common term ("billing") matched every organization's customers in the index and the
-- heap scan threw the other businesses away: 2.7 s a search under load (scale test
-- 2026-12-03). One expression with business_id leading lets a single index scan apply both.
-- The expression must match `customerSearchText()` in modules/customers/service.ts exactly.
CREATE EXTENSION IF NOT EXISTS btree_gin;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS customers_search_biz_trgm_idx
  ON customers USING gin (
    business_id,
    (coalesce(public_id, '') || E'\x1f' || coalesce(email, '') || E'\x1f' || coalesce(first_name, '')
      || E'\x1f' || coalesce(last_name, '') || E'\x1f' || coalesce(company, '') || E'\x1f'
      || coalesce(phone, '')) gin_trgm_ops
  );
--> statement-breakpoint
DROP INDEX IF EXISTS customers_search_trgm_idx;
