import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFeedCleanupWorker } from '../src/feed-cleanup-worker.js';

function harness({ failFirstRemove = false } = {}) {
  const events = [];
  let failed = false;
  let reservationPending = true;
  let objectPending = true;
  const jobStore = {
    async claimExpiredReservations() {
      if (!reservationPending) return [];
      events.push('claim-reservation');
      return [{ reservationId: 'a'.repeat(32), objectKey: 'b'.repeat(32) }];
    },
    async releaseUploadReservation() {
      events.push('release-reservation');
      reservationPending = false;
      return true;
    },
    async recordReservationCleanupFailure() { events.push('reservation-backoff'); },
    async claimQuarantineCleanup() {
      if (!objectPending) return [];
      events.push('claim-object');
      return [{
        mediaId: 'c'.repeat(32),
        objectKey: 'd'.repeat(32),
        byteLength: 1024,
        jobState: 'failed',
      }];
    },
    async recordQuarantineDeleted() {
      events.push('record-deleted');
      objectPending = false;
      return true;
    },
    async recordQuarantineCleanupFailure() { events.push('object-backoff'); },
  };
  const objectStore = {
    async remove(key) {
      events.push(['remove', key]);
      if (failFirstRemove && !failed) {
        failed = true;
        throw new Error('disk unavailable');
      }
    },
    async getStream() { return null; },
  };
  return {
    events,
    worker: createFeedCleanupWorker({ jobStore, objectStore, pollIntervalMs: 1000, batchSize: 1 }),
  };
}

test('Feed cleanup is bounded, idempotent and releases accounting only after object removal', async () => {
  const h = harness();
  const stats = await h.worker.runOnce();
  assert.deepEqual(stats, {
    reservationsDeleted: 1,
    reservationDeleteFailures: 0,
    quarantineDeleted: 1,
    quarantineDeleteFailures: 0,
  });
  assert.ok(h.events.indexOf('release-reservation') > h.events.findIndex((event) => Array.isArray(event) && event[0] === 'remove'));
  assert.ok(h.events.indexOf('record-deleted') > h.events.findIndex((event) => Array.isArray(event) && event[0] === 'remove'));
  assert.deepEqual(await h.worker.runOnce(), {
    reservationsDeleted: 0,
    reservationDeleteFailures: 0,
    quarantineDeleted: 0,
    quarantineDeleteFailures: 0,
  });
  assert.deepEqual(h.worker.getStats(), stats);
});

test('Feed cleanup keeps reservations and physical accounting charged after delete failure', async () => {
  const h = harness({ failFirstRemove: true });
  const stats = await h.worker.runOnce();
  assert.equal(stats.reservationDeleteFailures, 1);
  assert.equal(stats.quarantineDeleteFailures, 1);
  assert.equal(h.events.includes('release-reservation'), false);
  assert.equal(h.events.includes('record-deleted'), false);
  assert.equal(h.events.includes('reservation-backoff'), true);
  assert.equal(h.events.includes('object-backoff'), true);
});
