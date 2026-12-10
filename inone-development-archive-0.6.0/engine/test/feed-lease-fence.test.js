import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createFeedLeaseCoordinator,
  createFeedMediaFinalizer,
  FeedLeaseLostError,
} from '../src/feed-lease-fence.js';

const JOB_ID = 'a'.repeat(32);
const MEDIA_ID = 'b'.repeat(32);
const OWNER_A = 'worker-a:instance-01';
const OWNER_B = 'worker-b:instance-02';

function durableStore() {
  let now = 10_000;
  const jobs = new Map();
  const generations = new Map();
  const media = new Map([[MEDIA_ID, { state: 'PROCESSING', jobId: JOB_ID }]]);

  const current = ({ jobId, ownerId, fencingToken }) => {
    const row = jobs.get(jobId);
    return Boolean(row && row.ownerId === ownerId
      && row.fencingToken === fencingToken && row.expiresAt > now);
  };

  return {
    setNow(value) { now = value; },
    inspect(jobId) { return jobs.get(jobId); },
    async acquireLease({ jobId, ownerId, leaseDurationMs }) {
      const existing = jobs.get(jobId);
      if (existing && existing.expiresAt > now) return null;
      const fencingToken = (generations.get(jobId) ?? 0) + 1;
      generations.set(jobId, fencingToken);
      jobs.set(jobId, { ownerId, fencingToken, expiresAt: now + leaseDurationMs });
      return { fencingToken };
    },
    async renewLease({ jobId, ownerId, fencingToken, leaseDurationMs }) {
      if (!current({ jobId, ownerId, fencingToken })) return false;
      jobs.set(jobId, { ownerId, fencingToken, expiresAt: now + leaseDurationMs });
      return true;
    },
    async isLeaseCurrent(lease) { return current(lease); },
    async releaseLease(lease) {
      if (!current(lease)) return false;
      jobs.delete(lease.jobId);
      return true;
    },
    async finalizeReadyIfCurrent({ jobId, ownerId, fencingToken, mediaId, artifactManifest }) {
      if (!current({ jobId, ownerId, fencingToken })) return false;
      const row = media.get(mediaId);
      if (!row || row.state !== 'PROCESSING' || row.jobId !== jobId) return false;
      media.set(mediaId, { ...row, state: 'READY', artifactManifest });
      return true;
    },
    media,
  };
}

function setup() {
  const store = durableStore();
  return {
    store,
    leases: createFeedLeaseCoordinator({ store }),
    finalizer: createFeedMediaFinalizer({ store }),
  };
}

test('durable lease claim prevents duplicate concurrent execution', async () => {
  const { leases } = setup();
  const first = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 5_000,
  });
  const duplicate = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_B, leaseDurationMs: 5_000,
  });

  assert.equal(first.fencingToken, 1);
  assert.equal(duplicate, null);
});

test('expired lease can be reclaimed only with a larger fencing token', async () => {
  const { store, leases } = setup();
  const stale = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 5_000,
  });
  store.setNow(15_001);
  const current = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_B, leaseDurationMs: 5_000,
  });

  assert.equal(current.fencingToken, stale.fencingToken + 1);
  await assert.rejects(() => leases.assertCurrent(stale), FeedLeaseLostError);
  await leases.assertCurrent(current);
});

test('renewal cannot resurrect an expired or replaced lease', async () => {
  const { store, leases } = setup();
  const lease = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 1_000,
  });
  store.setNow(11_001);

  await assert.rejects(
    () => leases.renew(lease, { leaseDurationMs: 5_000 }),
    FeedLeaseLostError,
  );
});

test('current lease can renew and release only its own fencing generation', async () => {
  const { leases } = setup();
  const lease = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 1_000,
  });

  assert.equal(await leases.renew(lease, { leaseDurationMs: 2_000 }), true);
  await leases.assertCurrent(lease);
  assert.equal(await leases.release(lease), true);
  assert.equal(await leases.release(lease), false);
});

test('stale worker cannot commit READY after another worker takes the lease', async () => {
  const { store, leases, finalizer } = setup();
  const stale = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 1_000,
  });
  store.setNow(11_001);
  const current = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_B, leaseDurationMs: 5_000,
  });

  const artifactManifest = [{ variant: 'preview', objectId: 'c'.repeat(32) }];
  await assert.rejects(
    () => finalizer.finalizeReady({ lease: stale, mediaId: MEDIA_ID, artifactManifest }),
    FeedLeaseLostError,
  );
  assert.equal(store.media.get(MEDIA_ID).state, 'PROCESSING');

  const result = await finalizer.finalizeReady({
    lease: current, mediaId: MEDIA_ID, artifactManifest,
  });
  assert.deepEqual(result, { mediaId: MEDIA_ID, state: 'READY' });
  assert.equal(store.media.get(MEDIA_ID).state, 'READY');
});

test('lease and finalizer reject malformed or unbounded identifiers and manifests', async () => {
  const { leases, finalizer } = setup();
  await assert.rejects(
    () => leases.claim({ jobId: '../job', ownerId: OWNER_A, leaseDurationMs: 5_000 }),
    /opaque job ID/u,
  );
  const lease = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 5_000,
  });
  await assert.rejects(
    () => finalizer.finalizeReady({ lease, mediaId: MEDIA_ID, artifactManifest: [] }),
    /non-empty bounded artifact manifest/u,
  );
});


test('lease heartbeat aborts the processing signal immediately after renewal is rejected', async () => {
  const { store, leases } = setup();
  const lease = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 1_000,
  });
  store.renewLease = async () => false;
  const keepAlive = setInterval(() => {}, 1_000);
  try {
    const watch = await leases.watch(lease, {
      leaseDurationMs: 1_000,
      renewEveryMs: 50,
    });

    await new Promise((resolve) => {
      watch.signal.addEventListener('abort', resolve, { once: true });
    });
    assert.equal(watch.signal.aborted, true);
    assert.ok(watch.signal.reason instanceof FeedLeaseLostError);
    await watch.stop();
  } finally {
    clearInterval(keepAlive);
  }
});


test('stopping a Feed heartbeat waits for an in-flight renewal before returning', async () => {
  const { store, leases } = setup();
  const lease = await leases.claim({
    jobId: JOB_ID, ownerId: OWNER_A, leaseDurationMs: 1_000,
  });
  let beginRenewal;
  let finishRenewal;
  const started = new Promise((resolve) => { beginRenewal = resolve; });
  const blocked = new Promise((resolve) => { finishRenewal = resolve; });
  store.renewLease = async () => {
    beginRenewal();
    await blocked;
    return true;
  };
  const keepAlive = setInterval(() => {}, 1_000);
  try {
    const watch = await leases.watch(lease, {
      leaseDurationMs: 1_000,
      renewEveryMs: 50,
    });
    await started;
    let stopped = false;
    const stopping = watch.stop().then(() => { stopped = true; });
    await Promise.resolve();
    assert.equal(stopped, false);
    finishRenewal();
    await stopping;
    assert.equal(stopped, true);
  } finally {
    clearInterval(keepAlive);
  }
});
