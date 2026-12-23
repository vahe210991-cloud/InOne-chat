// Обновление схемы на PostgreSQL: новая база, старая база из выпуска alpha.21, защита данных.
// Запускается только при заданном DATABASE_URL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate, listMigrations, MIGRATIONS_DIR } from '../src/migrate.js';
import { createStore } from '../src/store.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_SCHEMA = readFileSync(path.join(here, 'fixtures', 'schema-alpha21.sql'), 'utf8');
const URL_ = process.env.DATABASE_URL;

async function assertFeedAudienceSchema(pool) {
  const { rows } = await pool.query(
    "SELECT column_name, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'feed_posts' AND column_name IN ('audience', 'audience_target_id') ORDER BY column_name",
  );
  assert.deepEqual(rows.map((row) => row.column_name), ['audience', 'audience_target_id']);
  assert.equal(rows.find((row) => row.column_name === 'audience').column_default, "'ONLY_ME'::text");
  const constraints = (await pool.query(
    "SELECT conname FROM pg_constraint WHERE conrelid = 'feed_posts'::regclass AND conname IN ('feed_posts_audience_check', 'feed_posts_audience_target_consistency') ORDER BY conname",
  )).rows.map((row) => row.conname);
  assert.deepEqual(constraints, ['feed_posts_audience_check', 'feed_posts_audience_target_consistency']);
  const index = await pool.query("SELECT to_regclass('feed_posts_audience_timeline') IS NOT NULL AS present");
  assert.equal(index.rows[0].present, true);
}

async function assertFeedInteractionSchema(pool) {
  const columns = (await pool.query(
    "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name IN ('feed_comments', 'feed_post_likes', 'notifications') AND column_name IN ('comment_id', 'post_id', 'author_id', 'body', 'revision', 'idempotency_key_hash', 'user_id', 'source_key', 'source_event_seq') ORDER BY table_name, column_name",
  )).rows;
  assert.ok(columns.some((row) => row.table_name === 'feed_comments' && row.column_name === 'comment_id'));
  assert.ok(columns.some((row) => row.table_name === 'feed_post_likes' && row.column_name === 'user_id'));
  assert.ok(columns.some((row) => row.table_name === 'notifications' && row.column_name === 'source_key'));
  const sourceEvent = (await pool.query(
    "SELECT is_nullable FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'notifications' AND column_name = 'source_event_seq'",
  )).rows[0];
  assert.equal(sourceEvent.is_nullable, 'YES');
  const indexes = (await pool.query(
    "SELECT indexname FROM pg_indexes WHERE schemaname = current_schema() AND indexname IN ('feed_comments_post_timeline', 'feed_post_likes_user_created', 'notifications_recipient_source_key_unique') ORDER BY indexname",
  )).rows.map((row) => row.indexname);
  assert.deepEqual(indexes, ['feed_comments_post_timeline', 'feed_post_likes_user_created', 'notifications_recipient_source_key_unique']);
  const pairingConstraint = await pool.query(
    "SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_source_target_kind_check') AS present",
  );
  assert.equal(pairingConstraint.rows[0].present, true);
  const marker = await pool.query("SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version = '0053-feed-comments-likes') AS applied");
  assert.equal(marker.rows[0].applied, true);
}

async function assertOrgRequestDocumentMetadata(pool) {
  const { rows } = await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'org_request_documents' AND column_name IN ('filename', 'mime_type') ORDER BY column_name",
  );
  assert.deepEqual(rows.map((row) => row.column_name), ['filename', 'mime_type']);
}

async function assertCleanupChallengeSchema(pool) {
  const { rows } = await pool.query(
    "SELECT to_regclass('org_purge_cleanup_challenges') IS NOT NULL AS challenge_table, EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'org_purge_device_acks' AND column_name = 'cleanup_fetched_at') AS fetch_gate, (SELECT is_nullable = 'YES' FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'org_purge_cleanup_challenges' AND column_name = 'operation_id') AS list_challenge_without_operation",
  );
  assert.deepEqual(rows[0], { challenge_table: true, fetch_gate: true, list_challenge_without_operation: true });
}

