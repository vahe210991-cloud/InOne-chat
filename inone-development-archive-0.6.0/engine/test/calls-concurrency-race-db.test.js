import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@calls-race-owner:inone.test';
const CALLEE = '@calls-race-callee:inone.test';
const ROOM = '!calls-race-room:inone.test';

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
  await owner.createRoom(ROOM, [OWNER, CALLEE]);
  return {
    db, srv, base, owner, callee,
    stop: async () => {
      await new Promise((resolve) => srv.server.close(resolve));
      await db?.close();
    },
  };
}

test('concurrent retries for one clientCallId create exactly one call and converge on its ID', async () => {
  const s = await setup();
  try {
    const payload = {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-race-idempotency-0001',
    };
    const results = await Promise.all([
      request(s.base, 'POST', '/calls', s.owner.token, payload),
      request(s.base, 'POST', '/calls', s.owner.token, payload),
    ]);

    assert.deepEqual(results.map((r) => r.status).sort(), [200, 201]);
    assert.ok(results[0].body.callId);
    assert.equal(results[0].body.callId, results[1].body.callId);

    const incoming = await request(s.base, 'GET', '/calls/incoming', s.callee.token);
    assert.equal(incoming.status, 200);
    assert.equal(incoming.body.calls.length, 1, 'the callee must see one call, not duplicate rows');
    assert.equal(incoming.body.calls[0].callId, results[0].body.callId);
  } finally {
    await s.stop();
  }
});

test('simultaneous answers from two callee devices bind the call to exactly one device', async () => {
  const s = await setup();
  try {
    const secondCalleeDevice = await ChatClient.loginFromNewDevice(
      s.base, CALLEE, PW, 'CALLEE_SECOND_DEVICE', s.callee,
    );
    const created = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-race-answer-0001',
    });
    assert.equal(created.status, 201);
    const callId = created.body.callId;

    const answers = await Promise.all([
      request(s.base, 'POST', `/calls/${callId}/answer`, s.callee.token, {}),
      request(s.base, 'POST', `/calls/${callId}/answer`, secondCalleeDevice.token, {}),
    ]);
    assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409]);
    const winnerIndex = answers.findIndex((r) => r.status === 200);
    const loserIndex = 1 - winnerIndex;
    assert.equal(answers[loserIndex].body.code, 'call_answered_elsewhere');

    const [firstView, secondView] = await Promise.all([
      request(s.base, 'GET', `/calls/${callId}`, s.callee.token),
      request(s.base, 'GET', `/calls/${callId}`, secondCalleeDevice.token),
    ]);
    assert.equal(firstView.status, 200);
    assert.equal(secondView.status, 200);
    assert.equal(firstView.body.call.state, 'connecting');
    assert.equal(secondView.body.call.state, 'connecting');
    assert.equal(firstView.body.call.deviceStatus, winnerIndex === 0 ? 'available' : 'answered_elsewhere');
    assert.equal(secondView.body.call.deviceStatus, winnerIndex === 1 ? 'available' : 'answered_elsewhere');
  } finally {
    await s.stop();
  }
});
