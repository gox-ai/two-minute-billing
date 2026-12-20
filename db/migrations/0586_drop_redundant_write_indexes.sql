-- Indexes every write paid for and no read needs (measured on a 1M-subscription load book:
-- 0 scans in renewals, ingest, reads, dashboards and analytics). Each one a wider index covers:
--   invoice_line_items (invoice_id)  ← (invoice_id, seq)             ~2.5 rows per renewal
--   transactions (business_id)       ← (business_id, occurred_at)
--   customers (business_id)          ← (business_id, public_id) and three more
--   payment_methods (customer_id)    ← (customer_id, provider_key, …) unique
--   provider_customers (customer_id) ← (customer_id, provider_key, …) unique
-- events (type) alone: every query on type also filters by business or resource, which have
-- their own indexes. The two transactions columns are NULL on nearly every row; only rows that
-- carry one need an entry.
DROP INDEX IF EXISTS invoice_line_items_invoice_idx;
DROP INDEX IF EXISTS transactions_business_idx;
DROP INDEX IF EXISTS customers_business_idx;
DROP INDEX IF EXISTS payment_methods_customer_idx;
DROP INDEX IF EXISTS provider_customers_customer_idx;
DROP INDEX IF EXISTS events_type_idx;
DROP INDEX IF EXISTS transactions_payment_intent_idx;
CREATE INDEX transactions_payment_intent_idx ON transactions (payment_intent_id)
  WHERE payment_intent_id IS NOT NULL;
DROP INDEX IF EXISTS transactions_payment_attempt_idx;
CREATE INDEX transactions_payment_attempt_idx ON transactions (payment_attempt_id)
  WHERE payment_attempt_id IS NOT NULL;
