import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { createMemoryStore } from '../src/store-memory.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';
import { createIdentity, parseKeyPackage, createGroupState, addMember, removeMember } from './mls-reference-client.mjs';
import { mlsMessageAt } from './group-message-helper.mjs';

const PEPPER = randomBytes(24).toString('hex');
const ROOM = '!notifications:inone.test';
const ALICE = '@alice:inone.test';
const BOB = '@bob:inone.test';
const CAROL = '@carol:inone.test';
const enc = encodeURIComponent;

async function setup({ rateLimits, useMemory = false } = {}) {
  const db = useMemory ? null : await storeForTest(PEPPER);
  const memoryStore = useMemory ? createMemoryStore({ pinPepper: PEPPER }) : null;
  const srv = createServer({
    defaultOrgAutoJoin: true, registrationMode: 'open', requirePhone: false,
    pinPepper: PEPPER, store: memoryStore ?? db?.store, rateLimits,
  });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const alice = await ChatClient.create(base, ALICE, 'A_PHONE', PW);
  const bob = await ChatClient.create(base, BOB, 'B_PHONE', PW);
  const carol = await ChatClient.create(base, CAROL, 'C_PHONE', PW);
  await alice.createRoom(ROOM, [ALICE]);
  const aliceIdentity = await createIdentity('alice');
  const bobIdentity = await createIdentity('bob');
  await bob.raw('POST', '/mls/key-packages', { packages: [bobIdentity.keyPackageB64] });
  const claimed = await alice.raw('POST', `/mls/key-packages/${enc(BOB)}/claim`, { claimId: randomBytes(16).toString('hex') });
  const added = await addMember(await createGroupState(aliceIdentity, ROOM), parseKeyPackage(claimed.packages[0].package));
  await alice.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, {
    epoch: 0, commit: added.commitB64,
    changes: { adds: [BOB], removes: [] },
    welcomes: [{ userId: BOB, deviceId: 'B_PHONE', welcome: added.welcomeB64 }],
  });
  return {
    alice, bob, carol, base, aliceState: added.newState,
    stop: async () => {
      await new Promise((resolve) => srv.server.close(resolve));
      await db?.close();
    },
  };
}

test('D06 inbox creates account-scoped room activity, filters it, and marks it read idempotently', async () => {
  const s = await setup();
  try {
    const sent = await s.alice.raw('POST', `/mls/groups/${enc(ROOM)}/messages`, {
      message: mlsMessageAt(ROOM, 1, 'encrypted payload is never copied to notification'),
      kind: 'text', clientMessageId: 'notification-dedup-01',
    });
    assert.match(sent.event_id, /^\$\d+$/);
    const roomHistory = await s.bob.raw('GET', `/rooms/${enc(ROOM)}/events`);
    assert.match(roomHistory.events[0].event_id, /^\$\d+$/,
      'room history preserves the canonical $-prefixed event ID');

    const feed = await s.bob.raw('GET', '/notifications?filter=all');
    assert.equal(feed.items.length, 1);
    assert.equal(feed.unreadCount, 1);
    const item = feed.items[0];
    assert.equal(item.type, 'room_message');
    assert.equal(item.mention, false);
    assert.deepEqual(item.target, { type: 'room', id: ROOM });
    assert.equal(item.body.includes('encrypted payload'), false);
    assert.equal((await s.bob.raw('GET', '/notifications?filter=unread')).items.length, 1);
    assert.equal((await s.bob.raw('GET', '/notifications?filter=mentions')).items.length, 0);

    assert.equal((await s.alice.raw('GET', '/notifications')).items.length, 0, 'sender does not notify themselves');
    assert.equal((await s.alice.raw('GET', '/notifications/unread-count')).unreadCount, 0);
    assert.equal((await s.carol.raw('GET', '/notifications')).items.length, 0, 'another account cannot see the recipient feed');
    assert.equal((await s.carol.raw('GET', '/notifications/unread-count')).unreadCount, 0);
    await assert.rejects(
      s.carol.raw('POST', `/notifications/${enc(item.id)}/read`),
      (error) => error.status === 404,
      'cross-account mark-read does not disclose notification existence',
    );

    const firstRead = await s.bob.raw('POST', `/notifications/${enc(item.id)}/read`);
    const secondRead = await s.bob.raw('POST', `/notifications/${enc(item.id)}/read`);
    assert.equal(firstRead.ok, true);
    assert.equal(secondRead.readAt, firstRead.readAt, 'mark-read is idempotent');
    assert.equal((await s.bob.raw('GET', '/notifications?filter=unread')).items.length, 0);
    assert.equal((await s.bob.raw('GET', '/notifications/unread-count')).unreadCount, 0);
  } finally {
    await s.stop();
  }
});

