import test from 'node:test';
import assert from 'node:assert/strict';
import { createSemaphore } from '../src/kdf-semaphore.js';

test('KDF semaphore transfers slots directly and never exceeds the active limit', async () => {
  const semaphore = createSemaphore({ limit: 2, maxQueue: 3, busyCode: 'PIN_KDF_BUSY' });
  let active = 0;
  let maximumActive = 0;
  let completed = 0;
  const finishers = [];
  const started = [];

  const operation = (label) => semaphore.run(async () => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    started.push(label);
    await new Promise((resolve) => finishers.push(() => {
      active -= 1;
      completed += 1;
      resolve();
    }));
  });

  const pending = ['a', 'b', 'c', 'd', 'e'].map(operation);
  await Promise.resolve();

  assert.deepEqual(started, ['a', 'b']);
  assert.deepEqual(semaphore.snapshot(), { active: 2, queued: 3 });
  await assert.rejects(
    semaphore.run(async () => {}),
    (error) => error.code === 'PIN_KDF_BUSY',
  );

  while (completed < pending.length) {
    const finish = finishers.shift();
    assert.equal(typeof finish, 'function', 'a running operation must own each occupied slot');
    finish();
    await Promise.resolve();
    await Promise.resolve();
    assert.ok(semaphore.snapshot().active <= 2);
  }

  await Promise.all(pending);
  assert.deepEqual(started, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(maximumActive, 2);
  assert.deepEqual(semaphore.snapshot(), { active: 0, queued: 0 });
});

test('KDF semaphore rejects invalid limits and work values', async () => {
  assert.throws(() => createSemaphore({ limit: 0, maxQueue: 1 }), TypeError);
  assert.throws(() => createSemaphore({ limit: 1, maxQueue: -1 }), TypeError);
  const semaphore = createSemaphore({ limit: 1, maxQueue: 0 });
  await assert.rejects(semaphore.run(null), TypeError);
});
