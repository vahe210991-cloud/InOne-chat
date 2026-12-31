import { createHash, randomBytes, generateKeyPairSync, createSign } from 'node:crypto';
// Управление организацией (шаг 5.4): владелец меняет роли; владелец и администратор добавляют и удаляют участников;
// выход из организации снимает доступ к её комнатам; владелец с комнатами не выходит.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';
import { createMemoryStore } from '../src/store-memory.js';
import { createStore } from '../src/store.js';

const PEPPER = randomBytes(24).toString('hex');
const DOCS = 'test-docs-secret-0123456789-abcdefgh';
const ANNA = '@anna-mgmt:inone.test';
const BORIS = '@boris-mgmt:inone.test';
const CAROL = '@carol-mgmt:inone.test';
const DAVE = '@dave-mgmt:inone.test';
const EVE = '@eve-mgmt:inone.test';
const ORG = 'org-manage';
const enc = encodeURIComponent;
const JSON_HEADERS = { 'content-type': 'application/json' };

async function start() {
  const db = await storeForTest(PEPPER);
  const store = db?.store ?? createMemoryStore({ pinPepper: PEPPER });
  const srv = createServer({ defaultOrgAutoJoin: true, registrationMode: 'open', requirePhone: false, pinPepper: PEPPER, store, docsSecret: DOCS });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const users = {};
  for (const [name, id] of [['anna', ANNA], ['boris', BORIS], ['carol', CAROL], ['dave', DAVE], ['eve', EVE]]) {
    users[name] = await ChatClient.create(base, id, `${name}-PHONE`, PW);
  }
  await store.createOrganization({ orgId: ORG, name: 'Управление', status: 'approved', createdBy: ANNA, createdAt: 1 });
  await store.addOrgMember(ORG, ANNA, 'owner', 2);
  await store.addOrgMember(ORG, BORIS, 'admin', 3);
  await store.addOrgMember(ORG, CAROL, 'member', 4);
  return { srv, base, store, users, ...users, stop: async () => { await new Promise((r) => srv.server.close(r)); await db?.close(); } };
}