async function assertContactCardShareSchema(pool) {
  const columns = (await pool.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'contact_card_shares'",
  )).rows.map((row) => row.column_name);
  assert.ok(columns.includes('token_hash'));
  assert.ok(columns.includes('owner_user_id'));
  assert.ok(columns.includes('expires_at'));
  assert.ok(!columns.includes('raw_token'), 'raw share token is never stored');
  const indexes = (await pool.query(
    "SELECT indexname FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'contact_card_shares'",
  )).rows.map((row) => row.indexname);
  assert.ok(indexes.includes('contact_card_shares_owner_idempotency'));

  const ownerId = `cc_owner_${randomBytes(6).toString('hex')}`;
  await pool.query('INSERT INTO accounts (user_id, password_hash) VALUES ($1, $2)', [ownerId, 'test-hash']);
  const insert = `INSERT INTO contact_card_shares
    (share_id, owner_user_id, subject_type, subject_id, context, channel,
     token_hash, idempotency_key_hash, request_fingerprint, created_at, expires_at)
    VALUES ($1, $2, 'user', $2, 'personal', 'qr', $3, $4, $5, 100, 200)`;
  await pool.query(insert, [
    `cc_share_${randomBytes(6).toString('hex')}`,
    ownerId,
    'a'.repeat(64),
    'b'.repeat(64),
    'c'.repeat(64),
  ]);
  await assert.rejects(
    pool.query(insert, [
      `cc_share_${randomBytes(6).toString('hex')}`,
      ownerId,
      'd'.repeat(64),
      'b'.repeat(64),
      'c'.repeat(64),
    ]),
    (error) => error.code === '23505',
    'one owner cannot reuse the same idempotency key hash',
  );
  await assert.rejects(
    pool.query(
      `INSERT INTO contact_card_shares
        (share_id, owner_user_id, subject_type, subject_id, context, channel,
         organization_id, token_hash, created_at, expires_at)
        VALUES ($1, $2, 'user', $2, 'business', 'qr', NULL, $3, 100, 200)`,
      [`cc_share_${randomBytes(6).toString('hex')}`, ownerId, 'e'.repeat(64)],
    ),
    (error) => error.code === '23514',
    'business shares require an authorized organization context',
  );
}

async function assertContactCardOwnerPublicationSchema(pool) {
  const columns = (await pool.query(
    "SELECT column_name, column_default FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='contact_card_user_profiles'",
  )).rows;
  const defaults = Object.fromEntries(columns.map((r) => [r.column_name,r.column_default]));
  for (const field of ['share_display_name','share_inone_id','share_headline','share_organization_name','share_description']) {
    assert.equal(defaults[field], 'false', field + ' must default to private');
  }
  const subjectColumns = (await pool.query(
    "SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema() AND column_name='subject_ref' AND table_name IN ('contact_card_user_profiles','contact_card_organization_profiles')",
)).rows;
  assert.equal(subjectColumns.length,2,'both card subjects have independent opaque routing references');
  const methodDefault = (await pool.query(
    "SELECT column_default FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='contact_card_user_methods' AND column_name='is_published'",
  )).rows[0];
  assert.equal(methodDefault.column_default,'false');

  const userId = 'cc_profile_' + randomBytes(6).toString('hex');
  await pool.query('INSERT INTO accounts (user_id,password_hash) VALUES ($1,$2)',[userId,'test-hash']);
  await pool.query('INSERT INTO profiles (user_id,email,nickname) VALUES ($1,$2,$3)',[userId,userId+'@example.test',userId]);
  const publicId = randomBytes(16).toString('base64url');
  await pool.query('INSERT INTO contact_card_user_profiles (user_id,public_id,updated_at) VALUES ($1,$2,1)',[userId,publicId]);
  const visible = await pool.query('SELECT public_id FROM contact_card_user_profiles WHERE user_id=$1 AND share_display_name=TRUE',[userId]);
  assert.equal(visible.rowCount,0,'new card is not public');
  await assert.rejects(
    pool.query('INSERT INTO contact_card_user_methods (method_id,user_id,method_type,value,created_at,updated_at) VALUES ($1,$2,$3,$4,1,1)',
      ['cc_method_'+randomBytes(6).toString('hex'),userId,'fax','123']),
    (error) => error.code==='23514',
    'unknown method types must be rejected',
  );
}




