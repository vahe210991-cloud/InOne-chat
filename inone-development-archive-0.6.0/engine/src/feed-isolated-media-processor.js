import { createHash, randomBytes } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import path from 'node:path';

const JOB_ID = /^[a-f0-9]{32}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const FILE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/u;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateManifest(manifest, kind) {
  if (!isRecord(manifest) || manifest.version !== 1
    || !['image', 'video'].includes(kind)
    || typeof manifest.detectedContentType !== 'string'
    || !isRecord(manifest.metadata)
    || !Array.isArray(manifest.artifacts)
    || manifest.artifacts.length < 1 || manifest.artifacts.length > 32) {
    throw new Error('Feed isolated decoder returned an invalid manifest');
  }
  const names = new Set();
  const variants = new Set();
  for (const artifact of manifest.artifacts) {
    if (!isRecord(artifact)
      || typeof artifact.variant !== 'string'
      || !/^[a-z][a-z0-9_-]{0,31}$/u.test(artifact.variant)
      || variants.has(artifact.variant)
      || typeof artifact.contentType !== 'string'
      || typeof artifact.fileName !== 'string'
      || !FILE_NAME.test(artifact.fileName)
      || artifact.fileName === '.' || artifact.fileName === '..'
      || names.has(artifact.fileName)
      || !Number.isSafeInteger(artifact.byteLength) || artifact.byteLength <= 0
      || typeof artifact.sha256 !== 'string' || !SHA256.test(artifact.sha256)
      || (artifact.width !== null && !Number.isSafeInteger(artifact.width))
      || (artifact.height !== null && !Number.isSafeInteger(artifact.height))
      || (artifact.durationMs !== null && !Number.isSafeInteger(artifact.durationMs))) {
      throw new Error('Feed isolated decoder returned an invalid artifact manifest');
    }
    names.add(artifact.fileName);
    variants.add(artifact.variant);
  }
  return manifest;
}

async function* readVerifiedArtifact(filePath, expected) {
  // Open the final path component without following symlinks. O_NONBLOCK
  // prevents a hostile FIFO replacement from hanging the host before fstat.
  const flags = fsConstants.O_RDONLY
    | (fsConstants.O_NOFOLLOW ?? 0)
    | (fsConstants.O_NONBLOCK ?? 0);
  const handle = await open(filePath, flags);
  let stream;
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.nlink !== 1 || info.size !== expected.byteLength) {
      throw new Error('Feed decoder candidate file does not match its manifest');
    }
    stream = handle.createReadStream({ autoClose: true });
  } catch (error) {
    await handle.close().catch(() => {});
    throw error;
  }

  const hash = createHash('sha256');
  let byteLength = 0;
  for await (const chunk of stream) {
    byteLength += chunk.byteLength;
    if (byteLength > expected.byteLength) {
      throw new Error('Feed decoder candidate exceeded its declared size');
    }
    hash.update(chunk);
    yield chunk;
  }
  if (byteLength !== expected.byteLength || hash.digest('hex') !== expected.sha256) {
    throw new Error('Feed decoder candidate checksum does not match its manifest');
  }
}

/**
 * Bridges the host-side Docker/cgroup supervisor to the streaming media
 * processor contract. Decoder output remains in bounded host scratch until
 * the media adapter streams it into the encrypted output store.
 *
 * Deployment policy (image digest, limits, variants and codecs) is supplied
 * by the caller and is deliberately not defined here.
 */
export function createFeedIsolatedMediaProcessor({ supervisor, randomJobId = () => randomBytes(16).toString('hex') }) {
  if (!supervisor || typeof supervisor.run !== 'function') {
    throw new TypeError('Feed isolated media processor requires a worker supervisor');
  }
  if (typeof randomJobId !== 'function') {
    throw new TypeError('Feed isolated media processor job ID generator must be a function');
  }

  return Object.freeze({
    async process({ source, kind, signal }) {
      if (!source || typeof source.pipe !== 'function' || !['image', 'video'].includes(kind)) {
        throw new TypeError('Feed isolated media processor received invalid input');
      }
      if (signal?.aborted) throw signal.reason ?? new Error('Feed processing was aborted');
      const jobId = randomJobId();
      if (typeof jobId !== 'string' || !JOB_ID.test(jobId)) {
        throw new TypeError('Feed isolated media processor generated an invalid job ID');
      }

      const result = await supervisor.run({
        jobId,
        kind,
        signal,
        openInput: async () => source,
      });
      if (!isRecord(result) || typeof result.cleanup !== 'function') {
        throw new Error('Feed isolated supervisor returned no usable cleanup contract');
      }
      let cleaned = false;
      const cleanup = async () => {
        if (cleaned) return;
        cleaned = true;
        await result.cleanup();
      };

      try {
        if (typeof result.scratchDir !== 'string' || !path.isAbsolute(result.scratchDir)) {
          throw new Error('Feed isolated supervisor returned an invalid scratch directory');
        }
        const manifest = validateManifest(result.manifest, kind);
        const artifacts = async function* () {
          for (const artifact of manifest.artifacts) {
            yield {
              variant: artifact.variant,
              contentType: artifact.contentType,
              width: artifact.width ?? null,
              height: artifact.height ?? null,
              durationMs: artifact.durationMs ?? null,
              stream: readVerifiedArtifact(path.join(result.scratchDir, artifact.fileName), artifact),
            };
          }
        };
        return Object.freeze({
          detectedContentType: manifest.detectedContentType,
          metadata: Object.freeze({ ...manifest.metadata }),
          artifacts: artifacts(),
          cleanup,
        });
      } catch (error) {
        try {
          await cleanup();
        } catch (cleanupError) {
          throw new AggregateError([error, cleanupError], 'Feed decoder manifest validation and scratch cleanup failed');
        }
        throw error;
      }
    },
  });
}
