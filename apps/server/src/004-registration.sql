-- Existing long registration tokens expire normally but cannot be used as PINs.
ALTER TABLE auth_codes ADD COLUMN attempts smallint NOT NULL DEFAULT 0;
