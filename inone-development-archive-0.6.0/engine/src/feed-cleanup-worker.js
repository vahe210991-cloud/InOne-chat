async function removeAndConfirm(objectStore, objectKey) {
  await objectStore.remove(objectKey);
  const remaining = await objectStore.getStream(objectKey);
  if (remaining) {
    remaining.destroy?.();
    throw new Error('Feed object deletion could not be confirmed');
  }
}

/**
 * Bounded, repeatable cleanup for abandoned upload reservations, successful
 * jobs, and terminal failures whose database retention deadline has elapsed.
 * The PostgreSQL ledger is released only after the object store confirms absence.
 */
export function createFeedCleanupWorker({
  jobStore,
  objectStore,
  logger = null,
  pollIntervalMs = 30_000,
  batchSize = 50,
}) {
  if (!jobStore
    || typeof jobStore.claimExpiredReservations !== 'function'
    || typeof jobStore.recordReservationCleanupFailure !== 'function'
    || typeof jobStore.releaseUploadReservation !== 'function'
    || typeof jobStore.claimQuarantineCleanup !== 'function'
    || typeof jobStore.recordQuarantineDeleted !== 'function'
    || typeof jobStore.recordQuarantineCleanupFailure !== 'function') {
    throw new TypeError('Feed cleanup worker requires a complete durable job store');
  }
  if (!objectStore || typeof objectStore.remove !== 'function'
    || typeof objectStore.getStream !== 'function') {
    throw new TypeError('Feed cleanup worker requires a verifiable object store');
  }
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 1000 || pollIntervalMs > 300_000) {
    throw new RangeError('Invalid Feed cleanup poll interval');
  }
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 500) {
    throw new RangeError('Invalid Feed cleanup batch size');
  }

  let timer = null;
  let active = null;
  let stopped = false;
  let totals = {
    reservationsDeleted: 0,
    reservationDeleteFailures: 0,
    quarantineDeleted: 0,
    quarantineDeleteFailures: 0,
  };

  async function runOnce() {
    const stats = {
      reservationsDeleted: 0,
      reservationDeleteFailures: 0,
      quarantineDeleted: 0,
      quarantineDeleteFailures: 0,
    };
    const reservations = await jobStore.claimExpiredReservations({ limit: batchSize });
    for (const reservation of reservations) {
      try {
        await removeAndConfirm(objectStore, reservation.objectKey);
        const released = await jobStore.releaseUploadReservation(reservation.reservationId);
        if (!released) throw new Error('Feed reservation release was not committed');
        stats.reservationsDeleted += 1;
      } catch {
        stats.reservationDeleteFailures += 1;
        await jobStore.recordReservationCleanupFailure(reservation.reservationId).catch(() => {});
      }
    }

    const objects = await jobStore.claimQuarantineCleanup({ limit: batchSize });
    for (const object of objects) {
      try {
        await removeAndConfirm(objectStore, object.objectKey);
        const recorded = await jobStore.recordQuarantineDeleted({
          mediaId: object.mediaId,
          objectKey: object.objectKey,
        });
        if (!recorded) throw new Error('Feed deletion ledger refused the confirmation');
        stats.quarantineDeleted += 1;
      } catch {
        stats.quarantineDeleteFailures += 1;
        await jobStore.recordQuarantineCleanupFailure(object.mediaId).catch(() => {});
      }
    }

    for (const key of Object.keys(totals)) totals[key] += stats[key];
    if (Object.values(stats).some((value) => value > 0)) {
      logger?.info('Feed cleanup pass completed', stats);
    }
    return Object.freeze({ ...stats });
  }

  function start() {
    if (timer || stopped) return;
    timer = setInterval(() => {
      if (active || stopped) return;
      active = runOnce()
        .catch((error) => logger?.error('Feed cleanup pass failed', { error: error.message }))
        .finally(() => { active = null; });
    }, pollIntervalMs);
    timer.unref?.();
  }

  async function stop() {
    stopped = true;
    if (timer) clearInterval(timer);
    timer = null;
    await active;
  }

  return Object.freeze({
    runOnce,
    start,
    stop,
    getStats: () => Object.freeze({ ...totals }),
  });
}
