import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardShareService, ContactCardServiceError } from '../src/contact-card/share-service.js';

const fixedNow = 1_800_000_000_000;
const actor = 'user:opaque/01';
const org = 'org:opaque/02';

function setup(overrides = {}) {
  const records = [];
  const idempotency = new Map();
  const store = {
    async insertShare(record) {
      if (record.idempotencyKeyHash && idempotency.has(record.idempotencyKeyHash)) {
        return { status: 'idempotency_conflict' };
      }
      records.push(record);
      if (record.idempotencyKeyHash) idempotency.set(record.idempotencyKeyHash, record);
      return { status: 'created' };
    },
    async findShareByIdempotency({ idempotencyKeyHash }) {
      return idempotency.get(idempotencyKeyHash) ?? null;
    },
    async listShares({ ownerUserId, now, limit, context, organizationId, cursor }) {
      const filtered = records.filter((record) => record.ownerUserId === ownerUserId && record.revokedAt == null && record.expiresAt > now && record.context === context && record.organizationId === organizationId && (!cursor || record.createdAt < cursor.createdAt || (record.createdAt === cursor.createdAt && record.shareId < cursor.shareId)));
      return filtered.slice(0, limit);
    },
    async findShareByTokenHash(hash) {
      return records.find((record) => record.tokenHash === hash) ?? null;
    },
    async revokeShare({ ownerUserId, shareId, revokedAt }) {
      const record = records.find((item) => item.ownerUserId === ownerUserId && item.shareId === shareId);
      if (!record) return false;
      record.revokedAt = revokedAt;
      return true;
    },
  };
  let id = 0;
  const service = createContactCardShareService({
    store,
    linkBaseUrl: 'https://links.inone.test',
    now: () => fixedNow,
    idFactory: () => `share_${++id}`,
    tokenFactory: () => 'A'.repeat(43),
    authorizeContext: async ({ actorUserId, context, organizationId }) => {
      if (context === 'personal') return { subjectType: 'user', subjectId: actorUserId, organizationId: null };
      if (context === 'business') return { subjectType: 'user', subjectId: actorUserId, organizationId };
      return { subjectType: 'organization', subjectId: organizationId, organizationId };
    },
    clampTtlSeconds: async ({ requestedTtlSeconds }) => requestedTtlSeconds ?? 3600,
    consumeResolveRateLimit: async () => ({ allowed: true }),
    buildResolvedCard: async ({ subjectId, viewer }) => ({
      subject: subjectId,
      viewer,
    }),
    ...overrides,
  });
  return { service, records, store };
}

test('issues a 256-bit token once and persists only its digest', async () => {
  const { service, records } = setup();
  const result = await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'qr' },
    idempotencyKey: '9b8a0f00-0000-4000-8000-000000000001',
  });
  assert.equal(result.token, 'A'.repeat(43));
  assert.equal(result.url, `https://links.inone.test/c/${result.token}`);
  assert.equal(records.length, 1);
  assert.equal(records[0].tokenHash.length, 64);
  assert.equal('token' in records[0], false);
  assert.equal(JSON.stringify(records[0]).includes(result.token), false);
});

test('share without an idempotency key stores neither idempotency digest nor fingerprint', async () => {
  const { service, records } = setup();
  await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'qr' },
  });
  assert.equal(records[0].idempotencyKeyHash, null);
  assert.equal(records[0].requestFingerprint, null);
});

test('idempotency replay never reissues the raw token', async () => {
  const { service } = setup();
  const request = { context: 'personal', channel: 'qr' };
  const key = '9b8a0f00-0000-4000-8000-000000000002';
  await service.issueShare({ actorUserId: actor, request, idempotencyKey: key });
  await assert.rejects(
    service.issueShare({ actorUserId: actor, request, idempotencyKey: key }),
    (error) => error instanceof ContactCardServiceError &&
      error.status === 409 &&
      error.code === 'SHARE_TOKEN_ALREADY_ISSUED' &&
      error.details.shareId === 'share_1',
  );
});

test('idempotency key reuse with a different request is rejected', async () => {
  const { service } = setup();
  const key = '9b8a0f00-0000-4000-8000-000000000003';
  await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'qr' },
    idempotencyKey: key,
  });
  await assert.rejects(
    service.issueShare({
      actorUserId: actor,
      request: { context: 'personal', channel: 'link' },
      idempotencyKey: key,
    }),
    (error) => error.code === 'IDEMPOTENCY_KEY_REUSED' && error.status === 422,
  );
});

test('organization share authorization must return the exact canonical organization subject', async () => {
  const { service, records } = setup({
    authorizeContext: async () => ({ subjectType: 'organization', subjectId: 'org:other', organizationId: org }),
  });
  await assert.rejects(
    service.issueShare({
      actorUserId: actor,
      request: { context: 'organization', channel: 'nfc', organizationId: org },
    }),
    (error) => error.code === 'FORBIDDEN',
  );
  assert.equal(records.length, 0);
});

