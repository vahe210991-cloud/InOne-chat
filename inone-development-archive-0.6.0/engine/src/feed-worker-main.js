import { randomBytes } from 'node:crypto';
import pg from 'pg';

import { createFeedObjectStores } from './feed-runtime.js';
import { createFeedWorkerSupervisor } from './feed-worker-supervisor.js';
import { createFeedWorkerRuntime } from './feed-worker-runtime.js';
import { loadFeedWorkerConfig } from './feed-worker-config.js';

const { Pool } = pg;

async function runFeedWorker() {
  const config = loadFeedWorkerConfig(process.env);
  const pool = new Pool({ connectionString: config.databaseUrl });
  let stores;
  let runtime;
  let shutdownPromise = null;
  let requestedSignal = null;

  const requestShutdown = (signalName) => {
    requestedSignal = signalName;
    if (runtime && !shutdownPromise) {
      shutdownPromise = runtime.stop(new Error('Feed worker shutdown requested: ' + signalName));
    }
    return shutdownPromise ?? Promise.resolve();
  };
  const onSigterm = () => {
    void requestShutdown('SIGTERM').catch((error) => {
      console.error('[feed-worker] graceful shutdown failed (' + (error?.name ?? 'Error') + ')');
      process.exitCode = 1;
    });
  };
  const onSigint = () => {
    void requestShutdown('SIGINT').catch((error) => {
      console.error('[feed-worker] graceful shutdown failed (' + (error?.name ?? 'Error') + ')');
      process.exitCode = 1;
    });
  };

  process.once('SIGTERM', onSigterm);
  process.once('SIGINT', onSigint);

  try {
    await pool.query('SELECT 1');
    stores = await createFeedObjectStores({
      quarantineDirectory: config.quarantineDirectory,
      outputDirectory: config.outputDirectory,
      chatFilesDirectory: config.chatFilesDirectory,
      quarantineKeyringJson: config.quarantineKeyringJson,
      quarantineActiveKeyId: config.quarantineActiveKeyId,
      outputKeyringJson: config.outputKeyringJson,
      outputActiveKeyId: config.outputActiveKeyId,
    });

    const supervisor = createFeedWorkerSupervisor(config.supervisor);
    runtime = createFeedWorkerRuntime({
      pool,
      quarantineStore: stores.quarantineStore,
      outputStore: stores.outputStore,
      supervisor,
      ownerId: 'feed-worker-' + process.pid + '-' + randomBytes(12).toString('hex'),
      limits: config.limits,
      allowedVariants: config.allowedVariants,
      requiredVariants: config.requiredVariants,
      leaseDurationMs: config.leaseDurationMs,
      renewEveryMs: config.renewEveryMs,
      pollIntervalMs: config.pollIntervalMs,
      onError(error) {
        console.error(
          '[feed-worker] job attempt failed (' +
          (typeof error?.code === 'string' ? error.code : error?.name ?? 'Error') +
          ')',
        );
      },
    });

    // A signal received during startup prevents the polling loop from starting.
    if (requestedSignal) return;

    const running = runtime.start();
    if (requestedSignal) await requestShutdown(requestedSignal);
    await running;
  } finally {
    process.removeListener('SIGTERM', onSigterm);
    process.removeListener('SIGINT', onSigint);

    if (runtime?.isRunning) await runtime.stop();
    if (shutdownPromise) await shutdownPromise;
    stores?.dispose();
    await pool.end();
  }
}

runFeedWorker().catch((error) => {
  console.error('[feed-worker] startup failed (' + (error?.code ?? error?.name ?? 'Error') + ')');
  process.exitCode = 1;
});
