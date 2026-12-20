-- Retention rules: the portal cancel flow's offers by reason and by who is cancelling.
-- The first enabled rule (by position) whose conditions all match wins; no match = the
-- business's default offers. Also: a category on reason codes, and retention_events gains
-- the rule, the customer's comment, MRR and the discount's monthly cost for the saves report.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS retention_rules (
  id uuid PRIMARY KEY DEFAULT uuid_v7(),
  public_id text NOT NULL,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  offers jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT app_now(),
  updated_at timestamptz NOT NULL DEFAULT app_now(),
  resource_version bigint NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS retention_rules_public_id_uq ON retention_rules (public_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS retention_rules_business_idx ON retention_rules (business_id, position);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON retention_rules TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE retention_rules ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'retention_rules' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON retention_rules
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS bump_row_version ON retention_rules;
--> statement-breakpoint
CREATE TRIGGER bump_row_version BEFORE UPDATE ON retention_rules
  FOR EACH ROW EXECUTE FUNCTION bump_row_version();
--> statement-breakpoint
ALTER TABLE reason_codes ADD COLUMN IF NOT EXISTS category text;
--> statement-breakpoint
ALTER TABLE retention_events
  ADD COLUMN IF NOT EXISTS rule_id uuid,
  ADD COLUMN IF NOT EXISTS comment text,
  ADD COLUMN IF NOT EXISTS mrr_minor bigint,
  ADD COLUMN IF NOT EXISTS discount_mrr_minor bigint,
  ADD COLUMN IF NOT EXISTS currency text;
--> statement-breakpoint
ALTER TABLE retention_events DROP CONSTRAINT IF EXISTS retention_events_kind_check;
--> statement-breakpoint
ALTER TABLE retention_events ADD CONSTRAINT retention_events_kind_check
  CHECK (kind IN ('flow_started', 'offer_accepted', 'cancelled'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS retention_events_sub_kind_idx ON retention_events (subscription_id, kind, created_at);
