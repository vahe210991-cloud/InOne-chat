// PostgreSQL concurrency regression: binding a backing room must serialize with owner removal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testDatabase } from './helpers.js';

const enabled = Boolean(process.env.DATABASE_URL);

test('DirectConversation backing bind serializes with owner membership deactivation', { skip: !enabled }, async () => {
  const db = await testDatabase();
  const binder = await db.pool.connect();
  const revoker = await db.pool.connect();
  let binderOpen = false;
  let revokerOpen = false;
  try {
    await db.pool.query("INSERT INTO accounts (user_id, password_hash) VALUES ('@dc-owner', 'hash')");
    await db.pool.query(
      "INSERT INTO rooms (room_id, owner, kind, visibility, org_id) VALUES ('!dc-backing', '@dc-owner', 'group', 'private', 'org-default')",
    );
    await db.pool.query(
      "INSERT INTO direct_conversations (conversation_id, created_at, updated_at) VALUES ('dc_0123456789abcdef', 1, 1)",
    );
    await db.pool.query(
      "INSERT INTO direct_conversation_members (conversation_id, user_id, state, joined_at) VALUES ('dc_0123456789abcdef', '@dc-owner', 'active', 1)",
    );

    await binder.query('BEGIN');
    binderOpen = true;
    await binder.query(
      "INSERT INTO direct_conversation_backings (conversation_id, room_id, binding_generation, created_at) VALUES ('dc_0123456789abcdef', '!dc-backing', 1, 1)",
    );

    await revoker.query("SET application_name = 'direct-conversation-owner-revoke-race'");
    await revoker.query('BEGIN');
    revokerOpen = true;
    await revoker.query("SET LOCAL lock_timeout = '5s'");

    // Attach the rejection assertion immediately. The trigger may reject while the
    // binder still holds its transaction, and a late handler is reported as an
    // unhandled rejection by Node's test runner.
    const revoke = assert.rejects(
      revoker.query(
        "UPDATE direct_conversation_members SET state = 'removed', removed_at = 2 WHERE conversation_id = 'dc_0123456789abcdef' AND user_id = '@dc-owner'",
      ),
      (error) => error.code === '23514',
    );

    let blockedOnLock = false;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const { rows } = await db.pool.query(
        "SELECT wait_event_type FROM pg_stat_activity WHERE application_name = 'direct-conversation-owner-revoke-race' AND state = 'active'",
      );
      if (rows.some((row) => row.wait_event_type === 'Lock')) {
        blockedOnLock = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(blockedOnLock, true, 'membership deactivation must wait for the uncommitted backing bind');

    await binder.query('COMMIT');
    binderOpen = false;
    await revoke;
    await revoker.query('ROLLBACK');
    revokerOpen = false;

    const { rows } = await db.pool.query(
      "SELECT member.state, backing.room_id FROM direct_conversation_members member JOIN direct_conversation_backings backing USING (conversation_id) WHERE member.conversation_id = 'dc_0123456789abcdef' AND member.user_id = '@dc-owner'",
    );
    assert.deepEqual(rows, [{ state: 'active', room_id: '!dc-backing' }]);

    await db.pool.query(
      "INSERT INTO direct_conversations (conversation_id, created_at, updated_at) VALUES ('dc_fedcba9876543210', 3, 3)",
    );
    await assert.rejects(
      db.pool.query(
        "UPDATE direct_conversation_members SET conversation_id = 'dc_fedcba9876543210' WHERE conversation_id = 'dc_0123456789abcdef' AND user_id = '@dc-owner'",
      ),
      (error) => error.code === '23514',
      'the backing owner membership cannot be moved to another conversation',
    );
    const { rows: membershipRows } = await db.pool.query(
      "SELECT conversation_id, state FROM direct_conversation_members WHERE user_id = '@dc-owner'",
    );
    assert.deepEqual(membershipRows, [{ conversation_id: 'dc_0123456789abcdef', state: 'active' }]);
  } finally {
    if (binderOpen) await binder.query('ROLLBACK').catch(() => {});
    if (revokerOpen) await revoker.query('ROLLBACK').catch(() => {});
    binder.release();
    revoker.release();
    await db.close();
  }
});
