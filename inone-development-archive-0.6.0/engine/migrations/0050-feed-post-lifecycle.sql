-- Feed post lifecycle. All ownership and storage fields are server-controlled.
CREATE TABLE IF NOT EXISTS feed_posts (
 post_id TEXT PRIMARY KEY CHECK(post_id ~ '^[a-f0-9]{32}$'),
 owner_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE RESTRICT,
 caption TEXT,
 status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published','deleting','deleted')),
 revision BIGINT NOT NULL DEFAULT 1 CHECK(revision>=1 AND revision<=9007199254740991),
 idempotency_key_hash TEXT NOT NULL CHECK(idempotency_key_hash ~ '^[a-f0-9]{64}$'),
 request_fingerprint TEXT NOT NULL CHECK(request_fingerprint ~ '^[a-f0-9]{64}$'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 deleted_at TIMESTAMPTZ,
 UNIQUE(owner_id,idempotency_key_hash),
 CHECK((status='deleted')=(deleted_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS feed_posts_timeline ON feed_posts(created_at DESC,post_id DESC) WHERE status='published';
CREATE INDEX IF NOT EXISTS feed_posts_owner_timeline ON feed_posts(owner_id,created_at DESC,post_id DESC) WHERE status='published';
CREATE TABLE IF NOT EXISTS feed_post_media (
 post_id TEXT NOT NULL REFERENCES feed_posts(post_id) ON DELETE RESTRICT,
 media_id TEXT NOT NULL UNIQUE REFERENCES feed_media(media_id) ON DELETE RESTRICT,
 position INTEGER NOT NULL CHECK(position>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(post_id,media_id), UNIQUE(post_id,position)
);
CREATE TABLE IF NOT EXISTS feed_post_cleanup_outbox (
 post_id TEXT PRIMARY KEY REFERENCES feed_posts(post_id) ON DELETE RESTRICT,
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','complete','failed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS feed_post_cleanup_dispatch ON feed_post_cleanup_outbox(next_attempt_at,created_at,post_id) WHERE state IN ('queued','failed');
