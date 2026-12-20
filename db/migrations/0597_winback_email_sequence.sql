-- Win-back email sequence: several emails per offer, counted from the cancel (not the end),
-- also while the plan still runs to its term end.
--
-- `email_days`: days after the cancel to email the offer, ascending, at most 5; null = no
-- email. New offers default to 1, 3 and 5 days. An existing offer keeps its one day.
-- `email_after_days` is no longer read; it stays until a later migration drops it.
ALTER TABLE winback_offers ADD COLUMN IF NOT EXISTS email_days integer[] DEFAULT '{1,3,5}';
--> statement-breakpoint
UPDATE winback_offers
  SET email_days = CASE WHEN email_after_days IS NULL THEN NULL ELSE ARRAY[email_after_days] END;
--> statement-breakpoint
ALTER TABLE winback_offers DROP CONSTRAINT IF EXISTS winback_offers_email_days_ck;
--> statement-breakpoint
ALTER TABLE winback_offers ADD CONSTRAINT winback_offers_email_days_ck
  CHECK (email_days IS NULL OR (cardinality(email_days) BETWEEN 1 AND 5
    AND 1 <= ALL (email_days) AND 90 >= ALL (email_days)));
--> statement-breakpoint
-- How many emails of the sequence went out for this grant.
ALTER TABLE winback_grants ADD COLUMN IF NOT EXISTS emails_sent integer NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE winback_grants SET emails_sent = 1 WHERE emailed_at IS NOT NULL AND emails_sent = 0;
--> statement-breakpoint
-- `done` is final (the sequence is over); `sent` now means "one sent, look again".
ALTER TABLE winback_email_checks DROP CONSTRAINT IF EXISTS winback_email_checks_outcome_ck;
--> statement-breakpoint
UPDATE winback_email_checks SET outcome = 'done' WHERE outcome = 'sent';
--> statement-breakpoint
ALTER TABLE winback_email_checks ADD CONSTRAINT winback_email_checks_outcome_ck
  CHECK (outcome IN ('sent', 'done', 'not_due', 'no_offer'));
