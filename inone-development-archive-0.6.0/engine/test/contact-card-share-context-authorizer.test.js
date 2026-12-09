import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanonicalShareContextAuthorizer } from '../src/contact-card/share-context-authorizer.js';

function fixture({
  account = true,
  role = 'member',
  status = 'approved',
  publicProfile = { subjectRef: 'opaque-public-subject' },
} = {}) {
  const calls = [];
  const store = {
    async hasAccount(userId) { calls.push(['hasAccount', userId]); return account; },
    async orgRoleOf(orgId, userId) { calls.push(['orgRoleOf', orgId, userId]); return role; },
    async orgStatus(orgId) { calls.push(['orgStatus', orgId]); return status; },
  };
  const getPublicOrganizationProfile = async ({ organizationId }) => {
    calls.push(['getPublicOrganizationProfile', organizationId]);
    return publicProfile;
  };
  return {
    calls,
    authorize: createCanonicalShareContextAuthorizer({ store, getPublicOrganizationProfile }),
  };
}

test('personal shares are bound to the authenticated actor and reject organization selectors', async () => {
  const f = fixture();
  assert.deepEqual(await f.authorize({ actorUserId: 'user-1', context: 'personal' }), {
    subjectType: 'user', subjectId: 'user-1', organizationId: null,
  });
  assert.equal(await f.authorize({
    actorUserId: 'user-1', context: 'personal', organizationId: 'org-1',
  }), null);
  assert.deepEqual(f.calls, [['hasAccount', 'user-1'], ['hasAccount', 'user-1']]);
});

test('business shares require canonical membership and approved organization status', async () => {
  const f = fixture({ role: 'member' });
  assert.deepEqual(await f.authorize({
    actorUserId: 'user-1', context: 'business', organizationId: 'org-1',
    role: 'owner', status: 'approved',
  }), {
    subjectType: 'user', subjectId: 'user-1', organizationId: 'org-1',
  });
  const pending = fixture({ role: 'member', status: 'pending' });
  assert.equal(await pending.authorize({
    actorUserId: 'user-1', context: 'business', organizationId: 'org-1',
  }), null);
  const outsider = fixture({ role: null });
  assert.equal(await outsider.authorize({
    actorUserId: 'user-1', context: 'business', organizationId: 'org-1',
  }), null);
  const unknownRole = fixture({ role: 'auditor' });
  assert.equal(await unknownRole.authorize({
    actorUserId: 'user-1', context: 'business', organizationId: 'org-1',
  }), null);
});

test('organization shares require approved status, owner/admin role and a published public profile', async () => {
  for (const role of ['owner', 'admin']) {
    const f = fixture({ role });
    assert.deepEqual(await f.authorize({
      actorUserId: 'user-1', context: 'organization', organizationId: 'org-1',
      role: 'member', status: 'pending',
    }), {
      subjectType: 'organization', subjectId: 'org-1', organizationId: 'org-1',
    });
    assert.ok(f.calls.some((call) => call[0] === 'getPublicOrganizationProfile'));
  }
  for (const options of [
    { role: 'member' },
    { role: 'owner', status: 'pending' },
    { role: 'admin', publicProfile: null },
  ]) {
    const f = fixture(options);
    assert.equal(await f.authorize({
      actorUserId: 'user-1', context: 'organization', organizationId: 'org-1',
    }), null);
  }
});

test('unknown accounts, malformed selectors and unsupported contexts fail closed', async () => {
  const noAccount = fixture({ account: false });
  assert.equal(await noAccount.authorize({ actorUserId: 'user-1', context: 'personal' }), null);
  const f = fixture();
  assert.equal(await f.authorize({ actorUserId: 'user-1', context: 'business', organizationId: 'org-' + String.fromCharCode(10) + '1' }), null);
  assert.equal(await f.authorize({ actorUserId: 'user-1', context: 'unknown', organizationId: 'org-1' }), null);
});

test('canonical dependencies are mandatory', () => {
  assert.throws(() => createCanonicalShareContextAuthorizer({
    store: { hasAccount() {}, orgRoleOf() {} },
    getPublicOrganizationProfile() {},
  }), /orgStatus must be a function/);
  assert.throws(() => createCanonicalShareContextAuthorizer({
    store: { hasAccount() {}, orgRoleOf() {}, orgStatus() {} },
  }), /getPublicOrganizationProfile must be a function/);
});

test('valid ordinary identifiers are accepted while control characters are rejected', async () => {
  const f = fixture();
  assert.deepEqual(await f.authorize({ actorUserId: 'user-123', context: 'personal' }), {
    subjectType: 'user', subjectId: 'user-123', organizationId: null,
  });
  assert.equal(await f.authorize({ actorUserId: 'user-' + String.fromCharCode(10) + '123', context: 'personal' }), null);
  assert.equal(await f.authorize({ actorUserId: 'user-123', context: 'business', organizationId: 'org-' + String.fromCharCode(0) + 'x' }), null);
});
