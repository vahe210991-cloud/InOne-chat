import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { testDatabase } from './helpers.js';
import { createFeedPostgresLeaseStore } from '../src/feed-postgres-lease-store.js';

const DATABASE_URL_PRESENT = Boolean(process.env.DATABASE_URL);
const OWNER_A = 'worker-instance-a';
const OWNER_B = 'worker-instance-b';
const LEASE_MS = 5_000;
const FEED_LEASE_MIGRATION = readFileSync(new URL('../migrations/0038-feed-media-lease-fencing.sql', import.meta.url), 'utf8');

async function feedDatabase() {
  const db = await testDatabase();
  await db.pool.query(FEED_LEASE_MIGRATION);
  return db;
}

async function seededJob(pool, suffix = 'a') {
  const userId = `@feed-${suffix}`;
  const deviceKey = `${userId}|device-1`;
  const mediaId = suffix.padEnd(32, 'a').slice(0, 32);
  const jobId = suffix.padEnd(32, 'b').slice(0, 32);
  await pool.query('INSERT INTO accounts (user_id, password_hash) VALUES ($1, $2)', [userId, 'test-hash']);
  await pool.query(
    'INSERT INTO devices (device_key, user_id, device_id, created_at) VALUES ($1, $2, $3, 1)',
    [deviceKey, userId, 'device-1'],
  );
  await pool.query(
    `INSERT INTO feed_media (media_id, owner_id, owner_device_key, kind, quarantine_object_key)
     VALUES ($1, $2, $3, 'image', $4)`,
    [mediaId, userId, deviceKey, `quarantine-${suffix}`],
  );
  await pool.query(
    'INSERT INTO feed_media_jobs (job_id, media_id) VALUES ($1, $2)',
    [jobId, mediaId],
  );
  return { mediaId, jobId };
}

