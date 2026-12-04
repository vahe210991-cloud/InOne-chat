export function createSemaphore({ limit, maxQueue, busyCode = 'KDF_BUSY' }) {
  if (!Number.isSafeInteger(limit) || limit < 1
      || !Number.isSafeInteger(maxQueue) || maxQueue < 0) {
    throw new TypeError('semaphore limits must be non-negative safe integers and limit must be positive');
  }

  let active = 0;
  const waiters = [];

  async function acquire() {
    if (active < limit && waiters.length === 0) {
      active += 1;
      return;
    }
    if (waiters.length >= maxQueue) {
      const error = new Error('KDF capacity is temporarily unavailable');
      error.code = busyCode;
      throw error;
    }
    await new Promise((resolve) => waiters.push(resolve));
  }

  function release() {
    const next = waiters.shift();
    if (next) {
      // Transfer the occupied slot directly. active must not dip between owners.
      next();
    } else {
      active -= 1;
    }
  }

  return Object.freeze({
    async run(work) {
      if (typeof work !== 'function') throw new TypeError('work must be a function');
      await acquire();
      try {
        return await work();
      } finally {
        release();
      }
    },
    snapshot() {
      return Object.freeze({ active, queued: waiters.length });
    },
  });
}
