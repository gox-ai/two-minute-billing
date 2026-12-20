-- How a business bills, as the operator told us at setup. It selects the first-run steps
-- (GET /v1/businesses/:biz/setup) and never limits what the business can create.
-- NULL = not answered: the steps that block any charge, as before. One answer per business:
-- the app writes the live row and its test twin together.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS billing_models text[];
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS onboarding_tracks text[];
--> statement-breakpoint
ALTER TABLE businesses DROP CONSTRAINT IF EXISTS businesses_billing_models_check;
--> statement-breakpoint
ALTER TABLE businesses ADD CONSTRAINT businesses_billing_models_check
  CHECK (billing_models <@ ARRAY['subscriptions', 'one_time', 'usage', 'credits']::text[]);
--> statement-breakpoint
ALTER TABLE businesses DROP CONSTRAINT IF EXISTS businesses_onboarding_tracks_check;
--> statement-breakpoint
ALTER TABLE businesses ADD CONSTRAINT businesses_onboarding_tracks_check
  CHECK (onboarding_tracks <@ ARRAY['import', 'api']::text[]);
