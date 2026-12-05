import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../src/store-memory.js';
import { lockDurationMs } from '../src/pin-security.js';

const PEPPER = 'pin-store-test-pepper-0123456789-abcdef';

test('memory PIN lock remains unchanged when KDF work aborts after lock expiry', async () => {
  const store = createMemoryStore({ pinPepper: PEPPER });
  await store.createOpenAccount({
    userId: '@pin-lock-memory',
    passwordHash: 'password-hash',
    pinHash: 'fixture-pin-hash',
    nowMs: 0,
  });

  const initialNow = 1_000;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const result = await store.verifyPin('@pin-lock-memory', '00000000', {
      now: initialNow,
      free: 2,
      lockDuration: lockDurationMs,
      check: async () => false,
    });
    if (attempt < 3) assert.equal(result.reason, 'wrong');
    else assert.equal(result.reason, 'locked');
  }

  const expiredAt = initialNow + 30 * 60_000;
  const before = await store.pinStatus('@pin-lock-memory');
  assert.equal(before.lockedUntil, expiredAt);

  await assert.rejects(store.verifyPin('@pin-lock-memory', '80421697', {
    now: expiredAt + 1,
    free: 2,
    lockDuration: lockDurationMs,
    check: async () => {
      const error = new Error('simulated bounded KDF queue rejection');
      error.code = 'PIN_KDF_BUSY';
      throw error;
    },
  }), (error) => error.code === 'PIN_KDF_BUSY');

  const afterAbort = await store.pinStatus('@pin-lock-memory');
  assert.equal(afterAbort.lockedUntil, expiredAt, 'failed KDF must not consume the one post-lock attempt');

  const success = await store.verifyPin('@pin-lock-memory', '80421697', {
    now: expiredAt + 1,
    free: 2,
    lockDuration: lockDurationMs,
    check: async () => true,
  });
  assert.equal(success.ok, true);
  const afterSuccess = await store.pinStatus('@pin-lock-memory');
  assert.equal(afterSuccess.lockedUntil, null);
});
