import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { testDatabase } from './helpers.js';
import { createFeedPostgresJobStore } from '../src/feed-postgres-job-store.js';

const DATABASE_URL = process.env.DATABASE_URL;
const RECEIPT = Object.freeze({
  objectKey: 'a'.repeat(32),
  kind: 'image',
  byteLength: 2048,
  sha256: 'b'.repeat(64),
});

async function database() {
  const db = await testDatabase();
  await db.pool.query(
    "INSERT INTO accounts (user_id, password_hash) VALUES ('@feed-jobs', 'test-hash')",
  );
  await db.pool.query(
    "INSERT INTO devices (device_key, user_id, device_id, label, created_at) VALUES ('@feed-jobs|device-1', '@feed-jobs', 'device-1', 'test', 1)",
  );
  return db;
}

async function reserve(store, receipt = RECEIPT, ownerId = '@feed-jobs', reservationId = 'f'.repeat(32)) {
  await store.reserveUpload({
    ownerId,
    objectKey: receipt.objectKey,
    byteLength: receipt.byteLength,
    idempotencyKeyHash: createHash('sha256').update(reservationId).digest('hex'),
    globalCeilingBytes: 10 * 1024 * 1024 * 1024,
    availableBytes: 10 * 1024 * 1024 * 1024,
    minFreeBytes: 1,
    reservationId,
  });
  return reservationId;
}

test('Feed enqueue atomically persists media, trusted receipt and queued job', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: (() => {
        const ids = ['1'.repeat(32), '2'.repeat(32)];
        return () => ids.shift();
      })(),
    });
    const reservationId = await reserve(store);
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
      reservationId,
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

test('Feed dispatch atomically claims one queued job and returns trusted processing data', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    let id = 10;
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: () => (id++).toString(16).padStart(32, '0'),
    });
    const reservationId = await reserve(store);
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
      reservationId,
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

test('Feed worker receipt lookup returns only trusted non-deleted source metadata', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({ pool: db.pool });
    const reservationId = await reserve(store);
    await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
      reservationId,
    });

    assert.deepEqual(await store.getQuarantineRecord(RECEIPT.objectKey), {
      kind: RECEIPT.kind,
      byteLength: RECEIPT.byteLength,
      sha256: RECEIPT.sha256,
    });
    assert.equal(await store.getQuarantineRecord('c'.repeat(32)), null);
    await db.pool.query(
      'UPDATE feed_media SET quarantine_deleted_at = clock_timestamp() WHERE quarantine_object_key = $1',
      [RECEIPT.objectKey],
    );
    assert.equal(await store.getQuarantineRecord(RECEIPT.objectKey), null);
    await assert.rejects(
      store.getQuarantineRecord('../not-an-object-id'),
      /Invalid Feed quarantine object ID/u,
    );
  } finally {
    await db.close();
  }
});

test('Feed failure is fenced and moves media out of the processing state', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({
      pool: db.pool,
      randomId: (() => {
        const ids = ['3'.repeat(32), '4'.repeat(32)];
        return () => ids.shift();
      })(),
    });
    const reservationId = await reserve(store);
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
      reservationId,
    });
    const claim = await store.claimNextJob({ ownerId: 'worker-instance-a', leaseDurationMs: 5000 });
    assert.equal(await store.markFailed({ ...claim.lease, fencingToken: claim.lease.fencingToken + 1 }), false);
    assert.equal(await store.markFailed(claim.lease), true);
    const rows = await db.pool.query(
      `SELECT job.state, media.processing_status, media.terminal_failed_at,
              media.retention_expires_at,
              EXTRACT(EPOCH FROM (media.retention_expires_at - media.terminal_failed_at)) AS retention_seconds
         FROM feed_media_jobs job JOIN feed_media media ON media.media_id = job.media_id
        WHERE job.job_id = $1`,
      [queued.jobId],
    );
    assert.equal(rows.rows[0].state, 'failed');
    assert.equal(rows.rows[0].processing_status, 'rejected');
    assert.ok(rows.rows[0].terminal_failed_at);
    assert.equal(Number(rows.rows[0].retention_seconds), 72 * 60 * 60);
  } finally {
    await db.close();
  }
});


