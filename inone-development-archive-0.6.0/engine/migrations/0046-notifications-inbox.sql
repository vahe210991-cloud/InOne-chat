-- D06 authenticated in-app notification inbox. Push delivery remains a separate transport outbox.
CREATE TABLE IF NOT EXISTS notifications (
  notification_id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  recipient_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('room_message')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  read_at TIMESTAMPTZ,
  mention BOOLEAN NOT NULL DEFAULT FALSE,
  target_type TEXT NOT NULL CHECK (target_type IN ('room')),
  target_id TEXT NOT NULL,
  source_event_seq BIGINT NOT NULL REFERENCES room_events (seq) ON DELETE CASCADE,
  CONSTRAINT notifications_recipient_event_unique UNIQUE (recipient_id, source_event_seq)
);
CREATE INDEX IF NOT EXISTS notifications_recipient_created
  ON notifications (recipient_id, created_at DESC, notification_id DESC);
CREATE INDEX IF NOT EXISTS notifications_recipient_unread
  ON notifications (recipient_id, created_at DESC, notification_id DESC)
  WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS notifications_recipient_mentions
  ON notifications (recipient_id, created_at DESC, notification_id DESC)
  WHERE mention = TRUE;
