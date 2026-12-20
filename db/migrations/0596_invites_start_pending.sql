-- Pentest M-M2: an invite to an address with no account was accepted when it was sent, so a
-- later Google sign-up landed in the inviting organization without being asked. Invites now
-- start pending. Memberships of accounts nobody can sign into (no password, no Google link)
-- become pending too; the invite link or a Google sign-in started from it accepts them.
UPDATE memberships m
SET accepted_at = NULL,
    invite_id = 'usr_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    invite_name = u.name
FROM users u
WHERE u.id = m.user_id
  AND u.password_hash IS NULL
  AND u.google_sub IS NULL
  AND NOT EXISTS (SELECT 1 FROM user_passkeys p WHERE p.user_id = u.id)
  AND m.accepted_at IS NOT NULL;
