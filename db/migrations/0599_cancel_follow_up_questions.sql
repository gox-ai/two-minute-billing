-- Follow-up questions a cancellation reason asks, and the answers kept on the cancel event.
ALTER TABLE reason_codes ADD COLUMN IF NOT EXISTS questions jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE retention_events ADD COLUMN IF NOT EXISTS answers jsonb;
