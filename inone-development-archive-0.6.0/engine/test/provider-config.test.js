import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, generateKeyPairSync, createSign, createVerify } from 'node:crypto';
import { createProviderConfigService } from '../src/provider-config.js';
import { createMemoryStore } from '../src/store-memory.js';

const KEY = randomBytes(32);
const KEYRING = JSON.stringify({ v1: KEY.toString('base64') });
const serviceFor = (fetchImpl, extra = {}) => {
  const store = createMemoryStore({ pinPepper: 'test-pepper-0123456789-0123456789-abcd' });
  return { store, service: createProviderConfigService({ store, keyringJson: KEYRING, activeKeyId: 'v1', fetchImpl, ...extra }) };
};
const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const providerKeyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const providerJwks = {
  keys: [{
    ...providerKeyPair.publicKey.export({ format: 'jwk' }),
    kid: 'provider-config-test-key',
    alg: 'RS256',
    use: 'sig',
  }],
};
function signedProviderToken(claims) {
  const header = base64url({ alg: 'RS256', kid: 'provider-config-test-key', typ: 'JWT' });
  const payload = base64url(claims);
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${payload}`)
    .sign(providerKeyPair.privateKey)
    .toString('base64url');
  return `${header}.${payload}.${signature}`;
}

test('provider config saves encrypted secrets and never returns them; validation is scoped honestly', async () => {
  const { store, service } = serviceFor(async () => ({
    ok: true,
    headers: { get: () => '120' },
    text: async () => JSON.stringify({ issuer: 'https://accounts.google.com', jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs' }),
  }));
  await store.addAccount('@provider-admin:inone.test', 'hash');
  const saved = await service.save('google', {
    clientIds: ['123.apps.googleusercontent.com'],
    secrets: { clientSecret: 'secret-value-never-return' },
  }, '@provider-admin:inone.test', 10);
  assert.equal(saved.status, 'saved');
  assert.equal(JSON.stringify(saved).includes('secret-value-never-return'), false);
  const validated = await service.validate('google', '@provider-admin:inone.test', 20);
  assert.equal(validated.ok, true);
  assert.equal(validated.credentialExchangeVerified, false);
  assert.equal((await service.get('google')).status, 'validated');
  const audit = await service.audit('google');
  assert.deepEqual(audit.map((x) => x.action), ['validation_passed', 'saved']);
  assert.equal(JSON.stringify(audit).includes('secret-value-never-return'), false);
});

test('provider config fails closed without keyring and rejects invalid provider secret shapes', async () => {
  const store = createMemoryStore({ pinPepper: 'test-pepper-0123456789-0123456789-abcd' });
  const noKey = createProviderConfigService({ store });
  await assert.rejects(noKey.save('google', { clientIds: ['abc'], secrets: { clientSecret: 'long-enough-secret' } }, 'actor'), { code: 'provider_encryption_unavailable' });
  const { service } = serviceFor(async () => { throw new Error('offline'); });
  await assert.rejects(service.save('apple', { clientIds: ['com.example.app'], secrets: { teamId: 'bad', keyId: 'bad', privateKey: 'secret' } }, 'actor'), /Apple requires/);
  await assert.rejects(service.save('google', { clientIds: ['abc'], secrets: { clientSecret: 'short' } }, 'actor'), /Google requires/);
});

test('Apple provider accepts a P-256 PKCS#8 key and stores only ciphertext', async () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const { store, service } = serviceFor(async () => { throw new Error('not used'); });
  const saved = await service.save('apple', {
    clientIdsByPlatform: {
      android: ['com.example.inone.service'],
      ios: ['com.example.inone'],
    },
    secrets: { teamId: 'ABCDE12345', keyId: 'FGHIJ67890', privateKey: pem },
  }, 'actor', 1);
  assert.equal(saved.provider, 'apple');
  assert.equal(saved.status, 'saved');
  const row = await store.providerConfigGet('apple');
  assert.equal(row.ciphertext.includes(Buffer.from(pem)), false);
  assert.deepEqual(row.clientIdsByPlatform, {
    android: ['com.example.inone.service'],
    ios: ['com.example.inone'],
  });
});

test('Apple Android Services ID authorization uses state, nonce, server-signed client secret and exact callback', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const requests = [];
  const { store, service } = serviceFor(async (url, options = {}) => {
    requests.push({ url: String(url), options });
    if (String(url) === 'https://appleid.apple.com/.well-known/openid-configuration') {
      return {
        ok: true,
        headers: { get: () => '120' },
        text: async () => JSON.stringify({
          issuer: 'https://appleid.apple.com',
          jwks_uri: 'https://appleid.apple.com/auth/keys',
        }),
      };
    }
    if (String(url) === 'https://appleid.apple.com/auth/token') {
      return {
        ok: true,
        headers: { get: () => '100' },
        text: async () => JSON.stringify({ id_token: 'header.payload.signature' }),
      };
    }
    throw new Error('unexpected Apple URL');
  }, { publicUrl: 'https://api.inone.example' });

  await service.save('apple', {
    clientIdsByPlatform: {
      android: ['com.inone.android.service'],
      ios: ['com.inone.app'],
    },
    secrets: { teamId: 'ABCDE12345', keyId: 'FGHIJ67890', privateKey: pem },
  }, 'actor', 1000);
  const validation = await service.validate('apple', 'actor', 1100);
  assert.equal(validation.ok, true);
  await store.providerConfigSetEnabled({ provider: 'apple', enabled: true, actor: 'test-fixture', at: 1200 });

  const state = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const authorization = await service.appleAuthorization({ state, nonce });
  const authorizeUrl = new URL(authorization.authorizationUrl);
  assert.equal(authorizeUrl.origin, 'https://appleid.apple.com');
  assert.equal(authorizeUrl.pathname, '/auth/authorize');
  assert.equal(authorizeUrl.searchParams.get('client_id'), 'com.inone.android.service');
  assert.equal(authorizeUrl.searchParams.get('redirect_uri'), 'https://api.inone.example/auth/provider/apple/callback');
  assert.equal(authorizeUrl.searchParams.get('response_mode'), 'form_post');
  assert.equal(authorizeUrl.searchParams.get('state'), state);
  assert.equal(authorizeUrl.searchParams.get('nonce'), nonce);

  const idToken = await service.exchangeAppleCode({
    code: 'one-time-authorization-code',
    redirectUri: authorization.redirectUri,
  });
  assert.equal(idToken, 'header.payload.signature');
  const tokenRequest = requests.at(-1);
  assert.equal(tokenRequest.url, 'https://appleid.apple.com/auth/token');
  assert.equal(tokenRequest.options.redirect, 'error');
  const form = new URLSearchParams(tokenRequest.options.body);
  assert.equal(form.get('grant_type'), 'authorization_code');
  assert.equal(form.get('code'), 'one-time-authorization-code');
  assert.equal(form.get('client_id'), 'com.inone.android.service');
  assert.equal(form.get('redirect_uri'), authorization.redirectUri);
  const clientSecret = form.get('client_secret');
  const [header, payload, signature] = clientSecret.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url').toString()), {
    alg: 'ES256', kid: 'FGHIJ67890', typ: 'JWT',
  });
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
  assert.equal(claims.iss, 'ABCDE12345');
  assert.equal(claims.sub, 'com.inone.android.service');
  assert.equal(claims.aud, 'https://appleid.apple.com');
  assert.equal(claims.exp - claims.iat, 300);
  assert.equal(createVerify('sha256')
    .update(header + '.' + payload)
    .verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), true);
  assert.equal(JSON.stringify(await service.get('apple')).includes(pem), false);
});

test('Apple Android OAuth refuses a non-HTTPS callback origin', async () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const { store, service } = serviceFor(async () => { throw new Error('not used'); }, {
    publicUrl: 'http://api.inone.example',
  });
  await service.save('apple', {
    clientIdsByPlatform: {
      android: ['com.inone.android.service'],
      ios: ['com.inone.app'],
    },
    secrets: { teamId: 'ABCDE12345', keyId: 'FGHIJ67890', privateKey: pem },
  }, 'actor', 1);
  await store.providerConfigValidation({
    provider: 'apple', actor: 'actor', at: 2, ok: true,
    detail: 'oidc_metadata_and_configuration_only',
  });
  await store.providerConfigSetEnabled({ provider: 'apple', enabled: true, actor: 'fixture', at: 3 });
  await assert.rejects(
    service.appleAuthorization({
      state: randomBytes(32).toString('base64url'),
      nonce: randomBytes(32).toString('base64url'),
    }),
    /public HTTPS callback URL/,
  );
});

test('provider metadata validation rejects issuer and JWKS host mismatch', async () => {
  const { service } = serviceFor(async () => ({
    ok: true, headers: { get: () => '20' },
    text: async () => JSON.stringify({ issuer: 'https://attacker.invalid', jwks_uri: 'https://attacker.invalid/jwks' }),
  }));
  await service.save('google', { clientIds: ['google-client-id'], secrets: { clientSecret: 'valid-secret-value' } }, 'actor', 1);
  const result = await service.validate('google', 'actor', 2);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'provider_metadata_unavailable_or_invalid');
  assert.equal((await service.get('google')).status, 'configuration_error');
});

test('key rotation keeps old decryption key until config is re-saved under active key', async () => {
  const store = createMemoryStore({ pinPepper: 'test-pepper-0123456789-0123456789-abcd' });
  const oldKey = randomBytes(32);
  const newKey = randomBytes(32);
  const oldService = createProviderConfigService({
    store,
    keyringJson: JSON.stringify({ old: oldKey.toString('base64') }),
    activeKeyId: 'old',
  });
  await oldService.save('google', {
    clientIds: ['old-client-id'],
    secrets: { clientSecret: 'old-secret-value' },
  }, 'actor', 1);
  const rotatingService = createProviderConfigService({
    store,
    keyringJson: JSON.stringify({ old: oldKey.toString('base64'), next: newKey.toString('base64') }),
    activeKeyId: 'next',
    fetchImpl: async () => ({
      ok: true,
      headers: { get: () => '100' },
      text: async () => JSON.stringify({ issuer: 'https://accounts.google.com', jwks_uri: 'https://accounts.google.com/jwks' }),
    }),
  });
  assert.equal((await rotatingService.validate('google', 'actor', 2)).ok, true);
  await rotatingService.save('google', {
    clientIds: ['new-client-id'],
    secrets: { clientSecret: 'new-secret-value' },
  }, 'actor', 3);
  assert.equal((await store.providerConfigGet('google')).keyId, 'next');
});

test('admin-managed provider verification uses enabled validated client IDs and exposes only public IDs', async () => {
  const discoveryFetch = async () => ({
    ok: true,
    headers: { get: () => '120' },
    text: async () => JSON.stringify({
      issuer: 'https://accounts.google.com',
      jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
    }),
  });
  const { store, service } = serviceFor(discoveryFetch, {
    providerKeysSource: async () => providerJwks,
  });
  await service.save('google', {
    clientIdsByPlatform: {
      android: ['google-android.apps.googleusercontent.com'],
      ios: ['google-ios.apps.googleusercontent.com'],
      server: ['google-web.apps.googleusercontent.com'],
    },
    secrets: { clientSecret: 'valid-google-client-secret' },
  }, 'actor', 10);

  const beforeEnable = await service.verifyIdentity('google', 'not-a-token', 'server-nonce');
  assert.deepEqual(beforeEnable, { ok: false, reason: 'provider-disabled' });
  assert.deepEqual(await service.clientConfig(), { providers: [] });

  assert.equal((await service.validate('google', 'actor', 20)).ok, true);
  await store.providerConfigSetEnabled({ provider: 'google', enabled: true, actor: 'test-only', at: 30 });
  const nonce = 'server-issued-one-use-nonce';
  const now = Math.floor(Date.now() / 1000);
  const token = signedProviderToken({
    iss: 'https://accounts.google.com',
    aud: 'google-web.apps.googleusercontent.com',
    sub: 'verified-provider-subject',
    email: 'verified@example.test',
    email_verified: true,
    nonce,
    iat: now,
    exp: now + 300,
  });
  const verified = await service.verifyIdentity('google', token, nonce);
  assert.equal(verified.ok, true);
  const wrongAudienceToken = signedProviderToken({
    iss: 'https://accounts.google.com',
    aud: 'google-android.apps.googleusercontent.com',
    sub: 'verified-provider-subject',
    email: 'verified@example.test',
    email_verified: true,
    nonce,
    iat: now,
    exp: now + 300,
  });
  assert.deepEqual(await service.verifyIdentity('google', wrongAudienceToken, nonce), {
    ok: false,
    reason: 'audience',
  });
  assert.deepEqual(verified.identity, {
    provider: 'google',
    sub: 'verified-provider-subject',
    email: 'verified@example.test',
    relay: false,
  });

  const publicConfig = await service.clientConfig();
  assert.deepEqual(publicConfig.providers, [{
    provider: 'google',
    clientIds: ['google-android.apps.googleusercontent.com', 'google-ios.apps.googleusercontent.com', 'google-web.apps.googleusercontent.com'],
    clientIdsByPlatform: {
      android: ['google-android.apps.googleusercontent.com'],
      ios: ['google-ios.apps.googleusercontent.com'],
      server: ['google-web.apps.googleusercontent.com'],
    },
  }]);
  assert.equal(JSON.stringify(publicConfig).includes('valid-google-client-secret'), false);

  await store.providerConfigSetEnabled({ provider: 'google', enabled: false, actor: 'test-only', at: 40 });
  assert.deepEqual(await service.verifyIdentity('google', token, nonce), {
    ok: false,
    reason: 'provider-disabled',
  });
});

test('provider config rejects incomplete or ambiguous platform client ID maps', async () => {
  const { service } = serviceFor(async () => { throw new Error('not used'); });
  const secrets = { clientSecret: 'valid-google-client-secret' };
  await assert.rejects(service.save('google', {
    clientIdsByPlatform: { android: ['android-client.apps.googleusercontent.com'] },
    secrets,
  }, 'actor'), /clientIdsByPlatform\.ios/);
  await assert.rejects(service.save('google', {
    clientIdsByPlatform: {
      android: ['android-client.apps.googleusercontent.com', 'android-client.apps.googleusercontent.com'],
      ios: ['ios-client.apps.googleusercontent.com'],
    },
    secrets,
  }, 'actor'), /clientIdsByPlatform\.android/);
});

test('provider verifier cache follows admin credential replacement and rejects the old audience', async () => {
  const discoveryFetch = async () => ({
    ok: true,
    headers: { get: () => '120' },
    text: async () => JSON.stringify({
      issuer: 'https://accounts.google.com',
      jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
    }),
  });
  const { store, service } = serviceFor(discoveryFetch, {
    providerKeysSource: async () => providerJwks,
  });
  await service.save('google', {
    clientIds: ['first-google-client.apps.googleusercontent.com'],
    secrets: { clientSecret: 'first-google-client-secret' },
  }, 'actor', 10);
  assert.equal((await service.validate('google', 'actor', 20)).ok, true);
  await store.providerConfigSetEnabled({ provider: 'google', enabled: true, actor: 'test-only', at: 21 });

  const nonce = 'cache-invalidation-nonce';
  const now = Math.floor(Date.now() / 1000);
  const firstToken = signedProviderToken({
    iss: 'https://accounts.google.com',
    aud: 'first-google-client.apps.googleusercontent.com',
    sub: 'stable-provider-subject',
    email: 'cache@example.test',
    email_verified: true,
    nonce,
    iat: now,
    exp: now + 300,
  });
  assert.equal((await service.verifyIdentity('google', firstToken, nonce)).ok, true);

  await service.save('google', {
    clientIds: ['second-google-client.apps.googleusercontent.com'],
    secrets: { clientSecret: 'second-google-client-secret' },
  }, 'actor', 30);
  assert.equal((await service.validate('google', 'actor', 40)).ok, true);
  await store.providerConfigSetEnabled({ provider: 'google', enabled: true, actor: 'test-only', at: 41 });
  assert.deepEqual(await service.verifyIdentity('google', firstToken, nonce), {
    ok: false,
    reason: 'audience',
  });
  assert.deepEqual((await service.clientConfig()).providers, [{
    provider: 'google',
    clientIds: ['second-google-client.apps.googleusercontent.com'],
    clientIdsByPlatform: {
      android: ['second-google-client.apps.googleusercontent.com'],
      ios: ['second-google-client.apps.googleusercontent.com'],
    },
  }]);
});

test('provider enable remains blocked until exact-SHA CI and device acceptance', async () => {
  const { service } = serviceFor(async () => { throw new Error('not used'); });
  await assert.rejects(service.setEnabled('apple', true, 'actor'), { code: 'native_callbacks_pending' });
});