async function call(base, method, p, token, body) {
  const res = await fetch(base + p, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? JSON_HEADERS : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

test('добавлять участников могут владелец и администратор; обычный участник — нет; администратор добавляет только обычных', async () => {
  const s = await start();
  try {
    const byMember = await call(s.base, 'POST', `/orgs/${ORG}/members`, s.carol.token, { userId: DAVE });
    assert.equal(byMember.status, 403, 'обычный участник не добавляет');
    assert.equal(byMember.json.code, 'org_role_required');
    const adminAsAdmin = await call(s.base, 'POST', `/orgs/${ORG}/members`, s.boris.token, { userId: DAVE, role: 'admin' });
    assert.equal(adminAsAdmin.status, 403, 'администратор не назначает администраторов');
    const adminAddsMember = await call(s.base, 'POST', `/orgs/${ORG}/members`, s.boris.token, { userId: DAVE });
    assert.equal(adminAddsMember.status, 200, 'администратор добавляет обычного участника');
    const ownerAddsAdmin = await call(s.base, 'POST', `/orgs/${ORG}/members`, s.anna.token, { userId: EVE, role: 'admin' });
    assert.equal(ownerAddsAdmin.status, 200, 'владелец назначает администратора при добавлении');
    const again = await call(s.base, 'POST', `/orgs/${ORG}/members`, s.anna.token, { userId: DAVE });
    assert.equal(again.status, 409, 'повторное добавление отклоняется');
  } finally {
    await s.stop();
  }
});

test('менять роли может только владелец; последнего владельца понизить нельзя', async () => {
  const s = await start();
  try {
    const byAdmin = await call(s.base, 'POST', `/orgs/${ORG}/members/${enc(CAROL)}/role`, s.boris.token, { role: 'admin' });
    assert.equal(byAdmin.status, 403, 'администратор роли не меняет');
    const promoted = await call(s.base, 'POST', `/orgs/${ORG}/members/${enc(CAROL)}/role`, s.anna.token, { role: 'admin' });
    assert.equal(promoted.status, 200, 'владелец меняет роль');
    const lastOwner = await call(s.base, 'POST', `/orgs/${ORG}/members/${enc(ANNA)}/role`, s.anna.token, { role: 'member' });
    assert.equal(lastOwner.status, 409, 'последнего владельца не понизить');
    assert.equal(lastOwner.json.code, 'last_owner');
    await call(s.base, 'POST', `/orgs/${ORG}/members/${enc(BORIS)}/role`, s.anna.token, { role: 'owner' });
    const demoteSelf = await call(s.base, 'POST', `/orgs/${ORG}/members/${enc(ANNA)}/role`, s.anna.token, { role: 'member' });
    assert.equal(demoteSelf.status, 200, 'при втором владельце понижение возможно');
  } finally {
    await s.stop();
  }
});


test('параллельное самопонижение двух владельцев не оставляет организацию без владельца', async () => {
  const s = await start();
  try {
    await s.store.setOrgMemberRole(ORG, BORIS, 'owner');
    const results = await Promise.all([
      call(s.base, 'POST', `/orgs/${ORG}/members/${enc(ANNA)}/role`, s.anna.token, { role: 'member' }),
      call(s.base, 'POST', `/orgs/${ORG}/members/${enc(BORIS)}/role`, s.boris.token, { role: 'member' }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await s.store.countOrgOwners(ORG), 1, 'после гонки ровно один владелец');
    const actions = await s.store.listAdminActions(ORG);
    assert.equal(actions.filter((a) => a.action === 'role_change').length, 1, 'успешное изменение и аудит зафиксированы ровно один раз');
  } finally {
    await s.stop();
  }
});

test('ошибка записи admin audit откатывает изменение роли и удаление участника', async (t) => {
  const db = await storeForTest(PEPPER);
  if (!db?.pool || !db?.store) {
    t.skip('PostgreSQL test database is not configured');
    return;
  }
  const orgId = `org-audit-rollback-${randomBytes(6).toString('hex')}`;
  const owner = `@owner-${randomBytes(5).toString('hex')}:inone.test`;
  const member = `@member-${randomBytes(5).toString('hex')}:inone.test`;
  try {
    await db.store.addAccount(owner, 'test-password-hash');
    await db.store.addAccount(member, 'test-password-hash');
    await db.store.createOrganization({ orgId, name: 'Audit rollback', status: 'approved', createdBy: owner, createdAt: 1 });
    await db.store.addOrgMember(orgId, owner, 'owner', 2);
    await db.store.addOrgMember(orgId, member, 'owner', 3);
    const failingStore = createStore({
      pool: db.pool, pinPepper: PEPPER,
      testHooks: { beforeAdminActionInsert() { throw new Error('injected admin audit failure'); } },
    });
    await assert.rejects(
      failingStore.changeOrgMemberRoleAtomic({ orgId, actor: owner, target: member, role: 'member', at: 4 }),
      /injected admin audit failure/,
    );
    assert.equal(await db.store.orgRoleOf(orgId, member), 'owner', 'понижение откатилось');
    await assert.rejects(
      failingStore.removeOrgMemberAtomic({ orgId, actor: owner, target: member, action: 'member_remove', at: 5 }),
      /injected admin audit failure/,
    );
    assert.equal(await db.store.orgRoleOf(orgId, member), 'owner', 'удаление участника откатилось');
  } finally {
    await db.pool.query('DELETE FROM admin_action_log WHERE org_id = $1', [orgId]);
    await db.pool.query('DELETE FROM room_members WHERE room_id IN (SELECT room_id FROM rooms WHERE org_id = $1)', [orgId]);
    await db.pool.query('DELETE FROM rooms WHERE org_id = $1', [orgId]);
    await db.pool.query('DELETE FROM org_members WHERE org_id = $1', [orgId]);
    await db.pool.query('DELETE FROM organizations WHERE org_id = $1', [orgId]);
    await db.pool.query('DELETE FROM accounts WHERE user_id = ANY($1::text[])', [[owner, member]]);
    await db.close();
  }
});

test('выход и удаление участника создают purge operation и не сообщают об удалении до MLS Commit и device ACK', async () => {
  const s = await start();
  try {
    const room = '!mgmt-room:inone.test';
    const created = await call(s.base, 'POST', '/rooms', s.anna.token, { roomId: room, orgId: ORG, members: [CAROL] });
    assert.equal(created.status, 200, 'владелец создаёт комнату организации с участником');
    const [ownerDevice] = await s.store.devicesOfUser(ANNA);
    const initializedMls = await s.store.mlsApplyCommit(room, 0, {
      senderId: ANNA, deviceId: ownerDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('test-initial-commit'), welcomes: [],
      changes: { adds: [], removes: [], removeDevices: [] },
    }, Date.now());
    assert.equal(initializedMls.ok, true);
    const rawAddition = await call(
      s.base, 'POST', `/rooms/${enc(room)}/members`, s.anna.token, { userId: DAVE },
    );
    assert.equal(rawAddition.status, 409, 'raw server membership addition cannot bypass MLS');
    assert.equal(rawAddition.json.code, 'mls_commit_required');
    assert.equal((await s.store.getRoom(room)).members.includes(DAVE), false);
    const rawRemoval = await call(
      s.base, 'DELETE', `/rooms/${enc(room)}/members/${enc(CAROL)}`, s.anna.token,
    );
    assert.equal(rawRemoval.status, 409, 'raw server membership deletion cannot bypass MLS');
    assert.equal(rawRemoval.json.code, 'mls_commit_required');
    assert.equal((await s.store.getRoom(room)).members.includes(CAROL), true);
    const left = await call(s.base, 'POST', `/orgs/${ORG}/leave`, s.carol.token, {});
    assert.equal(left.status, 202, 'выход только ставит протокол очистки в ожидание MLS Commit');
    assert.equal(left.json.state, 'awaiting_mls');
    assert.equal(left.json.left, false, 'сервер не сообщает об успешном выходе до подтверждений');
    const concurrentStoreWrite = await s.store.appendRoomEvent(
      room, CAROL, 'm.room.message', { body: 'must not be persisted' }, Date.now(),
    );
    assert.deepEqual(
      concurrentStoreWrite,
      { state: 'org_purge_pending' },
      'the storage transaction itself rejects writes after purge creation',
    );
    assert.equal(
      (await s.store.roomEventRows(room, 0)).length,
      0,
      'a rejected write leaves no room event behind',
    );
    const blockedHistory = await call(s.base, 'GET', `/rooms/${enc(room)}/events`, s.carol.token);
    assert.equal(blockedHistory.status, 403, 'purge immediately blocks room history');
    assert.equal(blockedHistory.json.code, 'org_purge_pending');
    const membershipEpoch = await call(s.base, 'GET', `/mls/groups/${enc(room)}/epoch`, s.carol.token);
    assert.equal(membershipEpoch.status, 200, 'purge allows only the MLS epoch needed for membership reconciliation');
    const membershipCommits = await call(s.base, 'GET', `/mls/groups/${enc(room)}/commits?since=0`, s.carol.token);
    assert.equal(membershipCommits.status, 200, 'purge allows membership Commit history without room events');
    assert.ok(Array.isArray(membershipCommits.json.commits));
    const blockedMlsMessage = await call(s.base, 'POST', `/mls/groups/${enc(room)}/messages`, s.carol.token, { message: 'not allowed' });
    assert.equal(blockedMlsMessage.status, 403, 'purge continues to block MLS application messages');
    assert.equal(blockedMlsMessage.json.code, 'org_purge_pending');
    const blockedUpload = await call(s.base, 'POST', '/files', s.carol.token, { roomId: room });
    assert.equal(blockedUpload.status, 403, 'purge blocks new organization-room file uploads');
    assert.equal(blockedUpload.json.code, 'org_purge_pending');
    const myRooms = await call(s.base, 'GET', '/rooms/mine', s.carol.token);
    assert.equal(myRooms.status, 200);
    assert.equal(myRooms.json.rooms.some((item) => item.roomId === room), false, 'purging organization rooms disappear from the normal room list');
    const selfRemovalAttempt = await call(s.base, 'POST', `/mls/groups/${enc(room)}/commits`, s.carol.token, { changes: { removes: [CAROL], adds: [] } });
    assert.notEqual(selfRemovalAttempt.status, 403, 'the narrow MLS self-removal path remains reachable');
    assert.equal((await call(s.base, 'POST', `/orgs/${ORG}/members`, s.anna.token, { userId: EVE, role: 'owner' })).status, 200, 'владелец назначает второго владельца');
    const ownerLeaves = await call(s.base, 'POST', `/orgs/${ORG}/leave`, s.anna.token, {});
    assert.equal(ownerLeaves.status, 409, 'владелец с комнатами не выходит');
    assert.equal(ownerLeaves.json.code, 'owns_rooms');
    assert.equal((await call(s.base, 'POST', `/orgs/${ORG}/members`, s.anna.token, { userId: DAVE })).status, 200, 'владелец добавляет обычного участника');
    const adminRemovesOwner = await call(s.base, 'DELETE', `/orgs/${ORG}/members/${enc(ANNA)}`, s.boris.token);
    assert.equal(adminRemovesOwner.status, 403, 'администратор не удаляет владельца');
    const adminRemovesMember = await call(s.base, 'DELETE', `/orgs/${ORG}/members/${enc(DAVE)}`, s.boris.token);
    assert.equal(adminRemovesMember.status, 202, 'администратор запускает тот же протокол очистки');
    assert.equal(adminRemovesMember.json.state, 'awaiting_mls');
    assert.equal(adminRemovesMember.json.removed, false, 'удаление не объявляется завершённым преждевременно');
  } finally {
    await s.stop();
  }
});

test('organization purge blocks room-scoped MLS KeyPackage claims', async () => {
  const s = await start();
  try {
    await s.store.addOrgMember(ORG, DAVE, 'member', 5);
    const room = '!purge-key-package-claim:inone.test';
    const createdRoom = await call(
      s.base, 'POST', '/rooms', s.anna.token,
      { roomId: room, orgId: ORG, members: [CAROL] },
    );
    assert.equal(createdRoom.status, 200, 'the target is a member of an organization room');
    const granted = await call(
      s.base, 'POST', `/rooms/${enc(room)}/capabilities`, s.anna.token,
      { userId: CAROL, capabilities: ['invite_members'] },
    );
    assert.equal(granted.status, 200, 'the target has permission to claim room KeyPackages before purge');

    const operationId = randomBytes(18).toString('base64url');
    const operation = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: BORIS, target: CAROL, action: 'member_remove', operationId, at: 6,
    });
    assert.equal(operation.ok, true, 'the target purge is active for the room');

    const claim = await call(
      s.base, 'POST', `/mls/key-packages/${enc(DAVE)}/claims`, s.carol.token,
      { claimId: 'claim-id-0123456789', roomId: room },
    );
    assert.equal(claim.status, 403, 'a purging member cannot reserve KeyPackages for an organization room');
    assert.equal(claim.json.code, 'org_purge_pending');
  } finally {
    await s.stop();
  }
});

test('room creation and public open-join cannot add a member after organization purge starts', async () => {
  const s = await start();
  try {
    const room = '!purge-open-join:inone.test';
    const created = await s.store.createRoom(room, ANNA, [ANNA], { orgId: ORG });
    assert.equal(created, true);
    await s.store.setRoomSettings(room, { visibility: 'public', joinPolicy: 'open' });

    const operationId = randomBytes(18).toString('base64url');
    const operation = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: ANNA, target: CAROL, action: 'member_remove', operationId, at: 10,
    });
    assert.equal(operation.ok, true);

    const createdWithPurgingMember = await s.store.createRoom(
      '!purge-new-room:inone.test', ANNA, [ANNA, CAROL], { orgId: ORG },
    );
    assert.deepEqual(
      createdWithPurgingMember,
      { status: 'org_purge_pending', userId: CAROL },
      'new room creation rejects every purging initial member inside the storage transaction',
    );

    const joined = await s.store.joinPublicRoomOpen({
      roomId: room, userId: CAROL, maxMembers: 20,
    });
    assert.deepEqual(
      joined,
      { status: 'org_purge_pending' },
      'public open-join rejects a purging member inside the storage transaction',
    );
    assert.equal((await s.store.getRoom(room)).members.includes(CAROL), false);

    const [ownerDevice] = await s.store.devicesOfUser(ANNA);
    const mlsAdd = await s.store.mlsApplyCommit(room, 0, {
      senderId: ANNA,
      deviceId: ownerDevice.deviceId,
      clientOperationId: null,
      requestFingerprint: null,
      keyPackageClaimId: null,
      joinRequestUserId: null,
      commit: Buffer.from('test-commit-payload'),
      welcomes: [],
      changes: { adds: [CAROL], removes: [], removeDevices: [] },
    }, 11);
    assert.deepEqual(
      mlsAdd,
      { ok: false, reason: 'org_purge_pending', epoch: 0 },
      'the canonical MLS Add Commit transaction also rejects a purging target',
    );
    assert.equal((await s.store.getRoom(room)).members.includes(CAROL), false);
  } finally {
    await s.stop();
  }
});

