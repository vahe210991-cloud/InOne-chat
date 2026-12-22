import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';

test('full Node and PostgreSQL suites run with isolated Feed upload enabled', () => {
  assert.equal(process.env.INONE_FEED_UPLOAD_ENABLED, 'true');
  assert.ok(process.env.INONE_FEED_STORAGE_MAX_BYTES);
  assert.ok(process.env.INONE_FEED_STORAGE_MIN_FREE_BYTES);
  assert.ok(process.env.INONE_FILES_DIR);
  assert.ok(process.env.INONE_FEED_QUARANTINE_DIR);
  assert.notEqual(process.env.INONE_FILES_DIR, process.env.INONE_FEED_QUARANTINE_DIR);
  assert.equal(statSync(process.env.INONE_FILES_DIR).isDirectory(), true);
  assert.equal(statSync(process.env.INONE_FEED_QUARANTINE_DIR).isDirectory(), true);
  const keyring = JSON.parse(process.env.INONE_FEED_QUARANTINE_ENCRYPTION_KEYS);
  assert.equal(typeof keyring.ci_feed_v1, 'string');
  assert.equal(keyring.ci_feed_v1.length, 64);
  assert.equal(process.env.INONE_FEED_QUARANTINE_ACTIVE_KEY_ID, 'ci_feed_v1');
});
