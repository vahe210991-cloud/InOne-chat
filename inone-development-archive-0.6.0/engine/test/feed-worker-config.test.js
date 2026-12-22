import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadFeedWorkerConfig } from '../src/feed-worker-config.js';

const LIMITS = {
  maxInputBytes: 1024 * 1024,
  maxTotalOutputBytes: 2 * 1024 * 1024,
  maxArtifacts: 2,
  maxImagePixels: 4_000_000,
  maxImageFrames: 50,
  maxVideoDurationMs: 30_000,
  maxVideoPixels: 4_000_000,
  maxVideoFrameRate: 60,
  maxJobRuntimeMs: 5_000,
};

const BASE = {
  DATABASE_URL: 'postgresql://feed-worker.test/inone',
  INONE_FILES_DIR: '/var/lib/inone/chat',
  INONE_FEED_QUARANTINE_DIR: '/var/lib/inone/feed/quarantine',
  INONE_FEED_OUTPUT_DIR: '/var/lib/inone/feed/output',
  INONE_FEED_QUARANTINE_ENCRYPTION_KEYS: JSON.stringify({ quarantine_v1: '11'.repeat(32) }),
  INONE_FEED_QUARANTINE_ACTIVE_KEY_ID: 'quarantine_v1',
  INONE_FEED_OUTPUT_ENCRYPTION_KEYS: JSON.stringify({ output_v1: '22'.repeat(32) }),
  INONE_FEED_OUTPUT_ACTIVE_KEY_ID: 'output_v1',
  INONE_FEED_MEDIA_LIMITS_JSON: JSON.stringify(LIMITS),
  INONE_FEED_ALLOWED_VARIANTS_JSON: JSON.stringify(['preview', 'thumbnail']),
  INONE_FEED_REQUIRED_VARIANTS_JSON: JSON.stringify(['preview']),
  INONE_FEED_WORKER_IMAGE: 'registry.invalid/inone/feed-worker@sha256:' + 'a'.repeat(64),
  INONE_FEED_WORKER_DOCKER_PATH: '/usr/bin/docker',
  INONE_FEED_WORKER_SCRATCH_ROOT: '/var/lib/inone/feed-worker-scratch',
  INONE_FEED_WORKER_UID: '65532',
  INONE_FEED_WORKER_GID: '65532',
  INONE_FEED_WORKER_MEMORY_BYTES: '536870912',
  INONE_FEED_WORKER_PIDS_LIMIT: '64',
  INONE_FEED_WORKER_NOFILE: '256',
  INONE_FEED_WORKER_SCRATCH_BYTES: '134217728',
  INONE_FEED_WORKER_CPUS: '1.5',
  INONE_FEED_WORKER_TIMEOUT_MS: '10000',
  INONE_FEED_WORKER_KILL_GRACE_MS: '500',
  INONE_FEED_WORKER_LEASE_DURATION_MS: '30000',
  INONE_FEED_WORKER_RENEW_EVERY_MS: '5000',
  INONE_FEED_WORKER_POLL_INTERVAL_MS: '1000',
};

test('standalone worker configuration requires all deployment-owned resources and finite policy', () => {
  const config = loadFeedWorkerConfig(BASE);
  assert.equal(config.databaseUrl, BASE.DATABASE_URL);
  assert.equal(config.supervisor.image, BASE.INONE_FEED_WORKER_IMAGE);
  assert.equal(config.supervisor.uid, 65532);
  assert.equal(config.supervisor.cpus, 1.5);
  assert.equal(config.limits.maxJobRuntimeMs, LIMITS.maxJobRuntimeMs);
  assert.deepEqual(config.allowedVariants, ['preview', 'thumbnail']);
  assert.deepEqual(config.requiredVariants, ['preview']);
  assert.equal(config.leaseDurationMs, 30_000);
  assert.equal(config.renewEveryMs, 5_000);
  assert.equal(config.pollIntervalMs, 1_000);
  assert.equal(Object.isFrozen(config), true);
  assert.equal(Object.isFrozen(config.supervisor), true);
});