test('organization purge revokes stale room access inherited through an organization link', async () => {
  const s = await start();
  try {
    const linkedOrg = 'org-linked-purge-test';
    await s.store.createOrganization({
      orgId: linkedOrg, name: 'Linked organization', status: 'approved',
      createdBy: EVE, createdAt: 5,
    });
    await s.store.addOrgMember(linkedOrg, EVE, 'owner', 6);

    const proposed = await call(
      s.base, 'POST', `/orgs/${ORG}/links`, s.anna.token, { targetOrgId: linkedOrg },
    );
    assert.equal(proposed.status, 200);
    const accepted = await call(
      s.base, 'POST', `/orgs/${linkedOrg}/links/${proposed.json.linkId}/accept`, s.eve.token,
    );
    assert.equal(accepted.status, 200);

    const room = '!linked-purge-room:inone.test';
    const created = await call(
      s.base, 'POST', '/rooms', s.eve.token,
      { roomId: room, orgId: linkedOrg, members: [CAROL] },
    );
    assert.equal(created.status, 200);
    const before = await call(s.base, 'GET', `/rooms/${enc(room)}/members`, s.carol.token);
    assert.equal(before.status, 200, 'active organization link grants room access');

    const operation = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: ANNA, target: CAROL, action: 'member_remove',
      operationId: randomBytes(18).toString('base64url'), at: 10,
    });
    assert.equal(operation.ok, true);
    const initiated = await s.store.listInitiatedOrgPurges(ANNA);
    assert.ok(initiated[0].roomIds.includes(room), 'purge snapshot includes rooms accessible only through the revoked organization link');

    const epoch = await call(s.base, 'GET', `/mls/groups/${enc(room)}/epoch`, s.carol.token);
    assert.equal(epoch.status, 200, 'target device may read the MLS epoch needed for its own removal Commit');
    const selfRemoval = await call(
      s.base, 'POST', `/mls/groups/${enc(room)}/commits`, s.carol.token,
      {
        epoch: epoch.json.epoch,
        clientOperationId: randomBytes(18).toString('base64url'),
        commit: Buffer.from('linked-room-self-removal').toString('base64'),
        changes: { adds: [], removes: [CAROL] },
      },
    );
    assert.equal(selfRemoval.status, 200, 'target device can submit its own MLS Remove Commit for a linked room');
    const advanced = await s.store.advanceOrgPurgeAfterMls({
      operationId: operation.operationId, actor: ANNA, at: 11,
    });
    assert.equal(advanced.ok, true);
    assert.equal(advanced.state, 'awaiting_device_purge');

    const after = await call(s.base, 'GET', `/rooms/${enc(room)}/members`, s.carol.token);
    assert.equal(after.status, 403, 'the linked room remains blocked while its MLS removal is pending');
    assert.equal(after.json.code, 'org_purge_pending');
    const myRooms = await call(s.base, 'GET', '/rooms/mine', s.carol.token);
    assert.equal(myRooms.json.rooms.some((item) => item.roomId === room), false);
  } finally {
    await s.stop();
  }
});

test('purge ledger retains a revoked device tombstone instead of silently excluding its local data', async () => {
  const s = await start();
  try {
    const [device] = await s.store.devicesOfUser(CAROL);
    assert.ok(device);
    const deviceKey = `${CAROL}|${device.deviceId}`;
    await s.store.revokeDevice(deviceKey);

    const operationId = randomBytes(18).toString('base64url');
    const created = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: ANNA, target: CAROL, action: 'member_remove', operationId, at: 20,
    });
    assert.equal(created.ok, true);
    assert.equal(created.deviceCount, 1, 'revoked devices remain in the immutable purge snapshot');

    const advanced = await s.store.advanceOrgPurgeAfterMls({ operationId, actor: ANNA, at: 21 });
    assert.equal(advanced.state, 'awaiting_device_purge', 'an unreachable revoked device must not be counted as erased');
    const pending = await s.store.listPendingOrgPurgesForDevice(deviceKey, 22);
    assert.equal(pending.length, 1, 'the durable tombstone remains assigned to the revoked device');
    assert.equal(pending[0].operationId, operationId);
  } finally {
    await s.stop();
  }
});

