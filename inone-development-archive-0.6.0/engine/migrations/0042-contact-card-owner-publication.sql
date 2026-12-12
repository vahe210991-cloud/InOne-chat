-- Contact Card owner-controlled publication model.
-- All publication flags default to false. Existing profile/phone values are never
-- implicitly made public. Public IDs are independent opaque values, not account IDs.

CREATE TABLE contact_card_user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id) ON DELETE CASCADE,
  public_id TEXT NOT NULL UNIQUE CHECK (public_id ~ '^[A-Za-z0-9_-]{22}$'),
  share_display_name BOOLEAN NOT NULL DEFAULT FALSE,
  share_inone_id BOOLEAN NOT NULL DEFAULT FALSE,
  headline TEXT CHECK (headline IS NULL OR char_length(headline) <= 120),
  share_headline BOOLEAN NOT NULL DEFAULT FALSE,
  organization_name TEXT CHECK (organization_name IS NULL OR char_length(organization_name) <= 120),
  share_organization_name BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT CHECK (description IS NULL OR char_length(description) <= 280),
  share_description BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);

CREATE TABLE contact_card_user_methods (
  method_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  method_type TEXT NOT NULL CHECK (method_type IN ('phone', 'email', 'website', 'telegram', 'address')),
  label TEXT CHECK (label IS NULL OR label IN ('work', 'general', 'personal')),
  value TEXT NOT NULL CHECK (char_length(btrim(value)) BETWEEN 1 AND 200),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 1000),
  created_at BIGINT NOT NULL CHECK (created_at >= 0),
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);
CREATE INDEX contact_card_user_methods_owner_order ON contact_card_user_methods (user_id, sort_order, method_id);
CREATE INDEX contact_card_user_methods_public ON contact_card_user_methods (user_id, sort_order, method_id) WHERE is_published = TRUE;

CREATE TABLE contact_card_organization_profiles (
  org_id TEXT PRIMARY KEY REFERENCES organizations (org_id) ON DELETE CASCADE,
  public_id TEXT NOT NULL UNIQUE CHECK (public_id ~ '^[A-Za-z0-9_-]{22}$'),
  headline TEXT CHECK (headline IS NULL OR char_length(headline) <= 120),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 280),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_by_user_id TEXT REFERENCES accounts (user_id) ON DELETE SET NULL,
  published_at BIGINT,
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0),
  CHECK (
    (is_published = FALSE AND published_by_user_id IS NULL AND published_at IS NULL)
    OR
    (is_published = TRUE AND published_by_user_id IS NOT NULL AND published_at IS NOT NULL)
  )
);

CREATE TABLE contact_card_organization_methods (
  method_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations (org_id) ON DELETE CASCADE,
  method_type TEXT NOT NULL CHECK (method_type IN ('phone', 'email', 'website', 'telegram', 'address')),
  label TEXT CHECK (label IS NULL OR label IN ('work', 'general', 'personal')),
  value TEXT NOT NULL CHECK (char_length(btrim(value)) BETWEEN 1 AND 200),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 1000),
  created_at BIGINT NOT NULL CHECK (created_at >= 0),
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);
CREATE INDEX contact_card_organization_methods_owner_order ON contact_card_organization_methods (org_id, sort_order, method_id);
CREATE INDEX contact_card_organization_methods_public ON contact_card_organization_methods (org_id, sort_order, method_id) WHERE is_published = TRUE;
