import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { storeForTest } from './helpers.js';
import { createProviderConfigService } from '../src/provider-config.js';

const dbTest = process.env.DATABASE_URL ? test : test.skip;
const PEPPER = 'test-pepper-0123456789-0123456789-abcd';
const ACTOR = '@provider-config-db:inone.test';

dbTest('provider config is persisted as ciphertext and audit is append-only', async () => {
  const db = await storeForTest(PEPPER);
  const keyring = JSON.stringify({ v1: randomBytes(32).toString('base64') });
  const service = createProviderConfigService({ store: db.store, keyringJson: keyring, activeKeyId: 'v1', fetchImpl: async () => { throw new Error('offline'); } });
  try {
    await db.store.addAccount(ACTOR, 'password-hash');
    const saved = await service.save('google', {
      clientIds: ['123.apps.googleusercontent.com'],
      secrets: { clientSecret: 'db-test-secret-never-return' },
    }, ACTOR, 100);
    assert.equal(saved.status, 'saved');
    const row = await db.store.providerConfigGet('google');
    assert.ok(Buffer.isBuffer(row.ciphertext));
    assert.deepEqual(row.clientIdsByPlatform, {
      android: ['123.apps.googleusercontent.com'],
      ios: ['123.apps.googleusercontent.com'],
    });
    assert.equal(row.ciphertext.includes(Buffer.from('db-test-secret-never-return')), false);
    assert.equal(JSON.stringify(saved).includes('db-test-secret-never-return'), false);
    const audit = await service.audit('google');
    assert.equal(audit.length, 1);
    assert.equal(audit[0].action, 'saved');
    assert.equal(JSON.stringify(audit).includes('db-test-secret-never-return'), false);
    await assert.rejects(
      db.pool.query("UPDATE provider_auth_config_audit SET detail = 'tampered'"),
      /append-only/,
    );
    await assert.rejects(
      db.pool.query('DELETE FROM provider_auth_config_audit'),
      /append-only/,
    );
    await assert.rejects(
      db.pool.query('TRUNCATE provider_auth_config_audit'),
      /append-only/,
    );
  } finally {
    await db.close();
  }
});
