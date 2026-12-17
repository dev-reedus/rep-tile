CREATE TABLE auth_codes (
  email text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  CHECK ((purpose = 'reset') = (user_id IS NOT NULL)),
  purpose text NOT NULL CHECK (purpose IN ('verify', 'reset')),
  token_hash text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (email, purpose)
);

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  access_hash text NOT NULL UNIQUE,
  access_expires_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX auth_sessions_user ON auth_sessions (user_id);
CREATE INDEX auth_sessions_expiry ON auth_sessions (expires_at);

-- Consumed hashes remain until this device's session ends, to detect replay.
CREATE TABLE auth_refresh (
  token_hash text PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES auth_sessions(id) ON DELETE CASCADE,
  consumed boolean NOT NULL DEFAULT false
);
CREATE INDEX auth_refresh_session ON auth_refresh (session_id);
