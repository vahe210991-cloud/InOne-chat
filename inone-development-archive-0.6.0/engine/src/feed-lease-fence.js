/** 
 * Feed lease/fencing contracts.
 *
 * Persistence adapters MUST implement each compare-and-set operation in a
 * database transaction using the database clock. This module deliberately
 * contains no process-local lease store: in-memory locks cannot fence another
 * worker process or survive a restart.
 */

const JOB_ID = /^[a-f0-9]{32}$/u;
const FENCING_TOKEN_MIN = 1;
const DEFAULT_MAX_LEASE_MS = 15 * 60 * 1000;

export class FeedLeaseLostError extends Error {
  constructor(message = 'Feed processing lease is no longer current') {
    super(message);
    this.name = 'FeedLeaseLostError';
    this.code = 'FEED_LEASE_LOST';
  }
}

function validateJobId(jobId) {
  if (typeof jobId !== 'string' || !JOB_ID.test(jobId)) {
    throw new TypeError('Feed lease requires a server-generated opaque job ID');
  }
}

function validateOwnerId(ownerId) {
  if (typeof ownerId !== 'string' || ownerId.length < 8 || ownerId.length > 128
    || !/^[a-zA-Z0-9._:-]+$/u.test(ownerId)) {
    throw new TypeError('Feed lease requires a bounded worker instance ID');
  }
}

function validateLeaseDuration(leaseDurationMs) {
  if (!Number.isSafeInteger(leaseDurationMs)
    || leaseDurationMs < 1_000 || leaseDurationMs > DEFAULT_MAX_LEASE_MS) {
    throw new RangeError('Feed lease duration must be between 1 second and 15 minutes');
  }
}

function validateLease(lease) {
  if (!lease || typeof lease !== 'object' || Array.isArray(lease)) {
    throw new TypeError('Feed lease handle is invalid');
  }
  validateJobId(lease.jobId);
  validateOwnerId(lease.ownerId);
  if (!Number.isSafeInteger(lease.fencingToken)
    || lease.fencingToken < FENCING_TOKEN_MIN) {
    throw new TypeError('Feed lease fencing token must be a positive safe integer');
  }
}

/**
 * Creates the server-side lease coordinator around a durable CAS store.
 *
 * Required store contract:
 * - acquireLease({ jobId, ownerId, leaseDurationMs }) atomically claims an
 *   eligible job and returns { fencingToken } or null. A new owner/attempt
 *   MUST receive a strictly larger token than every prior attempt.
 * - renewLease({ jobId, ownerId, fencingToken, leaseDurationMs }) atomically
 *   extends only the still-current, unexpired lease and returns true/false.
 * - isLeaseCurrent({ jobId, ownerId, fencingToken }) checks owner, token,
 *   PROCESSING state and expiry using the database clock.
 * - releaseLease(...) atomically releases only the matching current token.
 *
 * Never implement these operations with a read followed by an unconditional
 * write. The database transaction/CAS is the correctness boundary.
 */
