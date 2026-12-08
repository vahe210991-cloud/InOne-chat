// Комнаты текущего пользователя (G1, этап 0.7.3): список для экрана чатов.
// Видны только свои комнаты, с ролью; без входа список не отдаётся.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';
import { createMemoryStore } from '../src/store-memory.js';

const PEPPER = 'test-pepper-0123456789-0123456789-abcd';
const ANNA = '@anna-rooms:inone.test';
const BORIS = '@boris-rooms:inone.test';
const CAROL = '@carol-rooms:inone.test';
const ROOM_A = '!rooms-a:inone.test';
const ROOM_B = '!rooms-b:inone.test';
const enc = encodeURIComponent;

async function start() {
  const db = await storeForTest(PEPPER);
  const store = db?.store ?? createMemoryStore({ pinPepper: PEPPER });
  const srv = createServer({ defaultOrgAutoJoin: true, registrationMode: 'open', requirePhone: false, pinPepper: PEPPER, store });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const anna = await ChatClient.create(base, ANNA, 'A_PHONE', PW);
  const boris = await ChatClient.create(base, BORIS, 'B_PHONE', PW);
  const carol = await ChatClient.create(base, CAROL, 'C_PHONE', PW);
  await anna.createRoom(ROOM_A, [ANNA]);
  await boris.createRoom(ROOM_B, [BORIS]);
  await boris.raw('POST', `/rooms/${enc(ROOM_B)}/members`, { userId: ANNA });
  return { base, anna, boris, carol, stop: async () => { await new Promise((r) => srv.server.close(r)); await db?.close(); } };
}

test('список комнат: свои комнаты с ролью; чужие не видны', async () => {
  const s = await start();
  try {
    const mine = await s.anna.raw('GET', '/rooms/mine');
    const byId = Object.fromEntries(mine.rooms.map((r) => [r.roomId, r]));
    assert.deepEqual(Object.keys(byId).sort(), [ROOM_A, ROOM_B].sort(), 'видны обе свои комнаты');
    assert.equal(byId[ROOM_A].role, 'owner', 'созданная комната: владелец');
    assert.equal(byId[ROOM_B].role, 'member', 'комната, куда добавили: участник');
    assert.equal(byId[ROOM_A].kind, 'group');
    assert.equal(byId[ROOM_A].orgId, 'org-default');
    assert.equal(byId[ROOM_B].orgId, 'org-default');
    const boris = await s.boris.raw('GET', '/rooms/mine');
    assert.deepEqual(boris.rooms.map((r) => r.roomId), [ROOM_B], 'у Бориса только его комната');
    const carol = await s.carol.raw('GET', '/rooms/mine');
    assert.deepEqual(carol.rooms, [], 'посторонний не видит чужих комнат');
  } finally {
    await s.stop();
  }
});

test('список комнат: без входа не отдаётся', async () => {
  const s = await start();
  try {
    const res = await fetch(`${s.base}/rooms/mine`);
    assert.equal(res.status, 401);
  } finally {
    await s.stop();
  }
});
