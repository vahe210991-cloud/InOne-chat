import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { createMemoryObjectStore } from '../src/object-store.js';
import { createFeedPostgresJobStore } from '../src/feed-postgres-job-store.js';
import { createFeedPostgresLeaseStore } from '../src/feed-postgres-lease-store.js';
import { createFeedObjectStore, createFeedObjectStores } from '../src/feed-runtime.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@feed-upload-owner:example.test';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x03]);

async function start() {
  const db = await storeForTest(PEPPER);
  if (!db?.pool) return null;
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-upload-api-'));
  const chatFilesDirectory = path.join(tempRoot, 'chat-files');
  const quarantineDirectory = path.join(tempRoot, 'feed-quarantine');
  await mkdir(chatFilesDirectory, { recursive: true, mode: 0o700 });
  const feedStoreRuntime = await createFeedObjectStore({
    feedDirectory: quarantineDirectory,
    chatFilesDirectory,
    keyringJson: JSON.stringify({ test_feed_v1: '11'.repeat(32) }),
    activeKeyId: 'test_feed_v1',
  });
  const objectStore = createMemoryObjectStore();
  const feedObjectStore = feedStoreRuntime.objectStore;
  const srv = createServer({
    pinPepper: PEPPER,
    store: db.store,
    objectStore,
    feedObjectStore,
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
      db, srv, base, owner, objectStore, feedObjectStore, quarantineDirectory, chatFilesDirectory,
      async stop() {
        let cleanupError = null;
        try {
          await new Promise((resolve, reject) => {
            srv.server.close((error) => error ? reject(error) : resolve());
          });
        } catch (error) {
          cleanupError = error;
        }
        feedStoreRuntime.dispose();
        try { await rm(tempRoot, { recursive: true, force: true }); } catch (error) { cleanupError ??= error; }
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
    feedStoreRuntime.dispose();
    try { await rm(tempRoot, { recursive: true, force: true }); } catch (cleanupError) { cleanupErrors.push(cleanupError); }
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
    assert.equal((await s.feedObjectStore.get(row.rows[0].quarantine_object_key)).equals(JPEG), true);
    assert.equal(await s.objectStore.get(row.rows[0].quarantine_object_key), null);
    const encryptedBytes = await readFile(path.join(s.quarantineDirectory, row.rows[0].quarantine_object_key));
    assert.equal(encryptedBytes.subarray(0, 8).toString('ascii'), 'INONEF01');
    assert.equal(encryptedBytes.equals(JPEG), false);
    assert.deepEqual(await readdir(s.chatFilesDirectory), []);
    const workerStoreRuntime = await createFeedObjectStores({
      quarantineDirectory: s.quarantineDirectory,
      outputDirectory: path.join(path.dirname(s.quarantineDirectory), 'worker-output'),
      chatFilesDirectory: s.chatFilesDirectory,
      quarantineKeyringJson: JSON.stringify({ test_feed_v1: '11'.repeat(32) }),
      quarantineActiveKeyId: 'test_feed_v1',
      outputKeyringJson: JSON.stringify({ test_output_v1: '22'.repeat(32) }),
      outputActiveKeyId: 'test_output_v1',
    });
    try {
      assert.equal((await workerStoreRuntime.quarantineStore.get(row.rows[0].quarantine_object_key)).equals(JPEG), true);
    } finally {
      workerStoreRuntime.dispose();
    }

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
    const unauthenticatedStatus = await fetch(`${s.base}/feed/media/${accepted.mediaId}`);
    assert.equal(unauthenticatedStatus.status, 401);

    const statusResponse = await fetch(`${s.base}/feed/media/${accepted.mediaId}`, {
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(statusResponse.status, 200);
    const statusMutation = await fetch(`${s.base}/feed/media/${accepted.mediaId}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(statusMutation.status, 405);
    const status = await statusResponse.json();
    assert.deepEqual(Object.keys(status).sort(), [
      'byteLength', 'createdAt', 'kind', 'mediaId', 'readyAt', 'state', 'updatedAt',
    ]);
    assert.equal(status.mediaId, accepted.mediaId);
    assert.equal(status.state, 'queued');
    assert.equal(status.kind, 'image');
    assert.equal(status.byteLength, JPEG.length);
    assert.equal(status.readyAt, null);
    assert.ok(Number.isFinite(Date.parse(status.createdAt)));
    assert.ok(Number.isFinite(Date.parse(status.updatedAt)));

    // Exercise the public state projection through the trusted PostgreSQL lease/finalizer path.
    // This validates status mapping, not decoder or output-object acceptance.
    const leaseStore = createFeedPostgresLeaseStore({ pool: s.db.pool });
    const workerOwner = 'feed-status-worker';
    const lease = await leaseStore.acquireLease({
      jobId: accepted.jobId, ownerId: workerOwner, leaseDurationMs: 30_000,
    });
    assert.ok(lease);
    const processingResponse = await fetch(`${s.base}/feed/media/${accepted.mediaId}`, {
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(processingResponse.status, 200);
    assert.equal((await processingResponse.json()).state, 'processing');
    const finalized = await leaseStore.finalizeReadyIfCurrent({
      jobId: accepted.jobId,
      ownerId: workerOwner,
      fencingToken: lease.fencingToken,
      mediaId: accepted.mediaId,
      artifactManifest: [{ variant: 'preview', contentType: 'image/jpeg', byteLength: 1, sha256: 'a'.repeat(64) }],
    });
    assert.equal(finalized, true);
    const readyResponse = await fetch(`${s.base}/feed/media/${accepted.mediaId}`, {
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(readyResponse.status, 200);
    const readyStatus = await readyResponse.json();
    assert.equal(readyStatus.state, 'ready');
    assert.ok(Number.isFinite(Date.parse(readyStatus.readyAt)));

    const secondDevice = await ChatClient.loginFromNewDevice(
      s.base, OWNER, DEFAULT_PASSWORD, 'feed-upload-second-device', s.owner,
    );
    const secondDeviceStatus = await fetch(`${s.base}/feed/media/${accepted.mediaId}`, {
      headers: { authorization: `Bearer ${secondDevice.token}` },
    });
    assert.equal(secondDeviceStatus.status, 200);
    assert.equal((await secondDeviceStatus.json()).mediaId, accepted.mediaId);

    const other = await ChatClient.create(
      s.base, '@feed-upload-other:example.test', 'feed-upload-other-device', DEFAULT_PASSWORD,
    );
    const foreignStatus = await fetch(`${s.base}/feed/media/${accepted.mediaId}`, {
      headers: { authorization: `Bearer ${other.token}` },
    });
    assert.equal(foreignStatus.status, 404);
    assert.deepEqual(await foreignStatus.json(), { error: 'not found' });

    const unknownStatus = await fetch(`${s.base}/feed/media/${'f'.repeat(32)}`, {
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(unknownStatus.status, 404);
    const malformedStatus = await fetch(`${s.base}/feed/media/not-an-id`, {
      headers: { authorization: `Bearer ${s.owner.token}` },
    });
    assert.equal(malformedStatus.status, 404);
  } finally {
    await s.stop();
  }
});

test('Feed upload fails closed without a dedicated encrypted quarantine store', () => {
  assert.throws(() => createServer({
    pinPepper: PEPPER,
    feedJobStore: {},
    feedUploadEnabled: true,
  }), /dedicated encrypted Feed quarantine object store/u);
});
