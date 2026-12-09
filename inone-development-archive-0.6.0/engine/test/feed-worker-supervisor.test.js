import test from 'node:test';
import assert from 'node:assert/strict';

import { createFeedWorkerSupervisor } from '../src/feed-worker-supervisor.js';

const valid = {
  image: 'registry.example.invalid/inone/feed-worker@sha256:' + 'a'.repeat(64),
  scratchRoot: '/var/lib/inone/feed-worker',
  dockerPath: '/usr/bin/docker',
  uid: 21001, gid: 21001,
  memoryBytes: 512 * 1024 * 1024, pidsLimit: 64, nofile: 128,
  scratchBytes: 256 * 1024 * 1024, cpus: 1.5,
  timeoutMs: 30_000, killGraceMs: 1_000,
};

test('Feed worker supervisor requires an immutable image digest', () => {
  assert.throws(() => createFeedWorkerSupervisor({ ...valid, image: 'registry.example.invalid/inone/feed-worker:latest' }), /pinned by sha256 digest/u);
});

test('Feed worker supervisor refuses root worker identity', () => {
  assert.throws(() => createFeedWorkerSupervisor({ ...valid, uid: 0 }), /uid must be a positive safe integer/u);
});

test('Feed worker supervisor rejects an unbounded CPU policy', () => {
  assert.throws(() => createFeedWorkerSupervisor({ ...valid, cpus: 100 }), /cpus must be a finite value/u);
});

test('Feed worker supervisor rejects invalid timeout and scratch configuration', () => {
  assert.throws(() => createFeedWorkerSupervisor({ ...valid, timeoutMs: 0 }), /timeoutMs is outside/u);
  assert.throws(() => createFeedWorkerSupervisor({ ...valid, scratchRoot: './scratch' }), /scratchRoot must be an absolute path/u);
});