test('memory store preserves canonical $-prefixed room event IDs for MLS clients', async () => {
  const s = await setup({ useMemory: true });
  try {
    const sent = await s.alice.raw('POST', `/mls/groups/${enc(ROOM)}/messages`, {
      message: mlsMessageAt(ROOM, 1, 'memory store event ID regression'),
      kind: 'text', clientMessageId: 'memory-event-id-01',
    });
    assert.match(sent.event_id, /^\\$\\d+$/);
    const history = await s.bob.raw('GET', `/rooms/${enc(ROOM)}/events`);
    assert.equal(history.events.length, 1);
    assert.match(history.events[0].event_id, /^\\$\\d+$/);
  } finally {
    await s.stop();
  }
});

test('D06 rejects invalid filters and unauthenticated requests', async () => {
  const s = await setup();
  try {
    await assert.rejects(
      s.bob.raw('GET', '/notifications?filter=everything'),
      (error) => error.status === 400,
    );
    const response = await fetch(`${s.base}/notifications`);
    assert.equal(response.status, 401);
  } finally {
    await s.stop();
  }
});


test('D06 cursor pages are bounded and tokens are bound to the account and filter', async () => {
  const s = await setup();
  try {
    for (let i = 0; i < 31; i++) {
      await s.alice.raw('POST', `/mls/groups/${enc(ROOM)}/messages`, {
        message: mlsMessageAt(ROOM, 1, `page fixture ${i}`), kind: 'text',
      });
    }
    const first = await s.bob.raw('GET', '/notifications?filter=all');
    assert.equal(first.items.length, 30);
    assert.equal(typeof first.nextCursor, 'string');
    const second = await s.bob.raw('GET', `/notifications?filter=all&cursor=${encodeURIComponent(first.nextCursor)}`);
    assert.equal(second.items.length, 1);
    assert.equal(second.nextCursor, null);
    await assert.rejects(
      s.bob.raw('GET', `/notifications?filter=unread&cursor=${encodeURIComponent(first.nextCursor)}`),
      (error) => error.status === 400,
      'cursor cannot be reused with a different filter',
    );
    await assert.rejects(
      s.carol.raw('GET', `/notifications?filter=all&cursor=${encodeURIComponent(first.nextCursor)}`),
      (error) => error.status === 400,
      'cursor cannot be reused by another account',
    );
    const tampered = first.nextCursor.slice(0, -1) + (first.nextCursor.endsWith('a') ? 'b' : 'a');
    await assert.rejects(
      s.bob.raw('GET', `/notifications?filter=all&cursor=${encodeURIComponent(tampered)}`),
      (error) => error.status === 400,
      'tampered cursor is rejected',
    );
  } finally {
    await s.stop();
  }
});


test('D06 rate limits notification operations per authenticated account', async () => {
  const s = await setup({ rateLimits: { notificationsPerAccount: [{ windowMs: 60_000, limit: 1 }] } });
  try {
    assert.equal((await s.bob.raw('GET', '/notifications')).items.length, 0);
    await assert.rejects(
      s.bob.raw('GET', '/notifications/unread-count'),
      (error) => error.status === 429,
    );
    assert.equal((await s.carol.raw('GET', '/notifications/unread-count')).unreadCount, 0,
      'rate limits are isolated per authenticated account');
  } finally {
    await s.stop();
  }
});


test('D06 stops exposing a notification after the recipient leaves its room', async () => {
  const s = await setup();
  try {
    const sent = await s.alice.raw('POST', `/mls/groups/${enc(ROOM)}/messages`, {
      message: mlsMessageAt(ROOM, 1, 'room activity before removal'), kind: 'text',
    });
    const beforeRemoval = await s.bob.raw('GET', '/notifications');
    assert.equal(beforeRemoval.items.length, 1);
    const removed = await removeMember(s.aliceState, 1);
    await s.alice.raw('POST', `/mls/groups/${enc(ROOM)}/commits`, {
      epoch: 1, commit: removed.commitB64,
      changes: { adds: [], removes: [BOB] },
    });
    assert.equal((await s.bob.raw('GET', '/notifications')).items.length, 0);
    assert.equal((await s.bob.raw('GET', '/notifications/unread-count')).unreadCount, 0);
    await assert.rejects(
      s.bob.raw('POST', `/notifications/${enc(beforeRemoval.items[0].id)}/read`),
      (error) => error.status === 404,
      'removed member cannot act on a stale notification',
    );
    assert.match(sent.event_id, /^\$\d+$/);
  } finally {
    await s.stop();
  }
});
