import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@calls-reconnect-owner:inone.test';
const CALLEE = '@calls-reconnect-callee:inone.test';
const ROOM = '!calls-reconnect-room:inone.test';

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

test('signaling cursor resumes after a simulated disconnect without gaps or duplicate replay', async () => {
  const s = await setup();
  try {
    const created = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-reconnect-cursor-0001',
    });
    assert.equal(created.status, 201);
    const callId = created.body.callId;

    const offer = await request(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'offer-sdp-v1' },
    });
    assert.equal(offer.status, 200);
    assert.equal(offer.body.sequence, 1);

    const answered = await request(s.base, 'POST', `/calls/${callId}/answer`, s.callee.token, {});
    assert.equal(answered.status, 200);
    assert.equal(answered.body.call.state, 'connecting');

    const candidates = await Promise.all([
      request(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
        signal: { type: 'ice', candidate: 'candidate-a', sdpMid: '0', sdpMLineIndex: 0 },
      }),
      request(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
        signal: { type: 'ice', candidate: 'candidate-b', sdpMid: '0', sdpMLineIndex: 0 },
      }),
    ]);
    assert.deepEqual(candidates.map((item) => item.status), [200, 200]);
    assert.deepEqual(candidates.map((item) => item.body.sequence).sort(), [2, 3]);

    // First polling session receives the first event, then loses its connection.
    const initial = await request(s.base, 'GET', `/calls/${callId}/signals?after=0`, s.callee.token);
    assert.equal(initial.status, 200);
    assert.deepEqual(initial.body.signals.map((item) => item.sequence), [1, 2, 3]);

    // A reconnect with the last durably processed cursor resumes strictly after it.
    const resumed = await request(s.base, 'GET', `/calls/${callId}/signals?after=1`, s.callee.token);
    assert.equal(resumed.status, 200);
    assert.deepEqual(resumed.body.signals.map((item) => item.sequence), [2, 3]);
    assert.deepEqual(resumed.body.signals.map((item) => item.signal.candidate), ['candidate-a', 'candidate-b']);

    // Repeating a poll is safe: the server does not mutate or consume the signal log.
    const repeated = await request(s.base, 'GET', `/calls/${callId}/signals?after=1`, s.callee.token);
    assert.equal(repeated.status, 200);
    assert.deepEqual(repeated.body.signals, resumed.body.signals);

    const caughtUp = await request(s.base, 'GET', `/calls/${callId}/signals?after=3`, s.callee.token);
    assert.equal(caughtUp.status, 200);
    assert.deepEqual(caughtUp.body.signals, []);
  } finally {
    await s.stop();
  }
});

test('signaling resume remains bound to the answered device and rejects a second device', async () => {
  const s = await setup();
  try {
    const secondDevice = await ChatClient.loginFromNewDevice(
      s.base, CALLEE, PW, 'CALLEE_SECOND_DEVICE', s.callee,
    );
    const created = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-reconnect-device-0001',
    });
    assert.equal(created.status, 201);
    const callId = created.body.callId;

    const offer = await request(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'offer-sdp-v1' },
    });
    assert.equal(offer.status, 200);

    const answer = await request(s.base, 'POST', `/calls/${callId}/answer`, s.callee.token, {});
    assert.equal(answer.status, 200);

    const winnerResume = await request(
      s.base, 'GET', `/calls/${callId}/signals?after=0`, s.callee.token,
    );
    assert.equal(winnerResume.status, 200);
    assert.deepEqual(winnerResume.body.signals.map((item) => item.sequence), [1]);

    const otherDeviceResume = await request(
      s.base, 'GET', `/calls/${callId}/signals?after=0`, secondDevice.token,
    );
    assert.equal(otherDeviceResume.status, 409);
    assert.equal(otherDeviceResume.body.code, 'call_answered_elsewhere');
  } finally {
    await s.stop();
  }
});

test('signaling cursor rejects malformed, negative and unsafe sequence values', async () => {
  const s = await setup();
  try {
    const created = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-reconnect-cursor-0002',
    });
    assert.equal(created.status, 201);
    const callId = created.body.callId;

    for (const cursor of ['-1', '1.5', '9007199254740992', '1234567890123', 'abc']) {
      const response = await request(
        s.base, 'GET', `/calls/${callId}/signals?after=${encodeURIComponent(cursor)}`, s.callee.token,
      );
      assert.equal(response.status, 400, `cursor ${cursor} must be rejected`);
    }
  } finally {
    await s.stop();
  }
});
