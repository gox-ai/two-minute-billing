-- The parked-dunning deadline pass (`sweepExpiredParkedDunning`) runs every tick and scans
-- exactly this shape, oldest park first, up to the scan limit. Without an index it read every
-- payment_due invoice and ran its per-row policy and payment subqueries on each: 1.8–10 s a
-- tick at a 1M-subscription month start (scale test 2026-12-03). Partial, because only parked
-- invoices with no retry scheduled qualify.
CREATE INDEX IF NOT EXISTS invoices_parked_dunning_idx
    ON invoices (dunning_parked_at)
 WHERE status = 'payment_due' AND dunning_status = 'parked' AND next_attempt_at IS NULL;