async function assertBeta1SixFlowsSchema(pool) {
  for (const [table, column] of [
    ['profiles', 'avatar_asset_id'],
    ['organizations', 'cover_asset_id'],
    ['files', 'org_id'],
    ['files', 'content_type'],
  ]) {
    const { rows } = await pool.query(
      'SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2',
      [table, column],
    );
    assert.equal(rows.length, 1, `${table}.${column} exists`);
  }
  for (const table of ['workspace_preferences', 'projects', 'room_projects', 'activity_events', 'calls', 'active_call_participants', 'call_signals']) {
    const { rows } = await pool.query('SELECT to_regclass($1) IS NOT NULL AS present', [table]);
    assert.equal(rows[0].present, true, `${table} exists`);
  }
  const userId = 'beta1_pref_' + randomBytes(6).toString('hex');
  await pool.query('INSERT INTO accounts (user_id, password_hash) VALUES ($1, $2)', [userId, 'test-hash']);
  await pool.query(
    'INSERT INTO workspace_preferences (user_id, module_order, hidden_module_ids, updated_at) VALUES ($1, $2, $3, 1)',
    [userId, ['messages', 'organization', 'profile', 'system_status'], ['system_status']],
  );
  await assert.rejects(
    pool.query(
      'INSERT INTO workspace_preferences (user_id, module_order, hidden_module_ids, updated_at) VALUES ($1, $2, $3, 2)',
      [userId, ['messages', 'organization', 'profile', 'system_status'], ['messages']],
    ),
    (error) => error.code === '23514',
    'Messages cannot be hidden',
  );
  await assert.rejects(
    pool.query(
      'INSERT INTO workspace_preferences (user_id, module_order, hidden_module_ids, updated_at) VALUES ($1, $2, $3, 3)',
      [userId, ['messages', 'organization', 'profile', 'crm'], []],
    ),
    (error) => error.code === '23514',
    'unknown module IDs are rejected',
  );
  const orgId = 'beta1_scope_org_' + randomBytes(6).toString('hex');
  await pool.query(
    "INSERT INTO organizations (org_id, name, status, created_by, created_at) VALUES ($1, 'Scope test', 'approved', $2, 1)",
    [orgId, userId],
  );
  await assert.rejects(
    pool.query(
      "INSERT INTO files (file_id, owner_id, owner_device_id, room_id, org_id, kind, size, sha256, status, created_at, content_type) VALUES ($1, $2, 'device', NULL, $3, 'avatar', 10, $4, 'pending', 1, 'image/png')",
      ['beta1_bad_scope_' + randomBytes(6).toString('hex'), userId, orgId, 'a'.repeat(64)],
    ),
    (error) => error.code === '23514',
    'organization-scoped files must use org_cover kind',
  );
  await pool.query(
    "INSERT INTO files (file_id, owner_id, owner_device_id, room_id, org_id, kind, size, sha256, status, created_at, content_type) VALUES ($1, $2, 'device', NULL, $3, 'org_cover', 10, $4, 'pending', 1, 'image/png')",
    ['beta1_good_scope_' + randomBytes(6).toString('hex'), userId, orgId, 'b'.repeat(64)],
  );
}


async function assertBeta1ActivityAuthorization(pool) {
  const ownerId = 'beta1_owner_' + randomBytes(6).toString('hex');
  const memberId = 'beta1_member_' + randomBytes(6).toString('hex');
  const orgId = 'beta1_org_' + randomBytes(6).toString('hex');
  const roomId = 'beta1_room_' + randomBytes(6).toString('hex');
  const projectId = 'beta1_project_' + randomBytes(6).toString('hex');
  await pool.query('INSERT INTO accounts (user_id, password_hash) VALUES ($1, $2), ($3, $2)', [ownerId, 'test-hash', memberId]);
  await pool.query(
    "INSERT INTO organizations (org_id, name, status, created_by, created_at) VALUES ($1, 'Beta 1 activity test', 'approved', $2, 1)",
    [orgId, ownerId],
  );
  await pool.query(
    "INSERT INTO org_members (org_id, user_id, role, joined_at) VALUES ($1, $2, 'owner', 1), ($1, $3, 'member', 1)",
    [orgId, ownerId, memberId],
  );
  await pool.query(
    'INSERT INTO rooms (room_id, owner, org_id) VALUES ($1, $2, $3)',
    [roomId, ownerId, orgId],
  );
  await pool.query(
    'INSERT INTO room_members (room_id, user_id, is_admin, joined_seq) VALUES ($1, $2, TRUE, 1), ($1, $3, FALSE, 1)',
    [roomId, ownerId, memberId],
  );
  await pool.query(
    "INSERT INTO projects (project_id, org_id, title, summary, status, updated_at) VALUES ($1, $2, 'Beta 1 project', '', 'planned', 1)",
    [projectId, orgId],
  );
  for (const [eventId, eventType, targetType, targetId] of [
    ['evt_org', 'organization_profile_changed', 'organization', orgId],
    ['evt_project', 'project_created', 'project', projectId],
    ['evt_room', 'room_message', 'room', roomId],
  ]) {
    await pool.query(
      'INSERT INTO activity_events (event_id, user_id, event_type, title, summary, target_type, target_id, dedupe_key, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 10)',
      [eventId + '_' + memberId, memberId, eventType, 'Activity test', 'Metadata only', targetType, targetId, eventId + '_' + memberId],
    );
  }
  const store = createStore({ pool, pinPepper: 'p'.repeat(32) });
  const visible = await store.activityList(memberId, null, 20);
  assert.equal(visible.length, 3, 'member can see events for currently authorized targets');

  await pool.query('DELETE FROM room_members WHERE room_id = $1 AND user_id = $2', [roomId, memberId]);
  await pool.query('DELETE FROM org_members WHERE org_id = $1 AND user_id = $2', [orgId, memberId]);
  const revoked = await store.activityList(memberId, null, 20);
  assert.equal(revoked.length, 0, 'revoked member cannot read historical organization, project or room activity');
}

