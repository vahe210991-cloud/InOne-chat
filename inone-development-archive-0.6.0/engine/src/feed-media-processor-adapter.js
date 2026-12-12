import { createHash, randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';

import {
  validateDetectedFeedMedia,
  validateFeedArtifactManifest,
  validateFeedMediaLimits,
} from './feed-media-policy.js';

const OBJECT_ID = /^[a-f0-9]{32}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const MAX_CHUNK_BYTES = 1024 * 1024;

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error ? signal.reason : new Error('Feed processing was aborted');
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateStore(store, methods, label) {
  if (!store || methods.some((method) => typeof store[method] !== 'function')) {
    throw new TypeError(`Feed ${label} store must implement ${methods.join(', ')}`);
  }
}

function validateQuarantineRecord(record) {
  if (!isRecord(record)
    || Object.keys(record).sort().join(',') !== 'byteLength,kind,sha256'
    || !['image', 'video'].includes(record.kind)
    || !Number.isSafeInteger(record.byteLength) || record.byteLength <= 0
    || typeof record.sha256 !== 'string' || !SHA256.test(record.sha256)) {
    throw new Error('Feed quarantine record is invalid');
  }
  return record;
}

function asByteChunk(value) {
  if (!(Buffer.isBuffer(value) || value instanceof Uint8Array)
    || value.byteLength === 0 || value.byteLength > MAX_CHUNK_BYTES) {
    throw new TypeError('Feed processor streams must contain non-empty byte chunks up to 1 MiB');
  }
  return Buffer.isBuffer(value) ? value : Buffer.from(value);
}


async function verifyStoredArtifact(store, objectKey, expectedByteLength, expectedSha256) {
  const stored = await store.getStream(objectKey);
  if (!stored || typeof stored[Symbol.asyncIterator] !== 'function') {
    throw new Error('Feed processed artifact could not be read back after storage');
  }
  const hash = createHash('sha256');
  let byteLength = 0;
  for await (const value of stored) {
    const chunk = asByteChunk(value);
    byteLength += chunk.byteLength;
    if (!Number.isSafeInteger(byteLength) || byteLength > expectedByteLength) {
      throw new Error('Feed stored artifact byte count does not match its stream receipt');
    }
    hash.update(chunk);
  }
  if (byteLength !== expectedByteLength || hash.digest('hex') !== expectedSha256) {
    throw new Error('Feed stored artifact checksum verification failed');
  }
}

async function removeWrittenObjects(store, keys, originalError) {
  const cleanupErrors = [];
  for (const key of [...keys].reverse()) {
    try {
      await store.remove(key);
    } catch (error) {
      cleanupErrors.push(error);
    }
  }
  if (cleanupErrors.length) {
    throw new AggregateError(
      [originalError, ...cleanupErrors],
      'Feed processing failed and one or more artifact cleanup operations failed',
    );
  }
  throw originalError;
}

/**
 * Creates an isolated streaming processor adapter.
 *
 * Required processor contract:
 * process({ source, kind, limits, signal }) resolves to
 * { detectedContentType, metadata, artifacts }, where artifacts is an async
 * iterable of { variant, contentType, width, height, durationMs, stream }.
 * The processor must consume source to EOF before resolving. It must not
 * retain the source, buffer whole media files, or write to object storage.
 *
 * getQuarantineRecord is a server-only lookup keyed by the opaque quarantine
 * object ID. It must return the upload writer's trusted { kind, byteLength,
 * sha256 } receipt. Client metadata is never accepted by this adapter.
 */
export function createFeedMediaProcessorAdapter({
  quarantineStore,
  outputStore,
  processor,
  getQuarantineRecord,
  limits,
  allowedVariants,
  requiredVariants = [],
  randomId = () => randomBytes(16).toString('hex'),
  assertLeaseCurrent,
}) {
  validateStore(quarantineStore, ['getStream'], 'quarantine');
  validateStore(outputStore, ['putStream', 'getStream', 'remove'], 'output');
  if (quarantineStore === outputStore) {
    throw new TypeError('Feed quarantine and processed output stores must be separate adapters');
  }
  if (!processor || typeof processor.process !== 'function') {
    throw new TypeError('Feed media processor must implement process');
  }
  if (typeof getQuarantineRecord !== 'function') {
    throw new TypeError('Feed server-side quarantine record lookup is required');
  }
  if (typeof randomId !== 'function') {
    throw new TypeError('Feed artifact ID generator must be a function');
  }
  if (assertLeaseCurrent !== undefined && typeof assertLeaseCurrent !== 'function') {
    throw new TypeError('Feed lease guard must implement assertLeaseCurrent');
  }
  const checkedLimits = validateFeedMediaLimits(limits);
  if (!checkedLimits.ok) throw new TypeError('Feed media limits are invalid');
  if (!Array.isArray(allowedVariants) || !Array.isArray(requiredVariants)) {
    throw new TypeError('Feed artifact variants must be configured arrays');
  }

  return {
    async process(quarantineObjectId, {
      signal: externalSignal,
      assertLeaseCurrent: leaseGuard,
    } = {}) {
      if (leaseGuard !== undefined && typeof leaseGuard !== 'function') {
        throw new TypeError('Feed processing lease guard must be a function');
      }
      const checkLease = leaseGuard ?? assertLeaseCurrent;
      if (externalSignal !== undefined
        && (!externalSignal || typeof externalSignal.addEventListener !== 'function')) {
        throw new TypeError('Feed processing signal must be an AbortSignal');
      }

      if (typeof quarantineObjectId !== 'string' || !OBJECT_ID.test(quarantineObjectId)) {
        throw new TypeError('Feed processing accepts only a server quarantine object ID');
      }

      throwIfAborted(externalSignal);
      const record = validateQuarantineRecord(await getQuarantineRecord(quarantineObjectId));
      throwIfAborted(externalSignal);
      const input = await quarantineStore.getStream(quarantineObjectId, { signal: externalSignal });
      throwIfAborted(externalSignal);
      if (!input || typeof input[Symbol.asyncIterator] !== 'function') {
        throw new Error('Feed quarantine object is unavailable');
      }

      const controller = new AbortController();
      const abortFromCaller = () => controller.abort(
        externalSignal.reason instanceof Error
          ? externalSignal.reason
          : new Error('Feed processing was aborted by its caller'),
      );
      if (externalSignal?.aborted) abortFromCaller();
      else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
      const deadline = setTimeout(() => {
        controller.abort(new Error('Feed media processing exceeded maxJobRuntimeMs'));
      }, checkedLimits.limits.maxJobRuntimeMs);
      deadline.unref?.();
      const { signal } = controller;
      const sourceHash = createHash('sha256');
      let sourceByteLength = 0;
      let sourceConsumed = false;
      const sourceChunks = async function* () {
        for await (const value of input) {
          throwIfAborted(signal);
          const chunk = asByteChunk(value);
          sourceByteLength += chunk.byteLength;
          if (!Number.isSafeInteger(sourceByteLength)
            || sourceByteLength > limits.maxInputBytes
            || sourceByteLength > record.byteLength) {
            throw new RangeError('Feed quarantined input exceeds its recorded byte limit');
          }
          sourceHash.update(chunk);
          yield chunk;
        }
        sourceConsumed = true;
      };
      const processorInput = Readable.from(sourceChunks(), { signal });
      const writtenKeys = [];
      const storedKeys = [];
      let pendingObjectKey = null;
      let sourceSha256;
      let processorResult;
      let processorCleanup;
      let cleanupFailure;
      let processingFailure;
      let outputCleanupAttempted = false;

      try {
        processorResult = await processor.process({
          source: processorInput,
          kind: record.kind,
          limits: { ...checkedLimits.limits },
          signal,
        });
        if (typeof processorResult?.cleanup === 'function') processorCleanup = processorResult.cleanup;
        throwIfAborted(signal);
        const result = processorResult;
        if (!sourceConsumed || sourceByteLength === 0
          || sourceByteLength !== record.byteLength) {
          throw new Error('Feed processor did not consume the complete quarantine stream');
        }
        sourceSha256 = sourceHash.digest('hex');
        if (sourceSha256 !== record.sha256) {
          throw new Error('Feed quarantine checksum verification failed');
        }
        if (!isRecord(result) || !isRecord(result.metadata)
          || typeof result.detectedContentType !== 'string'
          || !result.artifacts || typeof result.artifacts[Symbol.asyncIterator] !== 'function') {
          throw new TypeError('Feed processor returned an invalid streaming result');
        }

        const detected = validateDetectedFeedMedia({
          kind: record.kind,
          detectedContentType: result.detectedContentType,
          byteLength: sourceByteLength,
          metadata: result.metadata,
          limits,
        });
        if (!detected.ok) throw new Error(`Feed input rejected: ${detected.error}`);

        const manifest = [];
        let totalOutputBytes = 0;
        const seenVariants = new Set();
        for await (const artifact of result.artifacts) {
          throwIfAborted(signal);
          if (!isRecord(artifact)
            || typeof artifact.variant !== 'string'
            || typeof artifact.contentType !== 'string'
            || !artifact.stream
            || typeof artifact.stream[Symbol.asyncIterator] !== 'function') {
            throw new TypeError('Feed processor emitted an invalid artifact');
          }
          if (manifest.length >= limits.maxArtifacts || seenVariants.has(artifact.variant)) {
            throw new Error('Feed processor emitted too many or duplicate artifact variants');
          }
          seenVariants.add(artifact.variant);

          const objectKey = randomId();
          if (typeof objectKey !== 'string' || !OBJECT_ID.test(objectKey)
            || writtenKeys.includes(objectKey)) {
            throw new TypeError('Feed artifact ID generator returned an invalid or duplicate ID');
          }
          const hash = createHash('sha256');
          let byteLength = 0;
          const boundedArtifact = async function* () {
            for await (const value of artifact.stream) {
              throwIfAborted(signal);
              const chunk = asByteChunk(value);
              byteLength += chunk.byteLength;
              totalOutputBytes += chunk.byteLength;
              if (!Number.isSafeInteger(byteLength)
                || !Number.isSafeInteger(totalOutputBytes)
                || totalOutputBytes > limits.maxTotalOutputBytes) {
                throw new RangeError('Feed processed output exceeds the configured byte limit');
              }
              hash.update(chunk);
              yield chunk;
            }
            if (byteLength === 0) throw new Error('Feed processor emitted an empty artifact');
          };

          // Lease checks narrow the publication window; the READY transaction
          // must still perform an atomic fencing-token compare-and-set.
          await checkLease?.();
          throwIfAborted(signal);
          pendingObjectKey = objectKey;
          await outputStore.putStream(objectKey, Readable.from(boundedArtifact(), { signal }), { signal });
          // Track only after the store confirms an atomic create-only publication.
          writtenKeys.push(objectKey);
          pendingObjectKey = null;
          throwIfAborted(signal);
          const sha256 = hash.digest('hex');
          await verifyStoredArtifact(outputStore, objectKey, byteLength, sha256);
          await checkLease?.();
          throwIfAborted(signal);
          const entry = {
            variant: artifact.variant,
            contentType: artifact.contentType,
            byteLength,
            sha256,
            width: artifact.width ?? null,
            height: artifact.height ?? null,
            durationMs: artifact.durationMs ?? null,
          };
          manifest.push(entry);
          storedKeys.push(objectKey);
        }

        const checkedManifest = validateFeedArtifactManifest(manifest, {
          allowedVariants,
          requiredVariants,
          maxArtifacts: limits.maxArtifacts,
          maxTotalOutputBytes: limits.maxTotalOutputBytes,
        });
        if (!checkedManifest.ok) {
          throw new Error(`Feed artifact manifest rejected: ${checkedManifest.error}`);
        }

        await checkLease?.();
        throwIfAborted(signal);
        return Object.freeze({
          source: Object.freeze({
            objectId: quarantineObjectId,
            byteLength: sourceByteLength,
            sha256: sourceSha256,
            detectedContentType: detected.media.detectedContentType,
          }),
          artifacts: Object.freeze(checkedManifest.artifacts.map((entry, index) => (
            Object.freeze({ ...entry, objectId: storedKeys[index] })
          ))),
          totalOutputBytes: checkedManifest.totalBytes,
        });
      } catch (error) {
        if (error.code === 'FEED_OBJECT_PUBLISHED' && pendingObjectKey
          && !writtenKeys.includes(pendingObjectKey)) writtenKeys.push(pendingObjectKey);
        processorInput.destroy();
        outputCleanupAttempted = true;
        try {
          await removeWrittenObjects(outputStore, writtenKeys, signal.aborted ? signal.reason : error);
        } catch (failure) {
          processingFailure = failure;
          throw failure;
        }
      } finally {
        clearTimeout(deadline);
        externalSignal?.removeEventListener('abort', abortFromCaller);
        if (!processorInput.destroyed) processorInput.destroy();
        if (processorCleanup) {
          try { await processorCleanup(); }
          catch (error) { cleanupFailure = error; }
        }
        if (cleanupFailure) {
          const errors = processingFailure ? [processingFailure, cleanupFailure] : [cleanupFailure];
          if (!outputCleanupAttempted) {
            for (const key of [...writtenKeys].reverse()) {
              try { await outputStore.remove(key); }
              catch (error) { errors.push(error); }
            }
          }
          throw new AggregateError(
            errors,
            'Feed processor failed and supervised scratch cleanup was unsuccessful',
          );
        }
      }
    },
  };
}
