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

async function start({ rateLimits = {} } = {}) {
  const store = createMemoryStore({ pinPepper: PEPPER });
  const srv = createServer({
    defaultOrgAutoJoin: true,
    registrationMode: 'open',
    requirePhone: false,
    pinPepper: PEPPER,
    store,
    rateLimits,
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

test('audio calls enforce 1:1 membership, caller/callee signaling roles and single active call', async () => {
  const s = await start();
  const roomId = '!beta1-call-room:inone.test';
  const secondRoom = '!beta1-call-room-2:inone.test';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    await s.owner.createRoom(secondRoom, [OWNER, OTHER]);
    const started = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-client-identifier-01',
    });
    assert.equal(started.status, 201);
    const callId = started.json.callId;
    assert.equal(started.json.state, 'ringing');
    assert.equal(started.json.media, 'audio');
    const incoming = await call(s.base, 'GET', '/calls/incoming', s.member.token);
    assert.equal(incoming.status, 200);
    assert.equal(incoming.json.calls.length, 1);
    assert.equal(incoming.json.calls[0].callId, callId);
    assert.equal((await call(s.base, 'GET', '/calls/incoming', s.owner.token)).json.calls.length, 0);
    assert.equal((await call(s.base, 'GET', `/calls/${callId}`, s.member.token)).status, 200);
    assert.equal((await call(s.base, 'GET', `/calls/${callId}`, s.other.token)).status, 404);

    const offer = await call(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'v=0\\r\\n' },
    });
    assert.equal(offer.status, 200);
    assert.equal((await call(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'answer', sdp: 'v=0\\r\\n' },
    })).status, 403);
    const answer = await call(s.base, 'POST', `/calls/${callId}/answer`, s.member.token, {});
    assert.equal(answer.status, 200);
    assert.equal(answer.json.call.state, 'connecting');

    const received = await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, s.member.token);
    assert.equal(received.status, 200);
    assert.equal(received.json.signals.length, 1);
    assert.equal(received.json.signals[0].signal.type, 'offer');
    const busy = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId: secondRoom, media: 'audio', clientCallId: 'call-client-identifier-02',
    });
    assert.equal(busy.status, 409);
    const ended = await call(s.base, 'POST', `/calls/${callId}/end`, s.owner.token, {});
    assert.equal(ended.status, 200);
    assert.equal(ended.json.call.state, 'ended');
    assert.equal((await s.store.activityList(OWNER, null, 10)).some((item) => item.type === 'call_ended'), true);
  } finally {
    await s.stop();
  }
});


test('calls bind the caller and first answering callee to exact authenticated devices', async () => {
  const s = await start();
  const roomId = '!beta1-call-device-binding:inone.test';
  let owner2;
  let member2;
  try {
    owner2 = await ChatClient.loginFromNewDevice(s.base, OWNER, PW, 'OWNER_DEVICE_2', s.owner);
    member2 = await ChatClient.loginFromNewDevice(s.base, MEMBER, PW, 'MEMBER_DEVICE_2', s.member);
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const started = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-device-binding-001',
      callerDeviceId: 'client-forged-device', calleeDeviceId: 'client-forged-callee',
    });
    assert.equal(started.status, 201);
    assert.equal(Object.hasOwn(started.json, 'callerDeviceId'), false);
    assert.equal(Object.hasOwn(started.json, 'calleeDeviceId'), false);
    const callId = started.json.callId;

    const sameDeviceReplay = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-device-binding-001',
    });
    assert.equal(sameDeviceReplay.status, 200);
    const otherDeviceReplay = await call(s.base, 'POST', '/calls', owner2.token, {
      roomId, media: 'audio', clientCallId: 'call-device-binding-001',
    });
    assert.equal(otherDeviceReplay.status, 409);
    assert.equal(otherDeviceReplay.json.code, 'call_device_mismatch');

    const forgedCallerSignal = await call(s.base, 'POST', `/calls/${callId}/signals`, owner2.token, {
      signal: { type: 'offer', sdp: 'v=0\\r\\n' },
    });
    assert.equal(forgedCallerSignal.status, 409);

    const offer = await call(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'v=0\\r\\n' },
    });
    assert.equal(offer.status, 200);

    const answers = await Promise.all([
      call(s.base, 'POST', `/calls/${callId}/answer`, s.member.token, {}),
      call(s.base, 'POST', `/calls/${callId}/answer`, member2.token, {}),
    ]);
    assert.equal(answers.filter((r) => r.status === 200).length, 1);
    assert.equal(answers.filter((r) => r.status === 409 && r.json.code === 'call_answered_elsewhere').length, 1);
    const winner = answers.find((r) => r.status === 200) === answers[0] ? s.member : member2;
    const loser = winner === s.member ? member2 : s.member;

    const retry = await call(s.base, 'POST', `/calls/${callId}/answer`, winner.token, {});
    assert.equal(retry.status, 200);
    const loserRead = await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, loser.token);
    assert.equal(loserRead.status, 409);
    assert.equal(loserRead.json.code, 'call_answered_elsewhere');
    const callerSecondDeviceRead = await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, owner2.token);
    assert.equal(callerSecondDeviceRead.status, 409);
    assert.equal(callerSecondDeviceRead.json.code, 'call_answered_elsewhere');

    const winnerRead = await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, winner.token);
    assert.equal(winnerRead.status, 200);
    assert.equal(winnerRead.json.signals.length, 1);
    assert.equal(winnerRead.json.signals[0].signal.type, 'offer');

    const loserIce = await call(s.base, 'POST', `/calls/${callId}/signals`, loser.token, {
      signal: { type: 'ice', candidate: 'candidate:1 1 UDP 1 127.0.0.1 9 typ host' },
    });
    assert.equal(loserIce.status, 409);
    const secondCallerEnd = await call(s.base, 'POST', `/calls/${callId}/end`, owner2.token, {});
    assert.equal(secondCallerEnd.status, 409);
    assert.equal(secondCallerEnd.json.code, 'call_answered_elsewhere');
    assert.equal((await call(s.base, 'POST', `/calls/${callId}/end`, s.owner.token, {})).status, 200);
  } finally {
    await s.stop();
  }
});

