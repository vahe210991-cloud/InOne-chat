import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createFeedPostStore } from '../src/feed-post-store.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(32).toString('hex');
const id = () => randomBytes(16).toString('hex');

test('Feed audience ACL is checked live for ALL, ONLY_ME, organization, group and fail-closed contacts', {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = await storeForTest(PEPPER);
  const ownerId = '@feed-audience-owner:example.test';
  const memberId = '@feed-audience-member:example.test';
  const outsiderId = '@feed-audience-outsider:example.test';
  const store = createFeedPostStore({ pool: db.pool, cursorSecret: PEPPER });
  const orgId = 'feed-audience-' + id();
  const groupId = id();
  const directRoomId = id();
  const conversationId = 'dc_' + id();
  const postIds = { all: id(), onlyMe: id(), organization: id(), group: id(), directChat: id(), contacts: id() };

  try {
    for (const userId of [ownerId, memberId, outsiderId]) {
      await db.store.addAccount(userId, 'test-password-hash');
      await db.store.setNicknameForTests(userId, 'Audience ' + userId.split('-').at(-1));
    }
    await db.pool.query(
      "INSERT INTO organizations(org_id, name, status, created_by, created_at) VALUES($1, 'Feed audience test', 'approved', $2, 1)",
      [orgId, ownerId],
    );
    await db.pool.query(
      "INSERT INTO org_members(org_id, user_id, role, joined_at) VALUES($1, $2, 'owner', 1), ($1, $3, 'member', 1)",
      [orgId, ownerId, memberId],
    );
    await db.pool.query(
      "INSERT INTO org_members(org_id, user_id, role, joined_at) VALUES('org-default', $1, 'member', 1), ('org-default', $2, 'member', 1)",
      [ownerId, memberId],
    );
    await db.pool.query(
      "INSERT INTO rooms(room_id, owner, name, kind, org_id) VALUES($1, $2, 'Feed audience group', 'group', 'org-default')",
      [groupId, ownerId],
    );
    await db.pool.query(
      'INSERT INTO room_members(room_id, user_id, is_admin, joined_seq) VALUES($1, $2, TRUE, 0), ($1, $3, FALSE, 0)',
      [groupId, ownerId, memberId],
    );

    await db.pool.query(
      "INSERT INTO direct_conversations(conversation_id, state, binding_generation, created_at, updated_at) VALUES($1, 'active', 1, 1, 1)",
      [conversationId],
    );
    await db.pool.query(
      "INSERT INTO direct_conversation_members(conversation_id, user_id, state, joined_at) VALUES($1, $2, 'active', 1), ($1, $3, 'active', 1)",
      [conversationId, ownerId, memberId],
    );
    await db.pool.query(
      "INSERT INTO rooms(room_id, owner, name, visibility, join_policy, description, kind, org_id) VALUES($1, $2, NULL, 'private', 'approval', '', 'group', 'org-default')",
      [directRoomId, ownerId],
    );
    await db.pool.query(
      'INSERT INTO room_members(room_id, user_id, is_admin, joined_seq) VALUES($1, $2, TRUE, 0), ($1, $3, FALSE, 0)',
      [directRoomId, ownerId, memberId],
    );
    await db.pool.query(
      'INSERT INTO direct_conversation_backings(conversation_id, room_id, binding_generation, created_at) VALUES($1, $2, 1, 1)',
      [conversationId, directRoomId],
    );

    const rows = [
      [postIds.all, 'ALL', null],
      [postIds.onlyMe, 'ONLY_ME', null],
      [postIds.organization, 'ORGANIZATION', orgId],
      [postIds.group, 'GROUP', groupId],
      [postIds.directChat, 'GROUP', directRoomId],
      [postIds.contacts, 'CONTACTS', null],
    ];
    for (let index = 0; index < rows.length; index += 1) {
      const [postId, audience, targetId] = rows[index];
      await db.pool.query(
        'INSERT INTO feed_posts(post_id, owner_id, caption, audience, audience_target_id, idempotency_key_hash, request_fingerprint) '
        + 'VALUES($1, $2, $3, $4, $5, $6, $7)',
        [postId, ownerId, audience, audience, targetId, String(index + 1).padStart(64, '0'), String(index + 11).padStart(64, '0')],
      );
    }

    for (let index = 0; index < 21; index += 1) {
      const extraId = id();
      await db.pool.query(
        "INSERT INTO feed_posts(post_id, owner_id, caption, audience, idempotency_key_hash, request_fingerprint, created_at, updated_at) "
        + "VALUES($1, $2, 'older public post', 'ALL', $3, $4, clock_timestamp() - interval '1 hour', clock_timestamp() - interval '1 hour')",
        [extraId, ownerId, String(index + 101).padStart(64, '0'), String(index + 201).padStart(64, '0')],
      );
    }

    assert.ok(await store.get(postIds.all, memberId));
    assert.equal(await store.get(postIds.onlyMe, memberId), null);
    assert.ok(await store.get(postIds.onlyMe, ownerId));
    assert.ok(await store.get(postIds.organization, memberId));
    assert.equal(await store.get(postIds.organization, outsiderId), null);
    assert.ok(await store.get(postIds.group, memberId));
    assert.equal(await store.get(postIds.directChat, memberId), null);
    assert.equal(await store.get(postIds.group, outsiderId), null);
    assert.equal(await store.get(postIds.contacts, memberId), null);
    assert.ok(await store.get(postIds.contacts, ownerId));

    const feed = await store.list({ scope: 'feed', viewerId: memberId });
    const visibleIds = new Set(feed.posts.map((post) => post.postId));
    assert.ok(visibleIds.has(postIds.all));
    assert.ok(visibleIds.has(postIds.organization));
    assert.ok(visibleIds.has(postIds.group));
    assert.ok(!visibleIds.has(postIds.onlyMe));
    assert.ok(!visibleIds.has(postIds.contacts));
    assert.equal('audienceTargetId' in feed.posts[0], false);
    assert.equal(feed.posts.length, 20);
    assert.ok(feed.nextCursor);
    const cursorPayload = JSON.parse(Buffer.from(feed.nextCursor.split('.')[0], 'base64url').toString());
    assert.equal('viewerId' in cursorPayload, false);
    assert.equal('ownerId' in cursorPayload, false);
    await assert.rejects(
      store.list({ scope: 'feed', viewerId: outsiderId, cursor: feed.nextCursor }),
      (error) => error?.code === 'FEED_POST_INVALID',
    );

    const purgeId = 'feed-purge-' + id();
    await db.pool.query(
      "INSERT INTO org_purge_operations(operation_id, org_id, target_user_id, actor_user_id, action, state, created_at, updated_at) "
      + "VALUES($1, $2, $3, $4, 'member_remove', 'awaiting_mls', 1, 1)",
      [purgeId, orgId, memberId, ownerId],
    );
    assert.equal(await store.get(postIds.organization, memberId), null);
    await db.pool.query('DELETE FROM org_purge_operations WHERE operation_id = $1', [purgeId]);

    await db.pool.query('DELETE FROM room_members WHERE room_id = $1 AND user_id = $2', [groupId, memberId]);
    assert.equal(await store.get(postIds.group, memberId), null);

    await assert.rejects(
      store.create({
        ownerId, caption: 'Direct chats are not Feed groups', mediaIds: [id()],
        idempotencyKey: 'feed-audience-direct-chat-create-01', audience: 'GROUP', audienceTargetId: directRoomId,
      }),
      (error) => error?.code === 'FEED_AUDIENCE_NOT_AVAILABLE',
    );
    await assert.rejects(
      store.create({
        ownerId, caption: 'Contacts must not be approximated', mediaIds: [id()],
        idempotencyKey: 'feed-audience-contacts-create-0001', audience: 'CONTACTS',
      }),
      (error) => error?.code === 'FEED_AUDIENCE_UNAVAILABLE',
    );
  } finally {
    await db.close();
  }
});
