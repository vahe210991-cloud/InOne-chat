import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';

import { createMemoryObjectStore } from '../src/object-store.js';
import { createFeedMediaProcessorAdapter } from '../src/feed-media-processor-adapter.js';

const QUARANTINE_ID = 'a'.repeat(32);
const INPUT = Buffer.from('private-feed-source-media');
const OUTPUT = Buffer.from('processed-preview-bytes');
const limits = Object.freeze({
  maxInputBytes: 1024,
  maxTotalOutputBytes: 128,
  maxArtifacts: 4,
  maxImagePixels: 1_000_000,
  maxImageFrames: 10,
  maxVideoDurationMs: 30_000,
  maxVideoPixels: 1_000_000,
  maxVideoFrameRate: 60,
  maxJobRuntimeMs: 10_000,
});

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const record = () => ({
  kind: 'image',
  byteLength: INPUT.length,
  sha256: digest(INPUT),
});

function artifact(overrides = {}) {
  return {
    variant: 'preview',
    contentType: 'image/webp',
    width: 64,
    height: 64,
    durationMs: null,
    stream: Readable.from([
      OUTPUT.subarray(0, 7),
      OUTPUT.subarray(7),
    ]),
    ...overrides,
  };
}

function processorFor({
  artifacts = [artifact()],
  detectedContentType = 'image/png',
  metadata = { width: 320, height: 240, frameCount: 1 },
  consume = true,
} = {}) {
  return {
    async process({ source }) {
      if (consume) {
        for await (const _chunk of source) {
          // The processor contract is streaming; no complete-file buffer is made.
        }
      }
      return {
        detectedContentType,
        metadata,
        artifacts: (async function* () {
          for (const item of artifacts) yield item;
        }()),
      };
    },
  };
}

function setup(options = {}) {
  const quarantineStore = createMemoryObjectStore();
  const outputStore = createMemoryObjectStore();
  const nextIds = ['b'.repeat(32), 'c'.repeat(32), 'd'.repeat(32)];
  let lookupCalls = 0;
  const adapter = createFeedMediaProcessorAdapter({
    quarantineStore,
    outputStore,
    processor: processorFor(),
    getQuarantineRecord: async (id) => {
      lookupCalls += 1;
      assert.equal(id, QUARANTINE_ID);
      return record();
    },
    limits,
    allowedVariants: ['preview', 'thumbnail'],
    requiredVariants: ['preview'],
    randomId: () => nextIds.shift(),
    ...options,
  });
  return {
    adapter,
    quarantineStore,
    outputStore,
    get lookupCalls() { return lookupCalls; },
  };
}

async function seed(store, bytes = INPUT) {
  await store.putStream(QUARANTINE_ID, Readable.from([
    bytes.subarray(0, 5),
    bytes.subarray(5),
  ]));
}

test('processor adapter exposes idempotent cleanup for outputs until READY is committed', async () => {
  const state = setup();
  await seed(state.quarantineStore);
  const result = await state.adapter.process(QUARANTINE_ID);

  assert.equal(typeof result.cleanup, 'function');
  assert.equal(typeof result.markCommitted, 'function');
  assert.deepEqual(await state.outputStore.get('b'.repeat(32)), OUTPUT);
  await result.cleanup();
  await result.cleanup();
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});

test('processor adapter permits retry after an output cleanup failure', async () => {
  const state = setup();
  await seed(state.quarantineStore);
  const result = await state.adapter.process(QUARANTINE_ID);
  const remove = state.outputStore.remove.bind(state.outputStore);
  let attempts = 0;
  state.outputStore.remove = async (key) => {
    attempts += 1;
    if (attempts === 1) throw new Error('temporary output-store failure');
    return remove(key);
  };

  await assert.rejects(() => result.cleanup(), (error) => error instanceof AggregateError
    && error.errors.some((cause) => cause.message === 'temporary output-store failure'));
  assert.deepEqual(await state.outputStore.get('b'.repeat(32)), OUTPUT);
  await result.cleanup();
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
  assert.equal(attempts, 2);
});

