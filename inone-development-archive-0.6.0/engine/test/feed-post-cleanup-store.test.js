import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { createFeedPostCleanupStore } from '../src/feed-post-cleanup-store.js';
import { createMemoryObjectStore } from '../src/object-store.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(32).toString('hex');
const OWNER = '@feed-cleanup-owner:example.test';
const digest = (value) => createHash('sha256').update(value).digest('hex');

test('Feed post cleanup store fences expired workers and marks deleted only after cleanup', {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = await storeForTest(PEPPER);
  const server = createServer({
    pinPepper: PEPPER,
    store: db.store,
    objectStore: createMemoryObjectStore(),
    registrationMode: 'open',
    requirePhone: false,
  });
  await new Promise((resolve) => server.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.server.address().port;
  try {
    await ChatClient.create(base, OWNER, 'feed-cleanup-device', DEFAULT_PASSWORD);
    const cleanupStore = createFeedPostCleanupStore({ pool: db.pool });
    const postId = randomBytes(16).toString('hex');
    await db.pool.query(
      `INSERT INTO feed_posts
         (post_id, owner_id, caption, status, revision, idempotency_key_hash, request_fingerprint)
       VALUES ($1, $2, 'cleanup test', 'deleting', 1, $3, $4)`,
      [postId, OWNER, digest('cleanup-key-1'), digest('cleanup-fingerprint-1')],
    );
    await db.pool.query(
      "INSERT INTO feed_post_cleanup_outbox (post_id, state) VALUES ($1, 'queued')",
      [postId],
    );

    const first = await cleanupStore.claim({
      ownerId: 'feed-cleanup-worker-a',
      limit: 1,
      leaseMs: 10_000,
    });
    assert.equal(first.length, 1);
    assert.equal(first[0].postId, postId);
    assert.deepEqual(await cleanupStore.getArtifacts({
      postId,
      ownerId: 'feed-cleanup-worker-a',
      fencingToken: first[0].fencingToken,
    }), []);

    await db.pool.query(
      'UPDATE feed_post_cleanup_outbox SET lease_expires_at = clock_timestamp() - interval \'1 second\' WHERE post_id = $1',
      [postId],
    );
    const second = await cleanupStore.claim({
      ownerId: 'feed-cleanup-worker-b',
      limit: 1,
      leaseMs: 10_000,
    });
    assert.equal(second.length, 1);
    assert.ok(second[0].fencingToken > first[0].fencingToken);

    assert.equal(await cleanupStore.complete({
      postId,
      ownerId: 'feed-cleanup-worker-a',
      fencingToken: first[0].fencingToken,
    }), false);
    assert.equal(await cleanupStore.complete({
      postId,
      ownerId: 'feed-cleanup-worker-b',
      fencingToken: second[0].fencingToken,
    }), true);

    const result = await db.pool.query(
      'SELECT post.status, outbox.state FROM feed_posts post JOIN feed_post_cleanup_outbox outbox USING (post_id) WHERE post.post_id = $1',
      [postId],
    );
    assert.deepEqual(result.rows[0], { status: 'deleted', state: 'complete' });
  } finally {
    await new Promise((resolve, reject) => server.server.close((error) => error ? reject(error) : resolve()));
    await db.close();
  }
});