test('MLS storage scope is server-derived, membership-checked and separates personal from organization rooms', async () => {
  const s = await start();
  try {
    const orgRoom = '!org-storage-scope:inone.test';
    const personalRoom = '!personal-storage-scope:inone.test';
    const createdOrgRoom = await call(
      s.base, 'POST', '/rooms', s.anna.token,
      { roomId: orgRoom, orgId: ORG, members: [CAROL] },
    );
    assert.equal(createdOrgRoom.status, 200);
    const createdPersonalRoom = await call(
      s.base, 'POST', '/rooms', s.anna.token,
      { roomId: personalRoom, members: [CAROL] },
    );
    assert.equal(createdPersonalRoom.status, 200);

    const organizationScope = await call(
      s.base, 'GET', `/mls/groups/${enc(orgRoom)}/storage-scope?orgId=org-attacker-controlled`,
      s.carol.token,
    );
    assert.equal(organizationScope.status, 200);
    assert.deepEqual(organizationScope.json, {
      roomId: orgRoom,
      scope: { type: 'organization', orgId: ORG },
    }, 'scope is derived from the persisted server room, not caller input');

    const personalScope = await call(
      s.base, 'GET', `/mls/groups/${enc(personalRoom)}/storage-scope`,
      s.carol.token,
    );
    assert.equal(personalScope.status, 200);
    assert.deepEqual(personalScope.json, {
      roomId: personalRoom,
      scope: { type: 'personal' },
    });

    const outsider = await call(
      s.base, 'GET', `/mls/groups/${enc(orgRoom)}/storage-scope`,
      s.dave.token,
    );
    assert.equal(outsider.status, 404, 'non-members cannot probe room storage scope');

    const removal = await call(
      s.base, 'DELETE', `/orgs/${ORG}/members/${enc(CAROL)}`,
      s.anna.token,
    );
    assert.equal(removal.status, 202);
    const revokedScope = await call(
      s.base, 'GET', `/mls/groups/${enc(orgRoom)}/storage-scope`,
      s.carol.token,
    );
    assert.equal(revokedScope.status, 403);
    assert.equal(revokedScope.json.code, 'org_purge_pending');
  } finally {
    await s.stop();
  }
});

test('organization purge blocks organization-level member, settings and membership-list routes', async () => {
  const s = await start();
  try {
    const removal = await call(
      s.base, 'DELETE', `/orgs/${ORG}/members/${enc(CAROL)}`, s.anna.token,
    );
    assert.equal(removal.status, 202);

    const members = await call(s.base, 'GET', `/orgs/${ORG}/members`, s.carol.token);
    assert.equal(members.status, 403);
    assert.equal(members.json.code, 'org_purge_pending');

    const settings = await call(s.base, 'GET', `/orgs/${ORG}/settings`, s.carol.token);
    assert.equal(settings.status, 403);
    assert.equal(settings.json.code, 'org_purge_pending');

    const mine = await call(s.base, 'GET', '/orgs/mine', s.carol.token);
    assert.equal(mine.status, 200);
    assert.equal(mine.json.orgs.some((item) => item.orgId === ORG), false,
      'the purging organization is hidden from the target account membership list');
  } finally {
    await s.stop();
  }
});

test('self-leave storage-scope recovery is limited to assigned devices and closes after MLS completion', async () => {
  const s = await start();
  try {
    const room = '!self-leave-storage-scope:inone.test';
    const created = await call(
      s.base, 'POST', '/rooms', s.anna.token,
      { roomId: room, orgId: ORG, members: [ANNA, CAROL] },
    );
    assert.equal(created.status, 200);
    const [ownerDevice] = await s.store.devicesOfUser(ANNA);
    const initialized = await s.store.mlsApplyCommit(room, 0, {
      senderId: ANNA, deviceId: ownerDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('initial-self-leave-room'), welcomes: [],
      changes: { adds: [], removes: [], removeDevices: [] },
    }, Date.now());
    assert.equal(initialized.ok, true);

    const leave = await call(
      s.base, 'POST', `/orgs/${ORG}/leave`, s.carol.token, {},
    );
    assert.equal(leave.status, 202);
    assert.equal(leave.json.state, 'awaiting_mls');

    const assignedScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, s.carol.token,
    );
    assert.equal(assignedScope.status, 200,
      'the initiating device needs its existing organization SQLCipher scope to commit self-removal');
    assert.deepEqual(assignedScope.json.scope, { type: 'organization', orgId: ORG });

    const lateDevice = await ChatClient.loginFromNewDevice(
      s.base, CAROL, PW, 'CAROL-SELF-LEAVE-LATE-DEVICE', s.carol,
    );
    const lateDeviceScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, lateDevice.token,
    );
    assert.equal(lateDeviceScope.status, 403,
      'a device approved after the purge snapshot has no storage-scope exception');

    const [carolDevice] = await s.store.devicesOfUser(CAROL);
    const removalCommit = await s.store.mlsApplyCommit(room, 1, {
      senderId: CAROL, deviceId: carolDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('self-leave-remove-commit'), welcomes: [],
      changes: { adds: [], removes: [CAROL], removeDevices: [] },
    }, Date.now());
    assert.equal(removalCommit.ok, true);

    const recoveryScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, s.carol.token,
    );
    assert.equal(recoveryScope.status, 200,
      'assigned device may resolve only snapshot metadata after a partial self-removal Commit');

    const completed = await call(
      s.base, 'POST', `/org-purges/${leave.json.operationId}/mls-complete`, s.carol.token,
    );
    assert.equal(completed.status, 200);
    const closedScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, s.carol.token,
    );
    assert.equal(closedScope.status, 403,
      'the self-leave scope exception closes after MLS removal completes');
  } finally {
    await s.stop();
  }
});

test('organization purge blocks room metadata and previously issued file URLs through alternate routes', async () => {
  const s = await start();
  try {
    const room = '!purge-alternate-file-access:inone.test';
    const createdRoom = await call(
      s.base, 'POST', '/rooms', s.anna.token,
      { roomId: room, orgId: ORG, members: [ANNA, CAROL] },
    );
    assert.equal(createdRoom.status, 200);
    const [ownerDevice] = await s.store.devicesOfUser(ANNA);
    const initialized = await s.store.mlsApplyCommit(room, 0, {
      senderId: ANNA, deviceId: ownerDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('initial-purge-file-room'), welcomes: [],
      changes: { adds: [], removes: [], removeDevices: [] },
    }, Date.now());
    assert.equal(initialized.ok, true);

    const bytes = Buffer.from('encrypted-room-attachment-fixture');
    const upload = await call(s.base, 'POST', '/files', s.carol.token, {
      kind: 'file', size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      roomId: room,
    });
    assert.equal(upload.status, 200);
    const uploadUrl = new URL(upload.json.uploadUrl);
    const uploaded = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'content-length': String(bytes.length), 'content-type': 'application/octet-stream' },
      body: bytes,
    });
    assert.equal(uploaded.status, 200);
    const completed = await call(
      s.base, 'POST', `/files/${enc(upload.json.fileId)}/complete`, s.carol.token, {},
    );
    assert.equal(completed.status, 200);
    const download = await call(
      s.base, 'GET', `/files/${enc(upload.json.fileId)}/url`, s.carol.token,
    );
    assert.equal(download.status, 200);
    const issuedObjectUrl = new URL(download.json.downloadUrl);

    const removal = await call(
      s.base, 'DELETE', `/orgs/${ORG}/members/${enc(CAROL)}`, s.boris.token,
    );
    assert.equal(removal.status, 202);
    assert.equal(removal.json.state, 'awaiting_mls');

    const lateDeviceId = 'CAROL-LATE-PURGE-DEVICE';
    const lateDevice = await ChatClient.loginFromNewDevice(
      s.base, CAROL, PW, lateDeviceId, s.carol,
    );
    const lateDeviceScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, lateDevice.token,
    );
    assert.equal(lateDeviceScope.status, 403,
      'a device registered after the immutable purge snapshot must not receive a storage-scope exception');
    assert.equal(lateDeviceScope.json.code, 'org_purge_pending');

    const purgeStorageScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, s.carol.token,
    );
    assert.equal(purgeStorageScope.status, 403,
      'a target device removed by an administrator must not receive the self-leave storage-scope exception');
    assert.equal(purgeStorageScope.json.code, 'org_purge_pending');

    const metadata = await call(
      s.base, 'GET', `/rooms/${enc(room)}/members`, s.carol.token,
    );
    assert.equal(metadata.status, 403);
    assert.equal(metadata.json.code, 'org_purge_pending');

    const newDownloadLink = await call(
      s.base, 'GET', `/files/${enc(upload.json.fileId)}/url`, s.carol.token,
    );
    assert.equal(newDownloadLink.status, 403);
    assert.equal(newDownloadLink.json.code, 'org_purge_pending');

    const oldSignedUrl = await fetch(issuedObjectUrl, {
      headers: { authorization: `Bearer ${s.carol.token}` },
    });
    assert.equal(oldSignedUrl.status, 403,
      'a previously issued object URL cannot bypass the active organization purge barrier');

    const [purgeCommitOwnerDevice] = await s.store.devicesOfUser(ANNA);
    const removalCommit = await s.store.mlsApplyCommit(room, 1, {
      senderId: ANNA, deviceId: purgeCommitOwnerDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('self-removal-commit-after-scope-resolution'), welcomes: [],
      changes: { adds: [], removes: [CAROL], removeDevices: [] },
    }, Date.now());
    assert.equal(removalCommit.ok, true);
    const recoveryStorageScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, s.carol.token,
    );
    assert.equal(recoveryStorageScope.status, 403,
      'administrator-initiated removal never grants the removed target local storage-scope access');
    const mlsComplete = await call(
      s.base, 'POST', `/org-purges/${removal.json.operationId}/mls-complete`, s.anna.token,
    );
    assert.equal(mlsComplete.status, 200);
    const closedPurgeStorageScope = await call(
      s.base, 'GET', `/mls/groups/${enc(room)}/storage-scope`, s.carol.token,
    );
    assert.equal(closedPurgeStorageScope.status, 403,
      'storage scope must close once MLS removal is complete and device purge begins');
    assert.equal(closedPurgeStorageScope.json.code, 'org_purge_pending');
  } finally {
    await s.stop();
  }
});

