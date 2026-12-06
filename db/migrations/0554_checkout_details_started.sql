-- When the buyer first typed in the checkout details form. Set once; null for older sessions.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE checkout_sessions ADD COLUMN IF NOT EXISTS details_started_at timestamptz;
