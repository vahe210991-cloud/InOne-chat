-- Feed media processing state and durable worker leases.
-- Fencing tokens are monotonically incremented per job and are never reset.
CREATE TABLE IF NOT EXISTS feed_media (
  media_id TEXT PRIMARY KEY CHECK (media_id ~ '^[a-f0-9]{32}$'),
  owner_id TEXT NOT NULL REFERENCES accounts (user_id),
  owner_device_key TEXT NOT NULL REFERENCES devices (device_key),
  kind TEXT NOT NULL CHECK (kind IN ('image', 'video')),
  processing_status TEXT NOT NULL DEFAULT 'quarantined'
    CHECK (processing_status IN ('quarantined', 'processing', 'ready', 'rejected', 'deleting', 'deleted')),
  quarantine_object_key TEXT NOT NULL UNIQUE,
  artifact_manifest JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(artifact_manifest) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  ready_at TIMESTAMPTZ,
  CHECK (processing_status <> 'ready' OR ready_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS feed_media_jobs (
  job_id TEXT PRIMARY KEY CHECK (job_id ~ '^[a-f0-9]{32}$'),
  media_id TEXT NOT NULL UNIQUE REFERENCES feed_media (media_id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'queued'
    CHECK (state IN ('queued', 'processing', 'ready', 'failed', 'cancelled')),
  fencing_token BIGINT NOT NULL DEFAULT 0 CHECK (fencing_token >= 0 AND fencing_token <= 9007199254740991),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((lease_owner IS NULL) = (lease_expires_at IS NULL)),
  CHECK (state = 'processing' OR (lease_owner IS NULL AND lease_expires_at IS NULL))
);

CREATE INDEX IF NOT EXISTS feed_media_jobs_claimable
  ON feed_media_jobs (state, lease_expires_at, created_at)
  WHERE state IN ('queued', 'processing');

CREATE INDEX IF NOT EXISTS feed_media_owner_created
  ON feed_media (owner_id, created_at DESC, media_id DESC);
