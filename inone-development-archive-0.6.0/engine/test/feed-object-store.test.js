import { test } from 'node:test';
import assert from 'node:assert/strict';
import { link, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { createFeedFsObjectStore } from '../src/feed-object-store.js';

const OBJECT_ID = 'a'.repeat(32);

async function withStore(run) {
  const directory = await mkdtemp(path.join(tmpdir(), 'inone-feed-store-'));
  const store = createFeedFsObjectStore(directory);
  try {
    await run(store, directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('Feed filesystem store refuses to overwrite an existing object', async () => {
  await withStore(async (store) => {
    const original = Buffer.from('first private artifact');
    await store.putStream(OBJECT_ID, Readable.from([original]));

    await assert.rejects(
      () => store.putStream(OBJECT_ID, Readable.from([Buffer.from('replacement') ])),
      (error) => error.code === 'FEED_OBJECT_EXISTS',
    );
    assert.deepEqual(await store.get(OBJECT_ID), original);
  });
});

test('Feed filesystem store publishes concurrent same-ID writes with exactly one winner', async () => {
  await withStore(async (store) => {
    const candidates = [Buffer.from('candidate-one'), Buffer.from('candidate-two')];
    const results = await Promise.allSettled(candidates.map((bytes) => (
      store.putStream(OBJECT_ID, Readable.from([bytes]))
    )));

    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected'
      && result.reason.code === 'FEED_OBJECT_EXISTS').length, 1);
    const persisted = await store.get(OBJECT_ID);
    assert.ok(candidates.some((candidate) => candidate.equals(persisted)));
  });
});

test('Feed filesystem store rejects malformed IDs before touching storage', async () => {
  await withStore(async (store) => {
    await assert.rejects(
      () => store.putStream('../outside', Readable.from([Buffer.from('x')])),
      TypeError,
    );
    assert.equal(await store.get(OBJECT_ID), null);
  });
});


test('Feed filesystem store never publishes an incomplete stream', async () => {
  await withStore(async (store) => {
    const broken = async function* () {
      yield Buffer.from('partial encrypted payload');
      throw new Error('source interrupted');
    };
    await assert.rejects(
      () => store.putStream(OBJECT_ID, Readable.from(broken())),
      /source interrupted/u,
    );
    assert.equal(await store.get(OBJECT_ID), null);
  });
});


test('Feed filesystem store refuses symlink object paths and never follows them', async () => {
  await withStore(async (store, directory) => {
    const outside = path.join(directory, 'outside-object');
    const target = path.join(directory, OBJECT_ID);
    const original = Buffer.from('outside private file');
    await writeFile(outside, original, { mode: 0o600 });
    await symlink(outside, target);

    await assert.rejects(() => store.get(OBJECT_ID), (error) => error.code === 'FEED_OBJECT_UNSAFE');
    await assert.rejects(() => store.getStream(OBJECT_ID), (error) => error.code === 'FEED_OBJECT_UNSAFE');
    await assert.rejects(() => store.remove(OBJECT_ID), (error) => error.code === 'FEED_OBJECT_UNSAFE');
    await assert.rejects(
      () => store.putStream(OBJECT_ID, Readable.from([Buffer.from('replacement')])),
      (error) => error.code === 'FEED_OBJECT_EXISTS',
    );
    assert.deepEqual(await readFile(outside), original);
  });
});

test('Feed filesystem store refuses hardlinked objects until the external link is removed', async () => {
  await withStore(async (store, directory) => {
    const bytes = Buffer.from('encrypted private object');
    const objectPath = path.join(directory, OBJECT_ID);
    const externalLink = path.join(directory, 'external-hardlink');
    await store.put(OBJECT_ID, bytes);
    await link(objectPath, externalLink);

    await assert.rejects(() => store.get(OBJECT_ID), (error) => error.code === 'FEED_OBJECT_UNSAFE');
    await assert.rejects(() => store.getStream(OBJECT_ID), (error) => error.code === 'FEED_OBJECT_UNSAFE');
    await assert.rejects(() => store.remove(OBJECT_ID), (error) => error.code === 'FEED_OBJECT_UNSAFE');
    assert.deepEqual(await readFile(externalLink), bytes);

    await rm(externalLink);
    assert.deepEqual(await store.get(OBJECT_ID), bytes);
    await store.remove(OBJECT_ID);
    assert.equal(await store.get(OBJECT_ID), null);
  });
});


test('Feed filesystem store rejects path traversal object keys', async () => {
  await withStore(async (store) => {
    const invalidKeys = ['../outside', '..', '/etc/passwd', 'a'.repeat(31) + '/x'];
    for (const key of invalidKeys) {
      await assert.rejects(() => store.get(key), /32-character lowercase hex ID/u);
      await assert.rejects(() => store.getStream(key), /32-character lowercase hex ID/u);
      await assert.rejects(() => store.put(key, Buffer.from('must not write')), /32-character lowercase hex ID/u);
      await assert.rejects(() => store.remove(key), /32-character lowercase hex ID/u);
    }
  });
});
