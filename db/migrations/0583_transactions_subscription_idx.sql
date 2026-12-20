-- A subscription's own transactions (a charge refused before its invoice existed carries the
-- subscription directly), for the payments list filtered by subscription. Its invoices'
-- transactions come through invoices_subscription_idx and transactions_invoice_idx.
CREATE INDEX IF NOT EXISTS transactions_subscription_idx
  ON transactions (subscription_id)
  WHERE subscription_id IS NOT NULL;
