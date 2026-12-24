import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { createMemoryStore } from '../src/store-memory.js';
import { createProviderConfigService } from '../src/provider-config.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';

const PEPPER = randomBytes(24).toString('hex');
const KEYRING = JSON.stringify({ v1: randomBytes(32).toString('base64') });
const USER = '@provider-admin-api:inone.test';
const OTHER = '@provider-admin-user:inone.test';

async function start() {
  const store = createMemoryStore({ pinPepper: PEPPER });
  const providerConfigService = createProviderConfigService({
    store,
    keyringJson: KEYRING,
    activeKeyId: 'v1',
    fetchImpl: async () => ({
      ok: true,
      headers: { get: () => '100' },
      text: async () => JSON.stringify({
        issuer: 'https://accounts.google.com',
        jwks_uri: 'https://accounts.google.com/.well-known/jwks.json',
      }),
    }),
  });
  const srv = createServer({ pinPepper: PEPPER, store, providerConfigService, registrationMode: 'open', requirePhone: false });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const admin = await ChatClient.create(base, USER, 'provider-admin-device', DEFAULT_PASSWORD);
  const member = await ChatClient.create(base, OTHER, 'provider-member-device', DEFAULT_PASSWORD);
  await store.setPlatformRole(USER, 'owner');
  return {
    base, store, admin, member,
    stop: () => new Promise((resolve) => srv.server.close(resolve)),
  };
}

async function call(base, method, path, token, body) {
  const response = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('platform provider config API requires platform role and step-up, never returns secrets', async () => {
  const s = await start();
  try {
    assert.equal((await call(s.base, 'GET', '/platform/providers', '', undefined)).status, 401);
    assert.equal((await call(s.base, 'GET', '/platform/providers', s.member.token)).status, 403);
    const overview = await call(s.base, 'GET', '/platform/providers', s.admin.token);
    assert.equal(overview.status, 200);
    assert.equal(overview.body.testStubEnabled, false);
    const publicProviderConfig = await call(s.base, 'GET', '/auth/provider/config');
    assert.equal(publicProviderConfig.status, 200);
    assert.deepEqual(publicProviderConfig.body, { providers: [] });
    const nonceResponse = await call(s.base, 'POST', '/auth/nonce', '', {});
    const providerVerify = await call(s.base, 'POST', '/auth/provider/verify', '', {
      provider: 'google',
      nonce: nonceResponse.body.nonce,
      idToken: 'unused',
    });
    assert.equal(providerVerify.status, 503);
    assert.equal(providerVerify.body.code, 'provider_not_enabled');
    const saved = await call(s.base, 'PUT', '/platform/providers/google', s.admin.token, {
      clientIds: ['123.apps.googleusercontent.com'],
      secrets: { clientSecret: 'google-client-secret-never-return' },
    });
    assert.equal(saved.status, 403, 'mutations require step-up');
    const authorized = await call(s.base, 'PUT', '/platform/providers/google', s.admin.token, {
      password: DEFAULT_PASSWORD,
      clientIds: ['123.apps.googleusercontent.com'],
      secrets: { clientSecret: 'google-client-secret-never-return' },
    });
    assert.equal(authorized.status, 200);
    assert.equal(authorized.body.secretsReturned, false);
    assert.equal(JSON.stringify(authorized.body).includes('google-client-secret-never-return'), false);
    const read = await call(s.base, 'GET', '/platform/providers/google', s.admin.token);
    assert.equal(read.status, 200);
    assert.equal(JSON.stringify(read.body).includes('google-client-secret-never-return'), false);
    const audit = await call(s.base, 'GET', '/platform/providers/google/audit', s.admin.token);
    assert.equal(audit.status, 200);
    assert.equal(JSON.stringify(audit.body).includes('google-client-secret-never-return'), false);
  } finally {
    await s.stop();
  }
});

test('provider config validation is auditable and enable stays blocked pending native callbacks', async () => {
  const s = await start();
  try {
    const saved = await call(s.base, 'PUT', '/platform/providers/google', s.admin.token, {
      password: DEFAULT_PASSWORD,
      clientIds: ['123.apps.googleusercontent.com'],
      secrets: { clientSecret: 'google-client-secret-valid' },
    });
    assert.equal(saved.status, 200);
    const validated = await call(s.base, 'POST', '/platform/providers/google/validate', s.admin.token, { password: DEFAULT_PASSWORD });
    assert.equal(validated.status, 200);
    assert.equal(validated.body.credentialExchangeVerified, false);
    const enabled = await call(s.base, 'POST', '/platform/providers/google/enable', s.admin.token, { password: DEFAULT_PASSWORD });
    assert.equal(enabled.status, 409);
    assert.equal(enabled.body.code, 'native_callbacks_pending');
    const audit = await call(s.base, 'GET', '/platform/providers/google/audit', s.admin.token);
    assert.ok(audit.body.events.some((event) => event.action === 'enable_blocked' && event.outcome === 'failure'));
    const disabled = await call(s.base, 'POST', '/platform/providers/google/disable', s.admin.token, { password: DEFAULT_PASSWORD });
    assert.equal(disabled.status, 200);
    assert.equal(disabled.body.provider.enabled, false);
  } finally {
    await s.stop();
  }
});
