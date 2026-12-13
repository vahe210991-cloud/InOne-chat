import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createMemoryObjectStore } from '../src/object-store.js';
import { createFeedUploadIntake } from '../src/feed-upload-intake.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const owner = { ownerId: '@feed-owner', ownerDeviceId: 'device-1' };

function harness({ enqueueError = null, active = true, reservationLookupError = false } = {}) {
  const memoryStore = createMemoryObjectStore();
  const objectStore = { ...memoryStore, root: '/tmp' };
  const jobs = [];
  const reservations = new Map();
  let id = 0;
  const jobStore = {
    async reserveUpload(input) {
      const existing = [...reservations.values()].find((item) => item.idempotencyKeyHash === input.idempotencyKeyHash);
      if (existing?.state === 'committed') return {
        reservationId: existing.reservationId,
        state: 'committed',
        mediaId: 'a'.repeat(32),
        jobId: 'b'.repeat(32),
        kind: existing.kind,
        byteLength: existing.byteLength,
        jobState: 'queued',
      };
      if (existing?.state === 'pending') {
        const error = new Error('upload already in progress');
        error.code = 'FEED_UPLOAD_IN_PROGRESS';
        throw error;
      }
      const reservation = {
        reservationId: input.reservationId,
        ownerId: input.ownerId,
        objectKey: input.objectKey,
        byteLength: input.byteLength,
        idempotencyKeyHash: input.idempotencyKeyHash,
        state: 'pending',
      };
      reservations.set(input.reservationId, reservation);
      return { reservationId: input.reservationId, state: 'pending' };
    },
    async getUploadReservation(reservationId) {
      if (reservationLookupError) throw new Error('database outcome unknown');
      return reservations.get(reservationId) ?? null;
    },
    async releaseUploadReservation(reservationId) {
      const reservation = reservations.get(reservationId);
      if (reservation?.state === 'pending') reservation.state = 'released';
      return true;
    },
    async enqueue(input) {
      if (enqueueError) throw enqueueError;
      jobs.push(input);
      Object.assign(reservations.get(input.reservationId), { state: 'committed', kind: input.receipt.kind });
      return { mediaId: 'a'.repeat(32), jobId: 'b'.repeat(32), state: 'queued' };
    },
  };
  const intake = createFeedUploadIntake({
    objectStore,
    jobStore,
    globalCeilingBytes: 10 * 1024 * 1024 * 1024,
    minFreeBytes: 1,
    randomId: () => (++id).toString(16).padStart(32, '0'),
  });
  return { objectStore, jobs, reservations, intake, isOwnerDeviceActive: async () => active };
}

test('Feed intake verifies signature, byte length and SHA-256 before durable enqueue', async () => {
  const h = harness();
  const bytes = Buffer.concat([JPEG, Buffer.from('private-feed-image')]);
  const result = await h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-test-key-0001',
    request: Readable.from([bytes.subarray(0, 5), bytes.subarray(5)]),
    contentLength: bytes.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  });
  assert.deepEqual(result, {
    mediaId: 'a'.repeat(32),
    jobId: 'b'.repeat(32),
    state: 'queued',
    kind: 'image',
    byteLength: bytes.length,
  });
  assert.equal(h.jobs.length, 1);
  assert.equal(h.jobs[0].ownerId, owner.ownerId);
  assert.equal(h.jobs[0].ownerDeviceKey, '@feed-owner|device-1');
  assert.equal(h.jobs[0].receipt.byteLength, bytes.length);
  assert.equal(h.jobs[0].receipt.sha256, (await import('node:crypto')).createHash('sha256').update(bytes).digest('hex'));
  assert.equal((await h.objectStore.get(h.jobs[0].receipt.objectKey)).equals(bytes), true);
});

test('Feed intake rejects unrecognized media signatures and does not enqueue', async () => {
  const h = harness();
  await assert.rejects(h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-test-key-0001',
    request: Readable.from([Buffer.from('not an image')]),
    contentLength: 12,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), { code: 'FEED_UPLOAD_TYPE' });
  assert.equal(h.jobs.length, 0);
});

test('Feed intake removes quarantined bytes when the owner device is revoked mid-upload', async () => {
  const h = harness({ active: false });
  await assert.rejects(h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-test-key-0001',
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), { code: 'FEED_UPLOAD_DEVICE_REVOKED' });
  assert.equal(h.jobs.length, 0);
  assert.equal(await h.objectStore.get('0'.repeat(31) + '1'), null);
});

test('Feed intake removes quarantined bytes when durable job enqueue fails', async () => {
  const h = harness({ enqueueError: new Error('database unavailable') });
  await assert.rejects(h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-test-key-0001',
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), /database unavailable/);
  assert.equal(await h.objectStore.get('0'.repeat(31) + '1'), null);
});

test('Feed intake rejects a declared-size mismatch before enqueue', async () => {
  const h = harness();
  await assert.rejects(h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-test-key-0001',
    request: Readable.from([JPEG]),
    contentLength: JPEG.length + 1,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), { code: 'FEED_UPLOAD_LENGTH' });
  assert.equal(h.jobs.length, 0);
});

test('Feed intake preserves bytes when the database cannot resolve an ambiguous enqueue outcome', async () => {
  const h = harness({
    enqueueError: new Error('connection lost during commit'),
    reservationLookupError: true,
  });
  await assert.rejects(h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-test-key-0001',
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), /connection lost during commit/);
  assert.equal((await h.objectStore.get('0'.repeat(31) + '1')).equals(JPEG), true);
});

test('Feed intake returns the same durable job for a repeated idempotency key', async () => {
  const h = harness();
  const first = await h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-idempotent-0001',
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  });
  const replay = await h.intake.upload({
    ...owner,
    idempotencyKey: 'feed-upload-idempotent-0001',
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  });
  assert.deepEqual(replay, first);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.reservations.size, 1);
});

test('Feed intake rejects a missing idempotency key before reserving storage', async () => {
  const h = harness();
  await assert.rejects(h.intake.upload({
    ...owner,
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), { code: 'FEED_UPLOAD_IDEMPOTENCY_REQUIRED' });
  assert.equal(h.reservations.size, 0);
});
