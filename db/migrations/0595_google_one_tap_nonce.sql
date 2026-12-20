-- Pentest A-M1: the API mints and spends the Google One Tap nonce. It has no user yet.
ALTER TABLE auth_tokens DROP CONSTRAINT IF EXISTS auth_tokens_purpose_ck;
--> statement-breakpoint
ALTER TABLE auth_tokens ADD CONSTRAINT auth_tokens_purpose_ck
  CHECK (purpose IN ('password_reset', 'invite', 'mfa_challenge', 'mfa_setup', 'signup', 'signup_invite', 'google_one_tap'));
--> statement-breakpoint
ALTER TABLE auth_tokens DROP CONSTRAINT IF EXISTS auth_tokens_user_ck;
--> statement-breakpoint
ALTER TABLE auth_tokens ADD CONSTRAINT auth_tokens_user_ck
  CHECK (user_id IS NOT NULL OR purpose IN ('signup', 'signup_invite', 'google_one_tap'));
