import { createHash } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';

const VARIANT = /^[a-z][a-z0-9_-]{0,31}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const JOB_ID = /^[a-f0-9]{32}$/u;
const FILE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/u;
const OUTPUT_TYPES = new Set(['image/webp', 'video/mp4']);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactKeys(value, keys) {
  return isRecord(value)
    && Object.keys(value).sort().join(',') === [...keys].sort().join(',');
}

function validateWorkerManifest(manifest, { kind, limits }) {
  if (!exactKeys(manifest, ['version', 'detectedContentType', 'metadata', 'artifacts'])
    || manifest.version !== 1
    || typeof manifest.detectedContentType !== 'string'
    || !isRecord(manifest.metadata)
    || !Array.isArray(manifest.artifacts)
    || manifest.artifacts.length === 0
    || manifest.artifacts.length > limits.maxArtifacts) {
    throw new Error('Feed worker manifest has an invalid shape');
  }
  const allowedInputTypes = kind === 'image'
    ? new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
    : new Set(['video/mp4']);
  if (!allowedInputTypes.has(manifest.detectedContentType)) {
    throw new Error('Feed worker detected an unsupported input content type');
  }
  const seen = new Set();
  let total = 0;
  const artifacts = manifest.artifacts.map((artifact) => {
    if (!exactKeys(artifact, [
      'variant', 'contentType', 'fileName', 'byteLength', 'sha256',
      'width', 'height', 'durationMs',
    ])
      || typeof artifact.variant !== 'string' || !VARIANT.test(artifact.variant)
      || seen.has(artifact.variant)
      || typeof artifact.contentType !== 'string' || !OUTPUT_TYPES.has(artifact.contentType)
      || (kind === 'image' && artifact.contentType !== 'image/webp')
      || (kind === 'video' && artifact.contentType !== 'video/mp4')
      || typeof artifact.fileName !== 'string' || !FILE_NAME.test(artifact.fileName)
      || artifact.fileName === '.' || artifact.fileName === '..'
      || !Number.isSafeInteger(artifact.byteLength) || artifact.byteLength <= 0
      || !SHA256.test(artifact.sha256)
      || (artifact.width !== null && (!Number.isSafeInteger(artifact.width) || artifact.width <= 0))
      || (artifact.height !== null && (!Number.isSafeInteger(artifact.height) || artifact.height <= 0))
      || (artifact.durationMs !== null && (!Number.isSafeInteger(artifact.durationMs) || artifact.durationMs <= 0))) {
      throw new Error('Feed worker artifact manifest entry is invalid');
    }
    seen.add(artifact.variant);
    total += artifact.byteLength;
    if (!Number.isSafeInteger(total) || total > limits.maxTotalOutputBytes) {
      throw new RangeError('Feed worker artifacts exceed the configured output byte limit');
    }
    return Object.freeze({ ...artifact });
  });
  return { detectedContentType: manifest.detectedContentType, metadata: manifest.metadata, artifacts };
}

async function inspectCandidate(root, artifact) {
  const candidatePath = path.join(root, artifact.fileName);
  const flags = fsConstants.O_RDONLY
    | (fsConstants.O_NOFOLLOW ?? 0)
    | (fsConstants.O_NONBLOCK ?? 0);
  const handle = await open(candidatePath, flags);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.nlink !== 1 || info.size !== artifact.byteLength) {
      throw new Error('Feed worker candidate is not a regular file of the declared size');
    }
    const hash = createHash('sha256');
    for await (const chunk of handle.createReadStream({ autoClose: false })) hash.update(chunk);
    if (hash.digest('hex') !== artifact.sha256) {
      throw new Error('Feed worker candidate checksum does not match its manifest');
    }
  } finally {
    await handle.close();
  }
}

async function* candidateStream(root, artifact) {
  const flags = fsConstants.O_RDONLY
    | (fsConstants.O_NOFOLLOW ?? 0)
    | (fsConstants.O_NONBLOCK ?? 0);
  const handle = await open(path.join(root, artifact.fileName), flags);
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.nlink !== 1 || info.size !== artifact.byteLength) {
      throw new Error('Feed worker candidate changed after validation');
    }
    for await (const chunk of handle.createReadStream({ autoClose: false })) yield chunk;
  } finally {
    await handle.close();
  }
}

/**
 * Adapts the isolated Docker supervisor to the Feed processor contract.
 * The worker image must emit the documented version-1 JSON manifest and
 * candidate files in /work. This module never publishes objects or mutates
 * media state; the existing Feed adapter owns encrypted publication.
 */
export function createFeedSupervisedMediaProcessor({ supervisor, randomJobId }) {
  if (!supervisor || typeof supervisor.run !== 'function') {
    throw new TypeError('Feed supervised processor requires a worker supervisor');
  }
  if (typeof randomJobId !== 'function') {
    throw new TypeError('Feed supervised processor requires a server job ID generator');
  }
  return Object.freeze({
    async process({ source, kind, limits, signal }) {
      const jobId = randomJobId();
      if (typeof jobId !== 'string' || !JOB_ID.test(jobId)) {
        throw new TypeError('Feed worker job ID generator returned an invalid identifier');
      }
      const attempt = await supervisor.run({
        jobId,
        kind,
        openInput: async () => source,
        signal,
      });
      if (!isRecord(attempt) || typeof attempt.cleanup !== 'function') {
        throw new Error('Feed worker supervisor returned no usable cleanup contract');
      }
      let normalized;
      try {
        if (typeof attempt.scratchDir !== 'string' || !path.isAbsolute(attempt.scratchDir)) {
          throw new Error('Feed worker supervisor returned an invalid scratch directory');
        }
        normalized = validateWorkerManifest(attempt.manifest, { kind, limits });
        for (const artifact of normalized.artifacts) {
          await inspectCandidate(attempt.scratchDir, artifact);
        }
      } catch (error) {
        await attempt.cleanup();
        throw error;
      }
      const artifacts = (async function* () {
          for (const artifact of normalized.artifacts) {
            yield {
              variant: artifact.variant,
              contentType: artifact.contentType,
              width: artifact.width,
              height: artifact.height,
              durationMs: artifact.durationMs,
              stream: candidateStream(attempt.scratchDir, artifact),
            };
          }
      }());
      return {
        detectedContentType: normalized.detectedContentType,
        metadata: normalized.metadata,
        artifacts,
        cleanup: attempt.cleanup,
      };
    },
  });
}
