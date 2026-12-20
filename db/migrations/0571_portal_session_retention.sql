-- A portal session can carry a cancel-flow override from the merchant's app:
-- {"skip_offers": true} shows no offers; {"coupon": "CODE"} makes that coupon the discount offer.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE portal_sessions ADD COLUMN IF NOT EXISTS retention jsonb;
