-- Схема PoC, версия 0.6.0-alpha.1. Единственный источник правды для таблиц PoC (C-13).
-- Секреты (токены, коды восстановления) хранятся только как ключевые хэши (C-08).

CREATE TABLE accounts (
  user_id TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL
);

CREATE TABLE devices (
  device_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts (user_id),
  device_id TEXT NOT NULL,
  label TEXT,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE tokens (
  token_hash TEXT PRIMARY KEY,
  device_key TEXT NOT NULL REFERENCES devices (device_key) ON DELETE CASCADE
);

CREATE TABLE pins (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  pin_hash TEXT NOT NULL,
  failed INTEGER NOT NULL DEFAULT 0,
  locked_until BIGINT
);

CREATE TABLE recoveries (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  code_hash TEXT NOT NULL,
  not_before BIGINT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE one_time_keys (
  device_key TEXT NOT NULL REFERENCES devices (device_key) ON DELETE CASCADE,
  name TEXT NOT NULL,
  value JSONB NOT NULL,
  PRIMARY KEY (device_key, name)
);

-- Дедупликация отправки (C-05): отправка с одним номером от одного устройства принимается один раз.
CREATE TABLE sends (
  sender_key TEXT NOT NULL,
  type TEXT NOT NULL,
  txn TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (sender_key, type, txn)
);

-- Очередь устройства (C-05, C-20): события доставки и сигналы. Состав устройств и беседы
-- хранятся одной записью на ключ (dedupe_key): повторное изменение заменяет запись.
CREATE SEQUENCE inbox_seq;
CREATE TABLE inbox (
  id BIGINT PRIMARY KEY DEFAULT nextval('inbox_seq'),
  device_key TEXT NOT NULL REFERENCES devices (device_key) ON DELETE CASCADE,
  stream TEXT NOT NULL CHECK (stream IN ('to_device', 'security', 'device_list', 'room', 'calls')),
  dedupe_key TEXT,
  body JSONB NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE UNIQUE INDEX inbox_dedupe ON inbox (device_key, stream, dedupe_key);
CREATE INDEX inbox_by_device ON inbox (device_key, id);

-- Счётчики защиты входа (D7): пара «адрес и логин», адрес, логин. Жёсткой блокировки логина нет.
CREATE TABLE login_throttle (
  key TEXT PRIMARY KEY,
  failed INTEGER NOT NULL DEFAULT 0,
  window_start BIGINT NOT NULL DEFAULT 0,
  blocked_until BIGINT NOT NULL DEFAULT 0
);

-- Запросы подтверждения входа с нового устройства. Код и секрет опроса хранятся как хэши.
CREATE TABLE approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts (user_id),
  device_id TEXT NOT NULL,
  label TEXT,
  platform TEXT,
  code_hash TEXT NOT NULL,
  poll_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'denied', 'expired', 'consumed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX approvals_by_user ON approvals (user_id, status);

-- Восстановление (D1, D5, D8): запрос с кодом, окно 48 часов, проверка входа, лимиты.
-- Всё в базе, чтобы перезапуск сервера не отменял окно и не снимал блокировки.
CREATE TABLE recovery (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  req_status TEXT,
  req_started_at BIGINT NOT NULL DEFAULT 0,
  req_expires_at BIGINT NOT NULL DEFAULT 0,
  req_code_hash TEXT,
  req_attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at BIGINT,
  window_key_reset_at BIGINT,
  window_previous_hash TEXT,
  identity_check BOOLEAN NOT NULL DEFAULT FALSE,
  identity_code_hash TEXT,
  identity_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until BIGINT NOT NULL DEFAULT 0,
  starts JSONB NOT NULL DEFAULT '[]',
  req_link_hash TEXT,
  req_link_confirmed BOOLEAN NOT NULL DEFAULT FALSE
);

-- Публичные ключи устройства (их загружает само устройство).
CREATE TABLE device_keys (
  device_key TEXT PRIMARY KEY REFERENCES devices (device_key) ON DELETE CASCADE,
  body JSONB NOT NULL
);

-- Общие счётчики. event_seq — номер последнего события беседы: по нему режется история вступающих (C-07).
CREATE TABLE counters (
  name TEXT PRIMARY KEY,
  value BIGINT NOT NULL
);
INSERT INTO counters (name, value) VALUES ('event_seq', 0);

-- Беседы: владелец, участники, администраторы и номер, с которого участник видит историю.
CREATE TABLE rooms (
  room_id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES accounts (user_id),
  name TEXT,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  join_policy TEXT NOT NULL DEFAULT 'approval' CHECK (join_policy IN ('approval', 'open')),
  description TEXT NOT NULL DEFAULT '',
  background_color TEXT,
  avatar_asset_id TEXT,
  cover_asset_id TEXT,
  background_asset_id TEXT
);

CREATE TABLE room_members (
  id BIGSERIAL PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts (user_id),
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  joined_seq BIGINT NOT NULL,
  capabilities TEXT[] NOT NULL DEFAULT '{}',
  read_seq BIGINT NOT NULL DEFAULT 0,
  UNIQUE (room_id, user_id)
);

-- Заявки на вступление в публичную группу. Одна заявка на пару «группа и пользователь».
CREATE TABLE join_requests (
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts (user_id),
  created_at BIGINT NOT NULL,
  PRIMARY KEY (room_id, user_id)
);

-- Ссылки-приглашения: в базе только хэш токена. Лимит вступлений и срок проверяются при каждом использовании.
CREATE TABLE invites (
  invite_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES accounts (user_id),
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  max_uses INTEGER,
  uses INTEGER NOT NULL DEFAULT 0,
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  revoked BOOLEAN NOT NULL DEFAULT FALSE
);

-- Файлы оформления. Приватная группа: зашифрованные байты, которые сервер не читает. Публичная: открытые изображения.
CREATE TABLE group_assets (
  asset_id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('avatar', 'cover', 'background', 'sticker')),
  content_type TEXT NOT NULL,
  encrypted BOOLEAN NOT NULL,
  size_bytes INTEGER NOT NULL,
  data BYTEA NOT NULL,
  shortcode TEXT,
  created_by TEXT NOT NULL REFERENCES accounts (user_id),
  created_at BIGINT NOT NULL
);
ALTER TABLE rooms ADD CONSTRAINT rooms_avatar_asset_fk FOREIGN KEY (avatar_asset_id) REFERENCES group_assets (asset_id) ON DELETE SET NULL;
ALTER TABLE rooms ADD CONSTRAINT rooms_cover_asset_fk FOREIGN KEY (cover_asset_id) REFERENCES group_assets (asset_id) ON DELETE SET NULL;
ALTER TABLE rooms ADD CONSTRAINT rooms_background_asset_fk FOREIGN KEY (background_asset_id) REFERENCES group_assets (asset_id) ON DELETE SET NULL;

-- События бесед: только шифротекст, как и раньше.
CREATE TABLE room_events (
  seq BIGINT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  sender TEXT NOT NULL,
  origin_ts BIGINT NOT NULL,
  type TEXT NOT NULL,
  content JSONB NOT NULL
);
CREATE INDEX room_events_by_room ON room_events (room_id, seq);

-- Телефон аккаунта (D5): номер и проверка кодом из SMS. Один подтверждённый номер — один аккаунт.
CREATE TABLE phones (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  phone TEXT,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  code_hash TEXT,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  code_expires_at BIGINT NOT NULL DEFAULT 0,
  sends JSONB NOT NULL DEFAULT '[]'
);
CREATE UNIQUE INDEX phones_verified_unique ON phones (phone) WHERE verified;

-- Счётчики запросов по окнам времени (D5): регистрация с адреса, восстановление с адреса, SMS на номер.
CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start BIGINT NOT NULL,
  hits INTEGER NOT NULL
);

-- Профиль аккаунта (этап 1 модели): подтверждённая почта и никнейм. Почта другим не показывается.
CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  email TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT TRUE,
  nickname TEXT NOT NULL,
  created_at BIGINT NOT NULL DEFAULT 0,
  locale TEXT NOT NULL DEFAULT 'hy' CHECK (locale IN ('hy', 'ru', 'en'))
);
CREATE UNIQUE INDEX profiles_email_verified ON profiles (lower(email)) WHERE email_verified;
CREATE UNIQUE INDEX profiles_nickname ON profiles (lower(nickname));

