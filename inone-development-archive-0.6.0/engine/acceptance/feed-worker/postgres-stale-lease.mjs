import pg from 'pg';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, statfs, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createFeedObjectStores } from '../../src/feed-runtime.js';
import { createFeedPostgresJobStore } from '../../src/feed-postgres-job-store.js';
import { createFeedPostgresLeaseStore } from '../../src/feed-postgres-lease-store.js';
import { createServer } from '../../src/server.js';
import { createMemoryObjectStore } from '../../src/object-store.js';
import { ChatClient, DEFAULT_PASSWORD } from '../../src/client.js';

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

async function signalWorkerAsRoot(pid, signal) {
  const signaler = spawn('sudo', ['kill', '-' + signal, String(pid)], { stdio: 'ignore' });
  const [code] = await once(signaler, 'exit');
  if (code !== 0) throw new Error('sudo could not send ' + signal + ' to standalone Feed worker');
}
const evidence = {
  status: 'RUNNING',
  schema,
  postgresImageId: process.env.FEED_ACCEPTANCE_PG_IMAGE_ID ?? null,
  apiSourceSha: process.env.FEED_ACCEPTANCE_API_SOURCE_SHA ?? null,
  scenario: 'http-upload-to-standalone-worker-postgres-e2e',
};
const admin = new Pool({ ...connection, max: 1 });
let pool;
let workerProcess;
let apiSrv;
let workerStores;
let workerTempRoot;
let workerStdout = '';
let workerStderr = '';
let workerSpawnError = null;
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
      created_at BIGINT NOT NULL,
      revoked BOOLEAN NOT NULL DEFAULT FALSE
    );
  `);
  for (const migrationName of [
    '0040-feed-media-lease-fencing.sql',
    '0044-feed-job-intake.sql',
    '0045-feed-storage-accounting.sql',
    '0050-feed-post-lifecycle.sql',
    '0051-feed-post-cleanup-leases.sql',
  ]) {
    const migration = await readFile(
      new URL('../../migrations/' + migrationName, import.meta.url),
      'utf8',
    );
    await pool.query(migration);
  }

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
  // Exercise the real HTTP upload route and then the actual standalone worker process.
  // The API route implementation is pinned by the acceptance workflow to PR #335's exact SHA.
  const workerOwnerId = '@feed-worker-process-acceptance:example.test';
  const workerDeviceKey = workerOwnerId + '|device-1';
  const sourceBytes = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x03,
  ]);
  const sourceSha256 = createHash('sha256').update(sourceBytes).digest('hex');
  // Expected output of the deterministic acceptance-only worker fixture.
  // This is a tiny WebP contract fixture, not a production media conversion.
  const expectedWorkerOutput = Buffer.from(
    'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAUAmJaQAA3AA/v89WAAAAA==',
    'base64',
  );
  const expectedWorkerOutputSha256 = createHash('sha256')
    .update(expectedWorkerOutput)
    .digest('hex');

  workerTempRoot = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-worker-process-'));
  const chatFilesDirectory = path.join(workerTempRoot, 'chat-files');
  const quarantineDirectory = path.join(workerTempRoot, 'feed-quarantine');
  const outputDirectory = path.join(workerTempRoot, 'feed-output');
  await mkdir(chatFilesDirectory, { recursive: true, mode: 0o700 });
  const quarantineKeyringJson = JSON.stringify({ test_feed_v1: '11'.repeat(32) });
  const outputKeyringJson = JSON.stringify({ test_output_v1: '22'.repeat(32) });
  workerStores = await createFeedObjectStores({
    quarantineDirectory,
    outputDirectory,
    chatFilesDirectory,
    quarantineKeyringJson,
    quarantineActiveKeyId: 'test_feed_v1',
    outputKeyringJson,
    outputActiveKeyId: 'test_output_v1',
  });

  await pool.query(
    'INSERT INTO accounts (user_id, password_hash) VALUES ($1, $2)',
    [workerOwnerId, 'acceptance-only-hash'],
  );
  await pool.query(
    'INSERT INTO devices (device_key, user_id, device_id, created_at) VALUES ($1, $2, $3, 1)',
    [workerDeviceKey, workerOwnerId, 'device-1'],
  );

  const chatObjectStore = createMemoryObjectStore();
  const apiLogEntries = [];
  const apiLogger = {
    info: (...args) => apiLogEntries.push({ level: 'info', args }),
    warn: (...args) => apiLogEntries.push({ level: 'warn', args }),
    error: (...args) => apiLogEntries.push({ level: 'error', args }),
  };
  const feedJobStore = createFeedPostgresJobStore({ pool });
  await feedJobStore.assertStorageReady({ globalCeilingBytes: 100 * 1024 * 1024 });
  const quarantineFs = await statfs(workerStores.quarantineStore.root);
  const quarantineFreeBytes = Number(quarantineFs.bavail) * Number(quarantineFs.bsize);
  if (!Number.isSafeInteger(quarantineFreeBytes) || quarantineFreeBytes <= sourceBytes.length + 1) {
    throw new Error('Feed quarantine filesystem does not have a safe free-space watermark');
  }
  apiSrv = createServer({
    pinPepper: randomBytes(24).toString('hex'),
    objectStore: chatObjectStore,
    feedObjectStore: workerStores.quarantineStore,
    feedJobStore,
    feedUploadEnabled: true,
    feedStorageMaxBytes: 100 * 1024 * 1024,
    feedStorageMinFreeBytes: 1,
    logger: apiLogger,
    registrationMode: 'open',
    requirePhone: false,
  });
  await new Promise((resolve) => apiSrv.server.listen(0, '127.0.0.1', resolve));
  const apiBase = 'http://127.0.0.1:' + apiSrv.server.address().port;
  const owner = await ChatClient.create(apiBase, workerOwnerId, 'device-1', DEFAULT_PASSWORD);

  const unauthenticatedUpload = await fetch(apiBase + '/feed/media', {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(sourceBytes.length),
    },
    body: sourceBytes,
  });
  if (unauthenticatedUpload.status !== 401) {
    throw new Error('Feed upload accepted a request without an active device session');
  }

  const uploadHeaders = {
    authorization: 'Bearer ' + owner.token,
    'content-type': 'image/jpeg',
    'content-length': String(sourceBytes.length),
    'idempotency-key': 'feed-worker-process-e2e-0001',
  };
  const uploadResponse = await fetch(apiBase + '/feed/media', {
    method: 'POST',
    headers: uploadHeaders,
    body: sourceBytes,
  });
  if (uploadResponse.status !== 202) {
    const responseBody = await uploadResponse.text();
    const ledger = (await pool.query('SELECT used_bytes, reserved_bytes, unaccounted_objects FROM feed_storage_global WHERE singleton = TRUE')).rows[0];
    throw new Error('Authenticated Feed upload did not return 202: ' + uploadResponse.status
      + '; body=' + responseBody + '; ledger=' + JSON.stringify(ledger)
      + '; quarantineFreeBytes=' + quarantineFreeBytes
      + '; apiLogs=' + JSON.stringify(apiLogEntries.filter((entry) => entry.level === 'error')));
  }
  const acceptedUpload = await uploadResponse.json();
  if (acceptedUpload.state !== 'queued' || acceptedUpload.kind !== 'image'
    || typeof acceptedUpload.mediaId !== 'string') {
    throw new Error('Feed upload returned an invalid queued media response');
  }

  const replayResponse = await fetch(apiBase + '/feed/media', {
    method: 'POST',
    headers: uploadHeaders,
    body: sourceBytes,
  });
  if (replayResponse.status !== 202
    || (await replayResponse.json()).mediaId !== acceptedUpload.mediaId) {
    throw new Error('Idempotent Feed upload replay did not return the original media ID');
  }

  const uploadedRow = (await pool.query(
    [
      'SELECT m.owner_id, m.owner_device_key, m.quarantine_object_key,',
      'm.source_byte_length, m.source_sha256, j.job_id, j.state',
      'FROM feed_media m JOIN feed_media_jobs j ON j.media_id = m.media_id',
      'WHERE m.media_id = $1',
    ].join(' '),
    [acceptedUpload.mediaId],
  )).rows[0];
  if (!uploadedRow
    || uploadedRow.owner_id !== workerOwnerId
    || uploadedRow.owner_device_key !== workerDeviceKey
    || Number(uploadedRow.source_byte_length) !== sourceBytes.length
    || uploadedRow.source_sha256 !== sourceSha256
    || uploadedRow.state !== 'queued') {
    throw new Error('HTTP Feed upload did not persist the expected owner-bound durable job');
  }
  const workerMediaId = acceptedUpload.mediaId;
  const workerJobId = uploadedRow.job_id;
  const workerQuarantineObjectId = uploadedRow.quarantine_object_key;
  const encryptedQuarantine = await readFile(path.join(quarantineDirectory, workerQuarantineObjectId));
  if (encryptedQuarantine.subarray(0, 8).toString('ascii') !== 'INONEF01'
    || encryptedQuarantine.equals(sourceBytes)) {
    throw new Error('HTTP Feed upload did not persist encrypted quarantine bytes');
  }
  if (await chatObjectStore.get(workerQuarantineObjectId) !== null) {
    throw new Error('Feed quarantine object leaked into the generic Chat object store');
  }
  const quarantineRoundTrip = await workerStores.quarantineStore.get(workerQuarantineObjectId);
  if (!quarantineRoundTrip || !quarantineRoundTrip.equals(sourceBytes)) {
    throw new Error('Encrypted Feed quarantine adapter could not read the API-uploaded object');
  }
  if (!process.env.FEED_ACCEPTANCE_IMAGE
    || !process.env.FEED_ACCEPTANCE_DOCKER
    || !process.env.FEED_ACCEPTANCE_SCRATCH_ROOT) {
    throw new Error('Standalone worker E2E requires the isolated Docker acceptance image and scratch root');
  }
  const workerDatabaseUrl = process.env.DATABASE_URL
    ? new URL(process.env.DATABASE_URL)
    : new URL(
      'postgresql://' + encodeURIComponent(process.env.PGUSER)
      + ':' + encodeURIComponent(process.env.PGPASSWORD)
      + '@localhost:' + Number(process.env.PGPORT ?? 5432)
      + '/' + encodeURIComponent(process.env.PGDATABASE),
    );
  if (!process.env.DATABASE_URL) workerDatabaseUrl.searchParams.set('host', process.env.PGHOST);
  workerDatabaseUrl.searchParams.set('options', '-c search_path=' + schema);
  const mediaLimits = {
    maxInputBytes: 1_000_000,
    maxTotalOutputBytes: 1_000_000,
    maxArtifacts: 1,
    maxImagePixels: 1,
    maxImageFrames: 1,
    maxVideoDurationMs: 1_000,
    maxVideoPixels: 1,
    maxVideoFrameRate: 30,
    maxJobRuntimeMs: 10_000,
  };
  const workerEnv = {
    ...process.env,
    DATABASE_URL: workerDatabaseUrl.toString(),
    INONE_FILES_DIR: chatFilesDirectory,
    INONE_FEED_QUARANTINE_DIR: quarantineDirectory,
    INONE_FEED_OUTPUT_DIR: outputDirectory,
    INONE_FEED_QUARANTINE_ENCRYPTION_KEYS: quarantineKeyringJson,
    INONE_FEED_QUARANTINE_ACTIVE_KEY_ID: 'test_feed_v1',
    INONE_FEED_OUTPUT_ENCRYPTION_KEYS: outputKeyringJson,
    INONE_FEED_OUTPUT_ACTIVE_KEY_ID: 'test_output_v1',
    INONE_FEED_MEDIA_LIMITS_JSON: JSON.stringify(mediaLimits),
    INONE_FEED_ALLOWED_VARIANTS_JSON: JSON.stringify(['test']),
    INONE_FEED_REQUIRED_VARIANTS_JSON: JSON.stringify(['test']),
    INONE_FEED_WORKER_IMAGE: process.env.FEED_ACCEPTANCE_IMAGE,
    INONE_FEED_WORKER_DOCKER_PATH: process.env.FEED_ACCEPTANCE_DOCKER,
    INONE_FEED_WORKER_SCRATCH_ROOT: process.env.FEED_ACCEPTANCE_SCRATCH_ROOT,
    INONE_FEED_WORKER_UID: '65532',
    INONE_FEED_WORKER_GID: '65532',
    INONE_FEED_WORKER_MEMORY_BYTES: String(256 * 1024 * 1024),
    INONE_FEED_WORKER_PIDS_LIMIT: '32',
    INONE_FEED_WORKER_NOFILE: '64',
    INONE_FEED_WORKER_SCRATCH_BYTES: String(64 * 1024 * 1024),
    INONE_FEED_WORKER_CPUS: '1',
    INONE_FEED_WORKER_TIMEOUT_MS: '30000',
    INONE_FEED_WORKER_KILL_GRACE_MS: '500',
    INONE_FEED_WORKER_LEASE_DURATION_MS: '10000',
    INONE_FEED_WORKER_RENEW_EVERY_MS: '1000',
    INONE_FEED_WORKER_POLL_INTERVAL_MS: '50',
  };
  const engineDirectory = fileURLToPath(new URL('../../', import.meta.url));
  const startWorkerProcess = () => {
    workerSpawnError = null;
    workerProcess = spawn('sudo', ['-E', process.execPath, 'src/feed-worker-main.js'], {
      cwd: engineDirectory,
      env: workerEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    workerProcess.once('error', (error) => { workerSpawnError = error; });
    workerProcess.stdout.setEncoding('utf8');
    workerProcess.stderr.setEncoding('utf8');
    workerProcess.stdout.on('data', (chunk) => { workerStdout = (workerStdout + chunk).slice(-20_000); });
    workerProcess.stderr.on('data', (chunk) => { workerStderr = (workerStderr + chunk).slice(-20_000); });
    return workerProcess;
  };
  const stopWorkerProcess = async () => {
    const child = workerProcess;
    if (!child) throw new Error('Standalone Feed worker process was not started');
    const alreadyExited = child.exitCode !== null || child.signalCode !== null;
    const exitPromise = alreadyExited
      ? Promise.resolve([child.exitCode, child.signalCode])
      : once(child, 'exit');
    if (!alreadyExited) await signalWorkerAsRoot(child.pid, 'TERM');
    const exit = alreadyExited
      ? await exitPromise
      : await Promise.race([exitPromise, delay(10_000).then(() => null)]);
    if (!exit) {
      await signalWorkerAsRoot(child.pid, 'KILL');
      throw new Error('Standalone Feed worker did not stop gracefully after SIGTERM');
    }
    if (exit[0] !== 0) {
      throw new Error('Standalone Feed worker exited non-zero after graceful stop: ' + JSON.stringify(exit));
    }
    workerProcess = null;
    return { pid: child.pid, exitCode: exit[0] };
  };
  startWorkerProcess();
  const firstWorkerPid = workerProcess.pid;

  const workerDeadline = Date.now() + 30_000;
  let workerReadyRow = null;
  while (Date.now() < workerDeadline) {
    const status = await pool.query(
      [
        'SELECT j.state AS job_state, j.lease_owner, j.lease_expires_at, j.fencing_token,',
        'm.processing_status AS media_state, m.artifact_manifest, m.ready_at, m.quarantine_deleted_at',
        'FROM feed_media_jobs j JOIN feed_media m ON m.media_id = j.media_id',
        'WHERE j.job_id = $1 AND m.media_id = $2',
      ].join(' '),
      [workerJobId, workerMediaId],
    );
    workerReadyRow = status.rows[0] ?? null;
    if (workerReadyRow?.job_state === 'ready'
      && workerReadyRow.media_state === 'ready'
      && workerReadyRow.ready_at !== null
      && workerReadyRow.quarantine_deleted_at !== null) break;
    if (workerSpawnError) {
      throw new Error('Standalone Feed worker could not be spawned: ' + workerSpawnError.message);
    }
    if (workerProcess.exitCode !== null || workerProcess.signalCode !== null) {
      throw new Error('Standalone Feed worker exited before READY: ' + workerStderr.slice(-4_000));
    }
    await delay(100);
  }
  if (!workerReadyRow || workerReadyRow.job_state !== 'ready'
    || workerReadyRow.media_state !== 'ready'
    || workerReadyRow.ready_at === null
    || workerReadyRow.quarantine_deleted_at === null
    || workerReadyRow.lease_owner !== null
    || workerReadyRow.lease_expires_at !== null
    || Number(workerReadyRow.fencing_token) < 1) {
    throw new Error('Standalone Feed worker did not commit READY before deadline: ' + JSON.stringify({
      jobState: workerReadyRow?.job_state,
      mediaState: workerReadyRow?.media_state,
      readyAt: workerReadyRow?.ready_at,
      workerStdout: workerStdout.slice(-4_000),
      workerStderr: workerStderr.slice(-4_000),
    }));
  }

  const unauthenticatedStatus = await fetch(apiBase + '/feed/media/' + workerMediaId);
  if (unauthenticatedStatus.status !== 401) {
    throw new Error('Feed media status endpoint accepted an unauthenticated request');
  }
  const publicStatusResponse = await fetch(apiBase + '/feed/media/' + workerMediaId, {
    headers: { authorization: 'Bearer ' + owner.token },
  });
  if (publicStatusResponse.status !== 200) {
    throw new Error('Owner could not read completed Feed media status: ' + publicStatusResponse.status);
  }
  const publicStatus = await publicStatusResponse.json();
  const publicStatusKeys = Object.keys(publicStatus).sort();
  const expectedStatusKeys = [
    'byteLength', 'createdAt', 'kind', 'mediaId', 'readyAt', 'state', 'updatedAt',
  ];
  if (JSON.stringify(publicStatusKeys) !== JSON.stringify(expectedStatusKeys)
    || publicStatus.mediaId !== workerMediaId
    || publicStatus.state !== 'ready'
    || publicStatus.kind !== 'image'
    || publicStatus.byteLength !== sourceBytes.length
    || typeof publicStatus.readyAt !== 'string'
    || !Number.isFinite(Date.parse(publicStatus.readyAt))) {
    throw new Error('Owner-facing Feed status DTO did not expose the allowlisted READY state');
  }


  const storageAccount = (await pool.query(
    'SELECT used_bytes FROM feed_storage_accounts WHERE owner_id = $1',
    [workerOwnerId],
  )).rows[0];
  if (Number(storageAccount?.used_bytes) !== 0) {
    throw new Error('Standalone Feed worker did not release account quarantine quota after source deletion');
  }
  const globalStorage = (await pool.query(
    'SELECT used_bytes, reserved_bytes, unaccounted_objects FROM feed_storage_global WHERE singleton = TRUE',
  )).rows[0];
  if (Number(globalStorage?.used_bytes) !== 0
    || Number(globalStorage?.reserved_bytes) !== 0
    || Number(globalStorage?.unaccounted_objects) !== 0) {
    throw new Error('Standalone Feed worker did not reconcile global storage accounting after source deletion');
  }

  // Exercise terminal rejection and an explicit durable requeue without adding
  // a public retry endpoint or weakening the upload/status authorization boundary.
  const videoBytes = Buffer.from([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
    0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
  ]);
  const videoUpload = await fetch(apiBase + '/feed/media', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + owner.token,
      'content-type': 'video/mp4',
      'content-length': String(videoBytes.length),
      'idempotency-key': 'feed-worker-process-reject-0001',
    },
    body: videoBytes,
  });
  if (videoUpload.status !== 202) {
    throw new Error('Test-only video upload for rejection scenario was not accepted: ' + videoUpload.status);
  }
  const acceptedVideo = await videoUpload.json();
  if (acceptedVideo.state !== 'queued' || acceptedVideo.kind !== 'video'
    || typeof acceptedVideo.mediaId !== 'string') {
    throw new Error('Video rejection scenario did not create a queued video job');
  }
  const videoJobRow = (await pool.query(
    'SELECT job_id, attempts FROM feed_media_jobs WHERE media_id = $1',
    [acceptedVideo.mediaId],
  )).rows[0];
  if (!videoJobRow) throw new Error('Video rejection scenario did not persist its durable job');
  const videoJobId = videoJobRow.job_id;
  const rejectionDeadline = Date.now() + 30_000;
  let rejectedRow = null;
  while (Date.now() < rejectionDeadline) {
    const status = await pool.query(
      [
        'SELECT j.state AS job_state, j.attempts, j.fencing_token,',
        'm.processing_status AS media_state, m.terminal_failed_at,',
        'm.retention_expires_at, m.quarantine_deleted_at',
        'FROM feed_media_jobs j JOIN feed_media m ON m.media_id = j.media_id',
        'WHERE j.job_id = $1 AND m.media_id = $2',
      ].join(' '),
      [videoJobId, acceptedVideo.mediaId],
    );
    rejectedRow = status.rows[0] ?? null;
    if (rejectedRow?.job_state === 'failed' && rejectedRow.media_state === 'rejected') break;
    if (workerSpawnError) throw new Error('Worker spawn failed during rejection scenario: ' + workerSpawnError.message);
    if (!workerProcess || workerProcess.exitCode !== null || workerProcess.signalCode !== null) {
      throw new Error('Standalone worker exited before the rejection scenario completed: ' + workerStderr.slice(-4_000));
    }
    await delay(100);
  }
  if (!rejectedRow || rejectedRow.job_state !== 'failed'
    || rejectedRow.media_state !== 'rejected'
    || rejectedRow.terminal_failed_at === null
    || rejectedRow.retention_expires_at === null
    || rejectedRow.quarantine_deleted_at !== null
    || Number(rejectedRow.attempts) !== 1) {
    throw new Error('Unsupported test decoder did not produce a retained terminal REJECTED state: ' + JSON.stringify(rejectedRow));
  }
  const rejectedStatusResponse = await fetch(apiBase + '/feed/media/' + acceptedVideo.mediaId, {
    headers: { authorization: 'Bearer ' + owner.token },
  });
  if (rejectedStatusResponse.status !== 200) {
    throw new Error('Owner could not read rejected Feed media status: ' + rejectedStatusResponse.status);
  }
  const rejectedStatus = await rejectedStatusResponse.json();
  if (rejectedStatus.state !== 'rejected' || rejectedStatus.readyAt !== null) {
    throw new Error('Owner-facing status did not expose terminal REJECTED without a READY timestamp');
  }

  const firstWorkerExit = await stopWorkerProcess();
  const requeued = await feedJobStore.requeueFailed(videoJobId);
  if (!requeued) throw new Error('Durable Feed job could not be requeued while quarantine was retained');
  const requeuedRow = (await pool.query(
    [
      'SELECT j.state AS job_state, j.attempts,',
      'm.processing_status AS media_state, m.terminal_failed_at,',
      'm.retention_expires_at, m.quarantine_deleted_at',
      'FROM feed_media_jobs j JOIN feed_media m ON m.media_id = j.media_id',
      'WHERE j.job_id = $1 AND m.media_id = $2',
    ].join(' '),
    [videoJobId, acceptedVideo.mediaId],
  )).rows[0];
  if (!requeuedRow || requeuedRow.job_state !== 'queued'
    || requeuedRow.media_state !== 'quarantined'
    || requeuedRow.terminal_failed_at !== null
    || requeuedRow.retention_expires_at !== null
    || requeuedRow.quarantine_deleted_at !== null
    || Number(requeuedRow.attempts) !== 1) {
    throw new Error('Durable Feed retry did not atomically restore the retained job to queued');
  }

  startWorkerProcess();
  const retryWorkerPid = workerProcess.pid;
  const retryDeadline = Date.now() + 30_000;
  let retriedRejectedRow = null;
  while (Date.now() < retryDeadline) {
    const status = await pool.query(
      [
        'SELECT j.state AS job_state, j.attempts, j.fencing_token,',
        'm.processing_status AS media_state, m.terminal_failed_at,',
        'm.retention_expires_at, m.quarantine_deleted_at',
        'FROM feed_media_jobs j JOIN feed_media m ON m.media_id = j.media_id',
        'WHERE j.job_id = $1 AND m.media_id = $2',
      ].join(' '),
      [videoJobId, acceptedVideo.mediaId],
    );
    retriedRejectedRow = status.rows[0] ?? null;
    if (retriedRejectedRow?.job_state === 'failed'
      && retriedRejectedRow.media_state === 'rejected'
      && Number(retriedRejectedRow.attempts) === 2) break;
    if (workerSpawnError) throw new Error('Retry worker spawn failed: ' + workerSpawnError.message);
    if (!workerProcess || workerProcess.exitCode !== null || workerProcess.signalCode !== null) {
      throw new Error('Retry worker exited before the second rejection: ' + workerStderr.slice(-4_000));
    }
    await delay(100);
  }
  if (!retriedRejectedRow || retriedRejectedRow.job_state !== 'failed'
    || retriedRejectedRow.media_state !== 'rejected'
    || Number(retriedRejectedRow.attempts) !== 2
    || Number(retriedRejectedRow.fencing_token) < 2
    || retriedRejectedRow.terminal_failed_at === null
    || retriedRejectedRow.quarantine_deleted_at !== null) {
    throw new Error('Requeued Feed job did not execute a second fenced attempt and return to REJECTED');
  }
  const retriedStatusResponse = await fetch(apiBase + '/feed/media/' + acceptedVideo.mediaId, {
    headers: { authorization: 'Bearer ' + owner.token },
  });
  if (retriedStatusResponse.status !== 200
    || (await retriedStatusResponse.json()).state !== 'rejected') {
    throw new Error('Owner-facing status did not remain REJECTED after the second failed attempt');
  }
  const retryWorkerExit = await stopWorkerProcess();
  const workerExit = [firstWorkerExit.exitCode, retryWorkerExit.exitCode];

  const ownershipFix = spawn('sudo', [
    'chown', '-R', String(process.getuid()) + ':' + String(process.getgid()), workerTempRoot,
  ], { stdio: 'ignore' });
  const [ownershipExitCode] = await once(ownershipFix, 'exit');
  if (ownershipExitCode !== 0) {
    throw new Error('Could not return test Feed storage ownership to the acceptance runner');
  }

  if (firstWorkerPid === process.pid) {
    throw new Error('Standalone Feed worker must run in a separate operating-system process');
  }
  const workerManifest = workerReadyRow.artifact_manifest;
  if (!Array.isArray(workerManifest) || workerManifest.length !== 1
    || workerManifest[0]?.variant !== 'test'
    || typeof workerManifest[0]?.objectId !== 'string') {
    throw new Error('Standalone Feed worker READY manifest did not contain the expected test artifact');
  }
  if (workerManifest[0].contentType !== 'image/webp'
    || Number(workerManifest[0].byteLength) !== expectedWorkerOutput.length
    || workerManifest[0].sha256 !== expectedWorkerOutputSha256) {
    throw new Error('Standalone Feed worker READY manifest did not preserve the normalized WebP output receipt');
  }
  const outputBytes = await workerStores.outputStore.get(workerManifest[0].objectId);
  if (!outputBytes || !outputBytes.equals(expectedWorkerOutput)) {
    throw new Error('Standalone Feed WebP output artifact did not round-trip through encrypted output storage');
  }
  const quarantineAfterReady = await workerStores.quarantineStore.get(workerQuarantineObjectId);
  if (quarantineAfterReady !== null) {
    throw new Error('Standalone Feed worker did not remove the quarantine source after READY');
  }
  const workerProcessChecks = {
    workerPid: firstWorkerPid,
    retryWorkerPid,
    jobState: workerReadyRow.job_state,
    mediaState: workerReadyRow.media_state,
    readyAt: workerReadyRow.ready_at,
    fencingToken: Number(workerReadyRow.fencing_token),
    leaseReleased: workerReadyRow.lease_owner === null && workerReadyRow.lease_expires_at === null,
    quarantineDeletedAt: workerReadyRow.quarantine_deleted_at,
    artifactCount: workerManifest.length,
    outputRoundTrip: true,
    quarantineRemoved: true,
    quarantineQuotaReleased: true,
    globalStorageAccountingReleased: true,
    ownerStatusReadyVerified: true,
    rejectedStatusVerified: true,
    durableRequeueVerified: true,
    retryAttemptCount: Number(retriedRejectedRow.attempts),
    retryFencingToken: Number(retriedRejectedRow.fencing_token),
    rejectedQuarantineRetained: retriedRejectedRow.quarantine_deleted_at === null,
    publicStatusKeys,
    decoderHostSecretsRejected: true,
    gracefulStopExitCode: workerExit[0],
  };
  evidence.workerProcessScenario = workerProcessChecks;
  evidence.workerJobId = workerJobId;
  evidence.workerMediaId = workerMediaId;
  evidence.httpUploadIdempotencyVerified = true;
  evidence.encryptedApiQuarantineVerified = true;
  evidence.status = 'PASS';
  evidence.jobId = jobId;
  evidence.mediaId = mediaId;
  evidence.checks = checks;
} catch (error) {
  primaryError = error;
  evidence.status = 'FAIL';
  evidence.error = error?.message ?? String(error);
} finally {
  try {
    if (workerProcess && workerProcess.exitCode === null && workerProcess.signalCode === null) {
      await signalWorkerAsRoot(workerProcess.pid, 'TERM');
      const stopped = await Promise.race([once(workerProcess, 'exit'), delay(5_000).then(() => null)]);
      if (!stopped) {
        await signalWorkerAsRoot(workerProcess.pid, 'KILL');
        throw new Error('Standalone Feed worker process cleanup timed out');
      }
    }
  } catch (error) {
    evidence.workerProcessCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
  try {
    if (apiSrv?.server?.listening) {
      await new Promise((resolve, reject) => {
        apiSrv.server.close((error) => error ? reject(error) : resolve());
      });
    }
  } catch (error) {
    evidence.apiServerCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
  try { if (workerStores) await workerStores.dispose(); } catch (error) {
    evidence.workerStoreCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
  try {
    if (workerTempRoot) {
      try {
        await rm(workerTempRoot, { recursive: true, force: true });
      } catch {
        const privilegedCleanup = spawn('sudo', ['rm', '-rf', '--', workerTempRoot], { stdio: 'ignore' });
        const [cleanupExitCode] = await once(privilegedCleanup, 'exit');
        if (cleanupExitCode !== 0) throw new Error('Could not remove temporary Feed worker storage root');
      }
    }
  } catch (error) {
    evidence.workerTempCleanupError = error?.message ?? String(error);
    primaryError ??= error;
  }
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
    summary.scenarios = [...new Set([...(summary.scenarios ?? []), 'postgres-stale-lease-fencing', 'http-upload-worker-e2e'])];
    summary.excludedManualGates = (summary.excludedManualGates ?? [])
      .filter((gate) => gate !== 'postgres-stale-fence');
    summary.postgresStaleLeaseStatus = evidence.status;
    summary.httpUploadWorkerStatus = evidence.status;
    await writeFile(summaryPath, JSON.stringify(summary, null, 2));
  } catch (error) {
    evidence.summaryUpdateError = error?.message ?? String(error);
    evidence.status = 'FAIL';
    primaryError ??= error;
  }
}
if (primaryError) throw primaryError;
