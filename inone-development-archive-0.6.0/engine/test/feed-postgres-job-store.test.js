import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { testDatabase } from './helpers.js';
import { createFeedPostgresJobStore } from '../src/feed-postgres-job-store.js';

const URL = process.env.DATABASE_URL;
const MIGRATION_38 = readFileSync(new URL('../migrations/0038-feed-media-lease-fencing.sql', import.meta.url), 'utf8');
const MIGRATION_39 = readFileSync(new URL('../migrations/0039-feed-job-intake.sql', import.meta.url), 'utf8');
const RECEIPT = Object.freeze({
  objectKey: 'a'.repeat(32),
  kind: 'image',
  byteLength: 2048,
  sha256: 'b'.repeat(64),
});

async function database() {
  const db = await testDatabase();
  await db.pool.query(MIGRATION_38);
  await db.pool.query(MIGRATION_39);
  await db.pool.query(
    "INSERT INTO accounts (user_id, password_hash) VALUES ('@feed-jobs', 'test-hash')",
  );
  await db.pool.query(
    "INSERT INTO devices (device_key, user_id, device_id, label, created_at) VALUES ('@feed-jobs|device-1', '@feed-jobs', 'device-1', 'test', 1)",
  );
  return db;
}

test('Feed enqueue atomically persists media, trusted receipt and queued job', { skip: !URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: (() => {
        const ids = ['1'.repeat(32), '2'.repeat(32)];
        return () => ids.shift();
      })(),
    });
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
    });
    assert.deepEqual(queued, {
      mediaId: '1'.repeat(32),
      jobId: '2'.repeat(32),
      state: 'queued',
    });
    const media = (await db.pool.query(
      'SELECT processing_status, source_byte_length, source_sha256 FROM feed_media WHERE media_id = $1',
      [queued.mediaId],
    )).rows[0];
    const job = (await db.pool.query(
      'SELECT state FROM feed_media_jobs WHERE job_id = $1',
      [queued.jobId],
    )).rows[0];
    assert.equal(media.processing_status, 'quarantined');
    assert.equal(Number(media.source_byte_length), RECEIPT.byteLength);
    assert.equal(media.source_sha256, RECEIPT.sha256);
    assert.equal(job.state, 'queued');
  } finally {
    await db.close();
  }
});

test('Feed dispatch atomically claims one queued job and returns trusted processing data', { skip: !URL }, async () => {
  const db = await database();
  try {
    let id = 10;
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: () => (id++).toString(16).padStart(32, '0'),
    });
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
    });
    const claims = await Promise.all([
      store.claimNextJob({ ownerId: 'worker-instance-a', leaseDurationMs: 5000 }),
      store.claimNextJob({ ownerId: 'worker-instance-b', leaseDurationMs: 5000 }),
    ]);
    const won = claims.filter(Boolean);
    assert.equal(won.length, 1);
    assert.equal(won[0].jobId, queued.jobId);
    assert.equal(won[0].mediaId, queued.mediaId);
    assert.equal(won[0].quarantineObjectId, RECEIPT.objectKey);
    assert.deepEqual(won[0].quarantineRecord, {
      kind: 'image',
      byteLength: RECEIPT.byteLength,
      sha256: RECEIPT.sha256,
    });
    assert.equal(won[0].lease.fencingToken, 1);
    assert.equal(await store.claimNextJob({ ownerId: 'worker-instance-c', leaseDurationMs: 5000 }), null);
  } finally {
    await db.close();
  }
});

test('Feed failure is fenced and moves media out of the processing state', { skip: !URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: (() => {
        const ids = ['3'.repeat(32), '4'.repeat(32)];
        return () => ids.shift();
      })(),
    });
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
    });
    const claim = await store.claimNextJob({ ownerId: 'worker-instance-a', leaseDurationMs: 5000 });
    assert.equal(await store.markFailed({ ...claim.lease, fencingToken: claim.lease.fencingToken + 1 }), false);
    assert.equal(await store.markFailed(claim.lease), true);
    const rows = await db.pool.query(
      `SELECT job.state, media.processing_status
         FROM feed_media_jobs job JOIN feed_media media ON media.media_id = job.media_id
        WHERE job.job_id = $1`,
      [queued.jobId],
    );
    assert.equal(rows.rows[0].state, 'failed');
    assert.equal(rows.rows[0].processing_status, 'rejected');
  } finally {
    await db.close();
  }
});


test('Feed enqueue revalidates and locks the active owner device in the database transaction', { skip: !URL }, async () => {
  const db = await database();
  try {
    await db.pool.query("UPDATE devices SET revoked = TRUE WHERE device_key = '@feed-jobs|device-1'");
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: (() => {
        const ids = ['5'.repeat(32), '6'.repeat(32)];
        return () => ids.shift();
      })(),
    });
    await assert.rejects(store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
    }), { code: 'FEED_UPLOAD_DEVICE_REVOKED' });
    assert.equal((await db.pool.query('SELECT 1 FROM feed_media')).rowCount, 0);
    assert.equal((await db.pool.query('SELECT 1 FROM feed_media_jobs')).rowCount, 0);
  } finally {
    await db.close();
  }
});
