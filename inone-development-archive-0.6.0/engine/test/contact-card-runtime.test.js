import test from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardRuntime } from '../src/contact-card/runtime.js';

const PEPPER = 'contact-card-runtime-test-pepper-0123456789';

function fixture() {
  const rateKeys = [];
  const storage = {
    async hasAccount() { return true; },
    async orgRoleOf() { return null; },
    async orgStatus() { return null; },
    async rateHit(key, nowMs, windowMs, limit) {
      rateKeys.push(key);
      assert.equal(windowMs, 60_000);
      assert.equal(limit, 30);
      return { allowed: true, retryAt: nowMs + windowMs };
    },
    async profileGet() { return null; },
    async listUserOrgs() { return []; },
  };
  const pool = { async query() { throw new Error('unexpected SQL for invalid public token'); } };
  return { storage, pool, rateKeys };
}

test('runtime requires canonical persistence and rate-limit dependencies', () => {
  assert.throws(() => createContactCardRuntime({
    pool: null, storage: {}, publicUrl: 'https://cards.inone.example', pinPepper: PEPPER,
  }), /canonical PostgreSQL pool and store/);
  const f = fixture();
  assert.throws(() => createContactCardRuntime({
    ...f, enabled: true, publicUrl: 'https://cards.inone.example', pinPepper: 'short',
  }), /IP pseudonymization/);
  assert.throws(() => createContactCardRuntime({
    ...f, enabled: false, publicUrl: 'https://cards.inone.example', pinPepper: PEPPER,
  }), /explicitly enabled/);
});

test('runtime hashes trusted client identity and rate-limits before invalid-token lookup', async () => {
  const f = fixture();
  const runtime = createContactCardRuntime({
    ...f,
    enabled: true,
    publicUrl: 'https://cards.inone.example',
    pinPepper: PEPPER,
    now: () => 1_000,
  });
  const response = await runtime.handler({
    method: 'POST',
    url: 'https://cards.inone.example/contact-cards/resolve',
    headers: {},
    body: { token: 'not-a-valid-share-token' },
    session: null,
    requestMeta: { clientIp: '203.0.113.10' },
  });
  assert.equal(response.status, 404);
  assert.equal(response.body.error, 'CONTACT_CARD_UNAVAILABLE');
  assert.equal(f.rateKeys.length, 1);
  assert.match(f.rateKeys[0], /^contact-card-resolve\|[a-f0-9]{64}$/);
  assert.ok(!f.rateKeys[0].includes('203.0.113.10'), 'raw IP is not stored in the rate-limit key');
});

test('runtime refuses to derive a trusted key from missing or invalid client identity', async () => {
  const f = fixture();
  const runtime = createContactCardRuntime({
    ...f,
    enabled: true,
    publicUrl: 'https://cards.inone.example',
    pinPepper: PEPPER,
    now: () => 1_000,
  });
  const response = await runtime.handler({
    method: 'POST',
    url: 'https://cards.inone.example/contact-cards/resolve',
    headers: {},
    body: { token: 'not-a-valid-share-token' },
    session: null,
    requestMeta: { clientIp: 'not-an-ip' },
  });
  assert.equal(response.status, 503);
  assert.equal(response.body.error, 'RESOLVE_RATE_LIMIT_UNAVAILABLE');
  assert.equal(f.rateKeys.length, 0);
});
