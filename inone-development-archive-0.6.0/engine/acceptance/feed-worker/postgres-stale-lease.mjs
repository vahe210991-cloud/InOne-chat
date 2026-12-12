import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createFeedPostgresLeaseStore } from '../../src/feed-postgres-lease-store.js';

const { Pool } = pg;
const evidenceDir = process.env.FEED_ACCEPTANCE_EVIDENCE_DIR;
const connection = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT ?? 5432),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
  };
if (!connection.host && !connection.connectionString) {
  throw new Error('PostgreSQL acceptance requires a local socket connection or DATABASE_URL');
}
if (!evidenceDir) throw new Error('PostgreSQL acceptance requires FEED_ACCEPTANCE_EVIDENCE_DIR');

const schema = 'feed_acceptance_' + randomBytes(6).toString('hex');
const evidence = {
  status: 'RUNNING',
  schema,
  postgresImageId: process.env.FEED_ACCEPTANCE_PG_IMAGE_ID ?? null,
  scenario: 'stale-lease-cannot-publish-ready-after-reassignment',
};
const admin = new Pool({ ...connection, max: 1 });
let pool;
let schemaCreated = false;
let primaryError = null;

try {
  await admin.query('CREATE SCHEMA ' + schema);
  schemaCreated = true;
  pool = new Pool({
    ...connection,
    max: 8,
    options: '-c search_path=' + schema,
  });
  await pool.query(`
    CREATE TABLE accounts (
      user_id TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE devices (
      device_key TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES accounts (user_id),
      device_id TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );
  `);
  const migration = await readFile(
    new URL('../../migrations/0038-feed-media-lease-fencing.sql', import.meta.url),
    'utf8',
  );
  await pool.query(migration);

  const userId = '@feed-acceptance';
  const deviceKey = userId + '|device-1';
  const mediaId = randomBytes(16).toString('hex');
  const jobId = randomBytes(16).toString('hex');
  const ownerA = 'worker-instance-a';
  const ownerB = 'worker-instance-b';
  await pool.query(
    'INSERT INTO accounts (user_id, password_hash) VALUES ($1, $2)',
    [userId, 'acceptance-only-hash'],
  );
  await pool.query(
    'INSERT INTO devices (device_key, user_id, device_id, created_at) VALUES ($1, $2, $3, 1)',
    [deviceKey, userId, 'device-1'],
  );
  await pool.query(
    `INSERT INTO feed_media (media_id, owner_id, owner_device_key, kind, quarantine_object_key)
     VALUES ($1, $2, $3, 'image', $4)`,
    [mediaId, userId, deviceKey, 'quarantine-' + mediaId],
  );
  await pool.query(
    'INSERT INTO feed_media_jobs (job_id, media_id) VALUES ($1, $2)',
    [jobId, mediaId],
  );

  const store = createFeedPostgresLeaseStore({ pool });
  const leaseA = await store.acquireLease({
    jobId, ownerId: ownerA, leaseDurationMs: 1_000,
  });
  if (!leaseA) throw new Error('Initial lease A was not acquired');

  await pool.query(
    `UPDATE feed_media_jobs
        SET lease_expires_at = clock_timestamp() - interval '1 second'
      WHERE job_id = $1`,
    [jobId],
  );
  const leaseB = await store.acquireLease({
    jobId, ownerId: ownerB, leaseDurationMs: 5_000,
  });
  if (!leaseB || leaseB.fencingToken <= leaseA.fencingToken) {
    throw new Error('Reclaimed lease B did not receive a larger fencing token');
  }

  const staleManifest = [{
    variant: 'stale-thumbnail',
    objectId: randomBytes(16).toString('hex'),
    byteLength: 111,
    sha256: 'a'.repeat(64),
  }];
  const currentManifest = [{
    variant: 'current-thumbnail',
    objectId: randomBytes(16).toString('hex'),
    byteLength: 222,
    sha256: 'b'.repeat(64),
  }];

  const staleFinalizeAccepted = await store.finalizeReadyIfCurrent({
    jobId, ownerId: ownerA, fencingToken: leaseA.fencingToken, mediaId,
    artifactManifest: staleManifest,
  });
  const staleRenewAccepted = await store.renewLease({
    jobId, ownerId: ownerA, fencingToken: leaseA.fencingToken, leaseDurationMs: 5_000,
  });
  const staleReleaseAccepted = await store.releaseLease({
    jobId, ownerId: ownerA, fencingToken: leaseA.fencingToken,
  });
  const afterStale = (await pool.query(
    'SELECT processing_status, artifact_manifest FROM feed_media WHERE media_id = $1',
    [mediaId],
  )).rows[0];

  const currentFinalizeAccepted = await store.finalizeReadyIfCurrent({
    jobId, ownerId: ownerB, fencingToken: leaseB.fencingToken, mediaId,
    artifactManifest: currentManifest,
  });
  const staleFinalizeAfterReadyAccepted = await store.finalizeReadyIfCurrent({
    jobId, ownerId: ownerA, fencingToken: leaseA.fencingToken, mediaId,
    artifactManifest: staleManifest,
  });
  const finalMedia = (await pool.query(
    'SELECT processing_status, artifact_manifest FROM feed_media WHERE media_id = $1',
    [mediaId],
  )).rows[0];
  const finalJob = (await pool.query(
    'SELECT state, fencing_token, lease_owner, lease_expires_at FROM feed_media_jobs WHERE job_id = $1',
    [jobId],
  )).rows[0];

  const checks = {
    tokenA: leaseA.fencingToken,
    tokenB: leaseB.fencingToken,
    tokenMonotonic: leaseB.fencingToken > leaseA.fencingToken,
    staleFinalizeAccepted,
    staleRenewAccepted,
    staleReleaseAccepted,
    stateAfterStaleFinalize: afterStale.processing_status,
    manifestAfterStaleFinalize: afterStale.artifact_manifest,
    currentFinalizeAccepted,
    staleFinalizeAfterReadyAccepted,
    finalMediaStatus: finalMedia.processing_status,
    finalManifest: finalMedia.artifact_manifest,
    finalJobState: finalJob.state,
    finalJobFencingToken: Number(finalJob.fencing_token),
    finalLeaseOwner: finalJob.lease_owner,
    finalLeaseExpiresAt: finalJob.lease_expires_at,
  };
  if (checks.staleFinalizeAccepted !== false
    || checks.staleRenewAccepted !== false
    || checks.staleReleaseAccepted !== false
    || checks.stateAfterStaleFinalize !== 'processing'
    || checks.manifestAfterStaleFinalize.length !== 0
    || checks.currentFinalizeAccepted !== true
    || checks.staleFinalizeAfterReadyAccepted !== false
    || checks.finalMediaStatus !== 'ready'
    || checks.finalManifest.length !== 1
    || checks.finalManifest[0]?.variant !== currentManifest[0].variant
    || checks.finalManifest[0]?.objectId !== currentManifest[0].objectId
    || checks.finalManifest[0]?.byteLength !== currentManifest[0].byteLength
    || checks.finalManifest[0]?.sha256 !== currentManifest[0].sha256
    || checks.finalJobState !== 'ready'
    || checks.finalJobFencingToken !== leaseB.fencingToken
    || checks.finalLeaseOwner !== null
    || checks.finalLeaseExpiresAt !== null) {
    throw new Error('PostgreSQL stale lease fencing assertions failed: ' + JSON.stringify(checks));
  }
  evidence.status = 'PASS';
  evidence.jobId = jobId;
  evidence.mediaId = mediaId;
  evidence.checks = checks;
} catch (error) {
  primaryError = error;
  evidence.status = 'FAIL';
  evidence.error = error?.message ?? String(error);
} finally {
  try { if (pool) await pool.end(); } catch (error) {
    evidence.poolCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
  try {
    if (schemaCreated) {
      await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
      evidence.schemaDropped = true;
    }
  } catch (error) {
    evidence.schemaDropped = false;
    evidence.schemaCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
  try { await admin.end(); } catch (error) {
    evidence.adminCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
  if (primaryError) evidence.status = 'FAIL';
  else evidence.schemaDropped = true;
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(
    path.join(evidenceDir, 'postgres-stale-lease.json'),
    JSON.stringify(evidence, null, 2),
  );
  const summaryPath = path.join(evidenceDir, 'RESULT.json');
  try {
    const summary = JSON.parse(await readFile(summaryPath, 'utf8'));
    summary.scenarios = [...new Set([...(summary.scenarios ?? []), 'postgres-stale-lease-fencing'])];
    summary.excludedManualGates = (summary.excludedManualGates ?? [])
      .filter((gate) => gate !== 'postgres-stale-fence');
    summary.postgresStaleLeaseStatus = evidence.status;
    await writeFile(summaryPath, JSON.stringify(summary, null, 2));
  } catch (error) {
    evidence.summaryUpdateError = error?.message ?? String(error);
    evidence.status = 'FAIL';
    primaryError ??= error;
  }
}
if (primaryError) throw primaryError;
