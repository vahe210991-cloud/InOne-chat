import test from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardHttpHandler } from '../src/contact-card-http.js';

function response() {
  return {
    statusCode: 0,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    end(value) { this.body = value ?? null; },
  };
}

test('share resolution is public but always passes through host rate limiting', async () => {
  let authenticated = 0;
  const calls = [];
  const service = {
    async resolveShare(token) {
      calls.push(token);
      return { status: 200, body: { subjectType: 'personal', name: 'Visible name' } };
    },
  };
  const handler = createContactCardHttpHandler({
    service,
    authenticate: async () => { authenticated += 1; return null; },
    checkRate: async (userId, req, options) => {
      assert.equal(userId, null);
      assert.equal(options.publicRoute, true);
      return true;
    },
  });
  const res = response();
  const handled = await handler(
    { method: 'POST', url: '/contact-cards/resolve', headers: {} },
    res,
    { body: { token: 'opaque-token' } },
  );
  assert.equal(handled, undefined);
  assert.equal(res.statusCode, 200);
  assert.equal(authenticated, 0);
  assert.deepEqual(calls, ['opaque-token']);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('public share resolution is rejected when host rate limiter blocks it', async () => {
  const handler = createContactCardHttpHandler({
    service: { resolveShare: async () => { throw new Error('must not run'); } },
    authenticate: async () => null,
    checkRate: async (_userId, _req, options) => options.publicRoute ? false : true,
  });
  const res = response();
  await handler({ method: 'POST', url: '/contact-cards/resolve', headers: {} }, res, { body: { token: 'x' } });
  assert.equal(res.statusCode, 429);
  assert.deepEqual(JSON.parse(res.body), { error: 'too_many_requests' });
});

test('account operations still require an authenticated session', async () => {
  const handler = createContactCardHttpHandler({
    service: {},
    authenticate: async () => null,
    checkRate: async () => true,
  });
  const res = response();
  await handler({ method: 'GET', url: '/contact-cards/me', headers: {} }, res);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(JSON.parse(res.body), { error: 'unauthorized' });
});

test('handler refuses to start without an explicit rate limiter', () => {
  assert.throws(
    () => createContactCardHttpHandler({ service: {}, authenticate: async () => null }),
    /checkRate are required/,
  );
});
