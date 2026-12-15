import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { createMemoryStore } from '../src/store-memory.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@beta1-owner:inone.test';
const MEMBER = '@beta1-member:inone.test';
const OTHER = '@beta1-other:inone.test';
const ORG = 'org-beta1-media';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00]);
const JSON_HEADERS = { 'content-type': 'application/json' };
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function call(base, method, path, token, body) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? JSON_HEADERS : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}

async function start() {
  const store = createMemoryStore({ pinPepper: PEPPER });
  const srv = createServer({
    defaultOrgAutoJoin: true,
    registrationMode: 'open',
    requirePhone: false,
    pinPepper: PEPPER,
    store,
    objectSecret: 'beta1-test-object-secret-0123456789',
  });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const owner = await ChatClient.create(base, OWNER, 'OWNER_DEVICE', PW);
  const member = await ChatClient.create(base, MEMBER, 'MEMBER_DEVICE', PW);
  const other = await ChatClient.create(base, OTHER, 'OTHER_DEVICE', PW);
  await store.createOrganization({ orgId: ORG, name: 'Beta 1 media', status: 'approved', createdBy: OWNER, createdAt: 1 });
  await store.addOrgMember(ORG, OWNER, 'owner', 2);
  await store.addOrgMember(ORG, MEMBER, 'member', 3);
  return {
    store, srv, base, owner, member, other,
    stop: async () => { await new Promise((resolve) => srv.server.close(resolve)); },
  };
}

async function uploadImage(s, token, kind, orgId = undefined, bytes = PNG) {
  const reservation = await call(s.base, 'POST', '/files', token, {
    kind, size: bytes.length, sha256: sha(bytes), contentType: 'image/png',
    ...(orgId ? { orgId } : {}),
  });
  assert.equal(reservation.status, 200);
  const url = new URL(reservation.json.uploadUrl);
  const uploaded = await fetch(url, {
    method: 'PUT',
    headers: { 'content-length': String(bytes.length) },
    body: bytes,
  });
  assert.equal(uploaded.status, 200);
  assert.equal((await call(s.base, 'POST', `/files/${reservation.json.fileId}/complete`, token, {})).status, 200);
  return reservation.json.fileId;
}

test('avatar mutation is self-only and requires a completed, signed-upload image', async () => {
  const s = await start();
  try {
    const fileId = await uploadImage(s, s.owner.token, 'avatar');
    const saved = await call(s.base, 'PATCH', '/profile/avatar', s.owner.token, { avatarAssetId: fileId });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.avatarAssetId, fileId);
    const profile = await call(s.base, 'GET', '/profile', s.owner.token);
    assert.equal(profile.json.avatarAssetId, fileId);
    const crossAccount = await call(s.base, 'PATCH', '/profile/avatar', s.member.token, { avatarAssetId: fileId });
    assert.equal(crossAccount.status, 409);
    assert.equal((await call(s.base, 'PATCH', '/profile/avatar', s.owner.token, { avatarAssetId: null })).status, 200);
    assert.equal((await call(s.base, 'GET', '/profile', s.owner.token)).json.avatarAssetId, null);
  } finally {
    await s.stop();
  }
});

test('organization cover is owner/admin-only and readable only by organization members', async () => {
  const s = await start();
  try {
    const forbidden = await call(s.base, 'POST', '/files', s.member.token, {
      kind: 'org_cover', orgId: ORG, size: PNG.length, sha256: sha(PNG), contentType: 'image/png',
    });
    assert.equal(forbidden.status, 403);
    const fileId = await uploadImage(s, s.owner.token, 'org_cover', ORG);
    const saved = await call(s.base, 'PATCH', `/orgs/${ORG}/appearance`, s.owner.token, { coverAssetId: fileId });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.coverAssetId, fileId);
    const link = await call(s.base, 'GET', `/files/${fileId}/url`, s.member.token);
    assert.equal(link.status, 200);
    const outsider = await call(s.base, 'GET', `/files/${fileId}/url`, s.other.token);
    assert.equal(outsider.status, 404);
    const memberMutation = await call(s.base, 'PATCH', `/orgs/${ORG}/appearance`, s.member.token, { coverAssetId: null });
    assert.equal(memberMutation.status, 403);
  } finally {
    await s.stop();
  }
});

test('workspace preferences persist, are allowlisted and preserve mandatory modules', async () => {
  const s = await start();
  try {
    const defaults = await call(s.base, 'GET', '/workspace/preferences', s.owner.token);
    assert.equal(defaults.status, 200);
    assert.deepEqual(defaults.json.moduleOrder, ['messages', 'organization', 'profile', 'system_status']);
    const updated = await call(s.base, 'PATCH', '/workspace/preferences', s.owner.token, {
      moduleOrder: ['profile', 'messages', 'system_status', 'organization'],
      hiddenModuleIds: ['system_status'],
    });
    assert.equal(updated.status, 200);
    assert.deepEqual(updated.json.moduleOrder, ['profile', 'messages', 'system_status', 'organization']);
    assert.deepEqual(updated.json.hiddenModuleIds, ['system_status']);
    const readBack = await call(s.base, 'GET', '/workspace/preferences', s.owner.token);
    assert.deepEqual(readBack.json, updated.json);
    const hideMessages = await call(s.base, 'PATCH', '/workspace/preferences', s.owner.token, {
      moduleOrder: ['messages', 'organization', 'profile', 'system_status'],
      hiddenModuleIds: ['messages'],
    });
    assert.equal(hideMessages.status, 400);
    const unknownModule = await call(s.base, 'PATCH', '/workspace/preferences', s.owner.token, {
      moduleOrder: ['messages', 'organization', 'profile', 'crm'],
      hiddenModuleIds: [],
    });
    assert.equal(unknownModule.status, 400);
  } finally {
    await s.stop();
  }
});

test('activity cursor is signed, account-bound and exposes metadata only', async () => {
  const s = await start();
  try {
    for (let i = 0; i < 3; i++) {
      await s.store.activityInsert({
        eventId: `evt-${i}`, userId: OWNER, eventType: 'room_message',
        title: 'New message', summary: 'New activity in conversation',
        targetType: 'room', targetId: 'room-safe', dedupeKey: `room-message-${i}`,
        createdAt: 100 + i,
      });
    }
    const first = await call(s.base, 'GET', '/activity?limit=2', s.owner.token);
    assert.equal(first.status, 200);
    assert.equal(first.json.items.length, 2);
    assert.ok(first.json.nextCursor);
    assert.equal(JSON.stringify(first.json).includes('ciphertext'), false);
    const second = await call(s.base, 'GET', `/activity?limit=2&cursor=${encodeURIComponent(first.json.nextCursor)}`, s.owner.token);
    assert.equal(second.status, 200);
    assert.equal(second.json.items.length, 1);
    const stolenCursor = await call(s.base, 'GET', `/activity?limit=2&cursor=${encodeURIComponent(first.json.nextCursor)}`, s.member.token);
    assert.equal(stolenCursor.status, 400);
    const tampered = first.json.nextCursor.slice(0, -1) + (first.json.nextCursor.endsWith('A') ? 'B' : 'A');
    assert.equal((await call(s.base, 'GET', `/activity?cursor=${encodeURIComponent(tampered)}`, s.owner.token)).status, 400);
  } finally {
    await s.stop();
  }
});
