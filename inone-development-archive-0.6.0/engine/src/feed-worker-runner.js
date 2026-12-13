function abortReason(signal) {
  return signal.reason instanceof Error ? signal.reason : new Error('Feed worker runner stopped');
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortReason(signal));
    const timer = setTimeout(done, ms);
    function done() {
      signal.removeEventListener('abort', stop);
      resolve();
    }
    function stop() {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      reject(abortReason(signal));
    }
    signal.addEventListener('abort', stop, { once: true });
  });
}

/**
 * A single-flight polling lifecycle. This module is intentionally not wired
 * into server startup; an operator must explicitly construct and start it.
 */
export function createFeedWorkerRunner({
  orchestrator,
  ownerId,
  pollIntervalMs = 1_000,
  onError = () => {},
}) {
  if (!orchestrator || typeof orchestrator.runOne !== 'function') {
    throw new TypeError('Feed worker runner requires an orchestrator');
  }
  if (typeof ownerId !== 'string' || ownerId.length < 8 || ownerId.length > 128) {
    throw new TypeError('Feed worker runner requires a bounded owner ID');
  }
  if (!Number.isSafeInteger(pollIntervalMs) || pollIntervalMs < 50 || pollIntervalMs > 60_000) {
    throw new RangeError('Feed worker poll interval must be between 50 ms and 60 seconds');
  }
  if (typeof onError !== 'function') throw new TypeError('Feed worker onError must be a function');

  const controller = new AbortController();
  let runPromise = null;
  let stopped = false;

  return Object.freeze({
    start() {
      if (stopped) throw new Error('Feed worker runner has already stopped');
      if (runPromise) throw new Error('Feed worker runner is already started');
      runPromise = (async () => {
        while (!controller.signal.aborted) {
          try {
            const processed = await orchestrator.runOne({
              ownerId,
              signal: controller.signal,
            });
            if (!processed && !controller.signal.aborted) {
              await wait(pollIntervalMs, controller.signal);
            }
          } catch (error) {
            if (controller.signal.aborted) break;
            try { onError(error); } catch {}
            await wait(pollIntervalMs, controller.signal).catch(() => {});
          }
        }
      })();
      return runPromise;
    },

    async stop(reason = new Error('Feed worker runner shutdown requested')) {
      stopped = true;
      if (!controller.signal.aborted) controller.abort(reason);
      await runPromise;
    },

    get isRunning() {
      return runPromise !== null && !stopped;
    },
  });
}
