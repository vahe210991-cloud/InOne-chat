import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedWorkerRunner } from '../src/feed-worker-runner.js';

test('Feed worker runner is single-flight and stops polling after shutdown', async () => {
  let active = 0;
  let maxActive = 0;
  let calls = 0;
  const orchestrator = {
    async runOne() {
      active += 1;
      maxActive = Math.max(maxActive, active);
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
      return false;
    },
  };
  const runner = createFeedWorkerRunner({
    orchestrator,
    ownerId: 'feed-worker-instance',
    pollIntervalMs: 50,
  });
  const running = runner.start();
  await new Promise((resolve) => setTimeout(resolve, 125));
  await runner.stop();
  await running;
  const callsAtStop = calls;
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.ok(callsAtStop >= 2);
  assert.equal(calls, callsAtStop);
  assert.equal(maxActive, 1);
  assert.equal(runner.isRunning, false);
  assert.throws(() => runner.start(), /already stopped/u);
});

test('Feed worker runner stop waits for the active job to drain', async () => {
  let finishJob;
  let signalAtStart;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const orchestrator = {
    async runOne({ signal }) {
      signalAtStart = signal;
      markStarted();
      await new Promise((resolve) => { finishJob = resolve; });
    },
  };
  const runner = createFeedWorkerRunner({
    orchestrator,
    ownerId: 'feed-worker-instance',
    pollIntervalMs: 50,
  });
  const running = runner.start();
  await started;
  let stopped = false;
  const stopping = runner.stop().then(() => { stopped = true; });
  await Promise.resolve();
  assert.equal(signalAtStart.aborted, true);
  assert.equal(stopped, false);
  finishJob();
  await stopping;
  await running;
  assert.equal(stopped, true);
});
