-- Feed comments, likes and privacy-safe comment notifications.
CREATE TABLE IF NOT EXISTS feed_comments (
  comment_id TEXT PRIMARY KEY CHECK (comment_id ~ '^[a-f0-9]{32}$'),
  post_id TEXT NOT NULL REFERENCES feed_posts(post_id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  idempotency_key_hash CHAR(64) NOT NULL CHECK (idempotency_key_hash ~ '^[a-f0-9]{64}$'),
  request_fingerprint CHAR(64) NOT NULL CHECK (request_fingerprint ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT feed_comments_author_idempotency_unique UNIQUE (author_id, idempotency_key_hash),
  CHECK ((status = 'active' AND char_length(body) BETWEEN 1 AND 4000 AND deleted_at IS NULL) OR (status = 'deleted' AND body = '' AND deleted_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS feed_comments_post_timeline
  ON feed_comments(post_id, created_at, comment_id)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS feed_comments_author_created
  ON feed_comments(author_id, created_at DESC);

CREATE TABLE IF NOT EXISTS feed_post_likes (
  post_id TEXT NOT NULL REFERENCES feed_posts(post_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS feed_post_likes_user_created
  ON feed_post_likes(user_id, created_at DESC);

-- Extend the existing authenticated inbox. Feed notifications are generic and point only
-- to the recipient's own published post; comment text is never copied into the inbox.
ALTER TABLE notifications ALTER COLUMN source_event_seq DROP NOT NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS source_key TEXT;
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('room_message', 'feed_comment'));
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_target_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_target_type_check
  CHECK (target_type IN ('room', 'feed_post'));
CREATE UNIQUE INDEX IF NOT EXISTS notifications_recipient_source_key_unique
  ON notifications(recipient_id, source_key)
  WHERE source_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_feed_post_target
  ON notifications(target_id, recipient_id, created_at DESC)
  WHERE target_type = 'feed_post';
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_source_target_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_source_target_kind_check CHECK (
  (type = 'room_message' AND target_type = 'room' AND source_event_seq IS NOT NULL AND source_key IS NULL)
  OR
  (type = 'feed_comment' AND target_type = 'feed_post' AND source_event_seq IS NULL AND source_key IS NOT NULL)
);
