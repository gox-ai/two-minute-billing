-- Per-session checkout field overrides, laid over the business's checkout_field_config.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE checkout_sessions ADD COLUMN IF NOT EXISTS field_config jsonb;
