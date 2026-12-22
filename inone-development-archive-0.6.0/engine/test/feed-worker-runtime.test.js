import test from 'node:test';
import assert from 'node:assert/strict';

import { createFeedWorkerRuntime } from '../src/feed-worker-runtime.js';

const limits = {
  maxInputBytes: 1024,
  maxTotalOutputBytes: 2048,
  maxArtifacts: 4,
  maxImagePixels: 1_000_000,
  maxImageFrames: 10,
  maxVideoDurationMs: 30_000,
  maxVideoPixels: 1_000_000,
  maxVideoFrameRate: 60,
  maxJobRuntimeMs: 10_000,
};

function dependencies() {
  let claims = 0;
  let decoderStarts = 0;
  const pool = {
    async connect() {
      return {
        async query(sql) {
          if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes('SELECT job.job_id, job.media_id')) {
            claims += 1;
            return { rows: [] };
          }
          throw new Error('Unexpected SQL in empty-queue runtime test');
        },
        release() {},
      };
    },
    async query() {
      throw new Error('Unexpected pool-level SQL in empty-queue runtime test');
    },
  };
  const quarantineStore = {
    async getStream() { return null; },
    async remove() {},
  };
  const outputStore = {
    async putStream() {},
    async getStream() { return null; },
    async remove() {},
  };
  const supervisor = {
    async run() {
      decoderStarts += 1;
      throw new Error('No decoder should start when the queue is empty');
    },
  };
  return {
    pool,
    quarantineStore,
    outputStore,
    supervisor,
    getClaims: () => claims,
    getDecoderStarts: () => decoderStarts,
  };
}

function createRuntime(deps) {
  return createFeedWorkerRuntime({
    ...deps,
    ownerId: 'feed-worker-test-instance',
    limits,
    allowedVariants: ['preview'],
    requiredVariants: ['preview'],
    pollIntervalMs: 50,
    randomJobId: () => 'a'.repeat(32),
    randomArtifactId: () => 'b'.repeat(32),
  });
}

test('standalone Feed worker runtime composes dependencies but remains stopped until start', async () => {
  const deps = dependencies();
  const runtime = createRuntime(deps);

  assert.equal(runtime.isRunning, false);
  assert.equal(deps.getClaims(), 0);
  assert.equal(deps.getDecoderStarts(), 0);

  const running = runtime.start();
  assert.equal(runtime.isRunning, true);
  await runtime.stop();
  await runtime.stop();
  await running;

  assert.equal(runtime.isRunning, false);
  assert.throws(() => runtime.start(), /already stopped/u);
  assert.equal(deps.getClaims(), 1);
  assert.equal(deps.getDecoderStarts(), 0);
});

test('standalone Feed worker runtime rejects a shared quarantine/output store', () => {
  const deps = dependencies();
  assert.throws(
    () => createRuntime({ ...deps, outputStore: deps.quarantineStore }),
    /separate quarantine and output stores/u,
  );
});
