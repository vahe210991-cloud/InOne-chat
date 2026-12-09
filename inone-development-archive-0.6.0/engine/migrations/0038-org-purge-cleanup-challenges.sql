-- Record successful signed fetch before allowing the separate ACK challenge.
ALTER TABLE org_purge_device_acks ADD COLUMN IF NOT EXISTS cleanup_fetched_at BIGINT;

-- Single-use, purpose-bound proof-of-possession challenges for revoked-device cleanup only.
CREATE TABLE IF NOT EXISTS org_purge_cleanup_challenges (
  challenge_hash TEXT PRIMARY KEY CHECK (length(challenge_hash) = 64 AND challenge_hash !~ '[^a-f0-9]'),
  key_id TEXT NOT NULL REFERENCES device_cleanup_signing_keys (key_id) ON DELETE CASCADE,
  device_key TEXT NOT NULL,
  operation_id TEXT NOT NULL REFERENCES org_purge_operations (operation_id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('fetch', 'ack')),
  nonce TEXT NOT NULL CHECK (length(nonce) BETWEEN 32 AND 128),
  issued_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL CHECK (expires_at > issued_at),
  consumed_at BIGINT
);
CREATE INDEX IF NOT EXISTS org_purge_cleanup_challenges_expiry
  ON org_purge_cleanup_challenges (expires_at);
CREATE INDEX IF NOT EXISTS org_purge_cleanup_challenges_assignment
  ON org_purge_cleanup_challenges (device_key, operation_id, purpose);
