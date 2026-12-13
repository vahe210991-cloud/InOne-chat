import { FeedLeaseLostError } from './feed-lease-fence.js';

/**
 * Runs one durable Feed job. The worker receives only the processor capability;
 * READY remains a server-only fenced database transaction.
 */
export function createFeedJobOrchestrator({
  jobStore,
  leaseCoordinator,
  processorAdapter,
  finalizer,
  quarantineStore,
  leaseDurationMs = 30_000,
  renewEveryMs = 5_000,
}) {
  if (!jobStore || typeof jobStore.claimNextJob !== 'function'
    || typeof jobStore.markFailed !== 'function') throw new TypeError('Feed job store is incomplete');
  if (!leaseCoordinator || typeof leaseCoordinator.watch !== 'function'
    || typeof leaseCoordinator.assertCurrent !== 'function'
    || typeof leaseCoordinator.release !== 'function') throw new TypeError('Feed lease coordinator is incomplete');
  if (!processorAdapter || typeof processorAdapter.process !== 'function') throw new TypeError('Feed processor adapter is required');
  if (!finalizer || typeof finalizer.finalizeReady !== 'function') throw new TypeError('Feed finalizer is required');
  if (!quarantineStore || typeof quarantineStore.remove !== 'function'
    || typeof quarantineStore.getStream !== 'function'
    || typeof jobStore.recordQuarantineDeleted !== 'function') {
    throw new TypeError('Feed success cleanup requires a verifiable quarantine store and deletion ledger');
  }
  if (!Number.isSafeInteger(leaseDurationMs) || leaseDurationMs < 1000
    || !Number.isSafeInteger(renewEveryMs) || renewEveryMs < 50 || renewEveryMs >= leaseDurationMs / 2) {
    throw new RangeError('Invalid Feed heartbeat configuration');
  }

  return Object.freeze({
    async runOne({ ownerId, signal } = {}) {
      if (signal !== undefined
        && (!signal || typeof signal.addEventListener !== 'function')) {
        throw new TypeError('Feed worker shutdown signal must be an AbortSignal');
      }
      if (signal?.aborted) throw signal.reason ?? new Error('Feed worker is shutting down');

      const claimed = await jobStore.claimNextJob({ ownerId, leaseDurationMs });
      if (!claimed) return false;
      const { lease, mediaId, quarantineObjectId } = claimed;
      let watcher;
      try {
        watcher = await leaseCoordinator.watch(lease, {
          leaseDurationMs, renewEveryMs, signal,
        });
        const result = await processorAdapter.process(quarantineObjectId, {
          signal: watcher.signal,
          assertLeaseCurrent: () => leaseCoordinator.assertCurrent(lease),
        });
        if (watcher.signal.aborted) throw watcher.signal.reason ?? new FeedLeaseLostError();
        await leaseCoordinator.assertCurrent(lease);
        const artifactManifest = result.artifacts.map((artifact) => ({
          variant: artifact.variant,
          objectId: artifact.objectId,
          contentType: artifact.contentType,
          byteLength: artifact.byteLength,
          sha256: artifact.sha256,
          width: artifact.width,
          height: artifact.height,
          durationMs: artifact.durationMs,
        }));
        // The final artifact must be durably finalized before the source is removed.
        await finalizer.finalizeReady({ lease, mediaId, artifactManifest });
        await quarantineStore.remove(quarantineObjectId);
        const remaining = await quarantineStore.getStream(quarantineObjectId);
        if (remaining) {
          remaining.destroy?.();
          throw new Error('Feed quarantine source deletion could not be confirmed');
        }
        const accounted = await jobStore.recordQuarantineDeleted({
          mediaId,
          objectKey: quarantineObjectId,
        });
        if (!accounted) throw new Error('Feed quarantine deletion was not committed to storage accounting');
        return true;
      } catch (error) {
        if (!watcher?.signal.aborted && !signal?.aborted
          && !(error instanceof FeedLeaseLostError) && error?.code !== 'FEED_LEASE_LOST') {
          await jobStore.markFailed(lease).catch(() => false);
        }
        throw error;
      } finally {
        // Stop and drain an in-flight heartbeat before releasing the lease.
        await watcher?.stop();
        await leaseCoordinator.release(lease).catch(() => false);
      }
    },
  });
}
