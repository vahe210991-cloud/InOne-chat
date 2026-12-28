import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { link, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { createFeedSupervisedMediaProcessor } from '../src/feed-supervised-media-processor.js';

const bytes = Buffer.from('worker-produced-preview');
const sha256 = createHash('sha256').update(bytes).digest('hex');
const jobId = 'a'.repeat(32);
const limits = { maxArtifacts: 4, maxTotalOutputBytes: 1024 };

async function fixture({ fileName = 'preview.webp', fileBytes = bytes, manifestSha256,
  kind = 'image', detectedContentType = 'image/png', artifactContentType = 'image/webp' } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-supervised-test-'));
  if (path.basename(fileName) === fileName) await writeFile(path.join(root, fileName), fileBytes);
  let cleaned = false;
  const supervisor = {
    async run(args) {
      assert.equal(args.jobId, jobId);
      assert.equal(args.kind, kind);
      assert.equal(typeof args.openInput, 'function');
      return {
        scratchDir: root,
        manifest: {
          version: 1,
          detectedContentType,
          metadata: { width: 20, height: 20, frameCount: 1 },
          artifacts: [{
            variant: 'preview', contentType: artifactContentType, fileName,
            byteLength: fileBytes.length,
            sha256: manifestSha256 ?? createHash('sha256').update(fileBytes).digest('hex'),
            width: 20, height: 20, durationMs: null,
          }],
        },
        async cleanup() { cleaned = true; await rm(root, { recursive: true, force: true }); },
      };
    },
  };
  return {
    root,
    get cleaned() { return cleaned; },
    processor: createFeedSupervisedMediaProcessor({ supervisor, randomJobId: () => jobId }),
  };
}

test('supervised processor validates worker candidate bytes and streams them to Feed adapter', async () => {
  const state = await fixture();
  const result = await state.processor.process({ source: Readable.from(['input']), kind: 'image', limits });
  assert.equal(result.detectedContentType, 'image/png');
  assert.equal(result.metadata.width, 20);
  const [artifact] = await (async () => {
    const entries = [];
    for await (const entry of result.artifacts) entries.push(entry);
    return entries;
  })();
  const chunks = [];
  for await (const chunk of artifact.stream) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), bytes);
  assert.equal(state.cleaned, false);
  await result.cleanup();
  assert.equal(state.cleaned, true);
});

test('supervised processor rejects worker manifest path traversal', async () => {
  const state = await fixture({ fileName: '../escape' });
  await assert.rejects(
    () => state.processor.process({ source: Readable.from(['input']), kind: 'image', limits }),
    /artifact manifest entry is invalid/u,
  );
  assert.equal(state.cleaned, true);
});

test('supervised processor rejects candidate checksum mismatch', async () => {
  const state = await fixture({ manifestSha256: '0'.repeat(64) });
  await assert.rejects(
    () => state.processor.process({ source: Readable.from(['input']), kind: 'image', limits }),
    /checksum does not match/u,
  );
  assert.equal(state.cleaned, true);
});

test('supervised processor rejects symlink candidates without following them', async () => {
  const state = await fixture();
  await rm(path.join(state.root, 'preview.webp'));
  await writeFile(path.join(state.root, 'outside'), bytes);
  await symlink(path.join(state.root, 'outside'), path.join(state.root, 'preview.webp'));
  await assert.rejects(
    () => state.processor.process({ source: Readable.from(['input']), kind: 'image', limits }),
  );
  assert.equal(state.cleaned, true);
});


test('supervised processor rejects hard-linked candidate files', async () => {
  const state = await fixture();
  await rm(path.join(state.root, 'preview.webp'));
  await writeFile(path.join(state.root, 'outside'), bytes, { flag: 'wx' });
  await link(path.join(state.root, 'outside'), path.join(state.root, 'preview.webp'));
  await assert.rejects(
    () => state.processor.process({ source: Readable.from(['input']), kind: 'image', limits }),
    /not a regular file of the declared size/u,
  );
  assert.equal(state.cleaned, true);
});


test('supervised processor accepts HEIC and HEIF input declarations with normalized WebP output', async () => {
  for (const detectedContentType of ['image/heic', 'image/heif']) {
    const state = await fixture({ detectedContentType });
    const result = await state.processor.process({ source: Readable.from(['input']), kind: 'image', limits });
    assert.equal(result.detectedContentType, detectedContentType);
    await result.cleanup();
  }
});

test('supervised processor rejects unapproved image formats and non-normalized outputs', async () => {
  for (const detectedContentType of ['image/avif', 'image/gif']) {
    const state = await fixture({ detectedContentType });
    await assert.rejects(
      () => state.processor.process({ source: Readable.from(['input']), kind: 'image', limits }),
      /unsupported input content type/u,
    );
    assert.equal(state.cleaned, true);
  }
  const output = await fixture({ artifactContentType: 'image/png' });
  await assert.rejects(
    () => output.processor.process({ source: Readable.from(['input']), kind: 'image', limits }),
    /artifact manifest entry is invalid/u,
  );
  assert.equal(output.cleaned, true);
});
