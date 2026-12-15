-- Beta 1.0: six owner-approved mobile flows.
-- Additive only. Upload ownership remains bound to the authenticated device.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS avatar_asset_id TEXT REFERENCES files(file_id) ON DELETE SET NULL;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS cover_asset_id TEXT REFERENCES files(file_id) ON DELETE SET NULL;

ALTER TABLE files
  ADD COLUMN IF NOT EXISTS org_id TEXT REFERENCES organizations(org_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS content_type TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'files_scope_check' AND conrelid = 'files'::regclass
  ) THEN
    ALTER TABLE files ADD CONSTRAINT files_scope_check
      CHECK (
        (room_id IS NULL AND org_id IS NULL)
        OR (room_id IS NOT NULL AND org_id IS NULL)
        OR (room_id IS NULL AND org_id IS NOT NULL AND kind = 'org_cover')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS files_org_scope ON files(org_id, status, created_at)
  WHERE org_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS workspace_preferences (
  user_id TEXT PRIMARY KEY REFERENCES accounts(user_id) ON DELETE CASCADE,
  module_order TEXT[] NOT NULL DEFAULT ARRAY['messages','organization','profile','system_status']::TEXT[],
  hidden_module_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  updated_at BIGINT NOT NULL,
  CHECK (cardinality(module_order) = 4),
  CHECK (module_order @> ARRAY['messages','organization','profile','system_status']::TEXT[]),
  CHECK (module_order <@ ARRAY['messages','organization','profile','system_status']::TEXT[]),
  CHECK (hidden_module_ids <@ ARRAY['organization','system_status']::TEXT[]),
  CHECK (cardinality(hidden_module_ids) <= 2)
);

CREATE TABLE IF NOT EXISTS projects (
  project_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 2000),
  status TEXT NOT NULL CHECK (status IN ('planned','active','on_hold','completed','cancelled')),
  start_at BIGINT,
  due_at BIGINT,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS projects_org_updated ON projects(org_id, updated_at DESC, project_id);

CREATE TABLE IF NOT EXISTS room_projects (
  room_id TEXT PRIMARY KEY REFERENCES rooms(room_id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
  linked_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS room_projects_project ON room_projects(project_id);

CREATE TABLE IF NOT EXISTS activity_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'room_message','organization_member_changed','organization_role_changed',
    'organization_profile_changed','project_created','project_updated',
    'project_status_changed','call_missed','call_ended'
  )),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 240),
  target_type TEXT CHECK (target_type IN ('room','organization','project')),
  target_id TEXT,
  dedupe_key TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  UNIQUE(user_id, dedupe_key),
  CHECK ((target_type IS NULL) = (target_id IS NULL))
);
CREATE INDEX IF NOT EXISTS activity_events_user_cursor
  ON activity_events(user_id, created_at DESC, event_id DESC);

CREATE TABLE IF NOT EXISTS calls (
  call_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(room_id) ON DELETE CASCADE,
  caller_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  callee_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  media TEXT NOT NULL CHECK (media = 'audio'),
  state TEXT NOT NULL CHECK (state IN ('ringing','connecting','ended','declined','expired')),
  client_call_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  ended_at BIGINT,
  UNIQUE(caller_id, client_call_id),
  CHECK (caller_id <> callee_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS calls_one_active_per_participant
  ON calls(caller_id) WHERE state IN ('ringing','connecting');
CREATE UNIQUE INDEX IF NOT EXISTS calls_one_active_callee
  ON calls(callee_id) WHERE state IN ('ringing','connecting');
CREATE INDEX IF NOT EXISTS calls_expiry ON calls(expires_at)
  WHERE state IN ('ringing','connecting');

-- A participant can appear in only one active call, regardless of caller/callee role.
CREATE TABLE IF NOT EXISTS active_call_participants (
  user_id TEXT PRIMARY KEY REFERENCES accounts(user_id) ON DELETE CASCADE,
  call_id TEXT NOT NULL REFERENCES calls(call_id) ON DELETE CASCADE,
  UNIQUE(call_id, user_id)
);
CREATE INDEX IF NOT EXISTS active_call_participants_call ON active_call_participants(call_id);

CREATE TABLE IF NOT EXISTS call_signals (
  call_id TEXT NOT NULL REFERENCES calls(call_id) ON DELETE CASCADE,
  sequence BIGINT NOT NULL,
  sender_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  signal JSONB NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY(call_id, sequence)
);
CREATE INDEX IF NOT EXISTS call_signals_created ON call_signals(call_id, created_at);
