-- Same rule as 0597, written without BETWEEN so an upgraded database stores the check text
-- a fresh install stores (the dump reloads BETWEEN's nested AND as one flat AND).
ALTER TABLE winback_offers DROP CONSTRAINT IF EXISTS winback_offers_email_days_ck;
--> statement-breakpoint
ALTER TABLE winback_offers ADD CONSTRAINT winback_offers_email_days_ck
  CHECK (email_days IS NULL OR (cardinality(email_days) >= 1 AND cardinality(email_days) <= 5
    AND 1 <= ALL (email_days) AND 90 >= ALL (email_days)));
