-- Durable leases for post rendition cleanup. A crashed worker can be safely fenced and retried.
ALTER TABLE feed_post_cleanup_outbox
  ADD COLUMN IF NOT EXISTS lease_owner TEXT,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fencing_token BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error_code TEXT;

-- No post-cleanup worker has been wired before this migration. Requeue any
-- pre-existing unleased processing rows rather than leaving them stranded.
UPDATE feed_post_cleanup_outbox
   SET state = 'queued',
       lease_owner = NULL,
       lease_expires_at = NULL,
       updated_at = clock_timestamp()
 WHERE state = 'processing'
   AND lease_owner IS NULL
   AND lease_expires_at IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'feed_post_cleanup_outbox'::regclass
       AND conname = 'feed_post_cleanup_lease_consistency'
  ) THEN
    ALTER TABLE feed_post_cleanup_outbox
      ADD CONSTRAINT feed_post_cleanup_lease_consistency
      CHECK (
        (state = 'processing' AND lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL)
        OR
        (state <> 'processing' AND lease_owner IS NULL AND lease_expires_at IS NULL)
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'feed_post_cleanup_outbox'::regclass
       AND conname = 'feed_post_cleanup_fencing_nonnegative'
  ) THEN
    ALTER TABLE feed_post_cleanup_outbox
      ADD CONSTRAINT feed_post_cleanup_fencing_nonnegative CHECK (fencing_token >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS feed_post_cleanup_claimable
  ON feed_post_cleanup_outbox(next_attempt_at, created_at, post_id)
  WHERE state IN ('queued', 'failed', 'processing');
