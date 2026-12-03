import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createShareToken,
  fingerprintShareRequest,
  hashIdempotencyKey,
  hashShareToken,
  isShareToken,
} from '../src/contact-card/share-token.js';

test('share token has 256 bits of entropy encoded as canonical base64url', () => {
  const token = createShareToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(isShareToken(token), true);
  assert.equal(hashShareToken(token).length, 64);
  assert.equal(hashShareToken(token), hashShareToken(token));
  assert.notEqual(hashShareToken(token), token);
});

test('share token validator rejects malformed and short values without echoing them', () => {
  for (const value of ['', 'short-token', 'token?query', 'token/with/slash', 'x'.repeat(129), null, 123]) {
    assert.equal(isShareToken(value), false);
    if (typeof value === 'string') {
      assert.throws(() => hashShareToken(value), (error) => {
        assert.equal(error.message, 'invalid share token');
        if (value.length > 0) assert.equal(error.message.includes(value), false);
        return true;
      });
    }
  }
});

test('idempotency key is validated and only its digest is returned', () => {
  const key = 'c6b8e8ad-65e4-4d68-94aa-2a1e1c7b0001';
  const digest = hashIdempotencyKey(key);
  assert.match(digest, /^[0-9a-f]{64}$/);
  assert.notEqual(digest, key);
  assert.equal(hashIdempotencyKey(key), digest);
  assert.equal(hashIdempotencyKey(undefined), null);
  assert.throws(() => hashIdempotencyKey('short'));
  assert.throws(() => hashIdempotencyKey('bad key with spaces'));
});

test('request fingerprint is stable and includes only validated semantic fields', () => {
  const first = fingerprintShareRequest({
    context: 'business',
    channel: 'qr',
    organizationId: 'org:opaque/01',
    ttlSeconds: 3600,
    ignored: 'not part of the contract',
  });
  const second = fingerprintShareRequest({
    ttlSeconds: 3600,
    organizationId: 'org:opaque/01',
    channel: 'qr',
    context: 'business',
  });
  assert.equal(first, second);
  assert.notEqual(first, fingerprintShareRequest({
    context: 'business',
    channel: 'link',
    organizationId: 'org:opaque/01',
    ttlSeconds: 3600,
  }));
});

test('request fingerprint rejects context/organization mismatch and invalid TTL', () => {
  assert.throws(() => fingerprintShareRequest({ context: 'personal', channel: 'qr', organizationId: 'org-1' }));
  assert.throws(() => fingerprintShareRequest({ context: 'organization', channel: 'nfc' }));
  assert.throws(() => fingerprintShareRequest({ context: 'personal', channel: 'qr', ttlSeconds: 59 }));
  assert.throws(() => fingerprintShareRequest({ context: 'personal', channel: 'qr', ttlSeconds: 60.5 }));
});
