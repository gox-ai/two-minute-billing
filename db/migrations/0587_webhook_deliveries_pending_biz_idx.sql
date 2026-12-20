-- The outbox pass walks businesses with pending deliveries and reads at most a fair share of
-- each one's due rows, in order: one index range per business instead of ranking the whole
-- backlog. Only pending rows are indexed.
CREATE INDEX IF NOT EXISTS webhook_deliveries_pending_biz_idx
  ON webhook_deliveries (business_id, next_attempt_at, id)
  WHERE status = 'pending';
