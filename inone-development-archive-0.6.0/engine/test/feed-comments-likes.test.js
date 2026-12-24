import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { createFeedPostStore } from '../src/feed-post-store.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(32).toString('hex');
const id = () => randomBytes(16).toString('hex');
const OWNER = '@feed-interactions-owner:example.test';
const AUTHOR = '@feed-interactions-author:example.test';
const OUTSIDER = '@feed-interactions-outsider:example.test';

async function request(base, method, path, token, body, headers = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  return { status: response.status, json: raw ? JSON.parse(raw) : {} };
}

test('Feed comments and likes enforce live ACL, ownership, idempotency, precision cursors and inbox privacy', {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = await storeForTest(PEPPER);
  const feedStore = createFeedPostStore({ pool: db.pool, cursorSecret: PEPPER });
  const app = createServer({ pinPepper: PEPPER, store: db.store, feedPostStore: feedStore, registrationMode: 'open', requirePhone: false });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const owner = await ChatClient.create(base, OWNER, 'feed-interactions-owner-device', DEFAULT_PASSWORD);
    const author = await ChatClient.create(base, AUTHOR, 'feed-interactions-author-device', DEFAULT_PASSWORD);
    const outsider = await ChatClient.create(base, OUTSIDER, 'feed-interactions-outsider-device', DEFAULT_PASSWORD);
    for (const [userId, nickname] of [[OWNER, 'Post Owner'], [AUTHOR, 'Comment Author'], [OUTSIDER, 'Outsider']]) {
      await db.store.setNicknameForTests(userId, nickname);
    }

    const orgId = 'feed-interactions-' + id();
    const groupId = id();
    const directRoomId = id();
    const conversationId = 'dc_' + id();
    await db.pool.query(
      "INSERT INTO organizations(org_id, name, status, created_by, created_at) VALUES($1, 'Feed interaction audience', 'approved', $2, 1)",
      [orgId, OWNER],
    );
    await db.pool.query(
      "INSERT INTO org_members(org_id, user_id, role, joined_at) VALUES($1, $2, 'owner', 1), ($1, $3, 'member', 1)",
      [orgId, OWNER, AUTHOR],
    );
    await db.pool.query(
      "INSERT INTO org_members(org_id, user_id, role, joined_at) VALUES('org-default', $1, 'member', 1), ('org-default', $2, 'member', 1) ON CONFLICT (org_id, user_id) DO NOTHING",
      [OWNER, AUTHOR],
    );
    await db.pool.query(
      "INSERT INTO rooms(room_id, owner, name, kind, org_id) VALUES($1, $2, 'Feed interaction group', 'group', 'org-default')",
      [groupId, OWNER],
    );
    await db.pool.query(
      'INSERT INTO room_members(room_id, user_id, is_admin, joined_seq) VALUES($1, $2, TRUE, 0), ($1, $3, FALSE, 0)',
      [groupId, OWNER, AUTHOR],
    );
    await db.pool.query(
      "INSERT INTO direct_conversations(conversation_id, state, binding_generation, created_at, updated_at) VALUES($1, 'active', 1, 1, 1)",
      [conversationId],
    );
    await db.pool.query(
      "INSERT INTO direct_conversation_members(conversation_id, user_id, state, joined_at) VALUES($1, $2, 'active', 1), ($1, $3, 'active', 1)",
      [conversationId, OWNER, AUTHOR],
    );
    await db.pool.query(
      "INSERT INTO rooms(room_id, owner, name, visibility, join_policy, description, kind, org_id) VALUES($1, $2, NULL, 'private', 'approval', '', 'group', 'org-default')",
      [directRoomId, OWNER],
    );
    await db.pool.query(
      'INSERT INTO room_members(room_id, user_id, is_admin, joined_seq) VALUES($1, $2, TRUE, 0), ($1, $3, FALSE, 0)',
      [directRoomId, OWNER, AUTHOR],
    );
    await db.pool.query(
      'INSERT INTO direct_conversation_backings(conversation_id, room_id, binding_generation, created_at) VALUES($1, $2, 1, 1)',
      [conversationId, directRoomId],
    );

    const postId = id();
    await db.pool.query(
      "INSERT INTO feed_posts(post_id, owner_id, caption, audience, status, revision, idempotency_key_hash, request_fingerprint) "
      + "VALUES($1, $2, 'interaction test', 'ALL', 'published', 1, $3, $4)",
      [postId, OWNER, 'a'.repeat(64), 'b'.repeat(64)],
    );

    const audienceCases = [
      { name: 'organization', audience: 'ORGANIZATION', target: orgId, allowed: true },
      { name: 'group', audience: 'GROUP', target: groupId, allowed: true },
      { name: 'contacts', audience: 'CONTACTS', target: null, allowed: false },
      { name: 'direct-chat-backing', audience: 'GROUP', target: directRoomId, allowed: false },
    ];
    for (const item of audienceCases) {
      const scopedPostId = id();
      await db.pool.query(
        "INSERT INTO feed_posts(post_id, owner_id, caption, audience, audience_target_id, status, revision, idempotency_key_hash, request_fingerprint) "
        + "VALUES($1, $2, $3, $4, $5, 'published', 1, $6, $7)",
        [scopedPostId, OWNER, item.name, item.audience, item.target, id().padEnd(64, '0'), id().padEnd(64, '1')],
      );
      if (item.allowed) {
        const result = await feedStore.createComment({
          postId: scopedPostId, authorId: AUTHOR, body: 'authorized ' + item.name,
          idempotencyKey: 'feed-acl-' + item.name + '-comment-0001',
        });
        assert.equal(result.comment.body, 'authorized ' + item.name);
        const like = await feedStore.setLike({ postId: scopedPostId, viewerId: AUTHOR, liked: true });
        assert.equal(like.likedByMe, true);
        assert.equal(like.likesCount, 1);
      } else {
        await assert.rejects(
          feedStore.createComment({
            postId: scopedPostId, authorId: AUTHOR, body: 'must be denied',
            idempotencyKey: 'feed-acl-' + item.name + '-comment-0001',
          }),
          (error) => error.code === 'FEED_POST_NOT_FOUND',
        );
        await assert.rejects(
          feedStore.setLike({ postId: scopedPostId, viewerId: AUTHOR, liked: true }),
          (error) => error.code === 'FEED_POST_NOT_FOUND',
        );
      }
    }
    await db.pool.query('DELETE FROM org_members WHERE org_id = $1 AND user_id = $2', [orgId, AUTHOR]);
    const orgScopedPost = await db.pool.query("SELECT post_id FROM feed_posts WHERE owner_id = $1 AND audience = 'ORGANIZATION' AND audience_target_id = $2", [OWNER, orgId]);
    await assert.rejects(
      feedStore.setLike({ postId: orgScopedPost.rows[0].post_id, viewerId: AUTHOR, liked: true }),
      (error) => error.code === 'FEED_POST_NOT_FOUND',
    );
    await db.pool.query('DELETE FROM room_members WHERE room_id = $1 AND user_id = $2', [groupId, AUTHOR]);
    const groupScopedPost = await db.pool.query("SELECT post_id FROM feed_posts WHERE owner_id = $1 AND audience = 'GROUP' AND audience_target_id = $2", [OWNER, groupId]);
    await assert.rejects(
      feedStore.setLike({ postId: groupScopedPost.rows[0].post_id, viewerId: AUTHOR, liked: true }),
      (error) => error.code === 'FEED_POST_NOT_FOUND',
    );
    await db.pool.query(
      "DELETE FROM notifications WHERE target_type = 'feed_post' AND target_id IN (SELECT post_id FROM feed_posts WHERE owner_id = $1 AND caption IN ('organization', 'group'))",
      [OWNER],
    );

    const createHeaders = { 'idempotency-key': 'feed-comment-idempotency-000001' };
    const created = await request(base, 'POST', `/feed/posts/${postId}/comments`, author.token, { body: '  Hello, InOne!  ' }, createHeaders);
    assert.equal(created.status, 201);
    assert.equal(created.json.body, 'Hello, InOne!');
    assert.deepEqual(created.json.author, { nickname: 'Comment Author' });
    assert.equal('authorId' in created.json, false);
    const replay = await request(base, 'POST', `/feed/posts/${postId}/comments`, author.token, { body: 'Hello, InOne!' }, createHeaders);
    assert.equal(replay.status, 200);
    assert.equal(replay.json.commentId, created.json.commentId);
    const conflict = await request(base, 'POST', `/feed/posts/${postId}/comments`, author.token, { body: 'different' }, createHeaders);
    assert.equal(conflict.status, 409);
    const tooLong = await request(base, 'POST', `/feed/posts/${postId}/comments`, author.token,
      { body: '😀'.repeat(4001) }, { 'idempotency-key': 'feed-comment-too-long-000001' });
    assert.equal(tooLong.status, 400);
    const controlCharacter = await request(base, 'POST', `/feed/posts/${postId}/comments`, author.token,
      { body: 'bad\u0001text' }, { 'idempotency-key': 'feed-comment-control-00001' });
    assert.equal(controlCharacter.status, 400);

    const foreignEdit = await request(base, 'PATCH', `/feed/comments/${created.json.commentId}`, outsider.token, { body: 'takeover', expectedRevision: 1 });
    assert.equal(foreignEdit.status, 404);
    const foreignDelete = await request(base, 'DELETE', `/feed/comments/${created.json.commentId}`, outsider.token);
    assert.equal(foreignDelete.status, 404);
    const edited = await request(base, 'PATCH', `/feed/comments/${created.json.commentId}`, author.token, { body: 'Edited', expectedRevision: 1 });
    assert.equal(edited.status, 200);
    assert.equal(edited.json.revision, 2);
    const stale = await request(base, 'PATCH', `/feed/comments/${created.json.commentId}`, author.token, { body: 'Stale', expectedRevision: 1 });
    assert.equal(stale.status, 409);

    const notificationPage = await db.store.notificationList(OWNER, { filter: 'all', limit: 20 });
    const feedNotification = notificationPage.items.find((item) => item.type === 'feed_comment');
    assert.ok(feedNotification);
    assert.equal(feedNotification.body, 'Someone commented on your post');
    assert.equal(feedNotification.target.type, 'feed_post');
    assert.equal(feedNotification.target.id, postId);
    assert.equal(await db.store.notificationUnreadCount(OWNER), 1);
    assert.ok(await db.store.notificationMarkRead(OWNER, feedNotification.id, Date.now()));
    assert.equal(await db.store.notificationUnreadCount(OWNER), 0);

    const likes = await Promise.all(Array.from({ length: 6 }, () =>
      request(base, 'PUT', `/feed/posts/${postId}/like`, author.token)));
    assert.ok(likes.every((result) => result.status === 200));
    assert.ok(likes.every((result) => result.json.likesCount === 1 && result.json.likedByMe === true));
    const postAfterLike = await request(base, 'GET', `/feed/posts/${postId}`, author.token);
    assert.equal(postAfterLike.json.likesCount, 1);
    assert.equal(postAfterLike.json.commentsCount, 1);
    assert.equal(postAfterLike.json.likedByMe, true);
    const unlike = await request(base, 'DELETE', `/feed/posts/${postId}/like`, author.token);
    assert.equal(unlike.status, 200);
    assert.equal(unlike.json.likesCount, 0);
    assert.equal(unlike.json.likedByMe, false);
    const relike = await request(base, 'PUT', `/feed/posts/${postId}/like`, author.token);
    assert.equal(relike.json.likesCount, 1);

    const deniedPostId = id();
    await db.pool.query(
      "INSERT INTO feed_posts(post_id, owner_id, caption, audience, status, revision, idempotency_key_hash, request_fingerprint) "
      + "VALUES($1, $2, 'private', 'ONLY_ME', 'published', 1, $3, $4)",
      [deniedPostId, OWNER, 'c'.repeat(64), 'd'.repeat(64)],
    );
    assert.equal((await request(base, 'GET', `/feed/posts/${deniedPostId}/comments`, outsider.token)).status, 404);
    assert.equal((await request(base, 'PUT', `/feed/posts/${deniedPostId}/like`, outsider.token)).status, 404);

    const pagePostId = id();
    await db.pool.query(
      "INSERT INTO feed_posts(post_id, owner_id, caption, audience, status, revision, idempotency_key_hash, request_fingerprint) "
      + "VALUES($1, $2, 'cursor precision', 'ALL', 'published', 1, $3, $4)",
      [pagePostId, OWNER, 'e'.repeat(64), 'f'.repeat(64)],
    );
    const cursorBase = new Date('2026-01-01T00:00:00.000Z');
    for (let index = 0; index < 22; index += 1) {
      const commentId = id();
      await db.pool.query(
        "INSERT INTO feed_comments(comment_id, post_id, author_id, body, idempotency_key_hash, request_fingerprint, created_at, updated_at) "
        + "VALUES($1, $2, $3, $4, $5, $6, $7::timestamptz + ($8 * interval '1 microsecond'), $7::timestamptz + ($8 * interval '1 microsecond'))",
        [commentId, pagePostId, AUTHOR, `page-${index}`, (index + 1).toString(16).padStart(64, '0'), (index + 101).toString(16).padStart(64, '0'), cursorBase.toISOString(), index],
      );
    }
    const firstPage = await request(base, 'GET', `/feed/posts/${pagePostId}/comments`, author.token);
    assert.equal(firstPage.status, 200);
    assert.equal(firstPage.json.items.length, 20);
    assert.ok(firstPage.json.nextCursor);
    const cursorPayload = JSON.parse(Buffer.from(firstPage.json.nextCursor.split('.')[0], 'base64url').toString('utf8'));
    assert.equal('viewerId' in cursorPayload, false);
    assert.match(cursorPayload.createdAt, /\.\d{6}Z$/u);
    const secondPage = await request(base, 'GET', `/feed/posts/${pagePostId}/comments?cursor=${encodeURIComponent(firstPage.json.nextCursor)}`, author.token);
    assert.equal(secondPage.status, 200);
    assert.equal(secondPage.json.items.length, 2);
    assert.equal(new Set([...firstPage.json.items, ...secondPage.json.items].map((item) => item.commentId)).size, 22);
    const replayedCursor = await request(base, 'GET', `/feed/posts/${pagePostId}/comments?cursor=${encodeURIComponent(firstPage.json.nextCursor)}`, outsider.token);
    assert.equal(replayedCursor.status, 400);

    const deleteComment = await request(base, 'DELETE', `/feed/comments/${created.json.commentId}`, author.token);
    assert.equal(deleteComment.status, 200);
    assert.equal(await db.store.notificationUnreadCount(OWNER), 0);
    const afterCommentDelete = await db.store.notificationList(OWNER, { filter: 'all', limit: 20 });
    assert.equal(afterCommentDelete.items.some((item) => item.type === 'feed_comment'), false);

    const racePostId = id();
    await db.pool.query(
      "INSERT INTO feed_posts(post_id, owner_id, caption, audience, status, revision, idempotency_key_hash, request_fingerprint) "
      + "VALUES($1, $2, 'race', 'ALL', 'published', 1, $3, $4)",
      [racePostId, OWNER, '1'.repeat(64), '2'.repeat(64)],
    );
    const raceComment = await request(base, 'POST', `/feed/posts/${racePostId}/comments`, author.token, { body: 'race update' }, { 'idempotency-key': 'feed-comment-race-key-000001' });
    assert.equal(raceComment.status, 201);
    const blocker = await db.pool.connect();
    try {
      await blocker.query('BEGIN');
      await blocker.query('SELECT post_id FROM feed_posts WHERE post_id = $1 FOR UPDATE', [racePostId]);
      const pendingUpdate = request(base, 'PATCH', `/feed/comments/${raceComment.json.commentId}`, author.token, { body: 'late update', expectedRevision: 1 });
      await new Promise((resolve) => setTimeout(resolve, 40));
      await blocker.query("UPDATE feed_posts SET status = 'deleting' WHERE post_id = $1", [racePostId]);
      await blocker.query('COMMIT');
      const raced = await pendingUpdate;
      assert.equal(raced.status, 404);
    } finally {
      await blocker.query('ROLLBACK').catch(() => {});
      blocker.release();
    }
  } finally {
    await new Promise((resolve, reject) => app.server.close((error) => error ? reject(error) : resolve()));
    await db.close();
  }
});
