import { randomBytes } from 'node:crypto';
// Группы MLS: эпоха, коммиты от актуальной эпохи, приветственные сообщения адресату.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';
import { createMemoryStore } from '../src/store-memory.js';

const PEPPER = randomBytes(24).toString('hex');
const ROOM = '!mls:inone.test';
const ALICE = '@alice:inone.test';
const BOB = '@bob:inone.test';
const CAROL = '@carol:inone.test';
const DAVE = '@dave:inone.test';
const enc = encodeURIComponent;
const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');

async function start() {
  const db = await storeForTest(PEPPER);
  const store = db?.store ?? createMemoryStore({ pinPepper: PEPPER });
  const srv = createServer({ defaultOrgAutoJoin: true, registrationMode: 'open', requirePhone: false, pinPepper: PEPPER, store });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  return { srv, base, db, store, stop: async () => { await new Promise((r) => srv.server.close(r)); await db?.close(); } };
}

async function group() {
  const s = await start();
  const alice = await ChatClient.create(s.base, ALICE, 'A_PHONE', PW);
  const bob = await ChatClient.create(s.base, BOB, 'B_PHONE', PW);
  const carol = await ChatClient.create(s.base, CAROL, 'C_PHONE', PW);
  const dave = await ChatClient.create(s.base, DAVE, 'D_PHONE', PW);
  await alice.createRoom(ROOM, [ALICE, BOB, CAROL]);
  return { ...s, alice, bob, carol, dave };
}

test('эпоха начинается с нуля; коммит от актуальной эпохи принимается и повышает эпоху', async () => {
  const g = await group();
  try {
    assert.equal((await g.alice.raw('GET', `/mls/groups/${enc(ROOM)}/epoch`)).epoch, 0);
    assert.equal((await g.alice.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 0, commit: b64('COMMIT-1') })).epoch, 1);
    const list = await g.alice.raw('GET', `/mls/groups/${enc(ROOM)}/commits?since=0`);
    assert.equal(list.commits.length, 1);
    assert.equal(list.commits[0].epoch, 1);
    assert.equal(list.commits[0].sender, ALICE);
    assert.equal(Buffer.from(list.commits[0].commit, 'base64').toString('utf8'), 'COMMIT-1');
    assert.deepEqual(list.commits[0].changes, { adds: [], removes: [], removeDevices: [] });
    assert.deepEqual(list.commits[0].welcomeRecipients, []);
  } finally {
    await g.stop();
  }
});

test('два коммита от одной эпохи: принят только первый, второй получает 409', async () => {
  const g = await group();
  try {
    await g.alice.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 0, commit: b64('COMMIT-1') });
    assert.equal((await g.bob.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 1, commit: b64('COMMIT-BOB') })).epoch, 2);
    await assert.rejects(g.carol.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 1, commit: b64('COMMIT-CAROL') }), (e) => e.status === 409, 'вторая ветка отклоняется');
    assert.equal((await g.alice.raw('GET', `/mls/groups/${enc(ROOM)}/epoch`)).epoch, 2, 'эпоха не сдвинулась второй раз');
    const list = await g.alice.raw('GET', `/mls/groups/${enc(ROOM)}/commits?since=0`);
    assert.deepEqual(list.commits.map((c) => c.epoch), [1, 2]);
  } finally {
    await g.stop();
  }
});

test('устаревший коммит отклоняется, коммит не от участника тоже', async () => {
  const g = await group();
  try {
    await g.alice.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 0, commit: b64('COMMIT-1') });
    await assert.rejects(g.bob.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 0, commit: b64('STALE') }), (e) => e.status === 409, 'коммит от старой эпохи');
    await assert.rejects(g.dave.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, { epoch: 1, commit: b64('FOREIGN') }), (e) => e.status === 403, 'не участник не коммитит');
    await assert.rejects(g.dave.raw('GET', `/mls/groups/${enc(ROOM)}/commits?since=0`), (e) => e.status === 403, 'не участник не читает коммиты');
  } finally {
    await g.stop();
  }
});

