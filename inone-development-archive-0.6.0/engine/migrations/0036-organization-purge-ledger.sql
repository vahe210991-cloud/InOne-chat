-- Durable organization purge operations. Unlike the generic inbox, these rows never expire
-- until every device captured by the operation has submitted its device-bound completion ACK.
CREATE TABLE IF NOT EXISTS org_purge_operations (
  operation_id TEXT PRIMARY KEY CHECK (operation_id ~ '^[A-Za-z0-9_-]{16,128}$'),
  -- Opaque scope identifiers are deliberately non-cascading: parent deletion must not erase an unfinished tombstone.
  org_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('member_leave', 'member_remove')),
  state TEXT NOT NULL DEFAULT 'awaiting_mls'
    CHECK (state IN ('awaiting_mls', 'awaiting_device_purge', 'completed', 'cancelled')),
  room_ids JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(room_ids) = 'array'),
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  completed_at BIGINT
);
CREATE INDEX IF NOT EXISTS org_purge_operations_target
  ON org_purge_operations (target_user_id, state, created_at);

CREATE TABLE IF NOT EXISTS org_purge_device_acks (
  operation_id TEXT NOT NULL REFERENCES org_purge_operations (operation_id) ON DELETE CASCADE,
  -- Device records may be revoked/deleted while local encrypted data still exists.
  device_key TEXT NOT NULL,
  device_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'completed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_delivered_at BIGINT,
  completed_at BIGINT,
  PRIMARY KEY (operation_id, device_key)
);
CREATE INDEX IF NOT EXISTS org_purge_device_acks_pending
  ON org_purge_device_acks (device_key, operation_id)
  WHERE state = 'pending';

-- At most one unfinished removal for an organization/account pair.
CREATE UNIQUE INDEX IF NOT EXISTS org_purge_one_active_per_target
  ON org_purge_operations (org_id, target_user_id)
  WHERE state IN ('awaiting_mls', 'awaiting_device_purge');