test('processor adapter preserves outputs after the READY transaction commits', async () => {
  const state = setup();
  await seed(state.quarantineStore);
  const result = await state.adapter.process(QUARANTINE_ID);
  result.markCommitted();
  await result.cleanup();
  assert.deepEqual(await state.outputStore.get('b'.repeat(32)), OUTPUT);
});

test('processor adapter streams quarantine input and returns a verified stored manifest', async () => {
  const state = setup();
  await seed(state.quarantineStore);
  const result = await state.adapter.process(QUARANTINE_ID);

  assert.deepEqual(result.source, {
    objectId: QUARANTINE_ID,
    byteLength: INPUT.length,
    sha256: digest(INPUT),
    detectedContentType: 'image/png',
  });
  assert.deepEqual(result.artifacts, [{
    variant: 'preview',
    contentType: 'image/webp',
    byteLength: OUTPUT.length,
    sha256: digest(OUTPUT),
    width: 64,
    height: 64,
    durationMs: null,
    objectId: 'b'.repeat(32),
  }]);
  assert.equal(result.totalOutputBytes, OUTPUT.length);
  assert.deepEqual(await state.outputStore.get('b'.repeat(32)), OUTPUT);
  assert.deepEqual(await state.quarantineStore.get(QUARANTINE_ID), INPUT);
});

test('processor adapter accepts only an opaque server quarantine identifier', async () => {
  const state = setup();
  await assert.rejects(
    () => state.adapter.process({ objectId: QUARANTINE_ID }),
    /server quarantine object ID/u,
  );
  assert.equal(state.lookupCalls, 0);
  await assert.rejects(() => state.adapter.process('../private-file'), /server quarantine object ID/u);
});

test('processor adapter rejects a source checksum mismatch before writing artifacts', async () => {
  const state = setup({
    getQuarantineRecord: async () => ({ ...record(), sha256: '0'.repeat(64) }),
  });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /checksum verification failed/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
  assert.deepEqual(await state.quarantineStore.get(QUARANTINE_ID), INPUT);
});

test('processor adapter rejects a processor that does not consume the complete source', async () => {
  const state = setup({ processor: processorFor({ consume: false }) });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /complete quarantine stream/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});

test('processor adapter validates detected source MIME and cleans partial outputs', async () => {
  const state = setup({
    processor: processorFor({ detectedContentType: 'image/svg+xml' }),
  });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /unsupported_media_type/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});

test('processor adapter rejects output MIME outside policy and removes written objects', async () => {
  const state = setup({
    processor: processorFor({ artifacts: [artifact({ contentType: 'image/svg+xml' })] }),
  });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /invalid_artifact_manifest/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});

test('processor adapter enforces aggregate output bytes and removes partial objects', async () => {
  const state = setup({
    limits: { ...limits, maxTotalOutputBytes: 8 },
  });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /output exceeds the configured byte limit/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});

test('processor adapter enforces required variants and cleans every completed artifact', async () => {
  const state = setup({
    processor: processorFor({
      artifacts: [artifact(), artifact({
        variant: 'thumbnail',
        stream: Readable.from([Buffer.from('thumb')]),
      })],
    }),
    allowedVariants: ['preview', 'thumbnail', 'missing'],
    requiredVariants: ['preview', 'missing'],
  });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /required_artifact_missing/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
  assert.equal(await state.outputStore.get('c'.repeat(32)), null);
});

test('processor adapter removes partial output when a processor stream fails', async () => {
  const broken = async function* () {
    yield Buffer.from('partial');
    throw new Error('processor stream interrupted');
  };
  const state = setup({
    processor: processorFor({ artifacts: [artifact({ stream: broken() })] }),
  });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /processor stream interrupted/u);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});

test('processor adapter reports artifact cleanup failures without hiding processing errors', async () => {
  const outputStore = {
    async putStream(_key, source) {
      for await (const _chunk of source) {
        // Simulate a completed private write.
      }
    },
    async getStream() {
      return Readable.from([OUTPUT]);
    },
    async remove() {
      throw new Error('artifact cleanup failed');
    },
  };
  const state = setup({
    outputStore,
    processor: processorFor({ artifacts: [artifact({ contentType: 'image/svg+xml' })] }),
  });
  await seed(state.quarantineStore);
  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID),
    (error) => {
      const causes = [];
      const collect = (item) => {
        causes.push(item);
        if (item instanceof AggregateError) {
          for (const nested of item.errors) collect(nested);
        }
      };
      collect(error);
      return error instanceof AggregateError
        && causes.some((item) => /invalid_artifact_manifest/u.test(item?.message ?? ''))
        && causes.some((item) => /artifact cleanup failed/u.test(item?.message ?? ''));
    },
  );
});


