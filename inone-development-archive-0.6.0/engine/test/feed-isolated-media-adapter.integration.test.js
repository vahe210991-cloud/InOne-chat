import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { createMemoryObjectStore } from '../src/object-store.js';
import { createFeedSupervisedMediaProcessor } from '../src/feed-supervised-media-processor.js';
import { createFeedMediaProcessorAdapter } from '../src/feed-media-processor-adapter.js';

const QUARANTINE_ID = 'a'.repeat(32);
const JOB_ID = 'b'.repeat(32);
const OUTPUT_ID = 'c'.repeat(32);
const INPUT = Buffer.from('isolated-feed-source');
const OUTPUT = Buffer.from('isolated-feed-preview');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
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

async function setup(t, { corruptOutputReceipt = false, failAfterOutputPublish = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-adapter-integration-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scratchDir = path.join(root, 'scratch');
  await mkdir(scratchDir, { mode: 0o700 });
  await writeFile(path.join(scratchDir, 'preview.webp'), OUTPUT, { flag: 'wx', mode: 0o600 });

  const quarantineStore = createMemoryObjectStore();
  const outputBacking = createMemoryObjectStore();
  const outputStore = failAfterOutputPublish ? {
    async putStream(key, stream) {
      await outputBacking.putStream(key, stream);
      const error = new Error('simulated encrypted output publication acknowledgement loss');
      error.code = 'FEED_OBJECT_PUBLISHED';
      throw error;
    },
    getStream: outputBacking.getStream,
    remove: outputBacking.remove,
  } : outputBacking;
  await quarantineStore.putStream(QUARANTINE_ID, Readable.from([INPUT]));
  let cleanupCount = 0;
  const isolatedProcessor = createFeedSupervisedMediaProcessor({
    randomJobId: () => JOB_ID,
    supervisor: {
      async run({ jobId, kind, openInput, signal }) {
        assert.equal(jobId, JOB_ID);
        assert.equal(kind, 'image');
        assert.equal(signal.aborted, false);
        const source = await openInput();
        for await (const _chunk of source) {
          // The worker consumes the complete plaintext source as a stream.
        }
        return {
          scratchDir,
          manifest: {
            version: 1,
            detectedContentType: 'image/png',
            metadata: { width: 320, height: 240, frameCount: 1 },
            artifacts: [{
              variant: 'preview',
              contentType: 'image/webp',
              fileName: 'preview.webp',
              byteLength: OUTPUT.length,
              sha256: corruptOutputReceipt ? 'f'.repeat(64) : sha256(OUTPUT),
              width: 64,
              height: 64,
              durationMs: null,
            }],
          },
          async cleanup() {
            cleanupCount += 1;
            await rm(scratchDir, { recursive: true, force: true });
          },
        };
      },
    },
  });
  const adapter = createFeedMediaProcessorAdapter({
    quarantineStore,
    outputStore,
    processor: isolatedProcessor,
    getQuarantineRecord: async () => ({
      kind: 'image',
      byteLength: INPUT.length,
      sha256: sha256(INPUT),
    }),
    limits,
    allowedVariants: ['preview'],
    requiredVariants: ['preview'],
    randomId: () => OUTPUT_ID,
  });
  return {
    adapter,
    outputStore,
    getCleanupCount: () => cleanupCount,
  };
}

test('media adapter publishes verified isolated decoder output and cleans scratch', async (t) => {
  const state = await setup(t);
  const result = await state.adapter.process(QUARANTINE_ID);

  assert.equal(result.artifacts.length, 1);
  assert.equal(result.artifacts[0].objectId, OUTPUT_ID);
  assert.equal(result.artifacts[0].sha256, sha256(OUTPUT));
  assert.deepEqual(await state.outputStore.get(OUTPUT_ID), OUTPUT);
  assert.equal(state.getCleanupCount(), 1);
});

test('media adapter removes partial publication and cleans scratch on isolated output integrity failure', async (t) => {
  const state = await setup(t, { corruptOutputReceipt: true });

  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID),
    /checksum does not match/u,
  );
  assert.equal(await state.outputStore.get(OUTPUT_ID), null);
  assert.equal(state.getCleanupCount(), 1);
});


test('media adapter removes an ambiguously published artifact and cleans scratch', async (t) => {
  const state = await setup(t, { failAfterOutputPublish: true });

  await assert.rejects(
    () => state.adapter.process(QUARANTINE_ID),
    /publication acknowledgement loss/u,
  );
  assert.equal(await state.outputStore.getStream(OUTPUT_ID), null);
  assert.equal(state.getCleanupCount(), 1);
});