test('initiating admin receives only MLS purge rooms it is authorized to coordinate', async () => {
  const s = await start();
  try {
    const roomA = '!initiator-assignment-a:inone.test';
    const roomB = '!initiator-assignment-b:inone.test';
    assert.equal(await s.store.createRoom(roomA, ANNA, [ANNA, CAROL], { orgId: ORG }), true);
    assert.equal(await s.store.createRoom(roomB, BORIS, [BORIS, CAROL], { orgId: ORG }), true);

    const operationId = randomBytes(18).toString('base64url');
    const created = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: BORIS, target: CAROL, action: 'member_remove', operationId, at: 10,
    });
    assert.equal(created.ok, true);
    assert.deepEqual(new Set(created.roomIds), new Set([roomA, roomB]));

    const [initiated] = await s.store.listInitiatedOrgPurges(BORIS);
    assert.deepEqual(new Set(initiated.roomIds), new Set([roomA, roomB]));
    assert.deepEqual(initiated.coordinatorRoomIds, [roomB],
      'the initiating admin coordinates only the room it owns');
    const [delegated] = await s.store.listDelegatedOrgPurges(ANNA);
    assert.equal(delegated.operationId, operationId);
    assert.deepEqual(new Set(delegated.roomIds), new Set([roomA, roomB]),
      'the delegated response preserves the immutable full room snapshot');
    assert.deepEqual(delegated.coordinatorRoomIds, [roomA],
      'the server separately identifies the room assigned to this coordinator');
  } finally {
    await s.stop();
  }
});

test('delegated MLS coordinators can split an immutable organization purge snapshot across authorized room owners', async () => {
  const s = await start();
  try {
    const roomA = '!delegated-purge-a:inone.test';
    const roomB = '!delegated-purge-b:inone.test';
    assert.equal(await s.store.createRoom(roomA, ANNA, [ANNA, CAROL], { orgId: ORG }), true);
    assert.equal(await s.store.createRoom(roomB, BORIS, [BORIS, CAROL], { orgId: ORG }), true);

    for (const [roomId, ownerId] of [[roomA, ANNA], [roomB, BORIS]]) {
      const [device] = await s.store.devicesOfUser(ownerId);
      const initialized = await s.store.mlsApplyCommit(roomId, 0, {
        senderId: ownerId, deviceId: device.deviceId,
        clientOperationId: null, requestFingerprint: null,
        keyPackageClaimId: null, joinRequestUserId: null,
        commit: Buffer.from(`initial-${roomId}`), welcomes: [],
        changes: { adds: [], removes: [], removeDevices: [] },
      }, Date.now());
      assert.equal(initialized.ok, true);
    }

    const operationId = randomBytes(18).toString('base64url');
    const created = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: CAROL, target: CAROL, action: 'member_leave', operationId, at: 10,
    });
    assert.equal(created.ok, true);
    assert.deepEqual(new Set(created.roomIds), new Set([roomA, roomB]));

    const [annaWork] = await s.store.listDelegatedOrgPurges(ANNA);
    const [borisWork] = await s.store.listDelegatedOrgPurges(BORIS);
    assert.equal(annaWork.operationId, operationId);
    assert.deepEqual(new Set(annaWork.roomIds), new Set([roomA, roomB]));
    assert.deepEqual(annaWork.coordinatorRoomIds, [roomA]);
    assert.equal(borisWork.operationId, operationId);
    assert.deepEqual(new Set(borisWork.roomIds), new Set([roomA, roomB]));
    assert.deepEqual(borisWork.coordinatorRoomIds, [roomB]);

    const annaApi = await call(s.base, 'GET', '/org-purges/delegated', s.anna.token);
    const annaApiWork = annaApi.json.operations.find((item) => item.operationId === operationId);
    assert.deepEqual(new Set(annaApiWork.roomIds), new Set([roomA, roomB]));
    assert.deepEqual(annaApiWork.coordinatorRoomIds, [roomA]);
    const borisApi = await call(s.base, 'GET', '/org-purges/delegated', s.boris.token);
    const borisApiWork = borisApi.json.operations.find((item) => item.operationId === operationId);
    assert.deepEqual(new Set(borisApiWork.roomIds), new Set([roomA, roomB]));
    assert.deepEqual(borisApiWork.coordinatorRoomIds, [roomB]);

    const [annaDevice] = await s.store.devicesOfUser(ANNA);
    const annaCommit = await s.store.mlsApplyCommit(roomA, 1, {
      senderId: ANNA, deviceId: annaDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('delegated-remove-carol-a'), welcomes: [],
      changes: { adds: [], removes: [CAROL], removeDevices: [] },
    }, Date.now());
    assert.equal(annaCommit.ok, true);

    const unauthenticatedFinalize = await call(
      s.base, 'POST', `/org-purges/${operationId}/mls-complete`,
    );
    assert.equal(unauthenticatedFinalize.status, 401);

    const incomplete = await call(
      s.base, 'POST', `/org-purges/${operationId}/mls-complete`, s.anna.token,
    );
    assert.equal(incomplete.status, 409);
    assert.equal(incomplete.json.code, 'mls_commits_incomplete');

    const [borisDevice] = await s.store.devicesOfUser(BORIS);
    const borisCommit = await s.store.mlsApplyCommit(roomB, 1, {
      senderId: BORIS, deviceId: borisDevice.deviceId,
      clientOperationId: null, requestFingerprint: null,
      keyPackageClaimId: null, joinRequestUserId: null,
      commit: Buffer.from('delegated-remove-carol-b'), welcomes: [],
      changes: { adds: [], removes: [CAROL], removeDevices: [] },
    }, Date.now());
    assert.equal(borisCommit.ok, true);

    const completed = await call(
      s.base, 'POST', `/org-purges/${operationId}/mls-complete`, s.boris.token,
    );
    assert.equal(completed.status, 200);
    assert.equal(completed.json.state, 'awaiting_device_purge');
    assert.equal(completed.json.pendingDevices, 1);

    const unauthenticatedPending = await call(s.base, 'GET', '/org-purges/pending');
    assert.equal(unauthenticatedPending.status, 401);
    const targetPending = await call(s.base, 'GET', '/org-purges/pending', s.carol.token);
    assert.equal(targetPending.status, 200);
    assert.equal(targetPending.json.operations.length, 1);
    assert.equal(targetPending.json.operations[0].operationId, operationId);
    const otherDevicePending = await call(s.base, 'GET', '/org-purges/pending', s.dave.token);
    assert.deepEqual(otherDevicePending.json.operations, []);

    const wrongDeviceAck = await call(
      s.base, 'POST', `/org-purges/${operationId}/ack`, s.dave.token,
    );
    assert.equal(wrongDeviceAck.status, 404);
    const targetAck = await call(
      s.base, 'POST', `/org-purges/${operationId}/ack`, s.carol.token,
    );
    assert.equal(targetAck.status, 200);
    assert.equal(targetAck.json.acknowledged, true);
    assert.equal(targetAck.json.operationCompleted, true);
  } finally {
    await s.stop();
  }
});

