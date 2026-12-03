import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardHttpApi } from '../src/contact-card/http-api.js';
import { ContactCardServiceError } from '../src/contact-card/share-service.js';

function setup(overrides = {}) {
  const calls = [];
  const shareService = {
    async issueShare(input) { calls.push(['issue', input]); return { share: { id: 'share_1' }, token: 'A'.repeat(43), url: 'https://links.inone.test/c/token' }; },
    async listShares(input) { calls.push(['list', input]); return { data: [], pagination: { hasMore: false } }; },
    async resolveShare(input) { calls.push(['resolve', input]); if (input.token === 'invalid') throw new ContactCardServiceError(404, 'CONTACT_CARD_UNAVAILABLE'); return { card: { displayName: 'Public Card' }, share: { context: 'personal', channel: 'qr', expiresAt: new Date(1_900_000_000_000).toISOString() } }; },
    async revokeShare(input) { calls.push(['revoke', input]); return { revoked: true }; },
  };
  const api = createContactCardHttpApi({
    shareService,
    buildMyCard: async input => { calls.push(['me', input]); return { displayName: 'Owner', viewer: { isOwner: true } }; },
    buildSubjectCard: async input => { calls.push(['subject', input]); return { displayName: 'Subject' }; },
    addToContacts: async input => { calls.push(['add', input]); return { contactId: 'contact_1', alreadyExisted: false }; },
    getTrustedClientKey: async meta => { calls.push(['trusted', meta]); return 'trusted-ip-key'; },
    isFeatureEnabled: async () => true,
    ...overrides,
  });
  return { api, calls };
}

test('public resolve is handled without a session and uses server-derived rate-limit identity', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'POST',
    url: '/contact-cards/resolve',
    body: { token: 'A'.repeat(43) },
    headers: { authorization: 'ignored by this public route' },
    requestMeta: { socketRemoteAddress: '198.51.100.7' },
  });
  assert.equal(result.status, 200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(calls.find(x => x[0] === 'resolve')[1].trustedClientKey, 'trusted-ip-key');
  assert.equal(calls.find(x => x[0] === 'resolve')[1].viewerUserId, undefined);
});

test('resolve maps invalid and unavailable shares to the same no-store 404', async () => {
  const { api } = setup();
  const result = await api({ method: 'POST', url: '/contact-cards/resolve', body: { token: 'invalid' } });
  assert.equal(result.status, 404);
  assert.deepEqual(result.body, {
    statusCode: 404,
    error: 'CONTACT_CARD_UNAVAILABLE',
    message: 'Contact card unavailable',
  });
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('authenticated routes require the session identity, never a caller-supplied identity', async () => {
  const { api, calls } = setup();
  const unauthenticated = await api({ method: 'GET', url: '/contact-cards/me?userId=attacker' });
  assert.equal(unauthenticated.status, 401);
  const result = await api({
    method: 'GET',
    url: '/contact-cards/me?context=personal',
    session: { userId: 'canonical-user' },
    body: { userId: 'attacker' },
  });
  assert.equal(result.status, 200);
  assert.equal(calls.find(x => x[0] === 'me')[1].actorUserId, 'canonical-user');
});

test('share creation passes the session owner and idempotency key', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'POST',
    url: '/contact-cards/shares',
    session: { userId: 'owner-user' },
    headers: { 'Idempotency-Key': 'contact-card-idem-key-001' },
    body: { context: 'personal', channel: 'qr' },
  });
  assert.equal(result.status, 201);
  assert.equal(calls.find(x => x[0] === 'issue')[1].actorUserId, 'owner-user');
  assert.equal(calls.find(x => x[0] === 'issue')[1].idempotencyKey, 'contact-card-idem-key-001');
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('share listing defaults to personal and preserves cursor pagination', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'GET',
    url: '/contact-cards/shares?limit=15&cursor=opaque-cursor',
    session: { userId: 'owner-user' },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(calls.find(x => x[0] === 'list')[1], {
    actorUserId: 'owner-user',
    context: 'personal',
    organizationId: null,
    limit: 15,
    cursor: 'opaque-cursor',
  });
});

test('share revocation is owner-scoped and returns a non-cacheable 204', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'DELETE',
    url: '/contact-cards/shares/share_1',
    session: { userId: 'owner-user' },
  });
  assert.equal(result.status, 204);
  assert.equal(result.body, null);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(calls.find(x => x[0] === 'revoke')[1].actorUserId, 'owner-user');
});

test('adding a subject to contacts does not grant message permission', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'PUT',
    url: '/contacts/user/subject_1',
    session: { userId: 'owner-user' },
    headers: { 'Idempotency-Key': 'contact-card-idem-key-002' },
    body: { source: 'qr' },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { contactId: 'contact_1', inContacts: true, alreadyExisted: false });
  assert.equal('canMessage' in result.body, false);
  assert.equal(calls.find(x => x[0] === 'add')[1].actorUserId, 'owner-user');
});

test('feature flag fails closed and all Contact Card responses are no-store', async () => {
  const { api } = setup({ isFeatureEnabled: async () => false });
  const result = await api({
    method: 'POST',
    url: '/contact-cards/shares',
    session: { userId: 'owner-user' },
    body: { context: 'personal', channel: 'qr' },
  });
  assert.equal(result.status, 403);
  assert.equal(result.body.error, 'FEATURE_DISABLED');
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('unrelated paths are left for the canonical engine router', async () => {
  const { api } = setup();
  assert.deepEqual(await api({ method: 'GET', url: '/profile/me' }), { handled: false });
});

test('fails closed when trusted client identity cannot be derived', async () => {
  const { api } = setup({
    getTrustedClientKey: async () => { throw new Error('untrusted proxy metadata'); },
  });
  const result = await api({
    method: 'POST',
    url: '/contact-cards/resolve',
    body: { token: 'A'.repeat(43) },
  });
  assert.equal(result.status, 503);
  assert.equal(result.body.error, 'RESOLVE_RATE_LIMIT_UNAVAILABLE');
  assert.equal(result.headers['cache-control'], 'no-store');
});
