import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../src/server.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(24).toString('hex');
const ALICE = '@f01-alice:inone.test';
const BOB = '@f01-bob:inone.test';
const PASSWORD = DEFAULT_PASSWORD;

async function start() {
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
  return {
    base,
    async stop() {
      await new Promise((resolve) => srv.server.close(resolve));
      await db?.close();
    },
  };
}

async function statusWithoutCredentials(base, method, path) {
  const response = await fetch(base + path, { method });
  return response.status;
}

async function createAccounts(base) {
  const alice = await ChatClient.create(base, ALICE, 'A_PHONE', PASSWORD);
  const bob = await ChatClient.create(base, BOB, 'B_PHONE', PASSWORD);
  const aliceTablet = await ChatClient.loginFromNewDevice(base, ALICE, PASSWORD, 'A_TABLET', alice);
  return { alice, aliceTablet, bob };
}

// These tests exercise existing session/device controls only. They do not
// assert AIRK/RAK/DIK certificates, signed directories, or cryptographic identity.
test('F01 existing controls: device directory is authenticated and account-scoped', async () => {
  const s = await start();
  try {
    const { alice, aliceTablet, bob } = await createAccounts(s.base);

    assert.equal(await statusWithoutCredentials(s.base, 'GET', '/devices'), 401);

    const aliceDevices = await alice.raw('GET', '/devices');
    const aliceIds = aliceDevices.devices.map((device) => device.deviceId).sort();
    assert.deepEqual(aliceIds, ['A_PHONE', 'A_TABLET']);

    const bobDevices = await bob.raw('GET', '/devices');
    assert.deepEqual(bobDevices.devices.map((device) => device.deviceId), ['B_PHONE']);
    assert.equal(aliceIds.includes('B_PHONE'), false);
    assert.equal(aliceTablet.deviceId, 'A_TABLET');
  } finally {
    await s.stop();
  }
});

test('F01 existing controls: revocation invalidates only the selected device session', async () => {
  const s = await start();
  try {
    const { alice, aliceTablet, bob } = await createAccounts(s.base);

    assert.equal((await alice.raw('DELETE', '/devices/A_TABLET')).ok, true);

    await assert.rejects(
      aliceTablet.raw('GET', '/devices'),
      (error) => error.status === 401,
      'revoked device access token must stop authorizing requests',
    );
    await assert.rejects(
      aliceTablet.raw('POST', '/token/refresh', { refreshToken: aliceTablet.refreshToken }),
      (error) => error.status === 401,
      'revoked device refresh token must not create a new session',
    );

    assert.deepEqual(
      (await alice.raw('GET', '/devices')).devices.map((device) => device.deviceId),
      ['A_PHONE'],
      'the active directory omits the revoked device',
    );
    assert.equal(
      (await alice.raw('GET', '/devices')).devices[0].deviceId,
      'A_PHONE',
      'the revoking device remains active',
    );
    await assert.rejects(
      alice.raw('DELETE', '/devices/A_TABLET'),
      (error) => error.status === 404,
      'a second revoke is reported as an unknown device',
    );

    await assert.rejects(
      bob.raw('DELETE', '/devices/A_PHONE'),
      (error) => error.status === 404,
      'another account cannot revoke a device by guessing its device ID',
    );
    assert.deepEqual(
      (await bob.raw('GET', '/devices')).devices.map((device) => device.deviceId),
      ['B_PHONE'],
      'the other account remains unaffected',
    );
  } finally {
    await s.stop();
  }
});
