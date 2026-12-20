-- The shared per-gateway-account limit (`modules/gateway/account-limit.ts`, GATEWAY_ACCOUNT_LIMIT).
-- `gateway_account_limits.next_at`: the earliest start of the account's next request (steps
-- 1/rps per request; a 429 pushes it out). `gateway_account_slots`: one row per in-flight slot,
-- free once `expires_at` passes, so a crashed holder frees itself. `account_key` = the gateway
-- account id, or the gateway key for an env-configured adapter.
-- UNLOGGED: short-lived coordination state with no WAL cost; empty after a crash = all free.
-- Low fillfactor so the constant updates stay HOT. System role only, like the other ops tables.
CREATE UNLOGGED TABLE IF NOT EXISTS gateway_account_limits (
  account_key text PRIMARY KEY,
  next_at timestamptz NOT NULL
) WITH (fillfactor = 50);
--> statement-breakpoint
CREATE UNLOGGED TABLE IF NOT EXISTS gateway_account_slots (
  account_key text NOT NULL,
  slot integer NOT NULL,
  holder text,
  expires_at timestamptz NOT NULL,
  CONSTRAINT gateway_account_slots_pkey PRIMARY KEY (account_key, slot)
) WITH (fillfactor = 50);
--> statement-breakpoint
REVOKE ALL ON gateway_account_limits FROM tmbilling_app;
--> statement-breakpoint
REVOKE ALL ON gateway_account_slots FROM tmbilling_app;
