-- Retention report: who took an offer (customer or staff), which offers each flow showed, a
-- trigram index for comment search, and cached comment themes (an AI run, on request only).
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE retention_events
  ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT 'customer',
  ADD COLUMN IF NOT EXISTS offers text[];
--> statement-breakpoint
ALTER TABLE retention_events DROP CONSTRAINT IF EXISTS retention_events_actor_check;
--> statement-breakpoint
ALTER TABLE retention_events ADD CONSTRAINT retention_events_actor_check
  CHECK (actor IN ('customer', 'staff'));
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS retention_events_comment_trgm_idx ON retention_events
  USING gin (comment gin_trgm_ops) WHERE comment IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS retention_comment_themes (
  id uuid PRIMARY KEY DEFAULT uuid_v7(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  start_day date NOT NULL,
  end_day date NOT NULL,
  comment_count integer NOT NULL,
  themes jsonb NOT NULL,
  model text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT app_now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS retention_comment_themes_lookup_idx
  ON retention_comment_themes (business_id, start_day, end_day, created_at);
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON retention_comment_themes TO tmbilling_app;
--> statement-breakpoint
ALTER TABLE retention_comment_themes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'retention_comment_themes' AND policyname = 'org_isolation') THEN
    CREATE POLICY org_isolation ON retention_comment_themes
      USING (organization_id = current_setting('app.org_id', true)::uuid)
      WITH CHECK (organization_id = current_setting('app.org_id', true)::uuid);
  END IF;
END $$;
