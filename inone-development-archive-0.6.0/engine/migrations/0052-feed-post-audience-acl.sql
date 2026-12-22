-- Server-authoritative Feed audience. Existing posts become private before read routes are enabled.
ALTER TABLE feed_posts
  ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'ONLY_ME',
  ADD COLUMN IF NOT EXISTS audience_target_id TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = 'feed_posts'::regclass AND conname = 'feed_posts_audience_check'
  ) THEN
    ALTER TABLE feed_posts ADD CONSTRAINT feed_posts_audience_check
      CHECK (audience IN ('ALL', 'CONTACTS', 'ORGANIZATION', 'GROUP', 'ONLY_ME'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = 'feed_posts'::regclass AND conname = 'feed_posts_audience_target_consistency'
  ) THEN
    ALTER TABLE feed_posts ADD CONSTRAINT feed_posts_audience_target_consistency
      CHECK (
        (audience IN ('ALL', 'CONTACTS', 'ONLY_ME') AND audience_target_id IS NULL)
        OR (audience IN ('ORGANIZATION', 'GROUP') AND audience_target_id IS NOT NULL AND length(audience_target_id) BETWEEN 1 AND 256)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS feed_posts_audience_timeline
  ON feed_posts(audience, audience_target_id, created_at DESC, post_id DESC)
  WHERE status = 'published';
