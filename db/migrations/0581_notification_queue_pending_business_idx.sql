-- The fan-out picks each business's oldest due rows up to its fair share. It finds the
-- businesses by skipping through this index and reads each one's rows as an index range,
-- instead of ranking every pending row on every drain (1.4–8.4 s a call during a
-- 1M-subscription month start, scale test 2026-12-03).
CREATE INDEX IF NOT EXISTS notification_queue_pending_business_idx
    ON notification_queue (business_id, next_attempt_at, id)
 WHERE status = 'pending';