-- Коды подтверждения почты при регистрации и одноразовые токены регистрации.
CREATE TABLE email_codes (
  email TEXT PRIMARY KEY,
  locale TEXT NOT NULL DEFAULT 'hy' CHECK (locale IN ('hy', 'ru', 'en')),
  code_hash TEXT,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  code_expires_at BIGINT NOT NULL DEFAULT 0,
  token_hash TEXT,
  token_expires_at BIGINT NOT NULL DEFAULT 0
);

-- Связи с внешними аккаунтами (этап 2): Google и Apple. Один внешний аккаунт — один аккаунт InOne.
CREATE TABLE provider_links (
  provider TEXT NOT NULL,
  sub TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES accounts (user_id),
  email TEXT NOT NULL,
  linked_at BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, sub),
  CONSTRAINT provider_links_user_provider UNIQUE (user_id, provider)
);

-- Короткоживущие одноразовые токены: nonce, билет регистрации, подтверждение входа через провайдера.
CREATE TABLE auth_tokens (
  kind TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  user_id TEXT,
  payload TEXT,
  expires_at BIGINT NOT NULL,
  PRIMARY KEY (kind, token_hash)
);

-- Запасная почта аккаунта (необязательна, подтверждённая): один адрес — один аккаунт.
CREATE TABLE backup_emails (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  email TEXT NOT NULL,
  created_at BIGINT NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX backup_emails_email ON backup_emails (lower(email));

-- Отложенный вход с нового устройства, когда в аккаунте нет активных устройств (решение владельца: 48 часов для аккаунта только с почтой).
CREATE TABLE device_waits (
  user_id TEXT NOT NULL REFERENCES accounts (user_id),
  device_id TEXT NOT NULL,
  label TEXT,
  platform TEXT,
  activate_at BIGINT NOT NULL,
  cancel_hash TEXT NOT NULL,
  created_at BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, device_id)
);

-- Код отмены восстановления: уходит на все адреса аккаунта, действует, пока открыто окно (48 часов).
CREATE TABLE recovery_cancel_codes (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id),
  code_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL
);

-- Открытый ключ устройства для биометрического подтверждения (этап 2б). Закрытый ключ не покидает устройство.
CREATE TABLE device_signing_keys (
  device_key TEXT PRIMARY KEY REFERENCES devices (device_key),
  public_jwk TEXT NOT NULL,
  created_at BIGINT NOT NULL DEFAULT 0
);

