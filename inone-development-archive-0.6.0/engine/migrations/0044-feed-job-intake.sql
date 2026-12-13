-- Trusted upload receipts and durable Feed job creation metadata.
ALTER TABLE feed_media
  ADD COLUMN IF NOT EXISTS source_byte_length BIGINT,
  ADD COLUMN IF NOT EXISTS source_sha256 TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feed_media_source_receipt_check'
      AND conrelid = 'feed_media'::regclass
  ) THEN
    ALTER TABLE feed_media ADD CONSTRAINT feed_media_source_receipt_check
      CHECK (
        (source_byte_length IS NULL AND source_sha256 IS NULL)
        OR (
          source_byte_length IS NOT NULL
          AND source_sha256 IS NOT NULL
          AND source_byte_length > 0
          AND source_byte_length <= 9007199254740991
          AND source_sha256 ~ '^[a-f0-9]{64}$'
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS feed_media_jobs_dispatch
  ON feed_media_jobs (created_at, job_id)
  WHERE state = 'queued';