test('Feed enqueue revalidates and locks the active owner device in the database transaction', { skip: !DATABASE_URL }, async () => {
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
    const reservationId = await reserve(store);
    await assert.rejects(store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
      reservationId,
    }), { code: 'FEED_UPLOAD_DEVICE_REVOKED' });
    assert.equal((await db.pool.query('SELECT 1 FROM feed_media')).rowCount, 0);
    assert.equal((await db.pool.query('SELECT 1 FROM feed_media_jobs')).rowCount, 0);
  } finally {
    await db.close();
  }
});

test('Feed reservation serializes concurrent uploads and charges bytes only once', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    await db.pool.query("INSERT INTO accounts (user_id, password_hash) VALUES ('@feed-other', 'test-hash')");
    const store = createFeedPostgresJobStore({ pool: db.pool });
    const first = { ...RECEIPT, objectKey: 'c'.repeat(32), byteLength: 600 * 1024 * 1024 };
    const second = { ...RECEIPT, objectKey: 'd'.repeat(32), byteLength: 500 * 1024 * 1024 };
    const results = await Promise.allSettled([
      store.reserveUpload({ ownerId: '@feed-jobs', objectKey: first.objectKey, byteLength: first.byteLength, idempotencyKeyHash: 'a'.repeat(64), globalCeilingBytes: 10 * 1024 * 1024 * 1024, availableBytes: 10 * 1024 * 1024 * 1024, minFreeBytes: 1, reservationId: '7'.repeat(32) }),
      store.reserveUpload({ ownerId: '@feed-jobs', objectKey: second.objectKey, byteLength: second.byteLength, idempotencyKeyHash: 'b'.repeat(64), globalCeilingBytes: 10 * 1024 * 1024 * 1024, availableBytes: 10 * 1024 * 1024 * 1024, minFreeBytes: 1, reservationId: '8'.repeat(32) }),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected' && result.reason.code === 'FEED_STORAGE_QUOTA').length, 1);
    const counters = (await db.pool.query("SELECT used_bytes, reserved_bytes FROM feed_storage_accounts WHERE owner_id = '@feed-jobs'")).rows[0];
    assert.equal(Number(counters.used_bytes), 0);
    assert.ok(Number(counters.reserved_bytes) <= 1024 * 1024 * 1024);
  } finally {
    await db.close();
  }
});

test('Feed reservation release is idempotent and does not release committed usage', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({ pool: db.pool });
    const reservationId = await reserve(store);
    assert.equal(await store.releaseUploadReservation(reservationId), true);
    assert.equal(await store.releaseUploadReservation(reservationId), true);
    let counters = (await db.pool.query("SELECT used_bytes, reserved_bytes FROM feed_storage_accounts WHERE owner_id = '@feed-jobs'")).rows[0];
    assert.equal(Number(counters.reserved_bytes), 0);
    const nextReservationId = '9'.repeat(32);
    await store.reserveUpload({ ownerId: '@feed-jobs', objectKey: 'e'.repeat(32), byteLength: RECEIPT.byteLength, idempotencyKeyHash: '9'.repeat(64), globalCeilingBytes: 10 * 1024 * 1024 * 1024, availableBytes: 10 * 1024 * 1024 * 1024, minFreeBytes: 1, reservationId: nextReservationId });
    await store.enqueue({ ownerId: '@feed-jobs', ownerDeviceKey: '@feed-jobs|device-1', receipt: { ...RECEIPT, objectKey: 'e'.repeat(32) }, reservationId: nextReservationId });
    assert.equal(await store.releaseUploadReservation(nextReservationId), false);
    counters = (await db.pool.query("SELECT used_bytes, reserved_bytes FROM feed_storage_accounts WHERE owner_id = '@feed-jobs'")).rows[0];
    assert.equal(Number(counters.used_bytes), RECEIPT.byteLength);
    assert.equal(Number(counters.reserved_bytes), 0);
  } finally {
    await db.close();
  }
});

