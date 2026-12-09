import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedWorkerRunner } from '../src/feed-worker-runner.js';

test('Feed worker runner is single-flight and stops polling after shutdown', async () => {
  let active = 0;
  let maxActive = 0;
  let calls = 0;
  const orchestrator = {
    async runOne({ signal }) {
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

test('Feed worker runner waits for active job cancellation before stop resolves', async () => {
  let finishJob;
  let stopped = false;
  const started = new Promise((resolve) => { finishJob = resolve; });
  const orchestrator = {
    async runOne({ signal }) {
      await new Promise((resolve) => {
        signal.addEventListener('abort', () => {
          finishJob();
          resolve();
        }, { once: true });
      });
      return false;
    },
  };
  const runner = createFeedWorkerRunner({
    orchestrator,
    ownerId: 'feed-worker-instance',
    pollIntervalMs: 50,
  });
  const running = runner.start();
  const stopping = runner.stop().then(() => { stopped = true; });
  await started;
  await stopping;
  await running;
  assert.equal(stopped, true);
});
