-- Beta 1.0 approved Social/Workspace flows.
-- Additive only: existing account, organization, room and file records are preserved.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS avatar_file_id TEXT REFERENCES files(file_id) ON DELETE SET NULL;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS cover_file_id TEXT REFERENCES files(file_id) ON DELETE SET NULL;

ALTER TABLE files
  ADD COLUMN IF NOT EXISTS org_id TEXT REFERENCES organizations(org_id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'files_org_scope_kind_guard' AND conrelid = 'files'::regclass) THEN
    ALTER TABLE files ADD CONSTRAINT files_org_scope_kind_guard
      CHECK ((org_id IS NULL) OR (room_id IS NULL AND kind = 'org_cover'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS files_org_scope_owner
  ON files (org_id, owner_id, status) WHERE org_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS workspace_preferences (
  user_id TEXT PRIMARY KEY REFERENCES accounts(user_id) ON DELETE CASCADE,
  module_order TEXT[] NOT NULL DEFAULT ARRAY['messages','profile']::TEXT[],
  hidden_module_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  updated_at BIGINT NOT NULL,
  CHECK (cardinality(module_order) <= 32),
  CHECK (cardinality(hidden_module_ids) <= 32),
  CHECK (module_order @> ARRAY['messages','profile']::TEXT[]),
  CHECK (NOT (hidden_module_ids && ARRAY['messages','profile']::TEXT[])),
  CHECK (module_order <@ ARRAY['messages','profile','notifications','organizations','contacts','activity']::TEXT[]),
  CHECK (hidden_module_ids <@ ARRAY['notifications','organizations','contacts','activity']::TEXT[])
);

CREATE TABLE IF NOT EXISTS projects (
  project_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(org_id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 2000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','on_hold','completed','cancelled')),
  start_at BIGINT,
  due_at BIGINT,
  created_by TEXT NOT NULL REFERENCES accounts(user_id),
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS projects_org_updated ON projects(org_id, updated_at DESC, project_id);

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES projects(project_id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS rooms_project_id ON rooms(project_id) WHERE project_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS activity_events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'room_message','organization_member_changed','organization_profile_changed',
    'project_created','project_updated','project_status_changed',
    'call_missed','call_ended'
  )),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  summary TEXT NOT NULL DEFAULT '' CHECK (length(summary) <= 500),
  target_type TEXT NOT NULL CHECK (target_type IN ('room','organization','project')),
  target_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  dedupe_key TEXT NOT NULL,
  UNIQUE(user_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS activity_events_user_cursor
  ON activity_events(user_id, created_at DESC, event_id DESC);

CREATE TABLE IF NOT EXISTS call_sessions (
  call_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(room_id) ON DELETE CASCADE,
  caller_user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  callee_user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  media TEXT NOT NULL CHECK (media = 'audio'),
  state TEXT NOT NULL CHECK (state IN ('ringing','connecting','declined','ended','expired')),
  client_call_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  ended_at BIGINT,
  CHECK (caller_user_id <> callee_user_id),
  UNIQUE(caller_user_id, client_call_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS call_sessions_one_active_per_user
  ON call_sessions(caller_user_id) WHERE state IN ('ringing','connecting');
CREATE UNIQUE INDEX IF NOT EXISTS call_sessions_one_active_per_callee
  ON call_sessions(callee_user_id) WHERE state IN ('ringing','connecting');
CREATE INDEX IF NOT EXISTS call_sessions_room_created
  ON call_sessions(room_id, created_at DESC);

-- Cross-role uniqueness: a participant can have only one active call whether caller or callee.
CREATE TABLE IF NOT EXISTS call_active_participants (
  user_id TEXT PRIMARY KEY REFERENCES accounts(user_id) ON DELETE CASCADE,
  call_id TEXT NOT NULL REFERENCES call_sessions(call_id) ON DELETE CASCADE,
  UNIQUE(user_id, call_id)
);
CREATE INDEX IF NOT EXISTS call_active_participants_call ON call_active_participants(call_id);

CREATE TABLE IF NOT EXISTS call_signals (
  call_id TEXT NOT NULL REFERENCES call_sessions(call_id) ON DELETE CASCADE,
  sequence BIGINT NOT NULL,
  sender_user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  signal_type TEXT NOT NULL CHECK (signal_type IN ('offer','answer','ice')),
  payload JSONB NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY(call_id, sequence)
);
CREATE INDEX IF NOT EXISTS call_signals_call_created ON call_signals(call_id, sequence);

CREATE TABLE IF NOT EXISTS call_signal_cursors (
  call_id TEXT NOT NULL REFERENCES call_sessions(call_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  last_sequence BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY(call_id, user_id)
);
