import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFeedJobOrchestrator } from '../src/feed-job-orchestrator.js';

const lease = Object.freeze({
  jobId: 'a'.repeat(32),
  ownerId: 'worker-instance-a',
  fencingToken: 1,
});

function harness({ abort = false, failProcessing = false, processingError = null } = {}) {
  const events = [];
  const signalController = new AbortController();
  const jobStore = {
    async claimNextJob() {
      events.push('claim');
      return {
        lease,
        mediaId: 'b'.repeat(32),
        quarantineObjectId: 'c'.repeat(32),
      };
    },
    async markFailed(value) {
      events.push(['failed', value.fencingToken]);
      return true;
    },
    async recordQuarantineDeleted() { events.push('account-delete'); return true; },
  };
  const leaseCoordinator = {
    async watch(value, options) {
      assert.equal(value, lease);
      assert.equal(options.leaseDurationMs, 30_000);
      events.push('watch');
      if (abort) signalController.abort(new Error('lease lost'));
      return {
        signal: signalController.signal,
        stop() { events.push('watch-stop'); },
      };
    },
    async assertCurrent() { events.push('assert-current'); return true; },
    async release(value) { assert.equal(value, lease); events.push('release'); return true; },
  };
  const processorAdapter = {
    async process(objectId, options) {
      assert.equal(objectId, 'c'.repeat(32));
      assert.equal(options.signal, signalController.signal);
      assert.equal(typeof options.assertLeaseCurrent, 'function');
      events.push('process');
      if (processingError) throw processingError;
      if (failProcessing) throw new Error('processor failed');
      if (abort) return { artifacts: [] };
      return {
        artifacts: [{
          variant: 'thumbnail',
          objectId: 'd'.repeat(32),
          contentType: 'image/webp',
          byteLength: 123,
          sha256: 'e'.repeat(64),
          width: 10,
          height: 10,
          durationMs: null,
        }],
      };
    },
  };
  const quarantineStore = {
    async remove(objectId) { assert.equal(objectId, 'c'.repeat(32)); events.push('remove-source'); },
    async getStream() { return null; },
  };
  const finalizer = {
    async finalizeReady(input) {
      assert.equal(input.lease, lease);
      assert.equal(input.mediaId, 'b'.repeat(32));
      assert.equal(input.artifactManifest[0].objectId, 'd'.repeat(32));
      events.push('ready');
    },
  };
  return {
    events,
    orchestrator: createFeedJobOrchestrator({
      jobStore, leaseCoordinator, processorAdapter, finalizer, quarantineStore,
    }),
  };
}

test('Feed orchestrator passes heartbeat AbortSignal and publishes only through fenced READY finalizer', async () => {
  const h = harness();
  assert.equal(await h.orchestrator.runOne({ ownerId: lease.ownerId }), true);
  assert.deepEqual(h.events, [
    'claim', 'watch', 'process', 'assert-current', 'ready', 'remove-source', 'account-delete', 'watch-stop', 'release',
  ]);
});

test('Feed orchestrator never finalizes READY after heartbeat abort', async () => {
  const h = harness({ abort: true });
  await assert.rejects(h.orchestrator.runOne({ ownerId: lease.ownerId }), /lease lost/);
  assert.equal(h.events.includes('ready'), false);
  assert.equal(h.events.some((event) => Array.isArray(event) && event[0] === 'failed'), false);
  assert.equal(h.events.includes('watch-stop'), true);
  assert.equal(h.events.includes('release'), true);
});


test('Feed orchestrator marks processing failures and always stops heartbeat', async () => {
  const h = harness({ failProcessing: true });
  await assert.rejects(h.orchestrator.runOne({ ownerId: lease.ownerId }), /processor failed/);
  assert.deepEqual(h.events.slice(-3), [
    ['failed', lease.fencingToken], 'watch-stop', 'release',
  ]);
});

test('Feed orchestrator never publishes READY when Docker cleanup is unconfirmed', async () => {
  const cleanupError = new AggregateError(
    [new Error('Docker daemon unavailable'), new Error('container removal could not be confirmed')],
    'Feed worker failed and container/process cleanup could not be fully confirmed',
  );
  const h = harness({ processingError: cleanupError });
  await assert.rejects(
    h.orchestrator.runOne({ ownerId: lease.ownerId }),
    (error) => error === cleanupError,
  );
  assert.equal(h.events.includes('ready'), false);
  assert.deepEqual(h.events.slice(-3), [
    ['failed', lease.fencingToken], 'watch-stop', 'release',
  ]);
});


test('Feed orchestrator propagates host shutdown and releases without marking the job failed', async () => {
  const events = [];
  const shutdown = new AbortController();
  const jobStore = {
    async claimNextJob() {
      events.push('claim');
      return { lease, mediaId: 'b'.repeat(32), quarantineObjectId: 'c'.repeat(32) };
    },
    async markFailed() { events.push('failed'); },
    async recordQuarantineDeleted() { events.push('account-delete'); return true; },
  };
  const leaseCoordinator = {
    async watch(value, options) {
      assert.equal(options.signal, shutdown.signal);
      const controller = new AbortController();
      options.signal.addEventListener('abort', () => controller.abort(options.signal.reason), { once: true });
      return {
        signal: controller.signal,
        async stop() { events.push('stop'); },
      };
    },
    async assertCurrent() { events.push('assert-current'); },
    async release() { events.push('release'); },
  };
  const processorAdapter = {
    async process(_objectId, { signal }) {
      events.push('process');
      await new Promise((resolve, reject) => {
        if (signal.aborted) return reject(signal.reason);
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        shutdown.abort(new Error('host shutdown'));
      });
    },
  };
  const finalizer = { async finalizeReady() { events.push('ready'); } };
  const quarantineStore = { async remove() { events.push('remove-source'); }, async getStream() { return null; } };
  const orchestrator = createFeedJobOrchestrator({
    jobStore, leaseCoordinator, processorAdapter, finalizer, quarantineStore,
  });
  await assert.rejects(
    orchestrator.runOne({ ownerId: lease.ownerId, signal: shutdown.signal }),
    /host shutdown/,
  );
  assert.deepEqual(events, ['claim', 'process', 'stop', 'release']);
  assert.equal(events.includes('failed'), false);
  assert.equal(events.includes('ready'), false);
});

test('Feed orchestrator does not claim new work after shutdown has begun', async () => {
  const shutdown = new AbortController();
  shutdown.abort(new Error('shutdown already requested'));
  const h = harness();
  await assert.rejects(
    h.orchestrator.runOne({ ownerId: lease.ownerId, signal: shutdown.signal }),
    /shutdown already requested/,
  );
  assert.deepEqual(h.events, []);
});
