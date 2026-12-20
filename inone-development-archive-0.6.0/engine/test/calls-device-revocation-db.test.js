import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD as PW } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const OWNER = '@calls-revoke-owner:inone.test';
const CALLEE = '@calls-revoke-callee:inone.test';
const OTHER = '@calls-revoke-other:inone.test';
const ROOM = '!calls-revoke-room:inone.test';
const OTHER_ROOM = '!calls-revoke-other-room:inone.test';
const enc = encodeURIComponent;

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

test('HTTP device revocation atomically ends the bound call, invalidates the session and releases call slots', async () => {
  const s = await setup();
  try {
    const started = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: ROOM,
      media: 'audio',
      clientCallId: 'calls-revoke-http-0001',
    });
    assert.equal(started.status, 201);
    const callId = started.body.callId;

    const offer = await request(s.base, 'POST', `/calls/${callId}/signals`, s.owner.token, {
      signal: { type: 'offer', sdp: 'v=0\\r\\n' },
    });
    assert.equal(offer.status, 200);

    const answered = await request(s.base, 'POST', `/calls/${callId}/answer`, s.callee.token, {});
    assert.equal(answered.status, 200);
    assert.equal(answered.body.call.state, 'connecting');

    const revoked = await request(
      s.base,
      'DELETE',
      `/devices/${enc('CALLEE_DEVICE')}`,
      s.callee.token,
    );
    assert.equal(revoked.status, 200);

    const state = await request(s.base, 'GET', `/calls/${callId}`, s.owner.token);
    assert.equal(state.status, 200);
    assert.equal(state.body.call.state, 'ended');

    const staleSession = await request(s.base, 'GET', '/calls/incoming', s.callee.token);
    assert.equal(staleSession.status, 401, 'revocation invalidates the exact device session');

    const relogin = await request(s.base, 'POST', '/login', null, {
      userId: CALLEE,
      password: PW,
      deviceId: 'CALLEE_DEVICE',
    });
    assert.equal(relogin.status, 403, 'revoked device identity cannot be silently reactivated');

    const nextCall = await request(s.base, 'POST', '/calls', s.owner.token, {
      roomId: OTHER_ROOM,
      media: 'audio',
      clientCallId: 'calls-revoke-http-0002',
    });
    assert.equal(nextCall.status, 201, 'revocation releases both participants call slots');
  } finally {
    await s.stop();
  }
});
