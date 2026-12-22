import path from 'node:path';

import { validateFeedMediaLimits } from './feed-media-policy.js';

const IMAGE_DIGEST = /^(?:.+@)?sha256:[a-f0-9]{64}$/u;
const VARIANT = /^[a-z][a-z0-9_-]{0,31}$/u;

function requiredString(env, name) {
  const value = env[name];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(name + ' is required for the standalone Feed worker');
  }
  return value;
}

function absolutePath(env, name) {
  const value = requiredString(env, name);
  if (!path.isAbsolute(value)) throw new Error(name + ' must be an absolute path');
  return path.resolve(value);
}

function positiveInteger(env, name, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const raw = requiredString(env, name);
  if (!/^[0-9]+$/u.test(raw)) throw new Error(name + ' must be a positive integer');
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(name + ' is outside its supported finite range');
  }
  return value;
}

function positiveNumber(env, name, max = 64) {
  const raw = requiredString(env, name);
  if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/u.test(raw)) {
    throw new Error(name + ' must be a positive finite number');
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > max) {
    throw new Error(name + ' is outside its supported finite range');
  }
  return value;
}

function jsonValue(env, name) {
  const raw = requiredString(env, name);
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(name + ' must contain valid JSON');
  }
}

function stringArray(env, name) {
  const value = jsonValue(env, name);
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !VARIANT.test(item))) {
    throw new Error(name + ' must be a JSON array of valid Feed variant names');
  }
  if (new Set(value).size !== value.length) {
    throw new Error(name + ' must not contain duplicate variants');
  }
  return Object.freeze([...value]);
}

/**
 * Reads only operator-supplied worker configuration. No media limits,
 * rendition policy, image digest, or deployment path is invented here.
 */
export function loadFeedWorkerConfig(env = process.env) {
  const databaseUrl = requiredString(env, 'DATABASE_URL');
  const chatFilesDirectory = absolutePath(env, 'INONE_FILES_DIR');
  const quarantineDirectory = absolutePath(env, 'INONE_FEED_QUARANTINE_DIR');
  const outputDirectory = absolutePath(env, 'INONE_FEED_OUTPUT_DIR');

  const quarantineKeyringJson = requiredString(env, 'INONE_FEED_QUARANTINE_ENCRYPTION_KEYS');
  const quarantineActiveKeyId = requiredString(env, 'INONE_FEED_QUARANTINE_ACTIVE_KEY_ID');
  const outputKeyringJson = requiredString(env, 'INONE_FEED_OUTPUT_ENCRYPTION_KEYS');
  const outputActiveKeyId = requiredString(env, 'INONE_FEED_OUTPUT_ACTIVE_KEY_ID');

  const limits = jsonValue(env, 'INONE_FEED_MEDIA_LIMITS_JSON');
  const checkedLimits = validateFeedMediaLimits(limits);
  if (!checkedLimits.ok) {
    throw new Error('INONE_FEED_MEDIA_LIMITS_JSON must contain the exact finite Feed media policy');
  }

  const allowedVariants = stringArray(env, 'INONE_FEED_ALLOWED_VARIANTS_JSON');
  const requiredVariants = stringArray(env, 'INONE_FEED_REQUIRED_VARIANTS_JSON');
  const allowed = new Set(allowedVariants);
  if (allowed.size === 0 || requiredVariants.some((variant) => !allowed.has(variant))) {
    throw new Error('Feed required variants must be a subset of a non-empty allowed variant policy');
  }

  const supervisor = Object.freeze({
    image: requiredString(env, 'INONE_FEED_WORKER_IMAGE'),
    dockerPath: absolutePath(env, 'INONE_FEED_WORKER_DOCKER_PATH'),
    scratchRoot: absolutePath(env, 'INONE_FEED_WORKER_SCRATCH_ROOT'),
    uid: positiveInteger(env, 'INONE_FEED_WORKER_UID'),
    gid: positiveInteger(env, 'INONE_FEED_WORKER_GID'),
    memoryBytes: positiveInteger(env, 'INONE_FEED_WORKER_MEMORY_BYTES'),
    pidsLimit: positiveInteger(env, 'INONE_FEED_WORKER_PIDS_LIMIT'),
    nofile: positiveInteger(env, 'INONE_FEED_WORKER_NOFILE'),
    scratchBytes: positiveInteger(env, 'INONE_FEED_WORKER_SCRATCH_BYTES'),
    cpus: positiveNumber(env, 'INONE_FEED_WORKER_CPUS'),
    timeoutMs: positiveInteger(env, 'INONE_FEED_WORKER_TIMEOUT_MS', { min: 100, max: 30 * 60 * 1000 }),
    killGraceMs: positiveInteger(env, 'INONE_FEED_WORKER_KILL_GRACE_MS', { min: 100, max: 10_000 }),
  });
  if (!IMAGE_DIGEST.test(supervisor.image)) {
    throw new Error('INONE_FEED_WORKER_IMAGE must be pinned to an immutable sha256 digest');
  }
  if (limits.maxJobRuntimeMs > supervisor.timeoutMs) {
    throw new Error('Feed media job runtime limit must not exceed the Docker supervisor hard deadline');
  }

  const leaseDurationMs = positiveInteger(env, 'INONE_FEED_WORKER_LEASE_DURATION_MS', { min: 1000, max: 15 * 60 * 1000 });
  const renewEveryMs = positiveInteger(env, 'INONE_FEED_WORKER_RENEW_EVERY_MS', { min: 50 });
  const pollIntervalMs = positiveInteger(env, 'INONE_FEED_WORKER_POLL_INTERVAL_MS', { min: 50, max: 60_000 });
  if (renewEveryMs >= leaseDurationMs / 2) {
    throw new Error('INONE_FEED_WORKER_RENEW_EVERY_MS must be less than half the lease duration');
  }

  return Object.freeze({
    databaseUrl,
    chatFilesDirectory,
    quarantineDirectory,
    outputDirectory,
    quarantineKeyringJson,
    quarantineActiveKeyId,
    outputKeyringJson,
    outputActiveKeyId,
    limits: Object.freeze({ ...limits }),
    allowedVariants,
    requiredVariants,
    supervisor,
    leaseDurationMs,
    renewEveryMs,
    pollIntervalMs,
  });
}
