import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createShareToken, hashShareToken, normalizeIdempotencyKey, normalizeShareRequest,
  shareIsUsable, SHARE_TOKEN_PATTERN, SHARE_TOKEN_TTL_MAX_MS,
} from '../src/contact-card-rules.js';

test('share tokens are high-entropy base64url values and only their hash is persistable', () => {
  const token = createShareToken();
  assert.match(token, SHARE_TOKEN_PATTERN);
  assert.equal(Buffer.from(token, 'base64url').length, 32);
  assert.match(hashShareToken(token), /^[a-f0-9]{64}$/);
  assert.equal(hashShareToken('not-a-token'), null);
});

test('share request validates subject, expiry and bounded use limit', () => {
  assert.equal(normalizeShareRequest({ subjectType: 'other', subjectId: 'x' }).error, 'invalid_subject_type');
  assert.equal(normalizeShareRequest({ subjectType: 'personal', subjectId: 'x', expiresInMs: SHARE_TOKEN_TTL_MAX_MS + 1 }).error, 'invalid_expiry');
  assert.equal(normalizeShareRequest({ subjectType: 'personal', subjectId: 'x', useLimit: 0 }).error, 'invalid_use_limit');
  assert.equal(normalizeShareRequest({ subjectType: 'personal', subjectId: 'x' }, 1000).value.expiresAt, 1000 + 7 * 24 * 60 * 60 * 1000);
});

test('idempotency keys are constrained', () => {
  assert.equal(normalizeIdempotencyKey('short'), null);
  assert.equal(normalizeIdempotencyKey('contact-card-op-001'), 'contact-card-op-001');
  assert.equal(normalizeIdempotencyKey('bad key with spaces'), null);
});

test('revoked, expired and exhausted shares fail closed', () => {
  assert.equal(shareIsUsable({ expires_at: 2000, revoked_at: null, use_limit: 1, use_count: 0 }, 1000), true);
  assert.equal(shareIsUsable({ expires_at: 1000, revoked_at: null, use_limit: null, use_count: 0 }, 1000), false);
  assert.equal(shareIsUsable({ expires_at: 2000, revoked_at: 1, use_limit: null, use_count: 0 }, 1000), false);
  assert.equal(shareIsUsable({ expires_at: 2000, revoked_at: null, use_limit: 1, use_count: 1 }, 1000), false);
});
