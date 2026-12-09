import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';

import { createMemoryObjectStore } from '../src/object-store.js';
import { createEncryptedFeedObjectStore } from '../src/feed-encrypted-object-store.js';
import { createFeedQuarantineWriter } from '../src/feed-quarantine-writer.js';

const OBJECT_KEY = 'a'.repeat(32);
const bytes = Buffer.from('streamed-feed-upload-payload');

function writerFor(objectStore, overrides = {}) {
  return createFeedQuarantineWriter(objectStore, {
    maxInputBytes: 1024,
    maxChunkBytes: 1024,
    randomId: () => OBJECT_KEY,
    ...overrides,
  });
}

test('quarantine writer stores streamed bytes and returns server checksum metadata', async () => {
  const store = createMemoryObjectStore();
  const input = Buffer.from('chunked-private-feed-upload');
  const writer = writerFor(store);
  const result = await writer.upload(Readable.from([
    input.subarray(0, 5),
    input.subarray(5, 17),
    input.subarray(17),
  ]));

  assert.deepEqual(result, {
    objectKey: OBJECT_KEY,
    byteLength: input.length,
    sha256: createHash('sha256').update(input).digest('hex'),
  });
  assert.deepEqual(await store.get(OBJECT_KEY), input);
});

test('quarantine writer rejects oversized input and removes any partial object', async () => {
  const store = createMemoryObjectStore();
  const writer = writerFor(store, { maxInputBytes: 8 });
  await assert.rejects(
    () => writer.upload(Readable.from([Buffer.from('12345'), Buffer.from('67890')])),
    /byte limit/u,
  );
  assert.equal(await store.get(OBJECT_KEY), null);
});

test('quarantine writer rejects checksum mismatch and removes stored object', async () => {
  const store = createMemoryObjectStore();
  const writer = writerFor(store);
  await assert.rejects(
    () => writer.upload(Readable.from([Buffer.from('payload')]), {
      expectedSha256: '0'.repeat(64),
    }),
    /checksum does not match/u,
  );
  assert.equal(await store.get(OBJECT_KEY), null);
});

test('quarantine writer rejects empty and malformed chunks', async () => {
  const store = createMemoryObjectStore();
  const writer = writerFor(store);
  await assert.rejects(() => writer.upload(Readable.from([])), /must not be empty/u);
  assert.equal(await store.get(OBJECT_KEY), null);

  await assert.rejects(
    () => writer.upload(Readable.from([Buffer.alloc(0)])),
    /non-empty bounded byte chunks/u,
  );
  assert.equal(await store.get(OBJECT_KEY), null);
});

test('quarantine writer removes object when upstream stream fails', async () => {
  const store = createMemoryObjectStore();
  async function* brokenSource() {
    yield Buffer.from('partial');
    throw new Error('simulated client disconnect');
  }
  const writer = writerFor(store);
  await assert.rejects(
    () => writer.upload(Readable.from(brokenSource())),
    /simulated client disconnect/u,
  );
  assert.equal(await store.get(OBJECT_KEY), null);
});

test('quarantine writer validates limits, checksum format and generated keys', async () => {
  const store = createMemoryObjectStore();
  assert.throws(() => createFeedQuarantineWriter(store, { maxInputBytes: 0 }), /positive safe integer/u);
  assert.throws(() => createFeedQuarantineWriter(store, {
    maxInputBytes: 100, maxChunkBytes: 2 * 1024 * 1024,
  }), /1..1 MiB/u);

  const badKeyWriter = writerFor(store, { randomId: () => '../unsafe' });
  await assert.rejects(
    () => badKeyWriter.upload(Readable.from([Buffer.from('x')])),
    /invalid object key/u,
  );

  const writer = writerFor(store);
  await assert.rejects(
    () => writer.upload(Readable.from([Buffer.from('x')]), { expectedSha256: 'bad' }),
    /64 lowercase hex/u,
  );
  assert.equal(await store.get(OBJECT_KEY), null);
});

test('quarantine writer reports storage cleanup failure together with upload failure', async () => {
  const store = {
    async putStream() { throw new Error('storage write failed'); },
    async getStream() { return null; },
    async remove() { throw new Error('storage cleanup failed'); },
  };
  const writer = writerFor(store);
  await assert.rejects(
    () => writer.upload(Readable.from([Buffer.from('x')])),
    (error) => error instanceof AggregateError
      && error.errors.some((item) => /storage write failed/u.test(item.message))
      && error.errors.some((item) => /storage cleanup failed/u.test(item.message)),
  );
});

test('quarantine writer can persist only encrypted bytes through the Feed store adapter', async () => {
  const rawStore = createMemoryObjectStore();
  const encryptedStore = createEncryptedFeedObjectStore(rawStore, {
    activeKeyId: 'k1',
    getKey() { return Buffer.alloc(32, 0x11); },
  });
  const input = Buffer.from('quarantine must be encrypted at rest');
  const writer = writerFor(encryptedStore);
  const result = await writer.upload(Readable.from([input]));

  const stored = await rawStore.get(result.objectKey);
  assert.ok(stored);
  assert.notDeepEqual(stored, input);
  assert.equal(stored.subarray(0, 8).toString('ascii'), 'INONEF01');
  assert.deepEqual(await encryptedStore.get(result.objectKey), input);
});


test('quarantine writer verifies bytes by streaming the stored object back before returning a receipt', async () => {
  let stored = null;
  const corruptingStore = {
    async putStream(_key, source) {
      const chunks = [];
      for await (const chunk of source) chunks.push(Buffer.from(chunk));
      stored = Buffer.concat(chunks);
      stored[0] ^= 0x01;
    },
    async getStream() {
      return stored ? Readable.from([stored]) : null;
    },
    async remove() {
      stored = null;
    },
  };
  const writer = writerFor(corruptingStore);
  await assert.rejects(
    () => writer.upload(Readable.from([bytes])),
    /storage verification failed/u,
  );
  assert.equal(stored, null);
});
