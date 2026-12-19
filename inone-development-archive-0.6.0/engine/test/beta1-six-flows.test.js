import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { createMemoryStore } from '../src/store-memory.js';
import { hashPassword } from '../src/account-rules.js';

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
  const passwordHash = hashPassword(PW);
  for (const [userId, email, nickname] of [
    [OWNER, 'beta1-owner@example.test', 'Beta1Owner'],
    [MEMBER, 'beta1-member@example.test', 'Beta1Member'],
    [OTHER, 'beta1-other@example.test', 'Beta1Other'],
  ]) {
    const created = store.createVerifiedAccount({
      userId, passwordHash, email, nickname, nowMs: Date.now(), joinDefaultOrg: true, locale: 'en',
    });
    assert.equal(created, 'ok');
  }
  const owner = await ChatClient.login(base, OWNER, PW, 'OWNER_DEVICE');
  const member = await ChatClient.login(base, MEMBER, PW, 'MEMBER_DEVICE');
  const other = await ChatClient.login(base, OTHER, PW, 'OTHER_DEVICE');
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
    assert.equal(outsider.status, 403);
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
        targetType: null, targetId: null, dedupeKey: `activity-${i}`,
        createdAt: Date.now() - (3 - i),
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


test('activity feed stops exposing organization events after membership revocation', async () => {
  const s = await start();
  try {
    await s.store.activityInsert({
      eventId: 'evt-general-visible',
      userId: MEMBER,
      eventType: 'room_message',
      title: 'General activity',
      summary: 'Safe metadata only',
      targetType: null,
      targetId: null,
      dedupeKey: 'general-visible',
      createdAt: 400,
    });
    await s.store.activityInsert({
      eventId: 'evt-org-revocation',
      userId: MEMBER,
      eventType: 'organization_profile_changed',
      title: 'Organization profile updated',
      summary: 'Organization appearance changed',
      targetType: 'organization',
      targetId: ORG,
      dedupeKey: 'org-profile-revocation',
      createdAt: 500,
    });
    const before = await call(s.base, 'GET', '/activity', s.member.token);
    assert.equal(before.status, 200);
    assert.equal(before.json.items.length, 2);

    await s.store.removeOrgMember(ORG, MEMBER);
    const after = await call(s.base, 'GET', '/activity?limit=1', s.member.token);
    assert.equal(after.status, 200);
    assert.equal(after.json.items.length, 1, 'revoked target is filtered before applying the page limit');
    assert.equal(after.json.items[0].id, 'evt-general-visible');
    assert.equal(after.json.nextCursor, null);
  } finally {
    await s.stop();
  }
});

test('project read model is linked explicitly to a room and restricted to organization members', async () => {
  const s = await start();
  const roomId = '!beta1-project-room:inone.test';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const created = await call(s.base, 'POST', '/projects', s.owner.token, {
      orgId: ORG, title: 'Beta 1 project', summary: 'Read-only overview', status: 'planned',
      startAt: 1000, dueAt: 2000,
    });
    assert.equal(created.status, 201);
    const projectId = created.json.project.projectId;
    assert.equal((await call(s.base, 'POST', `/rooms/${encodeURIComponent(roomId)}/project`, s.owner.token, { projectId })).status, 200);
    const linked = await call(s.base, 'GET', `/rooms/${encodeURIComponent(roomId)}/project`, s.member.token);
    assert.equal(linked.status, 200);
    assert.equal(linked.json.project.projectId, projectId);
    assert.equal((await call(s.base, 'GET', `/projects/${projectId}`, s.member.token)).status, 200);
    assert.equal((await call(s.base, 'GET', `/projects/${projectId}`, s.other.token)).status, 404);
  } finally {
    await s.stop();
  }
});