test('Feed PostgreSQL lease store serializes duplicate claims', { skip: !DATABASE_URL_PRESENT }, async () => {
  const db = await feedDatabase();
  try {
    const { jobId } = await seededJob(db.pool);
    const store = createFeedPostgresLeaseStore({ pool: db.pool });
    const results = await Promise.all([
      store.acquireLease({ jobId, ownerId: OWNER_A, leaseDurationMs: LEASE_MS }),
      store.acquireLease({ jobId, ownerId: OWNER_B, leaseDurationMs: LEASE_MS }),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const token = results.find(Boolean).fencingToken;
    assert.equal(token, 1);
    const winner = results[0] ? OWNER_A : OWNER_B;
    assert.equal(await store.isLeaseCurrent({ jobId, ownerId: winner, fencingToken: token }), true);
    assert.equal(await store.isLeaseCurrent({ jobId, ownerId: winner === OWNER_A ? OWNER_B : OWNER_A, fencingToken: token }), false);
  } finally {
    await db.close();
  }
});

test('expired lease can be reclaimed only with a larger fencing token', { skip: !DATABASE_URL_PRESENT }, async () => {
  const db = await feedDatabase();
  try {
    const { jobId } = await seededJob(db.pool);
    const store = createFeedPostgresLeaseStore({ pool: db.pool });
    const first = await store.acquireLease({ jobId, ownerId: OWNER_A, leaseDurationMs: LEASE_MS });
    await db.pool.query(
      "UPDATE feed_media_jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE job_id = $1",
      [jobId],
    );
    const second = await store.acquireLease({ jobId, ownerId: OWNER_B, leaseDurationMs: LEASE_MS });
    assert.ok(second.fencingToken > first.fencingToken);
    assert.equal(await store.renewLease({ jobId, ownerId: OWNER_A, fencingToken: first.fencingToken, leaseDurationMs: LEASE_MS }), false);
    assert.equal(await store.releaseLease({ jobId, ownerId: OWNER_A, fencingToken: first.fencingToken }), false);
    assert.equal(await store.isLeaseCurrent({ jobId, ownerId: OWNER_B, fencingToken: second.fencingToken }), true);
  } finally {
    await db.close();
  }
});

test('expired lease cannot be renewed even before another worker reclaims it', { skip: !DATABASE_URL_PRESENT }, async () => {
  const db = await feedDatabase();
  try {
    const { jobId } = await seededJob(db.pool);
    const store = createFeedPostgresLeaseStore({ pool: db.pool });
    const lease = await store.acquireLease({ jobId, ownerId: OWNER_A, leaseDurationMs: LEASE_MS });
    await db.pool.query(
      "UPDATE feed_media_jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE job_id = $1",
      [jobId],
    );
    assert.equal(await store.renewLease({ jobId, ownerId: OWNER_A, fencingToken: lease.fencingToken, leaseDurationMs: LEASE_MS }), false);
    assert.equal(await store.isLeaseCurrent({ jobId, ownerId: OWNER_A, fencingToken: lease.fencingToken }), false);
  } finally {
    await db.close();
  }
});

test('READY finalization atomically commits manifest and clears the lease', { skip: !DATABASE_URL_PRESENT }, async () => {
  const db = await feedDatabase();
  try {
    const { jobId, mediaId } = await seededJob(db.pool);
    const store = createFeedPostgresLeaseStore({ pool: db.pool });
    const lease = await store.acquireLease({ jobId, ownerId: OWNER_A, leaseDurationMs: LEASE_MS });
    const manifest = [{ variant: 'thumbnail', objectId: 'c'.repeat(32), byteLength: 123, sha256: 'd'.repeat(64) }];
    assert.equal(await store.finalizeReadyIfCurrent({ jobId, ownerId: OWNER_A, fencingToken: lease.fencingToken, mediaId, artifactManifest: manifest }), true);
    const media = (await db.pool.query('SELECT processing_status, artifact_manifest FROM feed_media WHERE media_id = $1', [mediaId])).rows[0];
    const job = (await db.pool.query('SELECT state, lease_owner, lease_expires_at FROM feed_media_jobs WHERE job_id = $1', [jobId])).rows[0];
    assert.equal(media.processing_status, 'ready');
    assert.deepEqual(media.artifact_manifest, manifest);
    assert.equal(job.state, 'ready');
    assert.equal(job.lease_owner, null);
    assert.equal(job.lease_expires_at, null);
    assert.equal(await store.finalizeReadyIfCurrent({ jobId, ownerId: OWNER_A, fencingToken: lease.fencingToken, mediaId, artifactManifest: manifest }), false);
  } finally {
    await db.close();
  }
});

test('expired worker cannot finalize READY', { skip: !DATABASE_URL_PRESENT }, async () => {
  const db = await feedDatabase();
  try {
    const { jobId, mediaId } = await seededJob(db.pool);
    const store = createFeedPostgresLeaseStore({ pool: db.pool });
    const lease = await store.acquireLease({ jobId, ownerId: OWNER_A, leaseDurationMs: LEASE_MS });
    await db.pool.query(
      "UPDATE feed_media_jobs SET lease_expires_at = clock_timestamp() - interval '1 second' WHERE job_id = $1",
      [jobId],
    );
    const manifest = [{ variant: 'thumbnail', objectId: 'e'.repeat(32), byteLength: 1, sha256: 'f'.repeat(64) }];
    assert.equal(await store.finalizeReadyIfCurrent({ jobId, ownerId: OWNER_A, fencingToken: lease.fencingToken, mediaId, artifactManifest: manifest }), false);
    const media = (await db.pool.query('SELECT processing_status FROM feed_media WHERE media_id = $1', [mediaId])).rows[0];
    assert.equal(media.processing_status, 'processing');
  } finally {
    await db.close();
  }
});

test('stale worker cannot finalize a different media row', { skip: !DATABASE_URL_PRESENT }, async () => {
  const db = await feedDatabase();
  try {
    const { jobId, mediaId } = await seededJob(db.pool);
    const other = await seededJob(db.pool, 'c');
    const store = createFeedPostgresLeaseStore({ pool: db.pool });
    const lease = await store.acquireLease({ jobId, ownerId: OWNER_A, leaseDurationMs: LEASE_MS });
    const manifest = [{ variant: 'thumbnail', objectId: 'e'.repeat(32), byteLength: 1, sha256: 'f'.repeat(64) }];
    assert.equal(await store.finalizeReadyIfCurrent({ jobId, ownerId: OWNER_A, fencingToken: lease.fencingToken, mediaId: other.mediaId, artifactManifest: manifest }), false);
    const media = (await db.pool.query('SELECT processing_status FROM feed_media WHERE media_id = $1', [mediaId])).rows[0];
    assert.equal(media.processing_status, 'processing');
  } finally {
    await db.close();
  }
});