-- Separate from biometric signing keys; retained after revocation for assigned cleanup operations.
CREATE TABLE device_cleanup_signing_keys (
  device_key TEXT PRIMARY KEY,
  key_id TEXT NOT NULL UNIQUE CHECK (length(key_id) BETWEEN 32 AND 128 AND key_id !~ '[^A-Za-z0-9_-]'),
  public_jwk TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

-- Ключевые пакеты MLS (см. migrations/0007-mls-key-packages.sql).
CREATE TABLE mls_key_packages (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  package BYTEA NOT NULL,
  created_at BIGINT NOT NULL,
  consumed_at BIGINT
);
CREATE INDEX mls_key_packages_available ON mls_key_packages (user_id, device_id, id) WHERE consumed_at IS NULL;

-- Номер телефона принадлежит одному аккаунту (см. migrations/0008-phone-unique.sql).
CREATE UNIQUE INDEX phones_phone_unique ON phones (phone) WHERE phone IS NOT NULL;

-- Группы MLS (см. migrations/0009-mls-groups.sql).
-- Первичный ключ (room_id, epoch) не даёт двум коммитам занять одну эпоху даже при гонке запросов.
CREATE TABLE mls_groups (
  room_id TEXT PRIMARY KEY REFERENCES rooms (room_id) ON DELETE CASCADE,
  epoch BIGINT NOT NULL DEFAULT 0
);
CREATE TABLE mls_commits (
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  epoch BIGINT NOT NULL,
  sender_id TEXT NOT NULL,
  commit BYTEA NOT NULL,
  changes JSONB,
  welcome_recipients JSONB,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (room_id, epoch)
);
CREATE TABLE mls_welcomes (
  id BIGSERIAL PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  epoch BIGINT NOT NULL,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  welcome BYTEA NOT NULL,
  created_at BIGINT NOT NULL,
  acked_at BIGINT
);
CREATE INDEX mls_welcomes_pending ON mls_welcomes (user_id, device_id) WHERE acked_at IS NULL;

-- Типы комнат и уникальность названий каналов (см. migrations/0010-channels.sql).
-- Название группы может повторяться: индекс только для каналов.
ALTER TABLE rooms ADD COLUMN kind TEXT NOT NULL DEFAULT 'group' CHECK (kind IN ('group', 'channel'));
ALTER TABLE rooms ADD CONSTRAINT rooms_channel_has_name CHECK (kind = 'group' OR name IS NOT NULL);
CREATE UNIQUE INDEX rooms_channel_name_unique ON rooms ((lower(regexp_replace(name, '\s+', ' ', 'g')))) WHERE kind = 'channel';


-- Резервный ключевой пакет (см. migrations/0011-last-resort.sql).
ALTER TABLE mls_key_packages ADD COLUMN last_resort BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX mls_key_packages_last_resort ON mls_key_packages (user_id, device_id) WHERE last_resort;

-- Отозванные устройства в группах MLS (см. migrations/0012-device-removals.sql).
CREATE TABLE mls_device_removals (
  id BIGSERIAL PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  done_at BIGINT,
  UNIQUE (room_id, user_id, device_id)
);

-- Идентификаторы сообщений клиента (см. migrations/0013-client-message-id.sql).
CREATE TABLE mls_client_messages (
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  client_message_id TEXT NOT NULL,
  seq BIGINT NOT NULL,
  PRIMARY KEY (room_id, user_id, client_message_id)
);

-- Резервирование повтора (см. migrations/0014-client-message-reserve.sql).
ALTER TABLE mls_client_messages ALTER COLUMN seq DROP NOT NULL;

-- Сессии (см. migrations/0015-sessions.sql).
ALTER TABLE tokens ADD COLUMN expires_at BIGINT NOT NULL DEFAULT 0;
CREATE TABLE refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  device_key TEXT NOT NULL REFERENCES devices (device_key) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  used_at BIGINT
);

