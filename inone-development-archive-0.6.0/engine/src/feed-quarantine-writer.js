import { createHash, randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';

const OBJECT_KEY = /^[a-f0-9]{32}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const MAX_SOURCE_CHUNK_BYTES = 1024 * 1024;

function validateOptions({ maxInputBytes, maxChunkBytes }) {
  if (!Number.isSafeInteger(maxInputBytes) || maxInputBytes <= 0) {
    throw new TypeError('Feed quarantine maxInputBytes must be a positive safe integer');
  }
  const chunkLimit = maxChunkBytes ?? MAX_SOURCE_CHUNK_BYTES;
  if (!Number.isSafeInteger(chunkLimit) || chunkLimit <= 0
    || chunkLimit > MAX_SOURCE_CHUNK_BYTES) {
    throw new RangeError('Feed quarantine maxChunkBytes must be 1..1 MiB');
  }
  return { maxInputBytes, maxChunkBytes: chunkLimit };
}

function validateStore(objectStore) {
  if (!objectStore || typeof objectStore.putStream !== 'function'
    || typeof objectStore.getStream !== 'function'
    || typeof objectStore.remove !== 'function') {
    throw new TypeError('Feed quarantine requires a streaming object store with remove');
  }
}

function asByteChunk(value, maxChunkBytes) {
  if (!(Buffer.isBuffer(value) || value instanceof Uint8Array)
    || value.byteLength === 0 || value.byteLength > maxChunkBytes) {
    throw new TypeError('Feed upload must contain non-empty bounded byte chunks');
  }
  return Buffer.isBuffer(value) ? value : Buffer.from(value);
}


async function verifyStoredObject(objectStore, objectKey, {
  byteLength,
  sha256,
  maxInputBytes,
  maxChunkBytes,
}) {
  const stored = await objectStore.getStream(objectKey);
  if (!stored || typeof stored[Symbol.asyncIterator] !== 'function') {
    throw new Error('Feed quarantine object could not be read back after storage');
  }
  const hash = createHash('sha256');
  let storedBytes = 0;
  for await (const value of stored) {
    const chunk = asByteChunk(value, maxChunkBytes);
    storedBytes += chunk.byteLength;
    if (!Number.isSafeInteger(storedBytes) || storedBytes > maxInputBytes) {
      throw new RangeError('Feed quarantine read-back exceeds the configured byte limit');
    }
    hash.update(chunk);
  }
  if (storedBytes !== byteLength || hash.digest('hex') !== sha256) {
    throw new Error('Feed quarantine storage verification failed');
  }
}

/**
 * Creates a Feed-only quarantine writer over the encrypted Feed object store.
 *
 * The store's putStream operation must publish atomically: the supplied
 * filesystem adapter does so with a private temporary file and rename. The
 * object key is generated server-side and is not returned until the complete
 * stream has been stored and its byte count/checksum have been finalized.
 *
 * This adapter does not inspect or trust MIME types, decode media, or publish
 * a READY state. The caller records QUARANTINED only after upload() resolves.
 */
export function createFeedQuarantineWriter(objectStore, {
  maxInputBytes,
  maxChunkBytes,
  randomId = () => randomBytes(16).toString('hex'),
} = {}) {
  validateStore(objectStore);
  const limits = validateOptions({ maxInputBytes, maxChunkBytes });
  if (typeof randomId !== 'function') {
    throw new TypeError('Feed quarantine randomId must be a function');
  }

  return {
    async upload(source, { expectedSha256 } = {}) {
      if (!source || typeof source[Symbol.asyncIterator] !== 'function') {
        throw new TypeError('Feed upload source must be an async byte stream');
      }
      if (expectedSha256 !== undefined
        && (typeof expectedSha256 !== 'string' || !SHA256.test(expectedSha256))) {
        throw new TypeError('Feed expected SHA-256 must be 64 lowercase hex characters');
      }

      const objectKey = randomId();
      if (typeof objectKey !== 'string' || !OBJECT_KEY.test(objectKey)) {
        throw new TypeError('Feed quarantine generated an invalid object key');
      }

      const hash = createHash('sha256');
      let byteLength = 0;
      const boundedSource = async function* () {
        for await (const input of source) {
          const chunk = asByteChunk(input, limits.maxChunkBytes);
          byteLength += chunk.byteLength;
          if (!Number.isSafeInteger(byteLength) || byteLength > limits.maxInputBytes) {
            throw new RangeError('Feed upload exceeds the configured byte limit');
          }
          hash.update(chunk);
          yield chunk;
        }
      };

      try {
        await objectStore.putStream(objectKey, Readable.from(boundedSource()));
        if (byteLength === 0) {
          throw new RangeError('Feed upload must not be empty');
        }
        const sha256 = hash.digest('hex');
        if (expectedSha256 !== undefined && sha256 !== expectedSha256) {
          throw new Error('Feed upload checksum does not match');
        }
        await verifyStoredObject(objectStore, objectKey, {
          byteLength,
          sha256,
          maxInputBytes: limits.maxInputBytes,
          maxChunkBytes: limits.maxChunkBytes,
        });
        return Object.freeze({ objectKey, byteLength, sha256 });
      } catch (error) {
        let cleanupError;
        try {
          await objectStore.remove(objectKey);
        } catch (removeError) {
          cleanupError = removeError;
        }
        if (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            'Feed upload failed and quarantine cleanup also failed',
          );
        }
        throw error;
      }
    },
  };
}
