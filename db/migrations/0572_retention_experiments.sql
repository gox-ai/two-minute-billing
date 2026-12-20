-- Retention rule experiments and the competitor question: each cancel flow event records the
-- variant it saw (a, b, control) and the product a customer named when they left for one.
-- offers_viewed: the flow resolved the offers a customer saw (the experiment's base).
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE retention_events
  ADD COLUMN IF NOT EXISTS variant text,
  ADD COLUMN IF NOT EXISTS competitor text;
--> statement-breakpoint
ALTER TABLE retention_events DROP CONSTRAINT IF EXISTS retention_events_kind_check;
--> statement-breakpoint
ALTER TABLE retention_events ADD CONSTRAINT retention_events_kind_check
  CHECK (kind IN ('flow_started', 'offers_viewed', 'offer_accepted', 'cancelled'));
--> statement-breakpoint
ALTER TABLE retention_rules ADD COLUMN IF NOT EXISTS experiment jsonb;
