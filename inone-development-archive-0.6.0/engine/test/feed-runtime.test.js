import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createFeedObjectStore, createFeedObjectStores } from '../src/feed-runtime.js';

const KEYRING = JSON.stringify({ feed_k1: '11'.repeat(32) });

test('Feed runtime stores only encrypted bytes in a private directory separate from chat files', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  const feedDirectory = path.join(root, 'feed-private');
  await mkdir(chatDirectory, { recursive: true });

  const runtime = await createFeedObjectStore({
    feedDirectory,
    chatFilesDirectory: chatDirectory,
    keyringJson: KEYRING,
    activeKeyId: 'feed_k1',
  });
  t.after(() => runtime.dispose());

  const objectKey = 'a'.repeat(32);
  const plaintext = Buffer.from('private Feed media bytes');
  await runtime.objectStore.put(objectKey, plaintext);

  const stored = await readFile(path.join(feedDirectory, objectKey));
  assert.notDeepEqual(stored, plaintext);
  assert.deepEqual(await runtime.objectStore.get(objectKey), plaintext);
  assert.equal((await stat(feedDirectory)).mode & 0o777, 0o700);
  assert.equal((await stat(path.join(feedDirectory, objectKey))).mode & 0o777, 0o600);
  assert.deepEqual(await readdir(chatDirectory), []);

  runtime.dispose();
  await assert.rejects(() => runtime.objectStore.get(objectKey), /disposed/u);
});

test('Feed runtime rejects overlapping chat and Feed directories before initialization', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  const feedDirectory = path.join(chatDirectory, 'feed');
  await mkdir(chatDirectory, { recursive: true });

  await assert.rejects(
    () => createFeedObjectStore({
      feedDirectory,
      chatFilesDirectory: chatDirectory,
      keyringJson: KEYRING,
      activeKeyId: 'feed_k1',
    }),
    /non-overlapping directories/u,
  );
});

test('Feed runtime rejects relative paths and invalid key configuration', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  await mkdir(chatDirectory, { recursive: true });

  await assert.rejects(
    () => createFeedObjectStore({
      feedDirectory: 'relative/feed',
      chatFilesDirectory: chatDirectory,
      keyringJson: KEYRING,
      activeKeyId: 'feed_k1',
    }),
    /absolute path/u,
  );
  await assert.rejects(
    () => createFeedObjectStore({
      feedDirectory: path.join(root, 'feed'),
      chatFilesDirectory: chatDirectory,
      keyringJson: '{}',
      activeKeyId: 'feed_k1',
    }),
    /1..16 keys/u,
  );
  await assert.rejects(
    () => stat(path.join(root, 'feed')),
    { code: 'ENOENT' },
  );
});


const OUTPUT_KEYRING = JSON.stringify({ output_k1: '22'.repeat(32) });

test('Feed runtime creates pairwise isolated encrypted quarantine and output stores with separate keys', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-dual-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  const quarantineDirectory = path.join(root, 'feed-quarantine');
  const outputDirectory = path.join(root, 'feed-output');
  await mkdir(chatDirectory, { recursive: true });

  const runtime = await createFeedObjectStores({
    quarantineDirectory,
    outputDirectory,
    chatFilesDirectory: chatDirectory,
    quarantineKeyringJson: KEYRING,
    quarantineActiveKeyId: 'feed_k1',
    outputKeyringJson: OUTPUT_KEYRING,
    outputActiveKeyId: 'output_k1',
  });
  t.after(() => runtime.dispose());

  const quarantineId = 'a'.repeat(32);
  const outputId = 'b'.repeat(32);
  const quarantineBytes = Buffer.from('untrusted quarantined Feed bytes');
  const outputBytes = Buffer.from('validated processed Feed rendition');
  await runtime.quarantineStore.put(quarantineId, quarantineBytes);
  await runtime.outputStore.put(outputId, outputBytes);
  await assert.rejects(
    () => runtime.outputStore.put(outputId, Buffer.from('must not replace the prior artifact')),
    (error) => error.code === 'FEED_OBJECT_EXISTS',
  );

  const rawQuarantine = await readFile(path.join(quarantineDirectory, quarantineId));
  const rawOutput = await readFile(path.join(outputDirectory, outputId));
  assert.notDeepEqual(rawQuarantine, quarantineBytes);
  assert.notDeepEqual(rawOutput, outputBytes);
  assert.deepEqual(await runtime.quarantineStore.get(quarantineId), quarantineBytes);
  assert.deepEqual(await runtime.outputStore.get(outputId), outputBytes);
  await writeFile(path.join(outputDirectory, quarantineId), rawQuarantine, { mode: 0o600 });
  await assert.rejects(() => runtime.outputStore.get(quarantineId));
  await rm(path.join(outputDirectory, quarantineId), { force: true });
  assert.deepEqual(await readdir(chatDirectory), []);
  assert.equal((await stat(quarantineDirectory)).mode & 0o777, 0o700);
  assert.equal((await stat(outputDirectory)).mode & 0o777, 0o700);

  runtime.dispose();
  await assert.rejects(() => runtime.quarantineStore.get(quarantineId), /disposed/u);
  await assert.rejects(() => runtime.outputStore.get(outputId), /disposed/u);
});

