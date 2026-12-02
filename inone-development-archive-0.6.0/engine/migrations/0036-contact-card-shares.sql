-- Contact Card share registry. Raw bearer tokens are never persisted.
CREATE TABLE contact_card_shares (
  share_id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('personal', 'business', 'organization')),
  subject_id TEXT NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  revoked_at BIGINT,
  use_limit INTEGER,
  use_count INTEGER NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  idempotency_key TEXT NOT NULL,
  CONSTRAINT contact_card_shares_idempotency UNIQUE (owner_user_id, idempotency_key),
  CHECK (expires_at > created_at),
  CHECK (use_limit IS NULL OR use_limit > 0)
);
CREATE INDEX contact_card_shares_owner_created
  ON contact_card_shares (owner_user_id, created_at DESC, share_id DESC);
CREATE INDEX contact_card_shares_expiry
  ON contact_card_shares (expires_at)
  WHERE revoked_at IS NULL;

-- A contact relationship is deliberately separate from messaging permission.
CREATE TABLE user_contacts (
  owner_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  contact_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('card_share', 'manual', 'vcard_match')),
  PRIMARY KEY (owner_user_id, contact_user_id),
  CHECK (owner_user_id <> contact_user_id)
);
CREATE INDEX user_contacts_contact_lookup ON user_contacts (contact_user_id, owner_user_id);
