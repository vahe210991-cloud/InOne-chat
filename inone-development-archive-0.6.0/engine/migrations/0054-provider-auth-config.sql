-- PA-05 provider authentication configuration. Secrets are AES-256-GCM ciphertext only.
CREATE TABLE provider_auth_configs (
  provider TEXT PRIMARY KEY CHECK (provider IN ('google', 'apple')),
  client_ids TEXT[] NOT NULL CHECK (cardinality(client_ids) BETWEEN 1 AND 10),
  secret_ciphertext BYTEA NOT NULL,
  secret_nonce BYTEA NOT NULL CHECK (octet_length(secret_nonce) = 12),
  secret_auth_tag BYTEA NOT NULL CHECK (octet_length(secret_auth_tag) = 16),
  encryption_key_id TEXT NOT NULL CHECK (encryption_key_id ~ '^[A-Za-z0-9_-]{1,32}$'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  saved_by TEXT NOT NULL REFERENCES accounts(user_id),
  saved_at BIGINT NOT NULL,
  validated_at BIGINT,
  validation_result TEXT CHECK (validation_result IN ('passed', 'failed')),
  validation_scope TEXT,
  updated_at BIGINT NOT NULL,
  CHECK ((validated_at IS NULL AND validation_result IS NULL AND validation_scope IS NULL)
    OR (validated_at IS NOT NULL AND validation_result IS NOT NULL AND validation_scope IS NOT NULL))
);
CREATE TABLE provider_auth_config_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  actor TEXT NOT NULL REFERENCES accounts(user_id),
  action TEXT NOT NULL CHECK (action IN ('saved', 'validation_passed', 'validation_failed', 'disabled')),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure')),
  detail TEXT NOT NULL CHECK (char_length(detail) <= 160),
  at BIGINT NOT NULL
);
CREATE INDEX provider_auth_config_audit_provider_at ON provider_auth_config_audit(provider, audit_id DESC);
CREATE OR REPLACE FUNCTION prevent_provider_auth_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'provider authentication audit is append-only';
END $$;
CREATE TRIGGER provider_auth_config_audit_immutable
  BEFORE UPDATE OR DELETE ON provider_auth_config_audit
  FOR EACH ROW EXECUTE FUNCTION prevent_provider_auth_audit_mutation();
CREATE TRIGGER provider_auth_config_audit_no_truncate
  BEFORE TRUNCATE ON provider_auth_config_audit
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_provider_auth_audit_mutation();
