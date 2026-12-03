import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardProfileService, ContactCardProfileServiceError } from '../src/contact-card/profile-service.js';
import { createPublicInOneId, isPublicInOneId } from '../src/contact-card/public-id.js';

test('public InOne ID is opaque, random and has no internal ID input', () => {
  const a = createPublicInOneId();
  const b = createPublicInOneId();
  assert.equal(isPublicInOneId(a), true);
  assert.equal(isPublicInOneId(b), true);
  assert.notEqual(a, b);
  assert.equal(isPublicInOneId('internal-user-id'), false);
});

function fakeStore() {
  const calls = [];
  const profile = { userId: 'user-internal', publicId: 'P'.repeat(22) };
  return {
    calls,
    profile,
    async getUserProfile() { calls.push('getUserProfile'); return null; },
    async ensureUserProfile(args) { calls.push(['ensureUserProfile', args]); return profile; },
    async updateUserProfile(args) { calls.push(['updateUserProfile', args]); return args; },
    async upsertUserMethod(args) { calls.push(['upsertUserMethod', args]); return args; },
    async listUserMethods() { calls.push('listUserMethods'); return []; },
    async listPublishedUserMethods() { calls.push('listPublishedUserMethods'); return []; },
    async deleteUserMethod(args) { calls.push(['deleteUserMethod', args]); return true; },
    async getPublicUserProfile() { return { subjectRef:'subject-ref', displayName: 'InOne', inoneId: 'P'.repeat(22), updatedAt: 100 }; },
    async findUserIdBySubjectRef() { return 'internal-user-id'; },
    async findOrganizationIdBySubjectRef() { return 'internal-org-id'; },
    async ensureOrganizationProfile(args) { calls.push(['ensureOrganizationProfile', args]); return { orgId: args.organizationId }; },
    async updateOrganizationProfile(args) { calls.push(['updateOrganizationProfile', args]); return args; },
    async upsertOrganizationMethod(args) { calls.push(['upsertOrganizationMethod', args]); return args; },
    async listOrganizationMethods() { return []; },
    async listPublishedOrganizationMethods() { return []; },
    async deleteOrganizationMethod(args) { calls.push(['deleteOrganizationMethod', args]); return true; },
    async getPublicOrganizationProfile() { return { subjectRef:'org-subject-ref', displayName: 'Org', inoneId: 'O'.repeat(22), updatedAt: 100 }; },
  };
}

test('personal card settings always use the authenticated actor and opt-in publication', async () => {
  const store = fakeStore();
  const service = createContactCardProfileService({
    store,
    authorizeOrganizationManager: async () => null,
    now: () => 100,
    publicIdFactory: () => 'P'.repeat(22),
    methodIdFactory: () => 'M'.repeat(22),
  });
  const result = await service.upsertMyMethod({
    actorUserId: 'user-internal',
    method: { type: 'email', value: 'owner@example.test' },
  });
  const call = store.calls.find((x) => Array.isArray(x) && x[0] === 'upsertUserMethod')[1];
  assert.equal(call.userId, 'user-internal');
  assert.equal(call.isPublished, false);
  assert.equal(call.methodId, 'M'.repeat(22));
  assert.equal(result.now, 100);
});

test('organization profile requires canonical owner/admin authorization and approved status to publish', async () => {
  const store = fakeStore();
  let authCalls = 0;
  const service = createContactCardProfileService({
    store,
    authorizeOrganizationManager: async ({ actorUserId, organizationId, requireApproved }) => {
      authCalls++;
      assert.equal(actorUserId, 'admin-user');
      assert.equal(organizationId, 'org-canonical');
      assert.equal(requireApproved, false);
      return { orgId: 'org-canonical', role: 'admin', status: 'pending' };
    },
    now: () => 100,
    publicIdFactory: () => 'O'.repeat(22),
  });
  await assert.rejects(
    service.updateMyOrganizationProfile({
      actorUserId: 'admin-user', organizationId: 'org-canonical', patch: {}, publish: true,
    }),
    (error) => error instanceof ContactCardProfileServiceError && error.code === 'ORGANIZATION_NOT_APPROVED',
  );
  assert.equal(authCalls, 1);
  assert.equal(store.calls.some((x) => Array.isArray(x) && x[0] === 'updateOrganizationProfile'), false);
});

test('organization method listing performs canonical owner/admin authorization first', async () => {
  const store = fakeStore();
  let authorized = false;
  const service = createContactCardProfileService({
    store,
    authorizeOrganizationManager: async ({ actorUserId, organizationId }) => {
      authorized = true;
      assert.equal(actorUserId,'admin');
      assert.equal(organizationId,'org1');
      return {orgId:'org1',role:'owner',status:'approved'};
    },
    now:()=>100,
  });
  await service.listMyOrganizationMethods({actorUserId:'admin',organizationId:'org1'});
  assert.equal(authorized,true);
  assert.ok(store.calls.some(x=>Array.isArray(x)&&x[0]==='ensureOrganizationProfile'));
});

test('public cards expose opaque subject references, never internal account identifiers', async () => {
  const store = fakeStore();
  const service = createContactCardProfileService({
    store, authorizeOrganizationManager: async () => null, now: () => 100,
  });
  const card = await service.getPublicUserCardBySubjectRef({subjectRef:'subject-ref'});
  assert.deepEqual(card.subject,{type:'user',id:'subject-ref'});
  assert.equal(card.displayName,'InOne');
  assert.equal('userId' in card,false);
  assert.equal(card.updatedAt,'1970-01-01T00:00:00.100Z');
});

test('organization member cannot publish and caller-supplied org id is never treated as authorization', async () => {
  const store = fakeStore();
  const service = createContactCardProfileService({
    store,
    authorizeOrganizationManager: async () => ({ orgId: 'org-other', role: 'owner', status: 'approved' }),
    now: () => 100,
  });
  await assert.rejects(
    service.getMyOrganizationProfile({ actorUserId: 'member', organizationId: 'org-requested' }),
    (error) => error instanceof ContactCardProfileServiceError && error.status === 404,
  );
  assert.equal(store.calls.length, 0);
});
