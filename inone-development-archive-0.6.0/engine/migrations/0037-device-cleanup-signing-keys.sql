-- Dedicated per-device cleanup identity. It survives device revocation and is never the biometric key.
CREATE TABLE IF NOT EXISTS device_cleanup_signing_keys (
  device_key TEXT PRIMARY KEY,
  key_id TEXT NOT NULL UNIQUE CHECK (length(key_id) BETWEEN 32 AND 128 AND key_id !~ '[^A-Za-z0-9_-]'),
  public_jwk TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