test('Feed 1 GiB quota accepts the exact boundary and rejects one byte beyond', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({ pool: db.pool });
    const max = 1024 * 1024 * 1024;
    const exact = await store.reserveUpload({
      ownerId: '@feed-jobs', objectKey: 'a'.repeat(32), byteLength: max,
      idempotencyKeyHash: 'c'.repeat(64),
      globalCeilingBytes: 3 * max, availableBytes: 3 * max, minFreeBytes: 1,
      reservationId: '1'.repeat(32),
    });
    assert.equal(exact.state, 'pending');
    await assert.rejects(store.reserveUpload({
      ownerId: '@feed-jobs', objectKey: 'b'.repeat(32), byteLength: max + 1,
      idempotencyKeyHash: 'd'.repeat(64),
      globalCeilingBytes: 3 * max, availableBytes: 3 * max, minFreeBytes: 1,
      reservationId: '2'.repeat(32),
    }), { code: 'FEED_STORAGE_QUOTA' });
    assert.equal(await store.releaseUploadReservation(exact.reservationId), true);
  } finally {
    await db.close();
  }
});

test('Feed account quotas are independent while global ceiling is shared', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    await db.pool.query("INSERT INTO accounts (user_id, password_hash) VALUES ('@feed-other', 'test-hash')");
    const store = createFeedPostgresJobStore({ pool: db.pool });
    const max = 1024 * 1024 * 1024;
    const args = {
      byteLength: max,
      idempotencyKeyHash: 'e'.repeat(64),
      globalCeilingBytes: 3 * max,
      availableBytes: 3 * max,
      minFreeBytes: 1,
    };
    const a = await store.reserveUpload({ ...args, ownerId: '@feed-jobs', objectKey: 'a'.repeat(32), reservationId: '3'.repeat(32) });
    const b = await store.reserveUpload({ ...args, ownerId: '@feed-other', objectKey: 'b'.repeat(32), reservationId: '4'.repeat(32) });
    assert.equal(a.state, 'pending');
    assert.equal(b.state, 'pending');
    assert.equal(await store.releaseUploadReservation(a.reservationId), true);
    assert.equal(await store.releaseUploadReservation(b.reservationId), true);
  } finally {
    await db.close();
  }
});

test('Feed global ceiling and live low-disk headroom reject reservations atomically', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({ pool: db.pool });
    await assert.rejects(store.reserveUpload({
      ownerId: '@feed-jobs', objectKey: 'a'.repeat(32), byteLength: 1024,
      idempotencyKeyHash: 'f'.repeat(64),
      globalCeilingBytes: 10_000, availableBytes: 1024, minFreeBytes: 1,
      reservationId: '5'.repeat(32),
    }), { code: 'FEED_STORAGE_GLOBAL_LIMIT' });
  } finally {
    await db.close();
  }
});

test('Feed terminal cleanup waits 72 hours, retry resets retention, and deletion releases usage once', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    let id = 20;
    const store = createFeedPostgresJobStore({ pool: db.pool, randomId: () => (id++).toString(16).padStart(32, '0') });
    const reservationId = await reserve(store);
    const queued = await store.enqueue({
      ownerId: '@feed-jobs',
      ownerDeviceKey: '@feed-jobs|device-1',
      receipt: RECEIPT,
      reservationId,
    });
    const claim = await store.claimNextJob({ ownerId: 'worker-instance-retention', leaseDurationMs: 5000 });
    assert.equal(await store.markFailed(claim.lease), true);
    assert.deepEqual(await store.claimQuarantineCleanup({ limit: 10 }), []);
    let media = (await db.pool.query('SELECT terminal_failed_at, retention_expires_at FROM feed_media WHERE media_id = $1', [queued.mediaId])).rows[0];
    assert.ok(media.terminal_failed_at && media.retention_expires_at);
    assert.equal(await store.requeueFailed(queued.jobId), true);
    media = (await db.pool.query('SELECT terminal_failed_at, retention_expires_at FROM feed_media WHERE media_id = $1', [queued.mediaId])).rows[0];
    assert.equal(media.terminal_failed_at, null);
    assert.equal(media.retention_expires_at, null);
    const retry = await store.claimNextJob({ ownerId: 'worker-instance-retention', leaseDurationMs: 5000 });
    assert.equal(await store.markFailed(retry.lease), true);
    await db.pool.query("UPDATE feed_media SET retention_expires_at = clock_timestamp() - interval '1 second' WHERE media_id = $1", [queued.mediaId]);
    const expired = await store.claimQuarantineCleanup({ limit: 10 });
    assert.equal(expired.length, 1);
    assert.equal(expired[0].mediaId, queued.mediaId);
    assert.equal(await store.requeueFailed(queued.jobId), false, 'claimed physical deletion fences a concurrent retry');
    assert.equal(await store.recordQuarantineDeleted({ mediaId: queued.mediaId, objectKey: RECEIPT.objectKey }), true);
    assert.equal(await store.recordQuarantineDeleted({ mediaId: queued.mediaId, objectKey: RECEIPT.objectKey }), true);
    const counters = (await db.pool.query("SELECT used_bytes, reserved_bytes FROM feed_storage_accounts WHERE owner_id = '@feed-jobs'")).rows[0];
    assert.equal(Number(counters.used_bytes), 0);
    assert.equal(Number(counters.reserved_bytes), 0);
    assert.equal(await store.requeueFailed(queued.jobId), false);
  } finally {
    await db.close();
  }
});

