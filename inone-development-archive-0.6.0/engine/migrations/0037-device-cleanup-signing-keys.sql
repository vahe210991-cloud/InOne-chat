-- Dedicated per-device cleanup identity. It survives device revocation and is never the biometric key.
CREATE TABLE IF NOT EXISTS device_cleanup_signing_keys (
  device_key TEXT PRIMARY KEY,
  key_id TEXT NOT NULL UNIQUE CHECK (key_id ~ '^[A-Za-z0-9_-]{32,128}$'),
  public_jwk TEXT NOT NULL,
  created_at BIGINT NOT NULL
);
