-- Contact Card share registry. Raw share tokens are never persisted.
-- The owner is the authenticated actor who issued the share. subject_id is opaque and
-- polymorphic; authorization for user/org subjects is checked against canonical stores.
CREATE TABLE contact_card_shares (
  share_id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('user', 'organization')),
  subject_id TEXT NOT NULL,
  context TEXT NOT NULL CHECK (context IN ('personal', 'business', 'organization')),
  channel TEXT NOT NULL CHECK (channel IN ('qr', 'nfc', 'link', 'bluetooth')),
  organization_id TEXT REFERENCES organizations (org_id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  idempotency_key_hash CHAR(64)
    CHECK (idempotency_key_hash IS NULL OR idempotency_key_hash ~ '^[0-9a-f]{64}$'),
  request_fingerprint CHAR(64)
    CHECK (request_fingerprint IS NULL OR request_fingerprint ~ '^[0-9a-f]{64}$'),
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  revoked_at BIGINT,
  CHECK (expires_at > created_at),
  CHECK ((idempotency_key_hash IS NULL) = (request_fingerprint IS NULL)),
  CHECK (
    (context = 'personal' AND subject_type = 'user' AND organization_id IS NULL)
    OR
    (context = 'business' AND subject_type = 'user' AND organization_id IS NOT NULL)
    OR
    (context = 'organization' AND subject_type = 'organization'
      AND organization_id IS NOT NULL AND subject_id = organization_id)
  )
);

CREATE UNIQUE INDEX contact_card_shares_owner_idempotency
  ON contact_card_shares (owner_user_id, idempotency_key_hash)
  WHERE idempotency_key_hash IS NOT NULL;

CREATE INDEX contact_card_shares_owner_active
  ON contact_card_shares (owner_user_id, created_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX contact_card_shares_subject_active
  ON contact_card_shares (subject_type, subject_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE INDEX contact_card_shares_expiry
  ON contact_card_shares (expires_at)
  WHERE revoked_at IS NULL;