test('revoking a selected call device ends its call and releases both account slots', async () => {
  const s = await start();
  const roomId = '!beta1-call-device-revoke:inone.test';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const started = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-device-revoke-001',
    });
    assert.equal(started.status, 201);
    const callId = started.json.callId;
    assert.equal((await call(s.base, 'POST', `/calls/${callId}/answer`, s.member.token, {})).status, 200);
    const ended = await s.store.revokeDevice(`${MEMBER}|MEMBER_DEVICE`, Date.now());
    assert.equal(ended.length, 1);
    assert.equal(ended[0].state, 'ended');
    const status = await call(s.base, 'GET', `/calls/${callId}`, s.owner.token);
    assert.equal(status.status, 200);
    assert.equal(status.json.call.state, 'ended');
    const next = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-device-revoke-002',
    });
    assert.equal(next.status, 201);
  } finally {
    await s.stop();
  }
});

test('audio call idempotency cannot replay across rooms or after membership revocation', async () => {
  const s = await start();
  const roomId = '!beta1-call-idempotency:inone.test';
  const otherRoomId = '!beta1-call-idempotency-other:inone.test';
  const clientCallId = 'call-idempotency-identifier-01';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    await s.owner.createRoom(otherRoomId, [OWNER, OTHER]);
    const started = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId,
    });
    assert.equal(started.status, 201);

    const reusedForOtherRoom = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId: otherRoomId, media: 'audio', clientCallId,
    });
    assert.equal(reusedForOtherRoom.status, 409);
    assert.equal(reusedForOtherRoom.json.code, 'call_idempotency_conflict');

    s.store.removeRoomMember(roomId, OWNER);
    const replayAfterRevocation = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId,
    });
    assert.equal(replayAfterRevocation.status, 403);

    const nextCallAfterRevocation = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId: otherRoomId, media: 'audio', clientCallId: 'call-idempotency-identifier-02',
    });
    assert.equal(nextCallAfterRevocation.status, 201, 'membership revocation releases both participants from the prior call');
  } finally {
    await s.stop();
  }
});

test('ringing audio call expires and releases both participants', async () => {
  const s = await start();
  const roomId = '!beta1-call-expiry:inone.test';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const started = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-expiry-identifier-01',
    });
    assert.equal(started.status, 201);
    s.srv.advance(46_000);
    const expired = await call(s.base, 'GET', `/calls/${started.json.callId}`, s.owner.token);
    assert.equal(expired.status, 200);
    assert.equal(expired.json.call.state, 'expired');
    assert.equal((await s.store.activityList(MEMBER, null, 10)).some((item) => item.type === 'call_missed'), true);
  } finally {
    await s.stop();
  }
});


