// Безопасность миграций (пункт 6 приоритетов): каждый файл миграции отмечен в программе обновления, номера идут
// без пропусков, версия схемы совпадает с последней миграцией. Ссылки в schema.sql на старые миграции не требуются:
// это оформление файла, а не безопасность (см. migrate.test.js: новая база из схемы получает все миграции).
// Миграция без отметки тихо не применилась бы на существующих базах; эта проверка такой случай ловит.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SCHEMA_VERSION } from '../src/migrate.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationNames = readdirSync(path.join(root, 'migrations'))
  .filter((f) => f.endsWith('.sql'))
  .map((f) => f.slice(0, -4))
  .sort();

test('каждый файл миграции отмечен в программе обновления, и отметок нет лишних', () => {
  const migrateSource = readFileSync(path.join(root, 'src', 'migrate.js'), 'utf8');
  const markers = [...migrateSource.matchAll(/^\s+'(\d{4}-[a-z0-9-]+)':/gm)].map((m) => m[1]);
  assert.deepEqual([...new Set(markers)].sort(), migrationNames, 'отметки в migrate.js совпадают с файлами миграций');
  assert.equal(markers.length, new Set(markers).size, 'ни одна отметка не повторяется');
});

test('номера миграций идут без пропусков и повторов', () => {
  const numbers = migrationNames.map((n) => Number(n.slice(0, 4)));
  assert.equal(new Set(numbers).size, numbers.length, 'номера не повторяются');
  for (let i = 1; i < numbers.length; i++) assert.equal(numbers[i], numbers[i - 1] + 1, `пропуск после ${migrationNames[i - 1]}`);
});

test('версия схемы совпадает с последней миграцией', () => {
  assert.equal(SCHEMA_VERSION, migrationNames.at(-1), 'последняя миграция — текущая версия схемы');
});

test('DirectConversation schema keeps public aggregate and private backing separate', () => {
  const migration = readFileSync(path.join(root, 'migrations', '0039-direct-conversations.sql'), 'utf8');
  const schema = readFileSync(path.join(root, 'src', 'schema.sql'), 'utf8');
  for (const source of [migration, schema]) {
    for (const fragment of [
      'CREATE TABLE direct_conversations',
      'CREATE TABLE direct_conversation_members',
      'CREATE TABLE direct_conversation_backings',
      'room_id TEXT NOT NULL UNIQUE',
      "backing.org_id <> 'org-default'",
      "backing.kind <> 'group'",
      "backing.visibility <> 'private'",
      'direct_conversation_backing_room_guard',
      'direct_conversation_room_immutable_guard',
      'direct_conversation_owner_membership_guard',
      'NEW.owner <> OLD.owner',
    ]) assert.ok(source.includes(fragment), `schema is missing: ${fragment}`);
  }
  assert.ok(migration.includes("member.state = 'active'"));
  assert.ok(migration.includes('FOR UPDATE'));
  assert.ok(migration.includes('cannot deactivate direct conversation backing owner'));
  assert.ok(migration.includes("NEW.conversation_id <> OLD.conversation_id"));
  assert.ok(migration.includes("BEFORE UPDATE OF conversation_id, user_id, state OR DELETE"));
  const migrateSource = readFileSync(path.join(root, 'src', 'migrate.js'), 'utf8');
  assert.ok(migrateSource.includes('pg_trigger'));
  assert.ok(migrateSource.includes('direct_conversation_backing_room_guard'));
  assert.ok(migrateSource.includes('direct_conversation_room_immutable_guard'));
});

test('Beta 1.0 approved social and Workspace migration is registered and represented in canonical schema', () => {
  const migration = readFileSync(path.join(root, 'migrations', '0046-beta1-social-workspace-flows.sql'), 'utf8');
  const schema = readFileSync(path.join(root, 'src', 'schema.sql'), 'utf8');
  const migrateSource = readFileSync(path.join(root, 'src', 'migrate.js'), 'utf8');
  for (const source of [migration, schema]) {
    for (const fragment of [
      'avatar_file_id',
      'cover_file_id',
      'workspace_preferences',
      'module_order',
      'hidden_module_ids',
      'CREATE TABLE IF NOT EXISTS projects',
      'project_id',
      'CREATE TABLE IF NOT EXISTS activity_events',
      'CREATE TABLE IF NOT EXISTS call_sessions',
      'CREATE TABLE IF NOT EXISTS call_signals',
      'call_sessions_one_active_per_user',
      'call_sessions_one_active_per_callee',
      'call_active_participants',
      'files_org_scope_kind_guard',
    ]) assert.ok(source.includes(fragment), `Beta 1.0 schema is missing: ${fragment}`);
  }
  assert.ok(migrateSource.includes("'0046-beta1-social-workspace-flows':"));
});