test('audio calls fail closed before device identity binding while storage retains guarded 1:1 lifecycle', async () => {
  const s = await start();
  const roomId = '!beta1-call-room:inone.test';
  const secondRoom = '!beta1-call-room-2:inone.test';
  const callId = 'a'.repeat(32);
  const createdAt = Date.now();
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    await s.owner.createRoom(secondRoom, [OWNER, OTHER]);

    const blockedCreate = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-client-identifier-01',
    });
    assert.equal(blockedCreate.status, 503);
    assert.equal(blockedCreate.json.code, 'call_security_not_ready');

    const created = s.store.callCreate({
      callId, roomId, callerId: OWNER, clientCallId: 'call-client-identifier-01',
      createdAt, expiresAt: createdAt + 45_000,
    });
    assert.equal(created.ok, true);
    assert.equal(created.call.state, 'ringing');

    const incoming = await call(s.base, 'GET', '/calls/incoming', s.member.token);
    assert.equal(incoming.status, 200);
    assert.equal(incoming.json.calls.length, 1);
    assert.equal(incoming.json.calls[0].callId, callId);
    assert.equal((await call(s.base, 'GET', '/calls/incoming', s.owner.token)).json.calls.length, 0);
    assert.equal((await call(s.base, 'GET', `/calls/${callId}`, s.member.token)).status, 200);
    assert.equal((await call(s.base, 'GET', `/calls/${callId}`, s.other.token)).status, 404);

    const blockedOffer = await call(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'v=0\\r\\n' },
    });
    assert.equal(blockedOffer.status, 503);
    assert.equal(blockedOffer.json.code, 'call_security_not_ready');
    const blockedSignalRead = await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, s.member.token);
    assert.equal(blockedSignalRead.status, 503);
    const blockedAnswer = await call(s.base, 'POST', `/calls/${callId}/answer`, s.member.token, {});
    assert.equal(blockedAnswer.status, 503);
    assert.equal(blockedAnswer.json.code, 'call_security_not_ready');

    const offer = s.store.callSignalAppend(callId, OWNER, { type: 'offer', sdp: 'v=0\\r\\n' }, createdAt + 1);
    assert.equal(offer.ok, true);
    const wrongRole = s.store.callSignalAppend(callId, OWNER, { type: 'answer', sdp: 'v=0\\r\\n' }, createdAt + 2);
    assert.equal(wrongRole.ok, false);
    assert.equal(wrongRole.reason, 'invalid_role');
    const received = s.store.callSignalsFor(callId, MEMBER, 0);
    assert.equal(received.signals.length, 1);
    assert.equal(received.signals[0].signal.type, 'offer');

    const accepted = s.store.callTransition(callId, MEMBER, 'answer', createdAt + 3);
    assert.equal(accepted.ok, true);
    assert.equal(accepted.call.state, 'connecting');
    const busy = s.store.callCreate({
      callId: 'b'.repeat(32), roomId: secondRoom, callerId: OWNER,
      clientCallId: 'call-client-identifier-02', createdAt: createdAt + 4,
      expiresAt: createdAt + 45_004,
    });
    assert.equal(busy.ok, false);
    assert.equal(busy.reason, 'busy');

    const ended = await call(s.base, 'POST', `/calls/${callId}/end`, s.owner.token, {});
    assert.equal(ended.status, 200);
    assert.equal(ended.json.call.state, 'ended');
    assert.equal((await s.store.activityList(OWNER, null, 10)).some((item) => item.type === 'call_ended'), true);
  } finally {
    await s.stop();
  }
});

test('audio call storage idempotency cannot replay across rooms or after membership revocation', async () => {
  const s = await start();
  const roomId = '!beta1-call-idempotency:inone.test';
  const otherRoomId = '!beta1-call-idempotency-other:inone.test';
  const clientCallId = 'call-idempotency-identifier-01';
  const createdAt = Date.now();
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    await s.owner.createRoom(otherRoomId, [OWNER, OTHER]);
    const started = s.store.callCreate({
      callId: 'c'.repeat(32), roomId, callerId: OWNER, clientCallId,
      createdAt, expiresAt: createdAt + 45_000,
    });
    assert.equal(started.ok, true);

    const reusedForOtherRoom = s.store.callCreate({
      callId: 'd'.repeat(32), roomId: otherRoomId, callerId: OWNER, clientCallId,
      createdAt: createdAt + 1, expiresAt: createdAt + 45_001,
    });
    assert.equal(reusedForOtherRoom.ok, false);
    assert.equal(reusedForOtherRoom.reason, 'idempotency_conflict');

    s.store.removeRoomMember(roomId, OWNER);
    const replayAfterRevocation = s.store.callCreate({
      callId: 'e'.repeat(32), roomId, callerId: OWNER, clientCallId,
      createdAt: createdAt + 2, expiresAt: createdAt + 45_002,
    });
    assert.equal(replayAfterRevocation.ok, false);
    assert.equal(replayAfterRevocation.reason, 'not_member');

    const nextCallAfterRevocation = s.store.callCreate({
      callId: 'f'.repeat(32), roomId: otherRoomId, callerId: OWNER,
      clientCallId: 'call-idempotency-identifier-02',
      createdAt: createdAt + 3, expiresAt: createdAt + 45_003,
    });
    assert.equal(nextCallAfterRevocation.ok, true, 'membership revocation releases both participants from the prior call');
  } finally {
    await s.stop();
  }
});

test('ringing audio call storage expires and releases both participants', async () => {
  const s = await start();
  const roomId = '!beta1-call-expiry:inone.test';
  const callId = '9'.repeat(32);
  const createdAt = Date.now();
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const started = s.store.callCreate({
      callId, roomId, callerId: OWNER, clientCallId: 'call-expiry-identifier-01',
      createdAt, expiresAt: createdAt + 45_000,
    });
    assert.equal(started.ok, true);
    s.srv.advance(46_000);
    const expired = await call(s.base, 'GET', `/calls/${callId}`, s.owner.token);
    assert.equal(expired.status, 200);
    assert.equal(expired.json.call.state, 'expired');
    assert.equal((await s.store.activityList(MEMBER, null, 10)).some((item) => item.type === 'call_missed'), true);
  } finally {
    await s.stop();
  }
});
