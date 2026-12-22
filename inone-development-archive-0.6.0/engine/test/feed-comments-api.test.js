import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { createFeedPostStore } from '../src/feed-post-store.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(32).toString('hex');
const id = () => randomBytes(16).toString('hex');

async function request(base, method, path, token, body, headers = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : {} };
}

test('Feed comment HTTP routes require auth and enforce create, edit, delete and inbox access', {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = await storeForTest(PEPPER);
  const ownerId = '@feed-comments-api-owner:example.test';
  const commenterId = '@feed-comments-api-commenter:example.test';
  const outsiderId = '@feed-comments-api-outsider:example.test';
  const postId = id();
  const postStore = createFeedPostStore({ pool: db.pool, cursorSecret: PEPPER });
  const runtime = createServer({
    pinPepper: PEPPER,
    store: db.store,
    feedPostStore: postStore,
    registrationMode: 'open',
    requirePhone: false,
  });
  await new Promise((resolve) => runtime.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + runtime.server.address().port;

  try {
    const owner = await ChatClient.create(base, ownerId, 'feed-comments-owner-device', DEFAULT_PASSWORD);
    const commenter = await ChatClient.create(base, commenterId, 'feed-comments-author-device', DEFAULT_PASSWORD);
    const outsider = await ChatClient.create(base, outsiderId, 'feed-comments-outsider-device', DEFAULT_PASSWORD);
    for (const [userId, nickname] of [[ownerId, 'Post owner'], [commenterId, 'Comment author'], [outsiderId, 'Outsider']]) {
      await db.store.setNicknameForTests(userId, nickname);
    }
    await db.pool.query(
      "INSERT INTO feed_posts(post_id, owner_id, caption, audience, status, revision, idempotency_key_hash, request_fingerprint) "
      + "VALUES($1, $2, 'API test post', 'ALL', 'published', 1, $3, $4)",
      [postId, ownerId, randomBytes(32).toString('hex'), randomBytes(32).toString('hex')],
    );

    const anonymous = await request(base, 'GET', '/feed/posts/' + postId + '/comments');
    assert.equal(anonymous.status, 401);

    const created = await request(
      base, 'POST', '/feed/posts/' + postId + '/comments', commenter.token,
      { body: 'HTTP comment' }, { 'idempotency-key': 'feed-comment-http-create-0001' },
    );
    assert.equal(created.status, 201);
    assert.equal(created.json.body, 'HTTP comment');
    assert.equal(created.json.author.nickname, 'Comment author');

    const replay = await request(
      base, 'POST', '/feed/posts/' + postId + '/comments', commenter.token,
      { body: 'HTTP comment' }, { 'idempotency-key': 'feed-comment-http-create-0001' },
    );
    assert.equal(replay.status, 200);
    assert.equal(replay.json.commentId, created.json.commentId);

    const foreignEdit = await request(
      base, 'PATCH', '/feed/comments/' + created.json.commentId, outsider.token,
      { body: 'not mine', expectedRevision: 1 },
    );
    assert.equal(foreignEdit.status, 404);

    const edited = await request(
      base, 'PATCH', '/feed/comments/' + created.json.commentId, commenter.token,
      { body: 'Edited over HTTP', expectedRevision: 1 },
    );
    assert.equal(edited.status, 200);
    assert.equal(edited.json.revision, 2);

    const listed = await request(base, 'GET', '/feed/posts/' + postId + '/comments', owner.token);
    assert.equal(listed.status, 200);
    assert.equal(listed.json.items.length, 1);
    assert.equal(listed.json.items[0].body, 'Edited over HTTP');

    const inbox = await request(base, 'GET', '/notifications', owner.token);
    assert.equal(inbox.status, 200);
    assert.equal(inbox.json.items.length, 1);
    assert.equal(inbox.json.items[0].type, 'feed_comment');

    const deleted = await request(base, 'DELETE', '/feed/comments/' + created.json.commentId, commenter.token);
    assert.equal(deleted.status, 200);
    assert.equal(deleted.json.state, 'deleted');

    const hidden = await request(base, 'GET', '/feed/posts/' + postId + '/comments', owner.token);
    assert.equal(hidden.status, 200);
    assert.equal(hidden.json.items.length, 0);
  } finally {
    await new Promise((resolve, reject) => runtime.server.close((error) => error ? reject(error) : resolve()));
    await db.close();
  }
});
