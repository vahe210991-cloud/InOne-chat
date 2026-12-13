import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import { createFeedFsObjectStore } from '../src/feed-object-store.js';

const OBJECT_ID = 'a'.repeat(32);

async function withStore(run) {
  const directory = await mkdtemp(path.join(tmpdir(), 'inone-feed-store-'));
  const store = createFeedFsObjectStore(directory);
  try {
    await run(store);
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
