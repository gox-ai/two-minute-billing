-- A cancellation reason the team can pick but the customer's cancel flow does not offer.
ALTER TABLE reason_codes ADD COLUMN IF NOT EXISTS staff_only boolean NOT NULL DEFAULT false;