test('Welcome доставляется устройству адресата, подтверждается и исчезает из очереди', async () => {
  const g = await group();
  try {
    await g.alice.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, {
      epoch: 0,
      commit: b64('COMMIT-1'),
      welcomes: [{ userId: BOB, deviceId: 'B_PHONE', welcome: b64('WELCOME-BOB') }],
    });
    await assert.rejects(g.bob.raw('GET', '/mls/welcomes'), (e) => e.status === 400, 'scope обязателен');
    assert.equal((await g.bob.raw('GET', '/mls/welcomes?scope=organization&orgId=org-not-this-room')).welcomes.length, 0, 'чужое хранилище не получает Welcome');
    const bobWelcomes = (await g.bob.raw('GET', '/mls/welcomes?scope=personal')).welcomes;
    assert.equal(bobWelcomes.length, 1);
    assert.equal(Buffer.from(bobWelcomes[0].welcome, 'base64').toString('utf8'), 'WELCOME-BOB');
    assert.equal(bobWelcomes[0].roomId, ROOM);
    assert.equal((await g.carol.raw('GET', '/mls/welcomes?scope=personal')).welcomes.length, 0, 'чужое приветствие не видно');
    await assert.rejects(
      g.bob.raw('POST', `/mls/welcomes/${bobWelcomes[0].id}/ack`, { scope: { type: 'organization', orgId: 'org-not-this-room' } }),
      (e) => e.status === 404,
      'другой storage scope не может подтвердить Welcome',
    );
    assert.equal((await g.bob.raw('GET', '/mls/welcomes?scope=personal')).welcomes.length, 1, 'ошибочный ACK не удалил Welcome из очереди');
    await g.bob.raw('POST', `/mls/welcomes/${bobWelcomes[0].id}/ack`, { scope: { type: 'personal' } });
    assert.equal((await g.bob.raw('GET', '/mls/welcomes?scope=personal')).welcomes.length, 0, 'после подтверждения очередь пуста');
    await assert.rejects(g.bob.raw('POST', `/mls/welcomes/${bobWelcomes[0].id}/ack`, { scope: { type: 'personal' } }), (e) => e.status === 404);
  } finally {
    await g.stop();
  }
});

test('Welcome маршрутизируются строго между personal, organization A и organization B', async () => {
  const g = await group();
  try {
    const orgA = 'org-welcome-a';
    const orgB = 'org-welcome-b';
    await g.store.createOrganization({ orgId: orgA, name: 'Welcome A', status: 'approved', createdBy: ALICE, createdAt: 1 });
    await g.db.store.createOrganization({ orgId: orgB, name: 'Welcome B', status: 'approved', createdBy: ALICE, createdAt: 2 });
    for (const orgId of [orgA, orgB]) {
      await g.store.addOrgMember(orgId, ALICE, 'owner', 3);
      await g.db.store.addOrgMember(orgId, BOB, 'member', 4);
    }

    const roomA = '!welcome-org-a:inone.test';
    const roomB = '!welcome-org-b:inone.test';
    assert.equal((await g.alice.raw('POST', '/rooms', { roomId: roomA, orgId: orgA, members: [BOB] })).roomId, roomA);
    assert.equal((await g.alice.raw('POST', '/rooms', { roomId: roomB, orgId: orgB, members: [BOB] })).roomId, roomB);

    await g.alice.raw('POST', `/mls/groups/${enc(roomA)}/commits`, {
      epoch: 0, commit: b64('COMMIT-ORG-A'),
      welcomes: [{ userId: BOB, deviceId: 'B_PHONE', welcome: b64('WELCOME-ORG-A') }],
    });
    await g.alice.raw('POST', `/mls/groups/${enc(roomB)}/commits`, {
      epoch: 0, commit: b64('COMMIT-ORG-B'),
      welcomes: [{ userId: BOB, deviceId: 'B_PHONE', welcome: b64('WELCOME-ORG-B') }],
    });

    assert.equal((await g.bob.raw('GET', '/mls/welcomes?scope=personal')).welcomes.length, 0);
    const a = (await g.bob.raw('GET', `/mls/welcomes?scope=organization&orgId=${enc(orgA)}`)).welcomes;
    const b = (await g.bob.raw('GET', `/mls/welcomes?scope=organization&orgId=${enc(orgB)}`)).welcomes;
    assert.deepEqual(a.map((item) => item.roomId), [roomA]);
    assert.deepEqual(b.map((item) => item.roomId), [roomB]);

    await assert.rejects(
      g.bob.raw('POST', `/mls/welcomes/${a[0].id}/ack`, { scope: { type: 'organization', orgId: orgB } }),
      (e) => e.status === 404,
      'organization B cannot ACK organization A Welcome',
    );
    assert.equal((await g.bob.raw('GET', `/mls/welcomes?scope=organization&orgId=${enc(orgA)}`)).welcomes.length, 1);
    await g.bob.raw('POST', `/mls/welcomes/${a[0].id}/ack`, { scope: { type: 'organization', orgId: orgA } });
    assert.equal((await g.bob.raw('GET', `/mls/welcomes?scope=organization&orgId=${enc(orgA)}`)).welcomes.length, 0);
    assert.equal((await g.bob.raw('GET', `/mls/welcomes?scope=organization&orgId=${enc(orgB)}`)).welcomes.length, 1);
    await g.bob.raw('POST', `/mls/welcomes/${b[0].id}/ack`, { scope: { type: 'organization', orgId: orgB } });
  } finally {
    await g.stop();
  }
});

test('без входа коммиты не принимаются', async () => {
  const g = await group();
  try {
    const anon = await fetch(`${g.base}/mls/groups/${enc(ROOM)}/commits`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ epoch: 0, commit: b64('X') }) });
    assert.equal(anon.status, 401);
  } finally {
    await g.stop();
  }
});