-- Файлы (см. migrations/0016-files.sql).
CREATE TABLE files (
  file_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  owner_device_id TEXT NOT NULL DEFAULT '',
  room_id TEXT REFERENCES rooms (room_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  size BIGINT NOT NULL,
  sha256 TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  completed_at BIGINT
);
CREATE INDEX files_status_created ON files (status, created_at);

-- Push-токены устройств (см. migrations/0017-push.sql).
CREATE TABLE push_tokens (
  device_key TEXT PRIMARY KEY REFERENCES devices (device_key) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  token TEXT,
  token_ciphertext BYTEA,
  token_iv BYTEA,
  token_tag BYTEA,
  identifier_kind TEXT NOT NULL DEFAULT 'legacy' CHECK (identifier_kind IN ('fid', 'legacy')),
  updated_at BIGINT NOT NULL
);

-- Durable push outbox, deliberately separate from Email Delivery.
CREATE TABLE IF NOT EXISTS push_deliveries (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key CHAR(64) NOT NULL UNIQUE,
  device_key TEXT NOT NULL REFERENCES devices (device_key) ON DELETE CASCADE,
  payload_ciphertext BYTEA NOT NULL,
  payload_iv BYTEA NOT NULL,
  payload_tag BYTEA NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'failed', 'provider_accepted', 'dead', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  provider_message_id TEXT,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  provider_accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  CHECK ((status = 'processing') = (locked_at IS NOT NULL AND locked_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS push_deliveries_ready ON push_deliveries (available_at, id) WHERE status IN ('queued', 'failed');
CREATE INDEX IF NOT EXISTS push_deliveries_stale ON push_deliveries (locked_at, id) WHERE status = 'processing';
CREATE INDEX IF NOT EXISTS push_deliveries_device ON push_deliveries (device_key, status, id);

-- Флаги функций (см. migrations/0018-flags.sql).
CREATE TABLE feature_flags (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE flag_changes (
  id BIGSERIAL PRIMARY KEY,
  key TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT NOT NULL,
  actor TEXT NOT NULL,
  reason TEXT NOT NULL,
  changed_at BIGINT NOT NULL
);

-- Отметки доставки (см. migrations/0019-delivery-marks.sql).
CREATE TABLE delivery_marks (
  device_key TEXT NOT NULL REFERENCES devices (device_key) ON DELETE CASCADE,
  stream TEXT NOT NULL,
  delivered BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (device_key, stream)
);

-- Организации (см. migrations/0020-organizations.sql).
-- Существующие комнаты переходят в организацию по умолчанию; существующие аккаунты становятся её участниками.
CREATE TABLE organizations (
  org_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_by TEXT REFERENCES accounts (user_id),
  created_at BIGINT NOT NULL
);
CREATE TABLE org_members (
  org_id TEXT NOT NULL REFERENCES organizations (org_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  joined_at BIGINT NOT NULL,
  PRIMARY KEY (org_id, user_id)
);
INSERT INTO organizations (org_id, name, status, created_by, created_at) VALUES ('org-default', 'Основная', 'approved', NULL, 0);
INSERT INTO org_members (org_id, user_id, role, joined_at) SELECT 'org-default', user_id, 'member', 0 FROM accounts;
ALTER TABLE rooms ADD COLUMN org_id TEXT NOT NULL DEFAULT 'org-default' REFERENCES organizations (org_id);

-- Заявки на создание организации (см. migrations/0021-org-requests.sql).
CREATE TABLE platform_roles (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin'))
);
CREATE TABLE org_requests (
  request_id TEXT PRIMARY KEY,
  applicant_id TEXT NOT NULL REFERENCES accounts (user_id),
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  org_id TEXT REFERENCES organizations (org_id),
  created_at BIGINT NOT NULL,
  decided_at BIGINT,
  decided_by TEXT REFERENCES accounts (user_id)
);
CREATE TABLE org_request_documents (
  doc_id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES org_requests (request_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL DEFAULT 'document.bin',
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size BIGINT NOT NULL,
  sha256 TEXT NOT NULL,
  object_key TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES accounts (user_id),
  created_at BIGINT NOT NULL
);
CREATE TABLE org_request_log (
  id BIGSERIAL PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES org_requests (request_id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'document', 'view', 'approve', 'reject')),
  at BIGINT NOT NULL
);

-- Настройки организации (см. migrations/0022-org-settings.sql).
-- Настройки организации (шаг 5.5): лимит группы, каналы, квота файлов; журнал изменений.
CREATE TABLE org_settings (
  org_id TEXT PRIMARY KEY REFERENCES organizations (org_id) ON DELETE CASCADE,
  max_group_members INTEGER,
  channels_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  file_quota_bytes BIGINT
);
CREATE TABLE org_settings_log (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations (org_id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('maxGroupMembers', 'channelsEnabled', 'fileQuotaBytes')),
  old_value TEXT,
  new_value TEXT,
  at BIGINT NOT NULL
);

-- Связи между организациями (см. migrations/0023-org-links.sql).
-- Связи между организациями (шаг 5.6): по умолчанию закрыты; открываются предложением одной стороны и согласием другой.
CREATE TABLE org_links (
  link_id TEXT PRIMARY KEY,
  org_a TEXT NOT NULL REFERENCES organizations (org_id) ON DELETE CASCADE,
  org_b TEXT NOT NULL REFERENCES organizations (org_id) ON DELETE CASCADE,
  proposed_by_org TEXT NOT NULL REFERENCES organizations (org_id),
  status TEXT NOT NULL CHECK (status IN ('proposed', 'active', 'revoked')),
  proposed_by TEXT NOT NULL REFERENCES accounts (user_id),
  decided_by TEXT REFERENCES accounts (user_id),
  created_at BIGINT NOT NULL,
  decided_at BIGINT,
  CHECK (org_a < org_b),
  UNIQUE (org_a, org_b)
);

-- Журнал действий администраторов (см. migrations/0024-admin-actions.sql).
-- Журнал действий администраторов (шаг 5.7): участники, роли, связи, настройки организаций и роли платформы.
CREATE TABLE admin_action_log (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT REFERENCES organizations (org_id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('member_add', 'member_remove', 'role_change', 'member_leave', 'link_propose', 'link_accept', 'link_revoke', 'setting_change', 'platform_role_set', 'platform_role_remove')),
  target TEXT,
  detail TEXT,
  at BIGINT NOT NULL
);

-- Durable MLS KeyPackage claim results (см. migrations/0026-mls-key-package-claim-replay.sql).
CREATE TABLE mls_key_package_claims (
  target_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  requester_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  requester_device_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  room_id TEXT REFERENCES rooms (room_id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved', 'committed', 'released')),
  result JSONB,
  created_at BIGINT NOT NULL,
  committed_at BIGINT,
  released_at BIGINT,
  PRIMARY KEY (target_user_id, requester_user_id, requester_device_id, claim_id)
);
CREATE INDEX mls_key_package_claims_created ON mls_key_package_claims (created_at);
CREATE INDEX mls_key_package_claims_room_state ON mls_key_package_claims (room_id, state);

-- A membership commit retry must resolve to the exact accepted epoch.
CREATE TABLE IF NOT EXISTS mls_commit_operations (
  room_id TEXT NOT NULL REFERENCES rooms (room_id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  client_operation_id TEXT NOT NULL CHECK (client_operation_id ~ '^[A-Za-z0-9_-]{16,128}$'),
  request_fingerprint CHAR(64) NOT NULL CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'),
  resulting_epoch BIGINT NOT NULL CHECK (resulting_epoch >= 1),
  created_at BIGINT NOT NULL,
  PRIMARY KEY (room_id, sender_id, device_id, client_operation_id)
);
CREATE INDEX IF NOT EXISTS mls_commit_operations_created
  ON mls_commit_operations (created_at);

-- Durable encrypted email delivery queue (0029).
CREATE TABLE IF NOT EXISTS email_deliveries (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key CHAR(64) NOT NULL UNIQUE,
  payload_fingerprint CHAR(64) NOT NULL,
  payload_ciphertext BYTEA NOT NULL,
  payload_iv BYTEA NOT NULL,
  payload_tag BYTEA NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'sent', 'dead')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  provider_message_id TEXT,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours'),
  CHECK ((status = 'processing') = (locked_at IS NOT NULL AND locked_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS email_deliveries_ready
  ON email_deliveries (available_at, id)
  WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS email_deliveries_stale
  ON email_deliveries (locked_at, id)
  WHERE status = 'processing';


-- Stage 4 schema baseline: same definitions as migrations 0034 and 0035.
CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx
  ON rate_limits (window_start);
CREATE INDEX IF NOT EXISTS login_throttle_expiry_idx
  ON login_throttle (window_start, blocked_until);
ALTER TABLE push_deliveries
  ADD COLUMN IF NOT EXISTS registration_generation CHAR(64);
CREATE INDEX IF NOT EXISTS push_deliveries_registration_generation_idx
  ON push_deliveries (device_key, registration_generation, status);

-- Stage 4 organization purge ledger baseline (0036).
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
  cleanup_fetched_at BIGINT,
  completed_at BIGINT,
  PRIMARY KEY (operation_id, device_key)
);
CREATE INDEX IF NOT EXISTS org_purge_device_acks_pending
  ON org_purge_device_acks (device_key, operation_id)
  WHERE state = 'pending';

-- Short-lived challenges are stored by hash and consumed exactly once.
CREATE TABLE org_purge_cleanup_challenges (
  challenge_hash TEXT PRIMARY KEY CHECK (length(challenge_hash) = 64 AND challenge_hash !~ '[^a-f0-9]'),
  key_id TEXT NOT NULL REFERENCES device_cleanup_signing_keys (key_id) ON DELETE CASCADE,
  device_key TEXT NOT NULL,
  operation_id TEXT REFERENCES org_purge_operations (operation_id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('list', 'fetch', 'ack')),
  nonce TEXT NOT NULL CHECK (length(nonce) BETWEEN 32 AND 128),
  issued_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL CHECK (expires_at > issued_at),
  consumed_at BIGINT
);
CREATE INDEX org_purge_cleanup_challenges_expiry ON org_purge_cleanup_challenges (expires_at);
CREATE INDEX org_purge_cleanup_challenges_assignment ON org_purge_cleanup_challenges (device_key, operation_id, purpose);

-- At most one unfinished removal for an organization/account pair.
CREATE UNIQUE INDEX IF NOT EXISTS org_purge_one_active_per_target
  ON org_purge_operations (org_id, target_user_id)
  WHERE state IN ('awaiting_mls', 'awaiting_device_purge');


-- DirectConversation V2 aggregate foundation (migration 0039).
-- DirectConversation V2 aggregate foundation.
-- Backing rooms are private, non-organization group rows and remain opaque to public APIs.
CREATE TABLE direct_conversations (
  conversation_id TEXT PRIMARY KEY
    CHECK (conversation_id ~ '^dc_[A-Za-z0-9_-]{16,128}$'),
  state TEXT NOT NULL DEFAULT 'creating'
    CHECK (state IN ('creating', 'active', 'closing', 'closed')),
  binding_generation BIGINT NOT NULL DEFAULT 1 CHECK (binding_generation > 0),
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  closed_at BIGINT,
  CHECK ((state = 'closed') = (closed_at IS NOT NULL))
);

CREATE TABLE direct_conversation_members (
  conversation_id TEXT NOT NULL
    REFERENCES direct_conversations (conversation_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'active'
    CHECK (state IN ('active', 'removed', 'blocked')),
  joined_at BIGINT NOT NULL,
  removed_at BIGINT,
  PRIMARY KEY (conversation_id, user_id),
  CHECK ((state = 'active') = (removed_at IS NULL))
);
CREATE INDEX direct_conversation_members_by_user
  ON direct_conversation_members (user_id, conversation_id)
  WHERE state = 'active';

CREATE TABLE direct_conversation_backings (
  conversation_id TEXT PRIMARY KEY
    REFERENCES direct_conversations (conversation_id) ON DELETE CASCADE,
  room_id TEXT NOT NULL UNIQUE
    REFERENCES rooms (room_id) ON DELETE RESTRICT,
  binding_generation BIGINT NOT NULL CHECK (binding_generation > 0),
  created_at BIGINT NOT NULL
);

-- A backing room cannot be an organization room, channel, or public room.
-- The direct membership table remains the authoritative authorization source.
CREATE FUNCTION enforce_direct_conversation_backing_room()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  backing RECORD;
BEGIN
  SELECT kind, visibility, org_id, owner
    INTO backing
    FROM rooms
   WHERE room_id = NEW.room_id
   FOR SHARE;
  IF NOT FOUND
     OR backing.kind <> 'group'
     OR backing.visibility <> 'private'
     OR backing.org_id <> 'org-default' THEN
    RAISE EXCEPTION 'invalid direct conversation backing'
      USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM direct_conversation_members member
     WHERE member.conversation_id = NEW.conversation_id
       AND member.user_id = backing.owner
       AND member.state = 'active'
     FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'direct conversation owner must be an active member'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER direct_conversation_backing_room_guard
BEFORE INSERT OR UPDATE OF conversation_id, room_id, binding_generation
ON direct_conversation_backings
FOR EACH ROW
EXECUTE FUNCTION enforce_direct_conversation_backing_room();

-- Once a room is a direct backing, its generic room classification cannot be widened.
CREATE FUNCTION protect_direct_conversation_backing_room()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM direct_conversation_backings backing
     WHERE backing.room_id = OLD.room_id
  ) AND (
    NEW.room_id <> OLD.room_id
    OR NEW.kind <> 'group'
    OR NEW.visibility <> 'private'
    OR NEW.org_id <> 'org-default'
    OR NEW.owner <> OLD.owner
  ) THEN
    RAISE EXCEPTION 'direct conversation backing is immutable'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER direct_conversation_room_immutable_guard
BEFORE UPDATE OF room_id, kind, visibility, org_id, owner
ON rooms
FOR EACH ROW
EXECUTE FUNCTION protect_direct_conversation_backing_room();


-- The room owner must remain an active direct member for the lifetime of the backing.
CREATE FUNCTION protect_direct_conversation_backing_owner_membership()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1
        FROM direct_conversation_backings backing
        JOIN rooms ON rooms.room_id = backing.room_id
       WHERE backing.conversation_id = OLD.conversation_id
         AND rooms.owner = OLD.user_id
    ) THEN
      RAISE EXCEPTION 'cannot remove direct conversation backing owner'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF (NEW.conversation_id <> OLD.conversation_id OR NEW.user_id <> OLD.user_id OR NEW.state <> 'active') AND EXISTS (
    SELECT 1
      FROM direct_conversation_backings backing
      JOIN rooms ON rooms.room_id = backing.room_id
     WHERE backing.conversation_id = OLD.conversation_id
       AND rooms.owner = OLD.user_id
  ) THEN
    RAISE EXCEPTION 'cannot deactivate direct conversation backing owner'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER direct_conversation_owner_membership_guard
BEFORE UPDATE OF conversation_id, user_id, state OR DELETE
ON direct_conversation_members
FOR EACH ROW
EXECUTE FUNCTION protect_direct_conversation_backing_owner_membership();

-- Feed media processing state and durable worker leases.
-- Fencing tokens are monotonically incremented per job and are never reset.
CREATE TABLE IF NOT EXISTS feed_media (
  media_id TEXT PRIMARY KEY CHECK (media_id ~ '^[a-f0-9]{32}$'),
  owner_id TEXT NOT NULL REFERENCES accounts (user_id),
  owner_device_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'video')),
  processing_status TEXT NOT NULL DEFAULT 'quarantined'
    CHECK (processing_status IN ('quarantined', 'processing', 'ready', 'rejected', 'deleting', 'deleted')),
  quarantine_object_key TEXT NOT NULL UNIQUE,
  artifact_manifest JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(artifact_manifest) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  ready_at TIMESTAMPTZ,
  source_byte_length BIGINT,
  source_sha256 TEXT,
  CONSTRAINT feed_media_source_receipt_check CHECK (
    (source_byte_length IS NULL AND source_sha256 IS NULL)
    OR (
      source_byte_length IS NOT NULL
      AND source_sha256 IS NOT NULL
      AND source_byte_length > 0
      AND source_byte_length <= 9007199254740991
      AND source_sha256 ~ '^[a-f0-9]{64}$'
    )
  ),
  CHECK (processing_status <> 'ready' OR ready_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS feed_media_jobs (
  job_id TEXT PRIMARY KEY CHECK (job_id ~ '^[a-f0-9]{32}$'),
  media_id TEXT NOT NULL UNIQUE REFERENCES feed_media (media_id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'queued'
    CHECK (state IN ('queued', 'processing', 'ready', 'failed', 'cancelled')),
  fencing_token BIGINT NOT NULL DEFAULT 0 CHECK (fencing_token >= 0 AND fencing_token <= 9007199254740991),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((lease_owner IS NULL) = (lease_expires_at IS NULL)),
  CHECK (state = 'processing' OR (lease_owner IS NULL AND lease_expires_at IS NULL))
);

CREATE INDEX IF NOT EXISTS feed_media_jobs_claimable
  ON feed_media_jobs (state, lease_expires_at, created_at)
  WHERE state IN ('queued', 'processing');

CREATE INDEX IF NOT EXISTS feed_media_owner_created
  ON feed_media (owner_id, created_at DESC, media_id DESC);

CREATE INDEX IF NOT EXISTS feed_media_jobs_dispatch
  ON feed_media_jobs (created_at, job_id)
  WHERE state = 'queued';

-- Contact Card share registry (migration 0038).
-- Contact Card share registry. Raw share tokens are never persisted.
-- The owner is the authenticated actor who issued the share. subject_id is opaque and
-- polymorphic; authorization for user/org subjects is checked against canonical stores.
CREATE TABLE contact_card_shares (
  share_id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('user', 'organization')),
  subject_id TEXT NOT NULL,
  context TEXT NOT NULL CHECK (context IN ('personal', 'business', 'organization')),
  channel TEXT NOT NULL CHECK (channel IN ('qr', 'nfc', 'link', 'bluetooth')),
  organization_id TEXT REFERENCES organizations (org_id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE
    CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  idempotency_key_hash CHAR(64)
    CHECK (idempotency_key_hash IS NULL OR idempotency_key_hash ~ '^[0-9a-f]{64}$'),
  request_fingerprint CHAR(64)
    CHECK (request_fingerprint IS NULL OR request_fingerprint ~ '^[0-9a-f]{64}$'),
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  revoked_at BIGINT,
  CHECK (expires_at > created_at),
  CHECK ((idempotency_key_hash IS NULL) = (request_fingerprint IS NULL)),
  CHECK (
    (context = 'personal' AND subject_type = 'user' AND organization_id IS NULL)
    OR
    (context = 'business' AND subject_type = 'user' AND organization_id IS NOT NULL)
    OR
    (context = 'organization' AND subject_type = 'organization'
      AND organization_id IS NOT NULL AND subject_id = organization_id)
  )
);

CREATE UNIQUE INDEX contact_card_shares_owner_idempotency
  ON contact_card_shares (owner_user_id, idempotency_key_hash)
  WHERE idempotency_key_hash IS NOT NULL;

CREATE INDEX contact_card_shares_owner_active
  ON contact_card_shares (owner_user_id, created_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX contact_card_shares_subject_active
  ON contact_card_shares (subject_type, subject_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE INDEX contact_card_shares_expiry
  ON contact_card_shares (expires_at)
  WHERE revoked_at IS NULL;

-- Contact Card owner-controlled publication model.
-- All publication flags default to false. Existing profile/phone values are never
-- implicitly made public. Public IDs are independent opaque values, not account IDs.

CREATE TABLE contact_card_user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES accounts (user_id) ON DELETE CASCADE,
  public_id TEXT NOT NULL UNIQUE CHECK (public_id ~ '^[A-Za-z0-9_-]{22}$'),
  share_display_name BOOLEAN NOT NULL DEFAULT FALSE,
  share_inone_id BOOLEAN NOT NULL DEFAULT FALSE,
  headline TEXT CHECK (headline IS NULL OR char_length(headline) <= 120),
  share_headline BOOLEAN NOT NULL DEFAULT FALSE,
  organization_name TEXT CHECK (organization_name IS NULL OR char_length(organization_name) <= 120),
  share_organization_name BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT CHECK (description IS NULL OR char_length(description) <= 280),
  share_description BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);

CREATE TABLE contact_card_user_methods (
  method_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  method_type TEXT NOT NULL CHECK (method_type IN ('phone', 'email', 'website', 'telegram', 'address')),
  label TEXT CHECK (label IS NULL OR label IN ('work', 'general', 'personal')),
  value TEXT NOT NULL CHECK (char_length(btrim(value)) BETWEEN 1 AND 200),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 1000),
  created_at BIGINT NOT NULL CHECK (created_at >= 0),
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);
CREATE INDEX contact_card_user_methods_owner_order ON contact_card_user_methods (user_id, sort_order, method_id);
CREATE INDEX contact_card_user_methods_public ON contact_card_user_methods (user_id, sort_order, method_id) WHERE is_published = TRUE;

CREATE TABLE contact_card_organization_profiles (
  org_id TEXT PRIMARY KEY REFERENCES organizations (org_id) ON DELETE CASCADE,
  public_id TEXT NOT NULL UNIQUE CHECK (public_id ~ '^[A-Za-z0-9_-]{22}$'),
  headline TEXT CHECK (headline IS NULL OR char_length(headline) <= 120),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 280),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_by_user_id TEXT REFERENCES accounts (user_id) ON DELETE SET NULL,
  published_at BIGINT,
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0),
  CHECK (
    (is_published = FALSE AND published_by_user_id IS NULL AND published_at IS NULL)
    OR
    (is_published = TRUE AND published_by_user_id IS NOT NULL AND published_at IS NOT NULL)
  )
);

CREATE TABLE contact_card_organization_methods (
  method_id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations (org_id) ON DELETE CASCADE,
  method_type TEXT NOT NULL CHECK (method_type IN ('phone', 'email', 'website', 'telegram', 'address')),
  label TEXT CHECK (label IS NULL OR label IN ('work', 'general', 'personal')),
  value TEXT NOT NULL CHECK (char_length(btrim(value)) BETWEEN 1 AND 200),
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 1000),
  created_at BIGINT NOT NULL CHECK (created_at >= 0),
  updated_at BIGINT NOT NULL CHECK (updated_at >= 0)
);
CREATE INDEX contact_card_organization_methods_owner_order ON contact_card_organization_methods (org_id, sort_order, method_id);
CREATE INDEX contact_card_organization_methods_public ON contact_card_organization_methods (org_id, sort_order, method_id) WHERE is_published = TRUE;

-- Separate opaque routing references from the optional, user-visible InOne ID.
-- Public subject references never contain or encode internal account/organization IDs.
ALTER TABLE contact_card_user_profiles
  ADD COLUMN subject_ref TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT
    CHECK (subject_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
CREATE UNIQUE INDEX contact_card_user_profiles_subject_ref
  ON contact_card_user_profiles (subject_ref);

ALTER TABLE contact_card_organization_profiles
  ADD COLUMN subject_ref TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT
    CHECK (subject_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
CREATE UNIQUE INDEX contact_card_organization_profiles_subject_ref
  ON contact_card_organization_profiles (subject_ref);


-- Feed storage quota, reservation and retention ledger (migration 0045).
-- Durable Feed quota reservations and physical-object accounting.
-- Counter changes are performed under row locks by feed-postgres-job-store.
ALTER TABLE feed_media
  ADD COLUMN IF NOT EXISTS quarantine_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terminal_failed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS retention_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cleanup_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cleanup_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'feed_media_terminal_retention_pair'
       AND conrelid = 'feed_media'::regclass
  ) THEN
    ALTER TABLE feed_media ADD CONSTRAINT feed_media_terminal_retention_pair
      CHECK ((terminal_failed_at IS NULL) = (retention_expires_at IS NULL));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS feed_storage_accounts (
  owner_id TEXT PRIMARY KEY REFERENCES accounts (user_id) ON DELETE CASCADE,
  used_bytes BIGINT NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  reserved_bytes BIGINT NOT NULL DEFAULT 0 CHECK (reserved_bytes >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS feed_storage_global (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  used_bytes BIGINT NOT NULL DEFAULT 0 CHECK (used_bytes >= 0),
  reserved_bytes BIGINT NOT NULL DEFAULT 0 CHECK (reserved_bytes >= 0),
  unaccounted_objects BIGINT NOT NULL DEFAULT 0 CHECK (unaccounted_objects >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO feed_storage_global (singleton) VALUES (TRUE) ON CONFLICT (singleton) DO NOTHING;
ALTER TABLE feed_storage_global ADD COLUMN IF NOT EXISTS unaccounted_objects BIGINT NOT NULL DEFAULT 0 CHECK (unaccounted_objects >= 0);

-- Existing receipts are included in the initial physical-byte ledger.
INSERT INTO feed_storage_accounts (owner_id, used_bytes)
SELECT owner_id, SUM(source_byte_length)::BIGINT
  FROM feed_media
 WHERE source_byte_length IS NOT NULL AND quarantine_deleted_at IS NULL
 GROUP BY owner_id
ON CONFLICT (owner_id) DO UPDATE
  SET used_bytes = GREATEST(feed_storage_accounts.used_bytes, EXCLUDED.used_bytes),
      updated_at = clock_timestamp();

UPDATE feed_storage_global
   SET used_bytes = (SELECT COALESCE(SUM(source_byte_length), 0)::BIGINT
                       FROM feed_media
                      WHERE source_byte_length IS NOT NULL
                        AND quarantine_deleted_at IS NULL),
       updated_at = clock_timestamp()
 WHERE singleton = TRUE;

CREATE TABLE IF NOT EXISTS feed_storage_unaccounted_objects (
  media_id TEXT PRIMARY KEY REFERENCES feed_media (media_id) ON DELETE RESTRICT,
  owner_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE CHECK (object_key ~ '^[a-f0-9]{32}$'),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Legacy rows without a trusted byte receipt cannot be charged safely. Keep
-- them visible and fail closed rather than silently treating them as zero bytes.
INSERT INTO feed_storage_unaccounted_objects (media_id, owner_id, object_key)
SELECT media_id, owner_id, quarantine_object_key
  FROM feed_media
 WHERE source_byte_length IS NULL
   AND quarantine_deleted_at IS NULL
ON CONFLICT (media_id) DO NOTHING;

UPDATE feed_storage_global
   SET unaccounted_objects = (SELECT COUNT(*) FROM feed_storage_unaccounted_objects),
       updated_at = clock_timestamp()
 WHERE singleton = TRUE;

CREATE TABLE IF NOT EXISTS feed_upload_reservations (
  reservation_id TEXT PRIMARY KEY CHECK (reservation_id ~ '^[a-f0-9]{32}$'),
  owner_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE CHECK (object_key ~ '^[a-f0-9]{32}$'),
  declared_bytes BIGINT NOT NULL CHECK (declared_bytes > 0 AND declared_bytes <= 9007199254740991),
  idempotency_key_hash TEXT CHECK (idempotency_key_hash IS NULL OR idempotency_key_hash ~ '^[a-f0-9]{64}$'),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'committed', 'cleaning', 'released')),
  media_id TEXT UNIQUE REFERENCES feed_media (media_id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  cleanup_attempts INTEGER NOT NULL DEFAULT 0,
  cleanup_next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CHECK ((state = 'committed') = (media_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS feed_upload_reservations_idempotency
  ON feed_upload_reservations (owner_id, idempotency_key_hash)
  WHERE idempotency_key_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS feed_upload_reservations_expiry
  ON feed_upload_reservations (expires_at, cleanup_next_attempt_at, reservation_id)
  WHERE state IN ('pending', 'cleaning');

CREATE INDEX IF NOT EXISTS feed_media_terminal_cleanup
  ON feed_media (retention_expires_at, cleanup_next_attempt_at, media_id)
  WHERE terminal_failed_at IS NOT NULL AND quarantine_deleted_at IS NULL;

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

-- D06 authenticated in-app notification inbox. Push delivery remains a separate transport outbox.
CREATE TABLE notifications (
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
CREATE INDEX notifications_recipient_created ON notifications (recipient_id, created_at DESC, notification_id DESC);
CREATE INDEX notifications_recipient_unread ON notifications (recipient_id, created_at DESC, notification_id DESC) WHERE read_at IS NULL;
CREATE INDEX notifications_recipient_mentions ON notifications (recipient_id, created_at DESC, notification_id DESC) WHERE mention = TRUE;


-- 0048: per-device ownership for calls and sender-scoped signaling.
ALTER TABLE calls ADD COLUMN IF NOT EXISTS caller_device_id TEXT;
ALTER TABLE calls ADD COLUMN IF NOT EXISTS callee_device_id TEXT;
ALTER TABLE call_signals ADD COLUMN IF NOT EXISTS sender_device_id TEXT;
CREATE INDEX IF NOT EXISTS calls_caller_device_active
  ON calls(caller_id, caller_device_id) WHERE state IN ('ringing','connecting');
CREATE INDEX IF NOT EXISTS calls_callee_device_active
  ON calls(callee_id, callee_device_id) WHERE state IN ('ringing','connecting');


-- 0050: Feed post lifecycle.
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

-- 0051: durable fencing for deleted-post rendition cleanup.
ALTER TABLE feed_post_cleanup_outbox
  ADD COLUMN IF NOT EXISTS lease_owner TEXT,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fencing_token BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error_code TEXT;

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


-- 0052: server-authoritative Feed audience; pre-existing posts default to private.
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


-- Feed comments and likes (migration 0053).
CREATE TABLE feed_comments (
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
CREATE INDEX feed_comments_post_timeline ON feed_comments(post_id, created_at, comment_id) WHERE status = 'active';
CREATE INDEX feed_comments_author_created ON feed_comments(author_id, created_at DESC);
CREATE TABLE feed_post_likes (
  post_id TEXT NOT NULL REFERENCES feed_posts(post_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX feed_post_likes_user_created ON feed_post_likes(user_id, created_at DESC);
ALTER TABLE notifications ALTER COLUMN source_event_seq DROP NOT NULL;
ALTER TABLE notifications ADD COLUMN source_key TEXT;
ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN ('room_message', 'feed_comment'));
ALTER TABLE notifications DROP CONSTRAINT notifications_target_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_target_type_check CHECK (target_type IN ('room', 'feed_post'));
CREATE UNIQUE INDEX notifications_recipient_source_key_unique ON notifications(recipient_id, source_key) WHERE source_key IS NOT NULL;
CREATE INDEX notifications_feed_post_target ON notifications(target_id, recipient_id, created_at DESC) WHERE target_type = 'feed_post';
ALTER TABLE notifications ADD CONSTRAINT notifications_source_target_kind_check CHECK (
  (type = 'room_message' AND target_type = 'room' AND source_event_seq IS NOT NULL AND source_key IS NULL)
  OR
  (type = 'feed_comment' AND target_type = 'feed_post' AND source_event_seq IS NULL AND source_key IS NOT NULL)
);

-- 0054: encrypted provider configuration and append-only redacted audit.
-- PA-05 provider authentication configuration. Secrets are AES-256-GCM ciphertext only.
CREATE TABLE provider_auth_configs (
  provider TEXT PRIMARY KEY CHECK (provider IN ('google', 'apple')),
  client_ids TEXT[] NOT NULL CHECK (cardinality(client_ids) BETWEEN 1 AND 10),
  client_ids_by_platform JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(client_ids_by_platform) = 'object'),
  secret_ciphertext BYTEA NOT NULL,
  secret_nonce BYTEA NOT NULL CHECK (octet_length(secret_nonce) = 12),
  secret_auth_tag BYTEA NOT NULL CHECK (octet_length(secret_auth_tag) = 16),
  encryption_key_id TEXT NOT NULL CHECK (encryption_key_id ~ '^[A-Za-z0-9_-]{1,32}$'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  saved_by TEXT NOT NULL,
  saved_at BIGINT NOT NULL,
  validated_at BIGINT,
  validation_result TEXT CHECK (validation_result IN ('passed', 'failed')),
  validation_scope TEXT,
  updated_at BIGINT NOT NULL,
  CHECK ((validated_at IS NULL AND validation_result IS NULL AND validation_scope IS NULL)
    OR (validated_at IS NOT NULL AND validation_result IS NOT NULL AND validation_scope IS NOT NULL))
);
CREATE TABLE provider_auth_config_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('saved', 'validation_passed', 'validation_failed', 'disabled', 'enable_blocked')),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure')),
  detail TEXT NOT NULL CHECK (char_length(detail) <= 160),
  at BIGINT NOT NULL
);
CREATE INDEX provider_auth_config_audit_provider_at ON provider_auth_config_audit(provider, audit_id DESC);
CREATE OR REPLACE FUNCTION prevent_provider_auth_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'provider authentication audit is append-only';
END $$;
CREATE TRIGGER provider_auth_config_audit_immutable
  BEFORE UPDATE OR DELETE ON provider_auth_config_audit
  FOR EACH ROW EXECUTE FUNCTION prevent_provider_auth_audit_mutation();
CREATE TRIGGER provider_auth_config_audit_no_truncate
  BEFORE TRUNCATE ON provider_auth_config_audit
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_provider_auth_audit_mutation();
