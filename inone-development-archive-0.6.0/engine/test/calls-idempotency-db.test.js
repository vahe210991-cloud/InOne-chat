import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@calls-idempotency-owner:inone.test';
const CALLEE = '@calls-idempotency-callee:inone.test';
const OTHER = '@calls-idempotency-other:inone.test';
const ROOM = '!calls-idempotency-room:inone.test';
const OTHER_ROOM = '!calls-idempotency-other-room:inone.test';

async function request(base, method, path, token, body) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : {} };
}

async function setup() {
  const db = await storeForTest(PEPPER);
  const srv = createServer({
    defaultOrgAutoJoin: true,
    registrationMode: 'open',
    requirePhone: false,
    pinPepper: PEPPER,
    store: db?.store,
  });
  await new Promise((resolve) => srv.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${srv.server.address().port}`;
  const owner = await ChatClient.create(base, OWNER, 'OWNER_DEVICE', PW);
  const callee = await ChatClient.create(base, CALLEE, 'CALLEE_DEVICE', PW);
  const other = await ChatClient.create(base, OTHER, 'OTHER_DEVICE', PW);
  await owner.createRoom(ROOM, [OWNER, CALLEE]);
  await owner.createRoom(OTHER_ROOM, [OWNER, OTHER]);
  return {
    db, srv, base, owner, callee, other,
    stop: async () => {
      await new Promise((resolve) => srv.server.close(resolve));
      await db?.close();
    },
  };
}

test('call creation is idempotent for the same caller device and request, and rejects cross-room key reuse', async () => {
  const s = await setup();
  try {
    const originalRequest = {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-idempotency-key-0001',
    };
    const first = await request(s.base, 'POST', '/calls', s.owner.token, originalRequest);
    assert.equal(first.status, 201);
    assert.ok(first.body.callId);

    const replay = await request(s.base, 'POST', '/calls', s.owner.token, originalRequest);
    assert.equal(replay.status, 200, 'an exact retry returns the existing call');
    assert.equal(replay.body.callId, first.body.callId, 'retry must not create a second call');
    assert.equal(replay.body.state, first.body.state);

    const conflictingReuse = await request(s.base, 'POST', '/calls', s.owner.token, {
      ...originalRequest,
      roomId: OTHER_ROOM,
    });
    assert.equal(conflictingReuse.status, 409);
    assert.equal(conflictingReuse.body.code, 'call_idempotency_conflict');

    const incoming = await request(s.base, 'GET', '/calls/incoming', s.callee.token);
    assert.equal(incoming.status, 200);
    assert.equal(incoming.body.calls.length, 1);
    assert.equal(incoming.body.calls[0].callId, first.body.callId);
  } finally {
    await s.stop();
  }
});

test('call idempotency key is bound to the originating device', async () => {
  const s = await setup();
  try {
    const created = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-idempotency-device-01',
    });
    assert.equal(created.status, 201);

    const secondDevice = await ChatClient.loginFromNewDevice(s.base, OWNER, PW, 'OWNER_SECOND_DEVICE', s.owner);
    const replayFromOtherDevice = await request(s.base, 'POST', '/calls', secondDevice.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-idempotency-device-01',
    });
    assert.equal(replayFromOtherDevice.status, 403);
    assert.equal(replayFromOtherDevice.body.code, 'call_device_mismatch');
  } finally {
    await s.stop();
  }
});