test('processor adapter verifies each artifact by streaming it back from encrypted output storage', async () => {
  let stored = null;
  const corruptingOutputStore = {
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
  const state = setup({ outputStore: corruptingOutputStore });
  await seed(state.quarantineStore);
  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID),
    /stored artifact checksum verification failed/u,
  );
  assert.equal(stored, null);
});


test('processor adapter aborts cooperatively when maxJobRuntimeMs expires', async () => {
  const state = setup({
    limits: { ...limits, maxJobRuntimeMs: 20 },
    processor: {
      async process({ source, signal }) {
        for await (const _chunk of source) {
          // Consume the source before waiting on the cooperative cancellation contract.
        }
        await new Promise((_resolve, reject) => {
          const onAbort = () => reject(signal.reason);
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener('abort', onAbort, { once: true });
          if (signal.aborted) {
            signal.removeEventListener('abort', onAbort);
            onAbort();
          }
        });
      },
    },
  });
  await seed(state.quarantineStore);
  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID),
    /exceeded maxJobRuntimeMs/u,
  );
});

test('processor adapter passes its cancellation signal to output storage', async () => {
  const backing = createMemoryObjectStore();
  let receivedSignal;
  const outputStore = {
    async putStream(key, source, options = {}) {
      receivedSignal = options.signal;
      return backing.putStream(key, source);
    },
    getStream: backing.getStream,
    remove: backing.remove,
  };
  const state = setup({ outputStore });
  await seed(state.quarantineStore);
  await state.adapter.process(QUARANTINE_ID);
  assert.ok(receivedSignal instanceof AbortSignal);
  assert.equal(receivedSignal.aborted, false);
});


test('processor adapter never deletes a pre-existing object after an artifact ID collision', async () => {
  const backing = createMemoryObjectStore();
  const objectId = 'b'.repeat(32);
  const original = Buffer.from('object belonging to an earlier operation');
  await backing.put(objectId, original);
  const outputStore = {
    async putStream(key, source) {
      if (await backing.get(key)) {
        const error = new Error('Feed object already exists; refusing to overwrite it');
        error.code = 'FEED_OBJECT_EXISTS';
        throw error;
      }
      return backing.putStream(key, source);
    },
    getStream: backing.getStream,
    remove: backing.remove,
  };
  const state = setup({ outputStore });
  await seed(state.quarantineStore);

  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID),
    (error) => error.code === 'FEED_OBJECT_EXISTS',
  );
  assert.deepEqual(await backing.get(objectId), original);
});


test('processor adapter always invokes supervised scratch cleanup after policy rejection', async () => {
  let cleaned = false;
  const processor = {
    async process({ source }) {
      for await (const _chunk of source) {
        // Consume the complete source before returning worker metadata.
      }
      return {
        detectedContentType: 'image/png',
        metadata: { width: 0, height: 20, frameCount: 1 },
        artifacts: (async function* () {})(),
        async cleanup() { cleaned = true; },
      };
    },
  };
  const state = setup({ processor });
  await seed(state.quarantineStore);
  await assert.rejects(() => state.adapter.process(QUARANTINE_ID), /invalid_media_dimensions/u);
  assert.equal(cleaned, true);
});


test('processor adapter removes private artifacts when fencing is lost after publication', async () => {
  let checks = 0;
  const state = setup();
  await seed(state.quarantineStore);

  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID, {
      assertLeaseCurrent: async () => {
        checks += 1;
        if (checks === 2) {
          const error = new Error('Feed processing lease is no longer current');
          error.code = 'FEED_LEASE_LOST';
          throw error;
        }
      },
    }),
    /lease is no longer current/u,
  );
  assert.equal(checks, 2);
  assert.equal(await state.outputStore.get('b'.repeat(32)), null);
});
