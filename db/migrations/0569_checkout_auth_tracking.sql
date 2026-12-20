-- When a checkout's charge first needed the buyer to authenticate (3-D Secure, a provider
-- sheet), how often, and the last kind; and whether a storefront visit ran inside a frame.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE checkout_sessions ADD COLUMN IF NOT EXISTS auth_requested_at timestamptz;
--> statement-breakpoint
ALTER TABLE checkout_sessions ADD COLUMN IF NOT EXISTS auth_request_count integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE checkout_sessions ADD COLUMN IF NOT EXISTS auth_mode text;
--> statement-breakpoint
ALTER TABLE storefront_visits ADD COLUMN IF NOT EXISTS framed boolean;
