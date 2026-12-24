import { randomBytes, generateKeyPairSync, createSign } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { createMemoryStore } from '../src/store-memory.js';
import { createProviderConfigService } from '../src/provider-config.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';

const PEPPER = randomBytes(24).toString('hex');
let appleNonceForExchange = null;
const KEYRING = JSON.stringify({ v1: randomBytes(32).toString('base64') });
const USER = '@provider-admin-api:inone.test';
const OTHER = '@provider-admin-user:inone.test';
const providerKeyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const providerJwks = {
  keys: [{
    ...providerKeyPair.publicKey.export({ format: 'jwk' }),
    kid: 'provider-api-test-key',
    alg: 'RS256',
    use: 'sig',
  }],
};
const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function signedProviderToken(claims) {
  const header = base64url({ alg: 'RS256', kid: 'provider-api-test-key', typ: 'JWT' });
  const payload = base64url(claims);
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${payload}`)
    .sign(providerKeyPair.privateKey)
    .toString('base64url');
  return `${header}.${payload}.${signature}`;
}

async function start() {
  const store = createMemoryStore({ pinPepper: PEPPER });
  const providerConfigService = createProviderConfigService({
    store,
    keyringJson: KEYRING,
    activeKeyId: 'v1',
    providerKeysSource: async () => providerJwks,
    fetchImpl: async (url, options = {}) => {
      if (String(url) === 'https://appleid.apple.com/.well-known/openid-configuration') {
        return {
          ok: true,
          headers: { get: () => '100' },
          text: async () => JSON.stringify({
            issuer: 'https://appleid.apple.com',
            jwks_uri: 'https://appleid.apple.com/auth/keys',
          }),
        };
      }
      if (String(url) === 'https://appleid.apple.com/auth/token') {
        const tokenRequest = new URLSearchParams(options.body);
        assert.equal(tokenRequest.get('client_id'), 'com.inone.android.service');
        const now = Math.floor(Date.now() / 1000);
        return {
          ok: true,
          headers: { get: () => '100' },
          text: async () => JSON.stringify({
            id_token: signedProviderToken({
              iss: 'https://appleid.apple.com',
              aud: 'com.inone.android.service',
              sub: 'apple-android-user-1',
              email: 'apple.person@privaterelay.appleid.com',
              email_verified: true,
              nonce: appleNonceForExchange,
              exp: now + 300,
            }),
          }),
        };
      }
      return {
        ok: true,
        headers: { get: () => '100' },
        text: async () => JSON.stringify({
          issuer: 'https://accounts.google.com',
          jwks_uri: 'https://accounts.google.com/.well-known/jwks.json',
        }),
      };
    },
  });
  const srv = createServer({ pinPepper: PEPPER, store, providerConfigService, registrationMode: 'open', requirePhone: false });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const admin = await ChatClient.create(base, USER, 'provider-admin-device', DEFAULT_PASSWORD);
  const member = await ChatClient.create(base, OTHER, 'provider-member-device', DEFAULT_PASSWORD);
  await store.setPlatformRole(USER, 'owner');
  return {
    base, store, admin, member, providerConfigService,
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


test('Apple Android Services ID OAuth callback is state-once and PKCE-bound', async () => {
  const s = await start();
  try {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const saved = await s.providerConfigService.save('apple', {
      clientIdsByPlatform: {
        android: ['com.inone.android.service'],
        ios: ['com.inone.app'],
      },
      secrets: {
        teamId: 'ABCDE12345',
        keyId: 'FGHIJ67890',
        privateKey: privateKeyPem,
      },
    }, USER);
    assert.equal(saved.provider, 'apple');
    const validation = await s.providerConfigService.validate('apple', USER);
    assert.equal(validation.ok, true);
    await s.store.providerConfigSetEnabled({
      provider: 'apple',
      enabled: true,
      actor: 'test-only-fixture',
      at: Date.now(),
    });

    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = Buffer.from(
      await import('node:crypto').then(({ createHash }) =>
        createHash('sha256').update(codeVerifier).digest(),
      ),
    ).toString('base64url');
    const started = await call(s.base, 'POST', '/auth/provider/apple/start', '', { codeChallenge });
    assert.equal(started.status, 200);
    const authorization = new URL(started.body.authorizationUrl);
    assert.equal(authorization.origin, 'https://appleid.apple.com');
    assert.equal(authorization.searchParams.get('client_id'), 'com.inone.android.service');
    assert.equal(authorization.searchParams.get('response_mode'), 'form_post');
    const state = authorization.searchParams.get('state');
    appleNonceForExchange = authorization.searchParams.get('nonce');
    assert.ok(state);
    assert.ok(appleNonceForExchange);

    const callback = await fetch(s.base + '/auth/provider/apple/callback', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ state, code: 'one-time-apple-code' }),
      redirect: 'manual',
    });
    assert.equal(callback.status, 303);
    const redirect = new URL(callback.headers.get('location'));
    assert.equal(redirect.protocol, 'inone:');
    assert.equal(redirect.host, 'auth');
    assert.equal(redirect.pathname, '/apple');
    const ticket = redirect.searchParams.get('ticket');
    assert.ok(ticket);

    const rejectedVerifier = randomBytes(32).toString('base64url');
    const rejected = await call(s.base, 'POST', '/auth/provider/apple/complete', '', {
      ticket,
      codeVerifier: rejectedVerifier,
    });
    assert.equal(rejected.status, 401);

    // A failed PKCE attempt must not consume the legitimate callback ticket.
    const completed = await call(s.base, 'POST', '/auth/provider/apple/complete', '', {
      ticket,
      codeVerifier,
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.body.status, 'new');
    assert.equal(completed.body.email, 'apple.person@privaterelay.appleid.com');
    assert.equal(completed.body.relay, true);
    assert.equal(JSON.stringify(completed.body).includes(privateKeyPem), false);

    const replay = await fetch(s.base + '/auth/provider/apple/callback', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ state, code: 'replayed-code' }),
      redirect: 'manual',
    });
    assert.equal(replay.status, 400);
  } finally {
    appleNonceForExchange = null;
    await s.stop();
  }
});

test('provider verification API uses enabled admin-managed config and exposes only public client IDs', async () => {
  const s = await start();
  try {
    const saved = await call(s.base, 'PUT', '/platform/providers/google', s.admin.token, {
      password: DEFAULT_PASSWORD,
      clientIdsByPlatform: {
        android: ['google-android.apps.googleusercontent.com'],
        ios: ['google-ios.apps.googleusercontent.com'],
        server: ['google-web.apps.googleusercontent.com'],
      },
      secrets: { clientSecret: 'google-client-secret-never-return' },
    });
    assert.equal(saved.status, 200);
    const validated = await call(s.base, 'POST', '/platform/providers/google/validate', s.admin.token, {
      password: DEFAULT_PASSWORD,
    });
    assert.equal(validated.status, 200);
    assert.equal(validated.body.credentialExchangeVerified, false);

    // Test-only store setup exercises the verifier route. Production Enable
    // remains blocked by providerConfigService.setEnabled until native callbacks exist.
    await s.store.providerConfigSetEnabled({
      provider: 'google',
      enabled: true,
      actor: 'test-only-fixture',
      at: Date.now(),
    });
    const publicConfig = await call(s.base, 'GET', '/auth/provider/config');
    assert.equal(publicConfig.status, 200);
    assert.deepEqual(publicConfig.body.providers, [{
      provider: 'google',
      clientIds: ['google-android.apps.googleusercontent.com', 'google-ios.apps.googleusercontent.com', 'google-web.apps.googleusercontent.com'],
      clientIdsByPlatform: {
        android: ['google-android.apps.googleusercontent.com'],
        ios: ['google-ios.apps.googleusercontent.com'],
        server: ['google-web.apps.googleusercontent.com'],
      },
    }]);
    assert.equal(JSON.stringify(publicConfig.body).includes('google-client-secret-never-return'), false);

    const nonceResponse = await call(s.base, 'POST', '/auth/nonce', '', {});
    const nonce = nonceResponse.body.nonce;
    const now = Math.floor(Date.now() / 1000);
    const idToken = signedProviderToken({
      iss: 'https://accounts.google.com',
      aud: 'google-web.apps.googleusercontent.com',
      sub: 'admin-config-provider-subject',
      email: 'provider-user@example.test',
      email_verified: true,
      nonce,
      iat: now,
      exp: now + 300,
    });
    const verified = await call(s.base, 'POST', '/auth/provider/verify', '', {
      provider: 'google',
      nonce,
      idToken,
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.status, 'new');
    assert.equal(verified.body.email, 'provider-user@example.test');
    assert.equal(typeof verified.body.ticket, 'string');
  } finally {
    await s.stop();
  }
});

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
