-- Net billed revenue per invoice (the `revenue_billed` rule, credit notes excluded: a note is
-- dated by its own issue date). A billed invoice's lines, discounts, taxes and credit draws are
-- fixed at finalize, so its value is computed once and kept. Only the value is stored: status,
-- currency, customer, issue date and the reporting exclusion are read from the invoice and the
-- customer at query time, so a void or an exclusion still applies at once. Derived data: rows
-- are filled on demand by the metrics compute (`daily/billed-revenue.ts`).
CREATE TABLE IF NOT EXISTS invoice_billed_revenue (
  invoice_id uuid PRIMARY KEY REFERENCES invoices(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  revenue_minor bigint NOT NULL,
  computed_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- A test-business reset deletes by business.
CREATE INDEX IF NOT EXISTS invoice_billed_revenue_business_idx
  ON invoice_billed_revenue (business_id);
--> statement-breakpoint
REVOKE ALL ON invoice_billed_revenue FROM tmbilling_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON invoice_billed_revenue TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE invoice_billed_revenue ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'invoice_billed_revenue' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON invoice_billed_revenue
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
