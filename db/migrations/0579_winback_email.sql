-- Win-back email (PR 2): one email per ended subscription, N days after the end, plus the
-- customer's own unsubscribe from offers.
--
-- Days after the end to email the offer; null = no email. Mail goes out only when the
-- business also switches on the `winback_offer` email type, so the default sends nothing
-- on its own.
ALTER TABLE winback_offers ADD COLUMN IF NOT EXISTS email_after_days integer DEFAULT 14;
--> statement-breakpoint
ALTER TABLE winback_offers DROP CONSTRAINT IF EXISTS winback_offers_email_after_days_ck;
--> statement-breakpoint
ALTER TABLE winback_offers ADD CONSTRAINT winback_offers_email_after_days_ck
  CHECK (email_after_days IS NULL OR email_after_days BETWEEN 1 AND 90);
--> statement-breakpoint
ALTER TABLE winback_grants ADD COLUMN IF NOT EXISTS emailed_at timestamptz;
--> statement-breakpoint
-- The email sweep's memory: one row per ended subscription it looked at. `sent` is final;
-- anything else is looked at again a day later, inside the send window.
CREATE TABLE IF NOT EXISTS winback_email_checks (
  subscription_id uuid PRIMARY KEY REFERENCES subscriptions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  outcome text NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT app_now(),
  CONSTRAINT winback_email_checks_outcome_ck CHECK (outcome IN ('sent', 'not_due', 'no_offer'))
);
--> statement-breakpoint
-- An address that asked for no more offers from this business. Billing mail (invoices,
-- receipts, payment notices) is NOT affected: that is `email_suppressions`.
CREATE TABLE IF NOT EXISTS email_unsubscribes (
  id uuid PRIMARY KEY DEFAULT uuid_v7(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  address text NOT NULL,
  category text NOT NULL DEFAULT 'offers',
  source_email_id uuid REFERENCES email_messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT app_now(),
  CONSTRAINT email_unsubscribes_category_ck CHECK (category IN ('offers'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS email_unsubscribes_business_address_uq
  ON email_unsubscribes (business_id, lower(address), category);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS email_unsubscribes_org_idx ON email_unsubscribes (organization_id);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON winback_email_checks TO tmbilling_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON email_unsubscribes TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE winback_email_checks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE email_unsubscribes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'winback_email_checks' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON winback_email_checks
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'email_unsubscribes' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON email_unsubscribes
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
