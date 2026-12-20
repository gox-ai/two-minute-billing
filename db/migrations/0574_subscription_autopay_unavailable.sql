-- The card brand that could not pay automatically when the buyer paid the first invoice with it
-- (Razorpay: amex). Set with auto_collection = 'off'; cleared when automatic collection is on again.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS autopay_unavailable_brand text;