test('call creation has independent per-device and per-IP rate limits', async () => {
  const s = await start({ rateLimits: {
    callsPerAccount: [{ windowMs: 60_000, limit: 10 }],
    callsPerDevice: [{ windowMs: 60_000, limit: 1 }],
    callsPerAddress: [{ windowMs: 60_000, limit: 10 }],
  } });
  const roomId = '!beta1-call-rate-device:inone.test';
  let owner2;
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const first = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-rate-device-0001',
    });
    assert.equal(first.status, 201);
    assert.equal((await call(s.base, 'POST', `/calls/${first.json.callId}/end`, s.owner.token, {})).status, 200);

    const sameDevice = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-rate-device-0002',
    });
    assert.equal(sameDevice.status, 429);
    assert.equal(sameDevice.json.code, 'call_device_rate_limited');

    owner2 = await ChatClient.loginFromNewDevice(s.base, OWNER, PW, 'OWNER_RATE_DEVICE_2', s.owner);
    const otherDevice = await call(s.base, 'POST', '/calls', owner2.token, {
      roomId, media: 'audio', clientCallId: 'call-rate-device-0003',
    });
    assert.equal(otherDevice.status, 201, 'a second active device has its own device rate bucket');
  } finally {
    await s.stop();
  }
});

test('call creation IP rate limit applies across accounts on the same client address', async () => {
  const s = await start({ rateLimits: {
    callsPerAccount: [{ windowMs: 60_000, limit: 10 }],
    callsPerDevice: [{ windowMs: 60_000, limit: 10 }],
    callsPerAddress: [{ windowMs: 60_000, limit: 1 }],
  } });
  const roomId = '!beta1-call-rate-ip:inone.test';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const first = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-rate-ip-0000001',
    });
    assert.equal(first.status, 201);
    assert.equal((await call(s.base, 'POST', `/calls/${first.json.callId}/end`, s.owner.token, {})).status, 200);

    const otherAccount = await call(s.base, 'POST', '/calls', s.member.token, {
      roomId, media: 'audio', clientCallId: 'call-rate-ip-0000002',
    });
    assert.equal(otherAccount.status, 429);
    assert.equal(otherAccount.json.code, 'call_ip_rate_limited');
  } finally {
    await s.stop();
  }
});

test('incoming polling and signaling reads/writes enforce per-device rate limits', async () => {
  const s = await start({ rateLimits: {
    incomingCallsPerAccount: [{ windowMs: 60_000, limit: 10 }],
    incomingCallsPerDevice: [{ windowMs: 60_000, limit: 1 }],
    incomingCallsPerAddress: [{ windowMs: 60_000, limit: 100 }],
    callSignalsPerAccount: [{ windowMs: 60_000, limit: 10 }],
    callSignalsPerDevice: [{ windowMs: 60_000, limit: 1 }],
    callSignalsPerAddress: [{ windowMs: 60_000, limit: 100 }],
    callSignalReadsPerDevice: [{ windowMs: 60_000, limit: 1 }],
    callSignalReadsPerAddress: [{ windowMs: 60_000, limit: 100 }],
  } });
  const roomId = '!beta1-call-rate-signal:inone.test';
  try {
    await s.owner.createRoom(roomId, [OWNER, MEMBER]);
    const started = await call(s.base, 'POST', '/calls', s.owner.token, {
      roomId, media: 'audio', clientCallId: 'call-rate-signal-0001',
    });
    assert.equal(started.status, 201);
    const callId = started.json.callId;

    assert.equal((await call(s.base, 'GET', '/calls/incoming', s.member.token)).status, 200);
    const secondPoll = await call(s.base, 'GET', '/calls/incoming', s.member.token);
    assert.equal(secondPoll.status, 429);
    assert.equal(secondPoll.json.code, 'call_device_rate_limited');

    assert.equal((await call(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'v=0\\r\\n' },
    })).status, 200);
    const secondSignal = await call(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'ice', candidate: 'candidate:1 1 UDP 1 127.0.0.1 9 typ host' },
    });
    assert.equal(secondSignal.status, 429);
    assert.equal(secondSignal.json.code, 'call_device_rate_limited');

    assert.equal((await call(s.base, 'POST', `/calls/${callId}/answer`, s.member.token, {})).status, 200);
    assert.equal((await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, s.member.token)).status, 200);
    const secondRead = await call(s.base, 'GET', `/calls/${callId}/signals?after=0`, s.member.token);
    assert.equal(secondRead.status, 429);
    assert.equal(secondRead.json.code, 'call_device_rate_limited');
  } finally {
    await s.stop();
  }
});