test('public resolve rate limits before token lookup and returns a minimal viewer projection', async () => {
  let lookedUp = false;
  const { service } = setup({
    store: {
      async insertShare() { return { status: 'created' }; },
      async findShareByIdempotency() { return null; },
      async listShares() { return []; },
      async findShareByTokenHash() { lookedUp = true; return null; },
      async revokeShare() { return false; },
    },
    consumeResolveRateLimit: async () => ({ allowed: false, retryAfterSeconds: 10 }),
  });
  await assert.rejects(
    service.resolveShare({ token: 'A'.repeat(43), trustedClientKey: 'trusted-ip-hash' }),
    (error) => error.status === 429 && error.details.retryAfterSeconds === 10,
  );
  assert.equal(lookedUp, false);
});

test('public resolve returns only a safe card projection and never reveals the token', async () => {
  const { service } = setup();
  const issued = await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'qr' },
  });
  const resolved = await service.resolveShare({
    token: issued.token,
    trustedClientKey: 'trusted-ip-hash',
  });
  assert.equal(resolved.card.subject, actor);
  assert.deepEqual(resolved.card.viewer, {
    isOwner: false,
    inContacts: false,
    canAddToContacts: false,
    canOpenProfile: false,
  });
  assert.equal(JSON.stringify(resolved).includes(issued.token), false);
});

test('optional authenticated resolver identity is passed to the canonical card projector', async () => {
  let projectedViewer = null;
  const { service } = setup({
    buildResolvedCard: async ({ viewerUserId, viewer }) => {
      projectedViewer = { viewerUserId, viewer };
      return { viewer: { isOwner: false, inContacts: false, canAddToContacts: true, canOpenProfile: true } };
    },
  });
  const issued = await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'link' },
  });
  const result = await service.resolveShare({
    token: issued.token,
    trustedClientKey: 'trusted-ip-hash',
    viewerUserId: 'recipient:opaque/03',
  });
  assert.equal(projectedViewer.viewerUserId, 'recipient:opaque/03');
  assert.equal(projectedViewer.viewer, null);
  assert.equal(result.card.viewer.canAddToContacts, true);
});

test('expired and revoked shares resolve to the same unavailable response', async () => {
  const { service, records } = setup();
  const issued = await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'qr' },
  });
  records[0].expiresAt = fixedNow - 1;
  await assert.rejects(
    service.resolveShare({ token: issued.token, trustedClientKey: 'trusted-ip-hash' }),
    (error) => error.status === 404 && error.code === 'CONTACT_CARD_UNAVAILABLE',
  );
  records[0].expiresAt = 'not-a-timestamp';
  records[0].revokedAt = null;
  await assert.rejects(
    service.resolveShare({ token: issued.token, trustedClientKey: 'trusted-ip-hash' }),
    (error) => error.status === 404 && error.code === 'CONTACT_CARD_UNAVAILABLE',
  );
  records[0].expiresAt = fixedNow + 60_000;
  records[0].revokedAt = fixedNow;
  await assert.rejects(
    service.resolveShare({ token: issued.token, trustedClientKey: 'trusted-ip-hash' }),
    (error) => error.status === 404 && error.code === 'CONTACT_CARD_UNAVAILABLE',
  );
});

test('public resolve uses a generic 404 for invalid or unavailable shares', async () => {
  const { service } = setup();
  await assert.rejects(
    service.resolveShare({ token: 'invalid-token', trustedClientKey: 'trusted-ip-hash' }),
    (error) => error.status === 404 && error.code === 'CONTACT_CARD_UNAVAILABLE',
  );
});

test('revoke is owner-scoped by the store adapter contract', async () => {
  const { service, records } = setup();
  const created = await service.issueShare({
    actorUserId: actor,
    request: { context: 'personal', channel: 'link' },
  });
  await service.revokeShare({ actorUserId: actor, shareId: created.share.id });
  assert.notEqual(records[0].revokedAt, null);
});

test('lists active shares with opaque cursor and no token material', async () => {
  const { service } = setup();
  await service.issueShare({ actorUserId: actor, request: { context: 'personal', channel: 'qr' } });
  const page = await service.listShares({ actorUserId: actor, context: 'personal', limit: 10 });
  assert.equal(page.data.length, 1);
  assert.equal(page.data[0].channel, 'qr');
  assert.equal('token' in page.data[0], false);
  assert.equal(page.pagination.hasMore, false);
});

test('rejects malformed share cursors and unauthorized organization listing', async () => {
  const { service } = setup();
  await assert.rejects(
    service.listShares({ actorUserId: actor, context: 'personal', cursor: 'not-a-cursor!' }),
    (error) => error.status === 400 && error.code === 'VALIDATION_FAILED',
  );
  const unauthorized = setup({
    authorizeContext: async () => ({ subjectType: 'organization', subjectId: 'org:other', organizationId: org }),
  });
  await assert.rejects(
    unauthorized.service.listShares({ actorUserId: actor, context: 'organization', organizationId: org }),
    (error) => error.status === 403 && error.code === 'FORBIDDEN',
  );
});
