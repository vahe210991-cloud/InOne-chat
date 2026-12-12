import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createMemoryObjectStore } from '../src/object-store.js';
import { createFeedUploadIntake } from '../src/feed-upload-intake.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const owner = { ownerId: '@feed-owner', ownerDeviceId: 'device-1' };

function harness({ enqueueError = null, active = true, referenced = false, referenceCheckError = false } = {}) {
  const objectStore = createMemoryObjectStore();
  const jobs = [];
  let id = 0;
  const jobStore = {
    async isQuarantineObjectReferenced() {
      if (referenceCheckError) throw new Error('database outcome unknown');
      return referenced;
    },
    async enqueue(input) {
      if (enqueueError) throw enqueueError;
      jobs.push(input);
      return { mediaId: 'a'.repeat(32), jobId: 'b'.repeat(32), state: 'queued' };
    },
  };
  const intake = createFeedUploadIntake({
    objectStore,
    jobStore,
    randomId: () => (++id).toString(16).padStart(32, '0'),
  });
  return { objectStore, jobs, intake, isOwnerDeviceActive: async () => active };
}

test('Feed intake verifies signature, byte length and SHA-256 before durable enqueue', async () => {
  const h = harness();
  const bytes = Buffer.concat([JPEG, Buffer.from('private-feed-image')]);
  const result = await h.intake.upload({
    ...owner,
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
    request: Readable.from([JPEG]),
    contentLength: JPEG.length + 1,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), { code: 'FEED_UPLOAD_LENGTH' });
  assert.equal(h.jobs.length, 0);
});

test('Feed intake preserves bytes when the database cannot resolve an ambiguous enqueue outcome', async () => {
  const h = harness({
    enqueueError: new Error('connection lost during commit'),
    referenceCheckError: true,
  });
  await assert.rejects(h.intake.upload({
    ...owner,
    request: Readable.from([JPEG]),
    contentLength: JPEG.length,
    isOwnerDeviceActive: h.isOwnerDeviceActive,
  }), /connection lost during commit/);
  assert.equal((await h.objectStore.get('0'.repeat(31) + '1')).equals(JPEG), true);
});
