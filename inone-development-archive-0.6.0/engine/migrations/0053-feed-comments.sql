-- 0053: audience-scoped comments and privacy-safe owner notifications.
CREATE TABLE IF NOT EXISTS feed_comments (
  comment_id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES feed_posts(post_id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'deleted')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  idempotency_key_hash TEXT NOT NULL CHECK (idempotency_key_hash ~ '^[a-f0-9]{64}$'),
  request_fingerprint TEXT NOT NULL CHECK (request_fingerprint ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT feed_comments_body_state_check CHECK ((status = 'published' AND length(body) BETWEEN 1 AND 4000 AND deleted_at IS NULL) OR (status = 'deleted' AND body = '' AND deleted_at IS NOT NULL)),
  CONSTRAINT feed_comments_author_idempotency_unique UNIQUE (author_id, idempotency_key_hash)
);
CREATE INDEX IF NOT EXISTS feed_comments_post_cursor ON feed_comments(post_id, created_at, comment_id) WHERE status = 'published';
ALTER TABLE notifications ALTER COLUMN source_event_seq DROP NOT NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS source_feed_comment_id TEXT REFERENCES feed_comments(comment_id) ON DELETE CASCADE;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_target_type_check;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_source_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('room_message', 'feed_comment'));
ALTER TABLE notifications ADD CONSTRAINT notifications_target_type_check CHECK (target_type IN ('room', 'feed_post'));
ALTER TABLE notifications ADD CONSTRAINT notifications_source_check CHECK ((type = 'room_message' AND target_type = 'room' AND source_event_seq IS NOT NULL AND source_feed_comment_id IS NULL) OR (type = 'feed_comment' AND target_type = 'feed_post' AND source_event_seq IS NULL AND source_feed_comment_id IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS notifications_recipient_feed_comment_unique ON notifications(recipient_id, source_feed_comment_id) WHERE source_feed_comment_id IS NOT NULL;