async function isolatedPool() {
  const admin = new pg.Pool({ connectionString: URL_, max: 1 });
  const schema = `t_mig_${randomBytes(6).toString('hex')}`;
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new pg.Pool({ connectionString: URL_, max: 4, options: `-c search_path=${schema}` });
  return {
    pool,
    close: async () => {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    },
  };
}

test('новая база создаётся из schema.sql и получает все миграции', { skip: !URL_ }, async () => {
  const db = await isolatedPool();
  try {
    assert.deepEqual(await migrate(db.pool), []);
    const { rows } = await db.pool.query('SELECT version FROM schema_migrations ORDER BY version');
    assert.deepEqual(rows.map((r) => r.version), listMigrations());
    await assertOrgRequestDocumentMetadata(db.pool);
    await assertCleanupChallengeSchema(db.pool);
    await assertContactCardShareSchema(db.pool);
    await assertContactCardOwnerPublicationSchema(db.pool);
    await assertBeta1SixFlowsSchema(db.pool);
    await assertBeta1ActivityAuthorization(db.pool);
    await assertFeedAudienceSchema(db.pool);
    await assertFeedInteractionSchema(db.pool);
    assert.deepEqual(await migrate(db.pool), [], 'повторный запуск ничего не меняет');
  } finally {
    await db.close();
  }
});

test('старая база из выпуска alpha.21 обновляется, данные сохраняются', { skip: !URL_ }, async () => {
  const db = await isolatedPool();
  try {
    await db.pool.query(LEGACY_SCHEMA);
    await db.pool.query("INSERT INTO accounts (user_id, password_hash) VALUES ('@alice', 'h'), ('@bob', 'h')");
    await db.pool.query("INSERT INTO rooms (room_id, owner) VALUES ('!club', '@alice')");
    await db.pool.query("INSERT INTO room_members (room_id, user_id, is_admin, joined_seq) VALUES ('!club', '@alice', TRUE, 1), ('!club', '@bob', FALSE, 1)");
    const done = await migrate(db.pool);
    assert.equal(done.length, listMigrations().length);
    const caps = Object.fromEntries((await db.pool.query('SELECT user_id, capabilities FROM room_members')).rows.map((r) => [r.user_id, r.capabilities]));
    assert.ok(caps['@alice'].includes('invite_members') && caps['@alice'].includes('remove_members'), 'администратор сохраняет прежние права');
    assert.ok(caps['@bob'].includes('send_messages') && !caps['@bob'].includes('invite_members'), 'участник получает права по умолчанию');
    const room = (await db.pool.query("SELECT owner, visibility, join_policy FROM rooms WHERE room_id = '!club'")).rows[0];
    assert.deepEqual(room, { owner: '@alice', visibility: 'private', join_policy: 'approval' });
    assert.equal((await db.pool.query("SELECT to_regclass('group_assets') IS NOT NULL AS ok")).rows[0].ok, true);
    await assertOrgRequestDocumentMetadata(db.pool);
    await assertCleanupChallengeSchema(db.pool);
    await assertContactCardShareSchema(db.pool);
    await assertContactCardOwnerPublicationSchema(db.pool);
    await assertBeta1SixFlowsSchema(db.pool);
    await assertBeta1ActivityAuthorization(db.pool);
    await assertFeedAudienceSchema(db.pool);
    await assertFeedInteractionSchema(db.pool);
  } finally {
    await db.close();
  }
});

test('миграция, уже применённая вручную, не выполняется повторно и не сбрасывает права', { skip: !URL_ }, async () => {
  const db = await isolatedPool();
  try {
    await db.pool.query(LEGACY_SCHEMA);
    await db.pool.query("INSERT INTO accounts (user_id, password_hash) VALUES ('@alice', 'h'), ('@bob', 'h')");
    await db.pool.query("INSERT INTO rooms (room_id, owner) VALUES ('!club', '@alice')");
    await db.pool.query("INSERT INTO room_members (room_id, user_id, is_admin, joined_seq) VALUES ('!club', '@alice', TRUE, 1), ('!club', '@bob', FALSE, 1)");
    await db.pool.query(readFileSync(path.join(MIGRATIONS_DIR, '0002-room-capabilities.sql'), 'utf8'));
    await db.pool.query("UPDATE room_members SET capabilities = ARRAY['send_messages'] WHERE user_id = '@bob'");
    await migrate(db.pool);
    const bob = (await db.pool.query("SELECT capabilities FROM room_members WHERE user_id = '@bob'")).rows[0].capabilities;
    assert.deepEqual(bob, ['send_messages'], 'выданные владельцем права не перезаписаны');
  } finally {
    await db.close();
  }
});
