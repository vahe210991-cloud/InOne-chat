import { test } from 'node:test';
import assert from 'node:assert/strict';
import { link, mkdtemp, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { createFeedIsolatedMediaProcessor } from '../src/feed-isolated-media-processor.js';

const bytes = Buffer.from('isolated-decoder-output');
const sha256 = createHash('sha256').update(bytes).digest('hex');
const jobId = 'a'.repeat(32);

async function fixture(t, overrides = {}) {
  const scratchDir = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-processor-'));
  t.after(() => rm(scratchDir, { recursive: true, force: true }));
  await writeFile(path.join(scratchDir, 'preview.webp'), bytes, { flag: 'wx', mode: 0o600 });
  let cleanupCount = 0;
  const manifest = {
    version: 1,
    detectedContentType: 'image/png',
    metadata: { width: 2, height: 2, frameCount: 1 },
    artifacts: [{
      variant: 'preview',
      contentType: 'image/webp',
      fileName: 'preview.webp',
      byteLength: bytes.length,
      sha256,
      width: 2,
      height: 2,
      durationMs: null,
    }],
    ...overrides,
  };
  const processor = createFeedIsolatedMediaProcessor({
    supervisor: {
      async run(options) {
        assert.equal(options.jobId, jobId);
        assert.equal(options.kind, 'image');
        assert.equal(options.signal.aborted, false);
        assert.equal(options.openInput instanceof Function, true);
        assert.equal(await options.openInput(), source);
        return {
          manifest,
          scratchDir,
          async cleanup() { cleanupCount += 1; },
        };
      },
    },
    randomJobId: () => jobId,
  });
  const source = Readable.from([Buffer.from('source-media')]);
  return { processor, source, getCleanupCount: () => cleanupCount };
}

test('isolated media processor streams verified candidates and exposes idempotent cleanup', async (t) => {
  const state = await fixture(t);
  const result = await state.processor.process({
    source: state.source,
    kind: 'image',
    signal: new AbortController().signal,
  });
  assert.equal(result.detectedContentType, 'image/png');
  assert.deepEqual(result.metadata, { width: 2, height: 2, frameCount: 1 });
  const [artifact] = await (async () => {
    const values = [];
    for await (const value of result.artifacts) values.push(value);
    return values;
  })();
  const chunks = [];
  for await (const chunk of artifact.stream) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), bytes);
  await result.cleanup();
  await result.cleanup();
  assert.equal(state.getCleanupCount(), 1);
});

test('isolated media processor cleans scratch when the worker manifest is invalid', async (t) => {
  const state = await fixture(t, {
    artifacts: [{
      variant: 'preview',
      contentType: 'image/webp',
      fileName: '../escape',
      byteLength: bytes.length,
      sha256,
      width: 2,
      height: 2,
      durationMs: null,
    }],
  });
  await assert.rejects(
    state.processor.process({
      source: state.source,
      kind: 'image',
      signal: new AbortController().signal,
    }),
    /invalid artifact manifest/,
  );
  assert.equal(state.getCleanupCount(), 1);
});

test('isolated media processor rejects candidate bytes that differ from the worker receipt', async (t) => {
  const state = await fixture(t, {
    artifacts: [{
      variant: 'preview',
      contentType: 'image/webp',
      fileName: 'preview.webp',
      byteLength: bytes.length,
      sha256: 'f'.repeat(64),
      width: 2,
      height: 2,
      durationMs: null,
    }],
  });
  const result = await state.processor.process({
    source: state.source,
    kind: 'image',
    signal: new AbortController().signal,
  });
  const [artifact] = await (async () => {
    const values = [];
    for await (const value of result.artifacts) values.push(value);
    return values;
  })();
  await assert.rejects(async () => {
    for await (const _chunk of artifact.stream) { /* consume and verify */ }
  }, /checksum does not match/);
  await result.cleanup();
});


test('isolated media processor rejects a symlink candidate without reading its target', async (t) => {
  const state = await fixture(t);
  const outside = path.join(path.dirname(state.source.path ?? os.tmpdir()), 'inone-feed-outside-' + jobId);
  await writeFile(outside, bytes, { flag: 'wx', mode: 0o600 });
  t.after(() => rm(outside, { force: true }));
  const scratchDir = path.dirname(outside);
  // Replace the fixture candidate with a symlink to a separately-created file.
  const candidate = path.join(scratchDir, 'preview.webp');
  await unlink(candidate).catch(() => {});
  await symlink(outside, candidate);
  const result = await state.processor.process({
    source: state.source,
    kind: 'image',
    signal: new AbortController().signal,
  });
  const [artifact] = await (async () => {
    const values = [];
    for await (const value of result.artifacts) values.push(value);
    return values;
  })();
  await assert.rejects(async () => {
    for await (const _chunk of artifact.stream) { /* consume and verify */ }
  });
  await result.cleanup();
});

test('isolated media processor rejects hard-linked candidate files', async (t) => {
  const state = await fixture(t);
  const scratchDir = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-hardlink-'));
  t.after(() => rm(scratchDir, { recursive: true, force: true }));
  const candidate = path.join(scratchDir, 'preview.webp');
  await writeFile(candidate, bytes, { flag: 'wx', mode: 0o600 });
  const alias = path.join(scratchDir, 'alias.webp');
  await link(candidate, alias);
  // A fresh supervisor result points at a file with nlink=2.
  const hardlinkProcessor = createFeedIsolatedMediaProcessor({
    supervisor: {
      async run() {
        return {
          manifest: {
            version: 1,
            detectedContentType: 'image/png',
            metadata: { width: 2, height: 2, frameCount: 1 },
            artifacts: [{
              variant: 'preview',
              contentType: 'image/webp',
              fileName: 'preview.webp',
              byteLength: bytes.length,
              sha256,
              width: 2,
              height: 2,
              durationMs: null,
            }],
          },
          scratchDir,
          async cleanup() {},
        };
      },
    },
    randomJobId: () => jobId,
  });
  const result = await hardlinkProcessor.process({
    source: Readable.from([Buffer.from('source-media')]),
    kind: 'image',
    signal: new AbortController().signal,
  });
  const [artifact] = await (async () => {
    const values = [];
    for await (const value of result.artifacts) values.push(value);
    return values;
  })();
  await assert.rejects(async () => {
    for await (const _chunk of artifact.stream) { /* consume and verify */ }
  }, /does not match its manifest/u);
  await result.cleanup();
});
