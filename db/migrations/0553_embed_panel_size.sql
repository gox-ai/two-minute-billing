-- Embedded checkout and portal pop-over size, per business. Four optional ceilings in pixels;
-- null = the loader's default (checkout 480x760, portal 720x860). The API enforces the bounds.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS embed_checkout_max_width integer;
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS embed_checkout_max_height integer;
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS embed_portal_max_width integer;
--> statement-breakpoint
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS embed_portal_max_height integer;