export function createFeedLeaseCoordinator({ store }) {
  const required = ['acquireLease', 'renewLease', 'isLeaseCurrent', 'releaseLease'];
  if (!store || required.some((method) => typeof store[method] !== 'function')) {
    throw new TypeError(`Feed durable lease store must implement ${required.join(', ')}`);
  }

  return Object.freeze({
    async claim({ jobId, ownerId, leaseDurationMs }) {
      validateJobId(jobId);
      validateOwnerId(ownerId);
      validateLeaseDuration(leaseDurationMs);
      const claimed = await store.acquireLease({ jobId, ownerId, leaseDurationMs });
      if (claimed === null) return null;
      if (!claimed || !Number.isSafeInteger(claimed.fencingToken)
        || claimed.fencingToken < FENCING_TOKEN_MIN) {
        throw new Error('Feed lease store returned an invalid fencing token');
      }
      return Object.freeze({ jobId, ownerId, fencingToken: claimed.fencingToken });
    },

    async renew(lease, { leaseDurationMs }) {
      validateLease(lease);
      validateLeaseDuration(leaseDurationMs);
      const renewed = await store.renewLease({
        ...lease,
        leaseDurationMs,
      });
      if (renewed !== true) throw new FeedLeaseLostError();
      return true;
    },

    async assertCurrent(lease) {
      validateLease(lease);
      const current = await store.isLeaseCurrent({ ...lease });
      if (current !== true) throw new FeedLeaseLostError();
      return true;
    },

    async release(lease) {
      validateLease(lease);
      return store.releaseLease({ ...lease });
    },

    async watch(lease, { leaseDurationMs, renewEveryMs, signal: externalSignal } = {}) {
      validateLease(lease);
      validateLeaseDuration(leaseDurationMs);
      if (!Number.isSafeInteger(renewEveryMs)
        || renewEveryMs < 50 || renewEveryMs >= leaseDurationMs / 2) {
        throw new RangeError('Feed lease heartbeat must be at least 50 ms and less than half the lease duration');
      }
      if (externalSignal !== undefined
        && (!externalSignal || typeof externalSignal.addEventListener !== 'function')) {
        throw new TypeError('Feed lease watcher signal must be an AbortSignal');
      }

      if (await store.isLeaseCurrent({ ...lease }) !== true) throw new FeedLeaseLostError();
      const controller = new AbortController();
      const abortFromCaller = () => controller.abort(
        externalSignal.reason instanceof Error
          ? externalSignal.reason
          : new Error('Feed lease watcher was aborted by its caller'),
      );
      if (externalSignal?.aborted) abortFromCaller();
      else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });

      let renewing = false;
      let stopped = false;
      let renewalPromise = null;
      const timer = setInterval(() => {
        if (stopped || renewing || controller.signal.aborted) return;
        renewing = true;
        renewalPromise = (async () => {
          try {
            const renewed = await store.renewLease({ ...lease, leaseDurationMs });
            if (renewed !== true) throw new FeedLeaseLostError();
          } catch (error) {
            controller.abort(error);
          } finally {
            renewing = false;
            renewalPromise = null;
          }
        })();
      }, renewEveryMs);
      timer.unref?.();

      return Object.freeze({
        signal: controller.signal,
        async stop() {
          if (!stopped) {
            stopped = true;
            clearInterval(timer);
            externalSignal?.removeEventListener('abort', abortFromCaller);
          }
          // A pending renewal must settle before the caller releases this token.
          await renewalPromise;
        },
      });
    },
  });
}

/**
 * Separate server-only finalization capability. Do not pass this object to a
 * worker/container. The backing operation MUST atomically verify the current
 * unexpired fencing token, PROCESSING state and media/job relationship, then
 * persist the manifest and READY state in the same transaction.
 */
export function createFeedMediaFinalizer({ store }) {
  if (!store || typeof store.finalizeReadyIfCurrent !== 'function') {
    throw new TypeError('Feed finalizer store must implement finalizeReadyIfCurrent');
  }

  return Object.freeze({
    async finalizeReady({ lease, mediaId, artifactManifest }) {
      validateLease(lease);
      if (typeof mediaId !== 'string' || mediaId.length < 8 || mediaId.length > 128) {
        throw new TypeError('Feed finalization requires a bounded server media ID');
      }
      if (!Array.isArray(artifactManifest) || artifactManifest.length === 0
        || artifactManifest.length > 32) {
        throw new TypeError('Feed READY requires a non-empty bounded artifact manifest');
      }
      const committed = await store.finalizeReadyIfCurrent({
        ...lease,
        mediaId,
        artifactManifest,
      });
      if (committed !== true) throw new FeedLeaseLostError(
        'Feed READY finalization rejected because the lease or PROCESSING state is stale',
      );
      return Object.freeze({ mediaId, state: 'READY' });
    },
  });
}
