-- Win-back offers: a coupon for a customer who cancelled (plan still running) or whose
-- subscription ended. The first enabled offer (by position) whose conditions match is shown.
-- winback_grants records each offer shown to a customer: when it expires and when it was claimed.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS winback_offers (
  id uuid PRIMARY KEY DEFAULT uuid_v7(),
  public_id text NOT NULL,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  coupon text NOT NULL,
  valid_days integer NOT NULL DEFAULT 14 CHECK (valid_days BETWEEN 3 AND 90),
  wait_months integer NOT NULL DEFAULT 12 CHECK (wait_months BETWEEN 1 AND 36),
  show_in_portal boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT app_now(),
  updated_at timestamptz NOT NULL DEFAULT app_now(),
  resource_version bigint NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS winback_offers_public_id_uq ON winback_offers (public_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS winback_offers_business_idx ON winback_offers (business_id, position);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS winback_grants (
  id uuid PRIMARY KEY DEFAULT uuid_v7(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  offer_id uuid REFERENCES winback_offers(id) ON DELETE SET NULL,
  coupon text NOT NULL,
  state text NOT NULL CHECK (state IN ('in_term', 'ended')),
  mrr_minor bigint,
  currency text NOT NULL,
  expires_at timestamptz NOT NULL,
  checkout_session text,
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT app_now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS winback_grants_customer_idx ON winback_grants (customer_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS winback_grants_business_idx ON winback_grants (business_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS winback_grants_checkout_idx ON winback_grants (checkout_session) WHERE checkout_session IS NOT NULL;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON winback_offers TO tmbilling_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON winback_grants TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE winback_offers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE winback_grants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'winback_offers' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON winback_offers
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'winback_grants' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON winback_grants
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS bump_row_version ON winback_offers;
--> statement-breakpoint
CREATE TRIGGER bump_row_version BEFORE UPDATE ON winback_offers
  FOR EACH ROW EXECUTE FUNCTION bump_row_version();
