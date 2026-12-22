import { randomBytes } from 'node:crypto';

import { createFeedPostgresJobStore } from './feed-postgres-job-store.js';
import { createFeedPostgresLeaseStore } from './feed-postgres-lease-store.js';
import { createFeedLeaseCoordinator, createFeedMediaFinalizer } from './feed-lease-fence.js';
import { createFeedSupervisedMediaProcessor } from './feed-supervised-media-processor.js';
import { createFeedMediaProcessorAdapter } from './feed-media-processor-adapter.js';
import { createFeedJobOrchestrator } from './feed-job-orchestrator.js';
import { createFeedWorkerRunner } from './feed-worker-runner.js';

/**
 * Composes the separate Feed worker process from already-provisioned resources.
 *
 * The caller owns PostgreSQL, the two independent encrypted Feed stores, and
 * the digest-pinned Docker supervisor. This factory never reads environment
 * variables, invents deployment policy, starts a worker, or passes database
 * credentials/encryption keys into the decoder container.
 */
export function createFeedWorkerRuntime({
  pool,
  quarantineStore,
  outputStore,
  supervisor,
  ownerId,
  limits,
  allowedVariants,
  requiredVariants = [],
  leaseDurationMs = 30_000,
  renewEveryMs = 5_000,
  pollIntervalMs = 1_000,
  randomJobId = () => randomBytes(16).toString('hex'),
  randomArtifactId = () => randomBytes(16).toString('hex'),
  onError = () => {},
}) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('Feed worker runtime requires its own PostgreSQL pool');
  }
  if (!quarantineStore || !outputStore || quarantineStore === outputStore) {
    throw new TypeError('Feed worker runtime requires separate quarantine and output stores');
  }
  if (!supervisor || typeof supervisor.run !== 'function') {
    throw new TypeError('Feed worker runtime requires an isolated Docker supervisor');
  }
  if (typeof ownerId !== 'string' || !/^[a-zA-Z0-9._:-]{8,128}$/u.test(ownerId)) {
    throw new TypeError('Feed worker runtime requires a bounded instance owner ID');
  }
  if (typeof randomJobId !== 'function' || typeof randomArtifactId !== 'function') {
    throw new TypeError('Feed worker runtime ID generators must be functions');
  }

  const jobStore = createFeedPostgresJobStore({ pool });
  const leaseStore = createFeedPostgresLeaseStore({ pool });
  const leaseCoordinator = createFeedLeaseCoordinator({ store: leaseStore });
  const finalizer = createFeedMediaFinalizer({ store: leaseStore });
  const processor = createFeedSupervisedMediaProcessor({ supervisor, randomJobId });
  const processorAdapter = createFeedMediaProcessorAdapter({
    quarantineStore,
    outputStore,
    processor,
    getQuarantineRecord: (objectKey) => jobStore.getQuarantineRecord(objectKey),
    limits,
    allowedVariants,
    requiredVariants,
    randomId: randomArtifactId,
  });
  const orchestrator = createFeedJobOrchestrator({
    jobStore,
    leaseCoordinator,
    processorAdapter,
    finalizer,
    quarantineStore,
    leaseDurationMs,
    renewEveryMs,
  });
  const runner = createFeedWorkerRunner({
    orchestrator,
    ownerId,
    pollIntervalMs,
    onError,
  });

  return Object.freeze({
    start() {
      return runner.start();
    },
    stop(reason) {
      return runner.stop(reason);
    },
    get isRunning() {
      return runner.isRunning;
    },
  });
}
