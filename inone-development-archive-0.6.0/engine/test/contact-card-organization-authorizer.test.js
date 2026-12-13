import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanonicalOrganizationManagerAuthorizer } from '../src/contact-card/organization-authorizer.js';

function fixture({ account = true, role = 'owner', status = 'approved' } = {}) {
  const calls = [];
  const store = {
    async hasAccount(userId) { calls.push(['hasAccount', userId]); return account; },
    async orgRoleOf(orgId, userId) { calls.push(['orgRoleOf', orgId, userId]); return role; },
    async orgStatus(orgId) { calls.push(['orgStatus', orgId]); return status; },
  };
  return { store, calls, authorize: createCanonicalOrganizationManagerAuthorizer({ store }) };
}

test('canonical owner and admin memberships are authorized with real organization status', async () => {
  for (const role of ['owner', 'admin']) {
    const f = fixture({ role, status: 'pending' });
    const result = await f.authorize({
      actorUserId: 'user-1',
      organizationId: 'org-1',
      role: 'owner',
      status: 'approved',
    });
    assert.deepEqual(result, { orgId: 'org-1', role, status: 'pending' });
    assert.equal(Object.isFrozen(result), true);
  }
});

test('members, missing accounts and missing organizations fail closed', async () => {
  for (const options of [
    { role: 'member' },
    { account: false, role: 'owner' },
    { role: 'owner', status: null },
  ]) {
    const f = fixture(options);
    assert.equal(await f.authorize({ actorUserId: 'user-1', organizationId: 'org-1' }), null);
  }
});

test('invalid selectors are rejected before canonical store access', async () => {
  const f = fixture();
  assert.equal(await f.authorize({ actorUserId: 'user-1', organizationId: 'org\n1' }), null);
  assert.equal(await f.authorize({ actorUserId: '', organizationId: 'org-1' }), null);
  assert.deepEqual(f.calls, []);
});

test('canonical store dependencies are mandatory', () => {
  assert.throws(
    () => createCanonicalOrganizationManagerAuthorizer({ store: { orgRoleOf() {}, orgStatus() {} } }),
    /hasAccount must be a function/,
  );
});
