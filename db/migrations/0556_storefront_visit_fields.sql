-- Checkout field telemetry: per field name, how often the buyer entered it and saw it marked
-- wrong, and the last field entered. Field names only, never what was typed.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE storefront_visits ADD COLUMN IF NOT EXISTS field_focus jsonb NOT NULL DEFAULT '{}'::jsonb;
--> statement-breakpoint
ALTER TABLE storefront_visits ADD COLUMN IF NOT EXISTS field_errors jsonb NOT NULL DEFAULT '{}'::jsonb;
--> statement-breakpoint
ALTER TABLE storefront_visits ADD COLUMN IF NOT EXISTS last_field text;
