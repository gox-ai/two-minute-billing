-- What dunning applied to a subscription at exhaustion, so a late payment can undo exactly that.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS dunning_end_action jsonb;
CREATE INDEX IF NOT EXISTS subscriptions_dunning_end_action_invoice_idx
  ON subscriptions ((dunning_end_action ->> 'invoice_id'))
  WHERE dunning_end_action IS NOT NULL;