test('durable purge ledger waits for MLS gate, delivers only to assigned device, and completes on device ACK', async () => {
  const s = await start();
  try {
    const operationId = randomBytes(18).toString('base64url');
    const created = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: ANNA, target: CAROL, action: 'member_remove', operationId, at: 10,
    });
    assert.equal(created.ok, true);
    assert.equal(created.state, 'awaiting_mls');
    assert.equal(await s.store.orgRoleOf(ORG, CAROL), null, 'organization-level authorization is hidden while removal is pending');
    const blockedReadd = await s.store.addOrgMemberAtomic({ orgId: ORG, actor: ANNA, target: CAROL, role: 'member', at: 11 });
    assert.deepEqual(blockedReadd, { ok: false, reason: 'purge_in_progress' });
    const [device] = await s.store.devicesOfUser(CAROL);
    assert.ok(device && !device.revoked);
    const deviceKey = `${CAROL}|${device.deviceId}`;
    assert.deepEqual(await s.store.listPendingOrgPurgesForDevice(deviceKey, 11), [], 'device purge is not released before MLS proof');
    const prematureAck = await s.store.acknowledgeOrgPurgeForDevice({ operationId, deviceKey, at: 12 });
    assert.deepEqual(prematureAck, { ok: false, reason: 'not_ready' });
    const advanced = await s.store.advanceOrgPurgeAfterMls({ operationId, actor: ANNA, at: 13 });
    assert.equal(advanced.ok, true, 'roomless organization has no MLS group requiring a Commit');
    assert.equal(advanced.state, 'awaiting_device_purge');
    const pending = await s.store.listPendingOrgPurgesForDevice(deviceKey, 14);
    assert.equal(pending.length, 1);
    assert.equal(pending[0].operationId, operationId);
    const otherDevice = (await s.store.devicesOfUser(DAVE))[0];
    assert.deepEqual(
      await s.store.listPendingOrgPurgesForDevice(`${DAVE}|${otherDevice.deviceId}`, 14),
      [],
      'another account device cannot receive this purge',
    );
    const acknowledged = await s.store.acknowledgeOrgPurgeForDevice({ operationId, deviceKey, at: 15 });
    assert.deepEqual(acknowledged, { ok: true, duplicate: false, completed: true });
    const repeated = await s.store.acknowledgeOrgPurgeForDevice({ operationId, deviceKey, at: 16 });
    assert.deepEqual(repeated, { ok: true, duplicate: true, completed: true });
    assert.equal(await s.store.orgRoleOf(ORG, CAROL), null, 'membership is finalized only after MLS and device purge gates');
  } finally {
    await s.stop();
  }
});


