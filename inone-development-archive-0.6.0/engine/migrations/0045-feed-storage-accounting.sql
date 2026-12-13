-- Durable Feed quota reservations and physical-object accounting.
-- Counter changes are performed under row locks by feed-postgres-job-store.
ALTER TABLE feed_media
  ADD COLUMN IF NOT EXISTS quarantine_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terminal_failed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retention_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cleanup_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cleanup_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'feed_media_terminal_retention_pair'
       AND conrelid = 'feed_media'::regclass
  ) THEN
    ALTER TABLE feed_media ADD CONSTRAINT feed_media_terminal_retention_pair
      CHECK ((terminal_failed_at IS NULL) = (retention_expires_at IS NULL));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS feed_storage_accounts (
  owner_id TEXT PRIMARY KEY REFERENCES accounts (user_id) ON DELETE CASCADE,
  used_bytes BIGINT NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  reserved_bytes BIGINT NOT NULL DEFAULT 0 CHECK (reserved_bytes >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS feed_storage_global (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  used_bytes BIGINT NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  reserved_bytes BIGINT NOT NULL DEFAULT 0 CHECK (reserved_bytes >= 0),
  unaccounted_objects BIGINT NOT NULL DEFAULT 0 CHECK (unaccounted_objects >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO feed_storage_global (singleton) VALUES (TRUE) ON CONFLICT (singleton) DO NOTHING;
ALTER TABLE feed_storage_global ADD COLUMN IF NOT EXISTS unaccounted_objects BIGINT NOT NULL DEFAULT 0 CHECK (unaccounted_objects >= 0);

-- Existing receipts are included in the initial physical-byte ledger.
INSERT INTO feed_storage_accounts (owner_id, used_bytes)
SELECT owner_id, SUM(source_byte_length)::BIGINT
  FROM feed_media
 WHERE source_byte_length IS NOT NULL AND quarantine_deleted_at IS NULL
 GROUP BY owner_id
ON CONFLICT (owner_id) DO UPDATE
  SET used_bytes = GREATEST(feed_storage_accounts.used_bytes, EXCLUDED.used_bytes),
      updated_at = clock_timestamp();

UPDATE feed_storage_global
   SET used_bytes = (SELECT COALESCE(SUM(source_byte_length), 0)::BIGINT
                       FROM feed_media
                      WHERE source_byte_length IS NOT NULL
                        AND quarantine_deleted_at IS NULL),
       updated_at = clock_timestamp()
 WHERE singleton = TRUE;

CREATE TABLE IF NOT EXISTS feed_storage_unaccounted_objects (
  media_id TEXT PRIMARY KEY REFERENCES feed_media (media_id) ON DELETE RESTRICT,
  owner_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE CHECK (object_key ~ '^[a-f0-9]{32}
  reservation_id TEXT PRIMARY KEY CHECK (reservation_id ~ '^[a-f0-9]{32}$'),
  owner_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE CHECK (object_key ~ '^[a-f0-9]{32}$'),
  declared_bytes BIGINT NOT NULL CHECK (declared_bytes > 0 AND declared_bytes <= 9007199254740991),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'committed', 'cleaning', 'released')),
  media_id TEXT UNIQUE REFERENCES feed_media (media_id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  cleanup_attempts INTEGER NOT NULL DEFAULT 0,
  cleanup_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((state = 'committed') = (media_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS feed_upload_reservations_expiry
  ON feed_upload_reservations (expires_at, cleanup_next_attempt_at, reservation_id)
  WHERE state IN ('pending', 'cleaning');

CREATE INDEX IF NOT EXISTS feed_media_terminal_cleanup
  ON feed_media (retention_expires_at, cleanup_next_attempt_at, media_id)
  WHERE terminal_failed_at IS NOT NULL AND quarantine_deleted_at IS NULL;
),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Legacy rows without a trusted byte receipt cannot be charged safely. Keep
-- them visible and fail closed rather than silently treating them as zero bytes.
INSERT INTO feed_storage_unaccounted_objects (media_id, owner_id, object_key)
SELECT media_id, owner_id, quarantine_object_key
  FROM feed_media
 WHERE source_byte_length IS NULL
   AND quarantine_deleted_at IS NULL
   AND processing_status <> 'deleted'
ON CONFLICT (media_id) DO NOTHING;

UPDATE feed_storage_global
   SET unaccounted_objects = (SELECT COUNT(*) FROM feed_storage_unaccounted_objects),
       updated_at = clock_timestamp()
 WHERE singleton = TRUE;

CREATE TABLE IF NOT EXISTS feed_upload_reservations (
  reservation_id TEXT PRIMARY KEY CHECK (reservation_id ~ '^[a-f0-9]{32}$'),
  owner_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE CHECK (object_key ~ '^[a-f0-9]{32}$'),
  declared_bytes BIGINT NOT NULL CHECK (declared_bytes > 0 AND declared_bytes <= 9007199254740991),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'committed', 'cleaning', 'released')),
  media_id TEXT UNIQUE REFERENCES feed_media (media_id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  cleanup_attempts INTEGER NOT NULL DEFAULT 0,
  cleanup_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((state = 'committed') = (media_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS feed_upload_reservations_expiry
  ON feed_upload_reservations (expires_at, cleanup_next_attempt_at, reservation_id)
  WHERE state IN ('pending', 'cleaning');

CREATE INDEX IF NOT EXISTS feed_media_terminal_cleanup
  ON feed_media (retention_expires_at, cleanup_next_attempt_at, media_id)
  WHERE terminal_failed_at IS NOT NULL AND quarantine_deleted_at IS NULL;