test('Feed storage readiness rejects unaccounted legacy media and undersized global ceilings', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({ pool: db.pool });
    assert.deepEqual(await store.assertStorageReady({ globalCeilingBytes: 1024 * 1024 }), {
      usedBytes: 0,
      reservedBytes: 0,
    });
    await db.pool.query(
      `INSERT INTO feed_media
        (media_id, owner_id, owner_device_key, kind, quarantine_object_key)
       VALUES ($1, '@feed-jobs', '@feed-jobs|device-1', 'image', $2)`,
      ['a'.repeat(32), 'b'.repeat(32)],
    );
    await db.pool.query(
      `INSERT INTO feed_storage_unaccounted_objects (media_id, owner_id, object_key)
       VALUES ($1, '@feed-jobs', $2)`,
      ['a'.repeat(32), 'b'.repeat(32)],
    );
    await db.pool.query('UPDATE feed_storage_global SET unaccounted_objects = 1 WHERE singleton = TRUE');
    await assert.rejects(
      store.assertStorageReady({ globalCeilingBytes: 1024 * 1024 }),
      { code: 'FEED_STORAGE_RECONCILIATION_REQUIRED' },
    );
    await assert.rejects(
      store.reserveUpload({
        ownerId: '@feed-jobs',
        objectKey: 'c'.repeat(32),
        byteLength: 100,
        idempotencyKeyHash: 'a'.repeat(64),
        globalCeilingBytes: 1024 * 1024,
        availableBytes: 1024 * 1024,
        minFreeBytes: 1,
        reservationId: 'd'.repeat(32),
      }),
      { code: 'FEED_STORAGE_RECONCILIATION_REQUIRED' },
    );
  } finally {
    await db.close();
  }
});

test('Feed reservation idempotency rejects concurrent duplicates and safely reuses released keys', { skip: !DATABASE_URL }, async () => {
  const db = await database();
  try {
    const store = createFeedPostgresJobStore({ pool: db.pool });
    const base = {
      ownerId: '@feed-jobs',
      byteLength: RECEIPT.byteLength,
      idempotencyKeyHash: '7'.repeat(64),
      globalCeilingBytes: 10 * 1024 * 1024 * 1024,
      availableBytes: 10 * 1024 * 1024 * 1024,
      minFreeBytes: 1,
    };
    const first = await store.reserveUpload({
      ...base,
      objectKey: 'a'.repeat(32),
      reservationId: '8'.repeat(32),
    });
    await assert.rejects(store.reserveUpload({
      ...base,
      objectKey: 'b'.repeat(32),
      reservationId: '9'.repeat(32),
    }), { code: 'FEED_UPLOAD_IN_PROGRESS' });
    await assert.rejects(store.reserveUpload({
      ...base,
      byteLength: RECEIPT.byteLength + 1,
      objectKey: 'b'.repeat(32),
      reservationId: 'a'.repeat(32),
    }), { code: 'FEED_UPLOAD_IDEMPOTENCY_CONFLICT' });
    assert.equal(await store.releaseUploadReservation(first.reservationId), true);
    const retry = await store.reserveUpload({
      ...base,
      objectKey: 'b'.repeat(32),
      reservationId: 'c'.repeat(32),
    });
    assert.equal(retry.reservationId, first.reservationId);
    assert.equal(retry.state, 'pending');
    assert.equal(await store.releaseUploadReservation(retry.reservationId), true);
    const counters = (await db.pool.query("SELECT reserved_bytes FROM feed_storage_accounts WHERE owner_id = '@feed-jobs'")).rows[0];
    assert.equal(Number(counters.reserved_bytes), 0);
  } finally {
    await db.close();
  }
});
