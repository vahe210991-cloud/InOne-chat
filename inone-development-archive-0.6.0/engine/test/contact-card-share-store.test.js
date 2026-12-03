import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardShareStore } from '../src/contact-card/share-store.js';

const sample = {
  shareId: 'share:opaque/01',
  ownerUserId: 'user:opaque/01',
  subjectType: 'user',
  subjectId: 'user:opaque/01',
  context: 'personal',
  channel: 'qr',
  organizationId: null,
  tokenHash: 'a'.repeat(64),
  idempotencyKeyHash: 'b'.repeat(64),
  requestFingerprint: 'c'.repeat(64),
  createdAt: 100,
  expiresAt: 200,
  revokedAt: null,
};

test('insert persists only the token digest and idempotency digest', async () => {
  let captured;
  const store = createContactCardShareStore({
    pool: {
      async query(sql, values) {
        captured = { sql, values };
        return { rowCount: 1, rows: [] };
      },
    },
  });
  assert.deepEqual(await store.insertShare(sample), { status: 'created' });
  assert.match(captured.sql, /token_hash/);
  assert.doesNotMatch(captured.sql, /raw_token|share_token/i);
  assert.equal(captured.values[7], sample.tokenHash);
  assert.equal(captured.values[8], sample.idempotencyKeyHash);
  assert.equal(captured.values.includes('A'.repeat(43)), false);
});

test('store rejects raw tokens passed in place of a digest', async () => {
  const store = createContactCardShareStore({
    pool: { async query() { throw new Error('must not reach PostgreSQL'); } },
  });
  await assert.rejects(
    store.insertShare({ ...sample, tokenHash: 'A'.repeat(43) }),
    (error) => error instanceof TypeError && error.message === 'Contact Card store accepts digests only',
  );
});

test('only the idempotency unique constraint becomes a replay result', async () => {
  const store = createContactCardShareStore({
    pool: {
      async query() {
        const error = new Error('unique');
        error.code = '23505';
        error.constraint = 'contact_card_shares_owner_idempotency';
        throw error;
      },
    },
  });
  assert.deepEqual(await store.insertShare(sample), { status: 'idempotency_conflict' });

  const unsafe = createContactCardShareStore({
    pool: {
      async query() {
        const error = new Error('duplicate share id');
        error.code = '23505';
        error.constraint = 'contact_card_shares_pkey';
        throw error;
      },
    },
  });
  await assert.rejects(unsafe.insertShare(sample), (error) => error.constraint === 'contact_card_shares_pkey');
});

test('lookup by token hash maps opaque identifiers and timestamps without exposing a token', async () => {
  let args;
  const store = createContactCardShareStore({
    pool: {
      async query(sql, values) {
        args = { sql, values };
        return {
          rows: [{
            share_id: sample.shareId,
            owner_user_id: sample.ownerUserId,
            subject_type: 'user',
            subject_id: sample.subjectId,
            context: 'personal',
            channel: 'qr',
            organization_id: null,
            created_at: '100',
            expires_at: '200',
            revoked_at: null,
          }],
        };
      },
    },
  });
  const record = await store.findShareByTokenHash(sample.tokenHash);
  assert.deepEqual(args.values, [sample.tokenHash]);
  assert.equal(record.shareId, sample.shareId);
  assert.equal(record.createdAt, 100);
  assert.equal(record.expiresAt, 200);
  assert.equal(record.revokedAt, null);
  assert.equal('token' in record, false);
});

test('revoke is scoped by both owner and share and remains idempotent', async () => {
  let captured;
  const store = createContactCardShareStore({
    pool: {
      async query(sql, values) {
        captured = { sql, values };
        return { rowCount: 1, rows: [] };
      },
    },
  });
  assert.equal(await store.revokeShare({
    ownerUserId: sample.ownerUserId,
    shareId: sample.shareId,
    revokedAt: 300,
  }), true);
  assert.match(captured.sql, /owner_user_id = \$1 AND share_id = \$2/);
  assert.match(captured.sql, /COALESCE\(revoked_at, \$3\)/);
  assert.deepEqual(captured.values, [sample.ownerUserId, sample.shareId, 300]);
});

test('list shares is owner-scoped, active-only, ordered and cursor-paginated', async () => {
  let captured;
  const store = createContactCardShareStore({
    pool: {
      async query(sql, values) {
        captured = { sql, values };
        return { rows: [{
          share_id: sample.shareId,
          owner_user_id: sample.ownerUserId,
          subject_type: 'user',
          subject_id: sample.subjectId,
          context: 'personal',
          channel: 'qr',
          organization_id: null,
          created_at: '100',
          expires_at: '200',
          revoked_at: null,
        }] };
      },
    },
  });
  const cursor = { createdAt: 150, shareId: 'share_previous' };
  const rows = await store.listShares({
    ownerUserId: sample.ownerUserId,
    now: 90,
    limit: 21,
    context: 'personal',
    organizationId: null,
    cursor,
  });
  assert.equal(rows.length, 1);
  assert.match(captured.sql, /owner_user_id = \$1/);
  assert.match(captured.sql, /revoked_at IS NULL/);
  assert.match(captured.sql, /expires_at > \$2/);
  assert.match(captured.sql, /ORDER BY created_at DESC, share_id DESC/);
  assert.deepEqual(captured.values, [sample.ownerUserId, 90, 'personal', null, 150, 'share_previous', 21]);
});
