-- Store native OAuth client IDs per target platform without mixing Android/iOS audiences.
ALTER TABLE provider_auth_configs
  ADD COLUMN client_ids_by_platform JSONB NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(client_ids_by_platform) = 'object');
