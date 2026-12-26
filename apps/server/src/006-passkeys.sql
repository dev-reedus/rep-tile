CREATE TABLE passkeys (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rp_id text NOT NULL,
  public_key bytea NOT NULL,
  counter bigint NOT NULL CHECK (counter >= 0),
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX passkeys_user ON passkeys(user_id, rp_id);
-- A registration belongs to the session that confirmed the password.
-- Discoverable login challenges have no account until the assertion arrives.
CREATE TABLE passkey_challenges (
  challenge text PRIMARY KEY,
  session_id uuid REFERENCES auth_sessions(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '3 minutes'
);
CREATE INDEX passkey_expiry ON passkey_challenges(expires_at);
