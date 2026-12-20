-- A member hid "Get started" for a business. One row per member and business pair, keyed on
-- the LIVE business so test and live mode agree. Insert to hide, delete to show again.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS business_setup_hidden (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT app_now(),
  PRIMARY KEY (business_id, user_id)
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON business_setup_hidden TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE business_setup_hidden ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'business_setup_hidden' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON business_setup_hidden
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
