-- A portal session made from the dashboard to preview the cancel flow: it reads, and every
-- change it tries is refused or simulated. It may be framed by the dashboard's own origin.
ALTER TABLE "portal_sessions" ADD COLUMN "preview" boolean NOT NULL DEFAULT false;