test('revoked device uses single-use signed cleanup challenges without regaining ordinary access', async () => {
  const s = await start();
  try {
    const [device] = await s.store.devicesOfUser(CAROL);
    assert.ok(device);
    const deviceKey = `${CAROL}|${device.deviceId}`;
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const enrollment = await call(s.base, 'POST', '/devices/cleanup-signing-key', s.carol.token, {
      publicKey: publicKey.export({ format: 'jwk' }), password: PW,
    });
    assert.equal(enrollment.status, 200);
    assert.match(enrollment.json.keyId, /^[A-Za-z0-9_-]{32,128}$/);
    const secondDeviceKey = await s.store.addDevice(CAROL, 'CAROL_TABLET');

    const operationId = randomBytes(18).toString('base64url');
    const created = await s.store.createOrgPurgeOperation({
      orgId: ORG, actor: ANNA, target: CAROL, action: 'member_remove', operationId, at: 20,
    });
    assert.equal(created.ok, true);
    assert.equal(created.deviceCount, 2);
    const advanced = await s.store.advanceOrgPurgeAfterMls({ operationId, actor: ANNA, at: 21 });
    assert.equal(advanced.state, 'awaiting_device_purge');

    const activeDeviceAttempt = await call(s.base, 'POST', '/org-purges/cleanup/challenge', null, {
      keyId: enrollment.json.keyId, operationId, purpose: 'fetch',
    });
    assert.equal(activeDeviceAttempt.status, 404, 'cleanup-only authentication is unavailable to non-revoked devices');
    await s.store.revokeDevice(deviceKey);

    const ordinaryPending = await call(s.base, 'GET', '/org-purges/pending', s.carol.token);
    assert.equal(ordinaryPending.status, 401, 'revoked device cannot use ordinary authenticated purge polling');
    const ordinaryRooms = await call(s.base, 'GET', '/rooms/mine', s.carol.token);
    assert.equal(ordinaryRooms.status, 401, 'cleanup proof does not restore ordinary account access');

    const issue = async (purpose, requestedOperation = operationId) => call(
      s.base, 'POST', '/org-purges/cleanup/challenge', null,
      { keyId: enrollment.json.keyId, operationId: requestedOperation, purpose },
    );
    const signChallenge = (challenge) => createSign('SHA256').update(challenge.message)
      .sign({ key: privateKey, dsaEncoding: 'der' }).toString('base64url');

    const [otherDevice] = await s.store.devicesOfUser(DAVE);
    const otherKeyPair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const otherEnrollment = await call(s.base, 'POST', '/devices/cleanup-signing-key', s.dave.token, {
      publicKey: otherKeyPair.publicKey.export({ format: 'jwk' }), password: PW,
    });
    assert.equal(otherEnrollment.status, 200);
    await s.store.revokeDevice(`${DAVE}|${otherDevice.deviceId}`);
    const crossDevice = await call(s.base, 'POST', '/org-purges/cleanup/challenge', null, {
      keyId: otherEnrollment.json.keyId, operationId, purpose: 'fetch',
    });
    assert.equal(crossDevice.status, 404, 'another revoked device cannot request this device assignment');

    // A device that was offline during revocation cannot know operation IDs.
    // A signed list challenge discovers only this device's immutable assignments.
    const listChallenge = await call(s.base, 'POST', '/org-purges/cleanup/challenge', null, {
      keyId: enrollment.json.keyId, purpose: 'list',
    });
    assert.equal(listChallenge.status, 200);
    assert.equal(listChallenge.json.operationId, '');
    const listed = await call(s.base, 'POST', '/org-purges/cleanup/list', null, {
      challengeId: listChallenge.json.challengeId, signature: signChallenge(listChallenge.json),
    });
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.json.operations, [{
      operationId, orgId: ORG, action: 'member_remove', state: 'awaiting_device_purge', roomIds: [], createdAt: 20,
    }]);
    const listReplay = await call(s.base, 'POST', '/org-purges/cleanup/list', null, {
      challengeId: listChallenge.json.challengeId, signature: signChallenge(listChallenge.json),
    });
    assert.equal(listReplay.status, 404, 'assignment discovery challenges are single-use');

    const otherListChallenge = await call(s.base, 'POST', '/org-purges/cleanup/challenge', null, {
      keyId: otherEnrollment.json.keyId, purpose: 'list',
    });
    assert.equal(otherListChallenge.status, 200);
    const otherListed = await call(s.base, 'POST', '/org-purges/cleanup/list', null, {
      challengeId: otherListChallenge.json.challengeId, signature: createSign('SHA256').update(otherListChallenge.json.message)
        .sign({ key: otherKeyPair.privateKey, dsaEncoding: 'der' }).toString('base64url'),
    });
    assert.equal(otherListed.status, 200);
    assert.deepEqual(otherListed.json.operations, [], 'another revoked device sees no unassigned operations');

    const wrongOperation = await issue('fetch', randomBytes(18).toString('base64url'));
    assert.equal(wrongOperation.status, 404, 'key cannot request another operation');

    const invalidChallenge = await issue('fetch');
    assert.equal(invalidChallenge.status, 200);
    const invalidProof = await call(s.base, 'POST', '/org-purges/cleanup/fetch', null, {
      challengeId: invalidChallenge.json.challengeId, signature: 'A'.repeat(100),
    });
    assert.equal(invalidProof.status, 403, 'invalid proof is rejected');
    const replayAfterInvalidProof = await call(s.base, 'POST', '/org-purges/cleanup/fetch', null, {
      challengeId: invalidChallenge.json.challengeId, signature: signChallenge(invalidChallenge.json),
    });
    assert.equal(replayAfterInvalidProof.status, 404, 'invalid signature consumes the challenge before verification');

    const prematureAckChallenge = await issue('ack');
    assert.equal(prematureAckChallenge.status, 404, 'ACK challenge is unavailable until the device has fetched its assigned cleanup envelope');

    const fetchChallenge = await issue('fetch');
    assert.equal(fetchChallenge.status, 200);
    const fetched = await call(s.base, 'POST', '/org-purges/cleanup/fetch', null, {
      challengeId: fetchChallenge.json.challengeId, signature: signChallenge(fetchChallenge.json),
    });
    assert.equal(fetched.status, 200);
    assert.deepEqual(fetched.json.operation, {
      operationId, orgId: ORG, action: 'member_remove', state: 'awaiting_device_purge', roomIds: [], createdAt: 20,
    });
    const replay = await call(s.base, 'POST', '/org-purges/cleanup/fetch', null, {
      challengeId: fetchChallenge.json.challengeId, signature: signChallenge(fetchChallenge.json),
    });
    assert.equal(replay.status, 404, 'a consumed challenge cannot be replayed');

    const expiredChallenge = await issue('fetch');
    assert.equal(expiredChallenge.status, 200);
    s.srv.advance(60_001);
    const expired = await call(s.base, 'POST', '/org-purges/cleanup/fetch', null, {
      challengeId: expiredChallenge.json.challengeId, signature: signChallenge(expiredChallenge.json),
    });
    assert.equal(expired.status, 404, 'expired challenges cannot be consumed');

    const ackChallenge = await issue('ack');
    assert.equal(ackChallenge.status, 200);
    const acknowledged = await call(s.base, 'POST', '/org-purges/cleanup/ack', null, {
      challengeId: ackChallenge.json.challengeId, signature: signChallenge(ackChallenge.json),
    });
    assert.equal(acknowledged.status, 200);
    assert.equal(acknowledged.json.acknowledged, true);
    assert.equal(acknowledged.json.operationCompleted, false, 'operation waits for the other snapshotted device');

    const duplicateAckChallenge = await issue('ack');
    assert.equal(duplicateAckChallenge.status, 200, 'fresh ACK challenge supports retry after a lost response');
    const duplicateAck = await call(s.base, 'POST', '/org-purges/cleanup/ack', null, {
      challengeId: duplicateAckChallenge.json.challengeId, signature: signChallenge(duplicateAckChallenge.json),
    });
    assert.equal(duplicateAck.status, 200);
    assert.equal(duplicateAck.json.duplicate, true);
    assert.equal(duplicateAck.json.operationCompleted, false, 'duplicate ACK remains idempotent while sibling devices are pending');

    const secondAck = await s.store.acknowledgeOrgPurgeForDevice({ operationId, deviceKey: secondDeviceKey, at: Date.now() + 60_002 });
    assert.deepEqual(secondAck, { ok: true, duplicate: false, completed: true });
    const finalAckChallenge = await issue('ack');
    assert.equal(finalAckChallenge.status, 200);
    const finalDuplicateAck = await call(s.base, 'POST', '/org-purges/cleanup/ack', null, {
      challengeId: finalAckChallenge.json.challengeId, signature: signChallenge(finalAckChallenge.json),
    });
    assert.equal(finalDuplicateAck.status, 200);
    assert.equal(finalDuplicateAck.json.duplicate, true);
    assert.equal(finalDuplicateAck.json.operationCompleted, true);
  } finally {
    await s.stop();
  }
});
test('поиск публичных комнат не раскрывает комнаты организации во время purge участника', async () => {
  const s = await start();
  try {
    const room = '!purge-search-visibility:inone.test';
    const created = await call(s.base, 'POST', '/rooms', s.anna.token, {
      roomId: room,
      orgId: ORG,
      members: [CAROL],
    });
    assert.equal(created.status, 200);
    await s.store.setRoomSettings(room, { name: 'Purge visibility room', visibility: 'public', joinPolicy: 'open' });

    const before = await call(s.base, 'GET', '/rooms/search?q=Purge%20visibility', s.carol.token);
    assert.ok(before.json.rooms.some((item) => item.roomId === room));

    const removal = await call(s.base, 'DELETE', `/orgs/${ORG}/members/${enc(CAROL)}`, s.anna.token);
    assert.equal(removal.status, 202);
    const during = await call(s.base, 'GET', '/rooms/search?q=Purge%20visibility', s.carol.token);
    assert.equal(during.status, 200);
    assert.equal(during.json.rooms.some((item) => item.roomId === room), false);
  } finally {
    await s.stop();
  }
});

test('передача владения комнатой блокируется, если новый владелец уже проходит purge организации', async () => {
  const s = await start();
  try {
    const room = '!purge-owner-transfer:inone.test';
    const created = await call(s.base, 'POST', '/rooms', s.anna.token, {
      roomId: room,
      orgId: ORG,
      members: [CAROL],
    });
    assert.equal(created.status, 200);

    const removal = await call(
      s.base,
      'DELETE',
      `/orgs/${ORG}/members/${enc(CAROL)}`,
      s.anna.token,
    );
    assert.equal(removal.status, 202);
    assert.equal(removal.json.state, 'awaiting_mls');

    const secondRoom = '!purge-add-member:inone.test';
    const secondCreated = await call(s.base, 'POST', '/rooms', s.anna.token, {
      roomId: secondRoom,
      orgId: ORG,
    });
    assert.equal(secondCreated.status, 200);
    const concurrentInvite = await s.store.addRoomMember(secondRoom, CAROL);
    assert.equal(concurrentInvite?.status, 'org_purge_pending');

    const transfer = await call(
      s.base,
      'POST',
      `/rooms/${enc(room)}/owner`,
      s.anna.token,
      { userId: CAROL },
    );
    assert.equal(transfer.status, 409);
    assert.equal(transfer.json.code, 'purge_in_progress');
    const persisted = await s.store.getRoom(room);
    assert.equal(persisted.owner, ANNA, 'purge target must not acquire room ownership');
  } finally {
    await s.stop();
  }
});


