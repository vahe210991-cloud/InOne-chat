import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFeedPostCleanupWorker } from '../src/feed-post-cleanup-worker.js';

function harness({ failRemove = false, loseLease = false } = {}) {
  const events = [];
  const removed = new Set();
  const cleanupStore = {
    async claim() {
      events.push('claim');
      return [{ postId: 'a'.repeat(32), fencingToken: 1 }];
    },
    async getArtifacts() {
      events.push('artifacts');
      return loseLease ? null : ['b'.repeat(32), 'c'.repeat(32)];
    },
    async complete() {
      events.push('complete');
      return true;
    },
    async recordFailure(args) {
      events.push(['failure', args.errorCode]);
      return true;
    },
  };
  const outputStore = {
    async remove(id) {
      events.push(['remove', id]);
      if (failRemove) throw new Error('storage unavailable');
      removed.add(id);
    },
    async getStream(id) {
      events.push(['verify', id]);
      return removed.has(id) ? null : { destroy() {} };
    },
  };
  return {
    events,
    worker: createFeedPostCleanupWorker({
      cleanupStore,
      outputStore,
      ownerId: 'feed-cleanup-test-01',
      pollIntervalMs: 1000,
      batchSize: 1,
    }),
  };
}

test('Feed post cleanup confirms every rendition is absent before marking the post deleted', async () => {
  const h = harness();
  const stats = await h.worker.runOnce();
  assert.deepEqual(stats, { renditionsDeleted: 2, postsDeleted: 1, failures: 0 });
  assert.equal(h.events.filter((event) => Array.isArray(event) && event[0] === 'remove').length, 2);
  assert.ok(h.events.indexOf('complete') > h.events.findLastIndex((event) => Array.isArray(event) && event[0] === 'verify'));
  assert.deepEqual(h.worker.getStats(), stats);
});

test('Feed post cleanup keeps the post deleting and schedules retry after physical deletion failure', async () => {
  const h = harness({ failRemove: true });
  const stats = await h.worker.runOnce();
  assert.deepEqual(stats, { renditionsDeleted: 0, postsDeleted: 0, failures: 1 });
  assert.equal(h.events.includes('complete'), false);
  assert.ok(h.events.some((event) => Array.isArray(event) && event[0] === 'failure'));
});

test('Feed post cleanup does not complete a job after losing its fencing lease', async () => {
  const h = harness({ loseLease: true });
  const stats = await h.worker.runOnce();
  assert.deepEqual(stats, { renditionsDeleted: 0, postsDeleted: 0, failures: 1 });
  assert.equal(h.events.includes('complete'), false);
});