test('standalone worker configuration has no implicit production image, keyring, path or limit defaults', () => {
  for (const name of [
    'DATABASE_URL',
    'INONE_FILES_DIR',
    'INONE_FEED_QUARANTINE_DIR',
    'INONE_FEED_OUTPUT_DIR',
    'INONE_FEED_QUARANTINE_ENCRYPTION_KEYS',
    'INONE_FEED_OUTPUT_ENCRYPTION_KEYS',
    'INONE_FEED_MEDIA_LIMITS_JSON',
    'INONE_FEED_ALLOWED_VARIANTS_JSON',
    'INONE_FEED_REQUIRED_VARIANTS_JSON',
    'INONE_FEED_WORKER_IMAGE',
    'INONE_FEED_WORKER_DOCKER_PATH',
    'INONE_FEED_WORKER_SCRATCH_ROOT',
    'INONE_FEED_WORKER_MEMORY_BYTES',
    'INONE_FEED_WORKER_TIMEOUT_MS',
  ]) {
    const env = { ...BASE };
    delete env[name];
    assert.throws(() => loadFeedWorkerConfig(env), new RegExp(name));
  }
});

test('standalone worker rejects mutable image tags and non-absolute host paths', () => {
  assert.throws(
    () => loadFeedWorkerConfig({ ...BASE, INONE_FEED_WORKER_IMAGE: 'registry.invalid/feed-worker:latest' }),
    /immutable sha256 digest/u,
  );
  assert.throws(
    () => loadFeedWorkerConfig({ ...BASE, INONE_FEED_WORKER_DOCKER_PATH: 'docker' }),
    /INONE_FEED_WORKER_DOCKER_PATH must be an absolute path/u,
  );
});

test('standalone worker rejects malformed or non-finite media policy instead of supplying defaults', () => {
  const limits = { ...LIMITS, maxVideoFrameRate: 0 };
  assert.throws(
    () => loadFeedWorkerConfig({ ...BASE, INONE_FEED_MEDIA_LIMITS_JSON: JSON.stringify(limits) }),
    /exact finite Feed media policy/u,
  );
  const withUnknown = { ...LIMITS, productionQuality: 'high' };
  assert.throws(
    () => loadFeedWorkerConfig({ ...BASE, INONE_FEED_MEDIA_LIMITS_JSON: JSON.stringify(withUnknown) }),
    /exact finite Feed media policy/u,
  );
});

test('standalone worker rejects an incomplete rendition policy', () => {
  assert.throws(
    () => loadFeedWorkerConfig({ ...BASE, INONE_FEED_ALLOWED_VARIANTS_JSON: '[]' }),
    /non-empty allowed variant policy/u,
  );
  assert.throws(
    () => loadFeedWorkerConfig({
      ...BASE,
      INONE_FEED_REQUIRED_VARIANTS_JSON: JSON.stringify(['original']),
    }),
    /subset/u,
  );
  assert.throws(
    () => loadFeedWorkerConfig({
      ...BASE,
      INONE_FEED_ALLOWED_VARIANTS_JSON: JSON.stringify(['preview', 'preview']),
    }),
    /duplicate variants/u,
  );
});

test('worker media runtime cannot outlive the supervisor hard deadline', () => {
  const limits = { ...LIMITS, maxJobRuntimeMs: 15_000 };
  assert.throws(
    () => loadFeedWorkerConfig({
      ...BASE,
      INONE_FEED_MEDIA_LIMITS_JSON: JSON.stringify(limits),
    }),
    /must not exceed the Docker supervisor hard deadline/u,
  );
});

test('worker heartbeat and polling intervals must fit within finite lease bounds', () => {
  assert.throws(
    () => loadFeedWorkerConfig({
      ...BASE,
      INONE_FEED_WORKER_RENEW_EVERY_MS: '15000',
    }),
    /less than half the lease duration/u,
  );
  assert.throws(
    () => loadFeedWorkerConfig({
      ...BASE,
      INONE_FEED_WORKER_POLL_INTERVAL_MS: '60001',
    }),
    /outside its supported finite range/u,
  );
});

test('worker lease duration cannot exceed the PostgreSQL lease-store contract', () => {
  assert.throws(
    () => loadFeedWorkerConfig({
      ...BASE,
      INONE_FEED_WORKER_LEASE_DURATION_MS: String(15 * 60 * 1000 + 1),
    }),
    /INONE_FEED_WORKER_LEASE_DURATION_MS is outside its supported finite range/u,
  );
});
