async function removeAndConfirm(outputStore, objectId) {
  await outputStore.remove(objectId);
  const remaining = await outputStore.getStream(objectId);
  if (remaining) {
    remaining.destroy?.();
    throw new Error('Feed rendition deletion could not be confirmed');
  }
}

/** Bounded, fenced and restart-safe deletion of renditions belonging to deleted posts. */
export function createFeedPostCleanupWorker({
  cleanupStore,
  outputStore,
  ownerId,
  logger = null,
  pollIntervalMs = 30_000,
  batchSize = 10,
  leaseMs = 5 * 60_000,
}) {
  if (!cleanupStore || typeof cleanupStore.claim !== 'function'
    || typeof cleanupStore.getArtifacts !== 'function'
    || typeof cleanupStore.complete !== 'function'
    || typeof cleanupStore.recordFailure !== 'function') {
    throw new TypeError('Feed post cleanup worker requires a durable fenced cleanup store');
  }
  if (!outputStore || typeof outputStore.remove !== 'function'
    || typeof outputStore.getStream !== 'function') {
    throw new TypeError('Feed post cleanup worker requires a verifiable Feed output store');
  }
  if (typeof ownerId !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/u.test(ownerId)) {
    throw new TypeError('Feed post cleanup worker requires a bounded owner ID');
  }
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 1000 || pollIntervalMs > 300_000
    || !Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 50
    || !Number.isSafeInteger(leaseMs) || leaseMs < 10_000 || leaseMs > 15 * 60_000) {
    throw new RangeError('Invalid Feed post cleanup worker limits');
  }

  let timer = null;
  let active = null;
  let stopped = false;
  const totals = { renditionsDeleted: 0, postsDeleted: 0, failures: 0 };

  async function runOnce() {
    const stats = { renditionsDeleted: 0, postsDeleted: 0, failures: 0 };
    const posts = await cleanupStore.claim({ ownerId, limit: batchSize, leaseMs });
    for (const post of posts) {
      try {
        const objectIds = await cleanupStore.getArtifacts({
          postId: post.postId,
          ownerId,
          fencingToken: post.fencingToken,
        });
        if (!objectIds) throw new Error('Feed post cleanup lease was lost');
        for (const objectId of objectIds) {
          await removeAndConfirm(outputStore, objectId);
          stats.renditionsDeleted += 1;
        }
        const completed = await cleanupStore.complete({
          postId: post.postId,
          ownerId,
          fencingToken: post.fencingToken,
        });
        if (!completed) throw new Error('Feed post cleanup completion was fenced');
        stats.postsDeleted += 1;
      } catch (error) {
        stats.failures += 1;
        const errorCode = typeof error?.code === 'string' && /^[A-Z0-9_]{1,64}$/u.test(error.code)
          ? error.code
          : 'CLEANUP_FAILED';
        await cleanupStore.recordFailure({
          postId: post.postId,
          ownerId,
          fencingToken: post.fencingToken,
          errorCode,
        }).catch(() => false);
      }
    }
    for (const key of Object.keys(totals)) totals[key] += stats[key];
    if (Object.values(stats).some((value) => value > 0)) {
      logger?.info('Feed post rendition cleanup pass completed', stats);
    }
    return Object.freeze(stats);
  }

  function start() {
    if (timer || stopped) return;
    timer = setInterval(() => {
      if (active || stopped) return;
      active = runOnce()
        .catch((error) => logger?.error('Feed post cleanup pass failed', { error: error.message }))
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