test('sync does not disclose room IDs from an organization while the member purge barrier is active', async () => {
  const s = await start();
  try {
    const room = '!purge-sync-signal:inone.test';
    const created = await call(s.base, 'POST', '/rooms', s.anna.token, {
      roomId: room,
      orgId: ORG,
      members: [CAROL],
    });
    assert.equal(created.status, 200);

    const before = await call(s.base, 'GET', '/sync', s.carol.token);
    assert.equal(before.status, 200);
    assert.ok(before.json.rooms.changed.includes(room), 'control: active member receives the room signal');

    const operation = await s.store.createOrgPurgeOperation({
      orgId: ORG,
      actor: ANNA,
      target: CAROL,
      action: 'member_remove',
      operationId: randomBytes(18).toString('base64url'),
      at: 100,
    });
    assert.equal(operation.ok, true);

    // Re-read from the same cursor to model a client that has not yet ACKed
    // the earlier notification when the server-side purge barrier is created.
    const during = await call(s.base, 'GET', '/sync', s.carol.token);
    assert.equal(during.status, 200);
    assert.equal(during.json.rooms.changed.includes(room), false);
    assert.equal(
      during.json.signals.items.some((item) => item.roomId === room),
      false,
      'the room identifier is hidden from the raw signal stream too',
    );
    assert.ok(
      Number(during.json.signals.next_batch) >= Number(before.json.signals.next_batch),
      'the hidden signal still advances the delivery cursor so it is not replayed forever',
    );
  } finally {
    await s.stop();
  }
});


test('room owner can coordinate an admin-initiated organization purge when the initiator is not in the MLS room', async () => {
  const s = await start();
  try {
    const room = '!delegated-purge-room:inone.test';
    const created = await call(s.base, 'POST', '/rooms', s.anna.token, {
      roomId: room,
      orgId: ORG,
      members: [CAROL],
    });
    assert.equal(created.status, 200);

    const [ownerDevice] = await s.store.devicesOfUser(ANNA);
    const initialized = await s.store.mlsApplyCommit(room, 0, {
      senderId: ANNA,
      deviceId: ownerDevice.deviceId,
      clientOperationId: null,
      requestFingerprint: null,
      keyPackageClaimId: null,
      joinRequestUserId: null,
      commit: Buffer.from('delegated-initial-commit'),
      welcomes: [],
      changes: { adds: [], removes: [], removeDevices: [] },
    }, 100);
    assert.equal(initialized.ok, true);

    // Boris is an organization admin but is not a member of this room.
    const removal = await call(
      s.base,
      'DELETE',
      `/orgs/${ORG}/members/${enc(CAROL)}`,
      s.boris.token,
    );
    assert.equal(removal.status, 202);
    assert.equal(removal.json.state, 'awaiting_mls');

    const outsiderTasks = await call(s.base, 'GET', '/org-purges/delegated', s.dave.token);
    assert.equal(outsiderTasks.status, 200);
    assert.equal(outsiderTasks.json.operations.length, 0, 'non-member receives no delegated work');

    const delegatedTasks = await call(s.base, 'GET', '/org-purges/delegated', s.anna.token);
    assert.equal(delegatedTasks.status, 200);
    const task = delegatedTasks.json.operations.find((item) => item.operationId === removal.json.operationId);
    assert.ok(task, 'authorized room owner receives the durable delegated task');
    assert.deepEqual(task.roomIds, [room]);

    const commit = await call(
      s.base,
      'POST',
      `/mls/groups/${enc(room)}/commits`,
      s.anna.token,
      {
        epoch: 1,
        commit: Buffer.from('delegated-remove-target').toString('base64'),
        changes: { adds: [], removes: [CAROL], removeDevices: [] },
      },
    );
    assert.equal(commit.status, 200, 'room owner submits the real MLS removal through the canonical Commit route');

    const completed = await call(
      s.base,
      'POST',
      `/org-purges/${enc(removal.json.operationId)}/mls-complete`,
      s.anna.token,
      {},
    );
    assert.equal(completed.status, 200, 'delegated room owner may finalize after every room Commit is verified');
    assert.equal(completed.json.state, 'awaiting_device_purge');
    assert.equal(completed.json.mlsVerified, true);
  } finally {
    await s.stop();
  }
});


test('opaque to-device traffic is blocked and queued payloads are hidden during an organization purge', async () => {
  const s = await start();
  try {
    const sharedOrg = 'org-shared-to-device';
    await s.store.createOrganization({
      orgId: sharedOrg, name: 'Shared fallback', status: 'approved',
      createdBy: ANNA, createdAt: 10,
    });
    await s.store.addOrgMember(sharedOrg, ANNA, 'owner', 11);
    await s.store.addOrgMember(sharedOrg, CAROL, 'member', 12);
    const [carolDevice] = await s.store.devicesOfUser(CAROL);
    assert.ok(carolDevice?.deviceId);

    const queuedBefore = await call(
      s.base, 'PUT', '/sendToDevice/org.mls.encrypted/txn-before-purge', s.anna.token,
      { messages: { [CAROL]: { [carolDevice.deviceId]: { roomId: '!purged:inone.test', payload: 'secret-before' } } } },
    );
    assert.equal(queuedBefore.status, 200);

    const removal = await call(
      s.base, 'DELETE', `/orgs/${ORG}/members/${enc(CAROL)}`, s.boris.token,
    );
    assert.equal(removal.status, 202);

    const sync = await call(s.base, 'GET', '/sync', s.carol.token);
    assert.equal(sync.status, 200);
    assert.deepEqual(sync.json.to_device.events, []);
    assert.ok(Number(sync.json.to_device.next_batch) > 0, 'hidden queued messages are consumed, not replayed');

    const queuedDuring = await call(
      s.base, 'PUT', '/sendToDevice/org.mls.encrypted/txn-during-purge', s.anna.token,
      { messages: { [CAROL]: { [carolDevice.deviceId]: { roomId: '!purged:inone.test', payload: 'secret-during' } } } },
    );
    assert.equal(queuedDuring.status, 200);
    const after = await call(s.base, 'GET', '/sync', s.carol.token);
    assert.deepEqual(after.json.to_device.events, []);

    const mlsComplete = await call(
      s.base, 'POST', `/org-purges/${enc(removal.json.operationId)}/mls-complete`, s.boris.token,
    );
    assert.equal(mlsComplete.status, 200);
    const ack = await call(
      s.base, 'POST', `/org-purges/${removal.json.operationId}/ack`, s.carol.token,
    );
    assert.equal(ack.status, 200);
    const afterCompletion = await call(s.base, 'GET', '/sync', s.carol.token);
    assert.deepEqual(afterCompletion.json.to_device.events, [], 'pre-purge opaque payloads are deleted, not replayed after completion');
  } finally {
    await s.stop();
  }
});