test('Feed dual-store runtime rejects overlapping quarantine, output or chat directories before initialization', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-dual-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  await mkdir(chatDirectory, { recursive: true });

  await assert.rejects(() => createFeedObjectStores({
    quarantineDirectory: path.join(root, 'feed'),
    outputDirectory: path.join(root, 'feed', 'output'),
    chatFilesDirectory: chatDirectory,
    quarantineKeyringJson: KEYRING,
    quarantineActiveKeyId: 'feed_k1',
    outputKeyringJson: OUTPUT_KEYRING,
    outputActiveKeyId: 'output_k1',
  }), /pairwise non-overlapping/u);
  await assert.rejects(() => stat(path.join(root, 'feed')), { code: 'ENOENT' });
});

test('Feed dual-store runtime disposes the first key provider if second-store setup fails', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-dual-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  const quarantineDirectory = path.join(root, 'quarantine');
  await mkdir(chatDirectory, { recursive: true });

  await assert.rejects(() => createFeedObjectStores({
    quarantineDirectory,
    outputDirectory: path.join(root, 'output'),
    chatFilesDirectory: chatDirectory,
    quarantineKeyringJson: KEYRING,
    quarantineActiveKeyId: 'feed_k1',
    outputKeyringJson: '{}',
    outputActiveKeyId: 'output_k1',
  }), /1..16 keys/u);
});


test('Feed runtime rejects a symlinked parent that resolves inside Chat storage', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  const feedAlias = path.join(root, 'feed-alias');
  await mkdir(chatDirectory, { recursive: true });
  await symlink(chatDirectory, feedAlias, 'dir');

  await assert.rejects(
    () => createFeedObjectStore({
      feedDirectory: path.join(feedAlias, 'quarantine'),
      chatFilesDirectory: chatDirectory,
      keyringJson: KEYRING,
      activeKeyId: 'feed_k1',
    }),
    /non-overlapping directories/u,
  );
  await assert.rejects(() => stat(path.join(chatDirectory, 'quarantine')), { code: 'ENOENT' });
});

test('Feed dual-store runtime rejects output roots aliased into quarantine through symlink parents', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'inone-feed-dual-runtime-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const chatDirectory = path.join(root, 'chat');
  const quarantineDirectory = path.join(root, 'quarantine');
  const outputAlias = path.join(root, 'output-alias');
  await mkdir(chatDirectory, { recursive: true });
  await mkdir(quarantineDirectory, { recursive: true });
  await symlink(quarantineDirectory, outputAlias, 'dir');

  await assert.rejects(() => createFeedObjectStores({
    quarantineDirectory,
    outputDirectory: path.join(outputAlias, 'output'),
    chatFilesDirectory: chatDirectory,
    quarantineKeyringJson: KEYRING,
    quarantineActiveKeyId: 'feed_k1',
    outputKeyringJson: OUTPUT_KEYRING,
    outputActiveKeyId: 'output_k1',
  }), /pairwise non-overlapping directories/u);
  await assert.rejects(() => stat(path.join(quarantineDirectory, 'output')), { code: 'ENOENT' });
});
