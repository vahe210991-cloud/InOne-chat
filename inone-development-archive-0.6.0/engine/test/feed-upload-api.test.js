import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { createMemoryObjectStore } from '../src/object-store.js';
import { createFeedPostgresJobStore } from '../src/feed-postgres-job-store.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@feed-upload-owner:example.test';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x03]);

async function start() {
  const db = await storeForTest(PEPPER);
  if (!db?.pool) return null;
  const objectStore = { ...createMemoryObjectStore(), root: '/tmp' };
  const srv = createServer({
    pinPepper: PEPPER,
    store: db.store,
    objectStore,
    feedJobStore: createFeedPostgresJobStore({ pool: db.pool }),
    feedUploadEnabled: true,
    feedStorageMaxBytes: 100 * 1024 * 1024,
    feedStorageMinFreeBytes: 1,
    registrationMode: 'open',
    requirePhone: false,
  });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  try {
    const owner = await ChatClient.create(base, OWNER, 'feed-upload-device', DEFAULT_PASSWORD);
    return {
      db, srv, base, owner, objectStore,
      async stop() {
        let cleanupError = null;
        try {
          await new Promise((resolve, reject) => {
            srv.server.close((error) => error ? reject(error) : resolve());
          });
        } catch (error) {
          cleanupError = error;
        }
        try { await db.close(); } catch (error) { cleanupError ??= error; }
        if (cleanupError) throw cleanupError;
      },
    };
  } catch (error) {
    const cleanupErrors = [];
    try {
      await new Promise((resolve, reject) => {
        srv.server.close((closeError) => closeError ? reject(closeError) : resolve());
      });
    } catch (cleanupError) {
      cleanupErrors.push(cleanupError);
    }
    try { await db.close(); } catch (cleanupError) { cleanupErrors.push(cleanupError); }
    if (cleanupErrors.length) {
      throw new AggregateError(
        [error, ...cleanupErrors],
        'Feed upload API test setup failed and resource cleanup was incomplete',
      );
    }
    throw error;
  }
}

test('authenticated Feed upload creates a durable job but never exposes quarantine through generic object reads', { skip: !process.env.DATABASE_URL }, async () => {
  const s = await start();
  try {
    const unauthenticated = await fetch(`${s.base}/feed/media`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream', 'content-length': String(JPEG.length) },
      body: JPEG,
    });
    assert.equal(unauthenticated.status, 401);

    const uploaded = await fetch(`${s.base}/feed/media`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${s.owner.token}`,
        'content-type': 'application/octet-stream',
        'content-length': String(JPEG.length),
        'idempotency-key': 'feed-api-upload-key-0001',
      },
      body: JPEG,
    });
    assert.equal(uploaded.status, 202);
    const accepted = await uploaded.json();
    assert.equal(accepted.state, 'queued');
    assert.equal(accepted.kind, 'image');
    const row = await s.db.pool.query(
      `SELECT media.owner_id, media.owner_device_key, media.quarantine_object_key,
              media.source_byte_length, job.state
         FROM feed_media media
         JOIN feed_media_jobs job ON job.media_id = media.media_id
        WHERE media.media_id = $1`,
      [accepted.mediaId],
    );
    assert.equal(row.rows.length, 1);
    assert.equal(row.rows[0].owner_id, OWNER);
    assert.equal(row.rows[0].owner_device_key, `${OWNER}|feed-upload-device`);
    assert.equal(Number(row.rows[0].source_byte_length), JPEG.length);
    assert.equal(row.rows[0].state, 'queued');
    assert.equal((await s.objectStore.get(row.rows[0].quarantine_object_key)).equals(JPEG), true);

    const replay = await fetch(`${s.base}/feed/media`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${s.owner.token}`,
        'content-type': 'application/octet-stream',
        'content-length': String(JPEG.length),
        'idempotency-key': 'feed-api-upload-key-0001',
      },
      body: JPEG,
    });
    assert.equal(replay.status, 202);
    assert.equal((await replay.json()).mediaId, accepted.mediaId);
    assert.equal((await s.db.pool.query('SELECT 1 FROM feed_media WHERE owner_id = $1', [OWNER])).rowCount, 1);
    assert.equal((await s.db.pool.query('SELECT 1 FROM feed_upload_reservations WHERE owner_id = $1', [OWNER])).rowCount, 1);

    const directObjectRead = await fetch(`${s.base}/objects/${row.rows[0].quarantine_object_key}`, {
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(directObjectRead.status, 404);
  } finally {
    await s.stop();
  }
});
