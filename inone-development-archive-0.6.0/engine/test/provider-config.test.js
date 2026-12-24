import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createProviderConfigService } from '../src/provider-config.js';
import { createMemoryStore } from '../src/store-memory.js';

const KEY = randomBytes(32);
const KEYRING = JSON.stringify({ v1: KEY.toString('base64') });
const serviceFor = (fetchImpl) => {
  const store = createMemoryStore({ pinPepper: 'test-pepper-0123456789-0123456789-abcd' });
  return { store, service: createProviderConfigService({ store, keyringJson: KEYRING, activeKeyId: 'v1', fetchImpl }) };
};

test('provider config saves encrypted secrets and never returns them; validation is scoped honestly', async () => {
  const { store, service } = serviceFor(async () => ({
    ok: true,
    headers: { get: () => '120' },
    text: async () => JSON.stringify({ issuer: 'https://accounts.google.com', jwks_uri: 'https://accounts.google.com/.well-known/jwks.json' }),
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
  assert.deepEqual(audit.map((x) => x.action), ['saved', 'validation_passed']);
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

test('provider metadata validation rejects issuer and JWKS host mismatch', async () => {
  const { service } = serviceFor(async () => ({
    ok: true, headers: { get: () => '20' },
    text: async () => JSON.stringify({ issuer: 'https://attacker.invalid', jwks_uri: 'https://attacker.invalid/jwks' }),
  }));
  await service.save('google', { clientIds: ['google-client-id'], secrets: { clientSecret: 'valid-secret-value' } }, 'actor', 1);
  const result = await service.validate('google', 'actor', 2);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'provider_metadata_unavailable_or_invalid');
});

test('provider enable remains blocked until native SDK callbacks exist', async () => {
  const { service } = serviceFor(async () => { throw new Error('not used'); });
  await assert.rejects(service.setEnabled('apple', true, 'actor'), { code: 'native_callbacks_pending' });
});
