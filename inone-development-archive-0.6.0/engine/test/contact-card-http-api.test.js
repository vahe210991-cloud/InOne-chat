import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardHttpApi } from '../src/contact-card/http-api.js';
import { ContactCardServiceError } from '../src/contact-card/share-service.js';

function setup(overrides = {}) {
  const calls = [];
  const shareService = {
    async issueShare(input) { calls.push(['issue', input]); return { share: { id: 'share_1' }, token: 'A'.repeat(43), url: 'https://links.inone.test/c/token' }; },
    async listShares(input) { calls.push(['list', input]); return { data: [], pagination: { hasMore: false } }; },
    async resolveShare(input) { calls.push(['resolve', input]); if (input.token === 'invalid') throw new ContactCardServiceError(404, 'CONTACT_CARD_UNAVAILABLE'); return { card: { displayName: 'Public Card' }, share: { context: 'personal', channel: 'qr', expiresAt: new Date(1_900_000_000_000).toISOString() } }; },
    async revokeShare(input) { calls.push(['revoke', input]); return { revoked: true }; },
  };
  const api = createContactCardHttpApi({
    shareService,
    buildMyCard: async input => { calls.push(['me', input]); return { displayName: 'Owner', viewer: { isOwner: true } }; },
    buildSubjectCard: async input => { calls.push(['subject', input]); return { displayName: 'Subject' }; },
    addToContacts: async input => { calls.push(['add', input]); return { contactId: 'contact_1', alreadyExisted: false }; },
    profileService: {
      async getMyProfile(input) { calls.push(['getSettings',input]); return { publicId:'P'.repeat(22),subjectRef:'subject-ref',shareDisplayName:false,shareInoneId:false,updatedAt:10 }; },
      async updateMyProfile(input) { calls.push(['updateSettings',input]); return { publicId:'P'.repeat(22),subjectRef:'subject-ref',shareDisplayName:true,shareInoneId:false,updatedAt:11 }; },
      async listMyMethods(input) { calls.push(['listMethods',input]); return [{ methodId:'method-1',type:'email',value:'owner@example.test',isPublished:false,sortOrder:0,updatedAt:10 }]; },
      async upsertMyMethod(input) { calls.push(['upsertMethod',input]); return { methodId:'method-1',type:'email',value:'owner@example.test',isPublished:false,sortOrder:0,updatedAt:10 }; },
      async deleteMyMethod(input) { calls.push(['deleteMethod',input]); return true; },
      async getMyOrganizationProfile(input) { calls.push(['getOrgSettings',input]); return { public_id:'O'.repeat(22),subject_ref:'org-subject',is_published:false,updated_at:'10',published_at:null }; },
      async updateMyOrganizationProfile(input) { calls.push(['updateOrgSettings',input]); return { public_id:'O'.repeat(22),subject_ref:'org-subject',is_published:input.publish,updated_at:'11',published_at:input.publish?11:null }; },
      async listMyOrganizationMethods(input) { calls.push(['listOrgMethods',input]); return []; },
      async upsertMyOrganizationMethod(input) { calls.push(['upsertOrgMethod',input]); return { methodId:'org-method-1',type:'phone',value:'+37400000000',isPublished:false,sortOrder:0,updatedAt:10 }; },
      async deleteMyOrganizationMethod(input) { calls.push(['deleteOrgMethod',input]); return true; },
    },
    getTrustedClientKey: async meta => { calls.push(['trusted', meta]); return 'trusted-ip-key'; },
    isFeatureEnabled: async () => true,
    ...overrides,
  });
  return { api, calls };
}

test('public resolve is handled without a session and uses server-derived rate-limit identity', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'POST',
    url: '/contact-cards/resolve',
    body: { token: 'A'.repeat(43) },
    headers: { authorization: 'ignored by this public route' },
    requestMeta: { socketRemoteAddress: '198.51.100.7' },
  });
  assert.equal(result.status, 200);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(calls.find(x => x[0] === 'resolve')[1].trustedClientKey, 'trusted-ip-key');
  assert.equal(calls.find(x => x[0] === 'resolve')[1].viewerUserId, undefined);
});

test('resolve maps invalid and unavailable shares to the same no-store 404', async () => {
  const { api } = setup();
  const result = await api({ method: 'POST', url: '/contact-cards/resolve', body: { token: 'invalid' } });
  assert.equal(result.status, 404);
  assert.deepEqual(result.body, {
    statusCode: 404,
    error: 'CONTACT_CARD_UNAVAILABLE',
    message: 'Contact card unavailable',
  });
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('authenticated routes require the session identity, never a caller-supplied identity', async () => {
  const { api, calls } = setup();
  const unauthenticated = await api({ method: 'GET', url: '/contact-cards/me?userId=attacker' });
  assert.equal(unauthenticated.status, 401);
  const result = await api({
    method: 'GET',
    url: '/contact-cards/me?context=personal',
    session: { userId: 'canonical-user' },
    body: { userId: 'attacker' },
  });
  assert.equal(result.status, 200);
  assert.equal(calls.find(x => x[0] === 'me')[1].actorUserId, 'canonical-user');
});

test('share creation passes the session owner and idempotency key', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'POST',
    url: '/contact-cards/shares',
    session: { userId: 'owner-user' },
    headers: { 'Idempotency-Key': 'contact-card-idem-key-001' },
    body: { context: 'personal', channel: 'qr' },
  });
  assert.equal(result.status, 201);
  assert.equal(calls.find(x => x[0] === 'issue')[1].actorUserId, 'owner-user');
  assert.equal(calls.find(x => x[0] === 'issue')[1].idempotencyKey, 'contact-card-idem-key-001');
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('share listing defaults to personal and preserves cursor pagination', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'GET',
    url: '/contact-cards/shares?limit=15&cursor=opaque-cursor',
    session: { userId: 'owner-user' },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(calls.find(x => x[0] === 'list')[1], {
    actorUserId: 'owner-user',
    context: 'personal',
    organizationId: null,
    limit: 15,
    cursor: 'opaque-cursor',
  });
});

test('share revocation is owner-scoped and returns a non-cacheable 204', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'DELETE',
    url: '/contact-cards/shares/share_1',
    session: { userId: 'owner-user' },
  });
  assert.equal(result.status, 204);
  assert.equal(result.body, null);
  assert.equal(result.headers['cache-control'], 'no-store');
  assert.equal(calls.find(x => x[0] === 'revoke')[1].actorUserId, 'owner-user');
});

test('adding a subject to contacts does not grant message permission', async () => {
  const { api, calls } = setup();
  const result = await api({
    method: 'PUT',
    url: '/contacts/user/subject_1',
    session: { userId: 'owner-user' },
    headers: { 'Idempotency-Key': 'contact-card-idem-key-002' },
    body: { source: 'qr' },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { contactId: 'contact_1', inContacts: true, alreadyExisted: false });
  assert.equal('canMessage' in result.body, false);
  assert.equal(calls.find(x => x[0] === 'add')[1].actorUserId, 'owner-user');
});

test('feature flag fails closed and all Contact Card responses are no-store', async () => {
  const { api } = setup({ isFeatureEnabled: async () => false });
  const result = await api({
    method: 'POST',
    url: '/contact-cards/shares',
    session: { userId: 'owner-user' },
    body: { context: 'personal', channel: 'qr' },
  });
  assert.equal(result.status, 403);
  assert.equal(result.body.error, 'FEATURE_DISABLED');
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('unrelated paths are left for the canonical engine router', async () => {
  const { api } = setup();
  assert.deepEqual(await api({ method: 'GET', url: '/profile/me' }), { handled: false });
});

test('fails closed when trusted client identity cannot be derived', async () => {
  const { api } = setup({
    getTrustedClientKey: async () => { throw new Error('untrusted proxy metadata'); },
  });
  const result = await api({
    method: 'POST',
    url: '/contact-cards/resolve',
    body: { token: 'A'.repeat(43) },
  });
  assert.equal(result.status, 503);
  assert.equal(result.body.error, 'RESOLVE_RATE_LIMIT_UNAVAILABLE');
  assert.equal(result.headers['cache-control'], 'no-store');
});

test('owner settings are scoped to session identity and never return internal account IDs', async () => {
  const { api, calls } = setup();
  const result = await api({ method:'PATCH', url:'/contact-cards/me/settings', session:{userId:'owner-1'}, body:{shareDisplayName:true,shareInoneId:false} });
  assert.equal(result.status,200);
  assert.equal(result.body.shareDisplayName,true);
  assert.equal('userId' in result.body,false);
  assert.equal(calls.find(x=>x[0]==='updateSettings')[1].actorUserId,'owner-1');
});

test('contact method creation defaults to private and is owner scoped', async () => {
  const { api, calls } = setup();
  const result = await api({ method:'POST', url:'/contact-cards/me/methods', session:{userId:'owner-1'}, body:{type:'email',value:'owner@example.test'} });
  assert.equal(result.status,201);
  assert.equal(result.body.isPublished,false);
  assert.equal('userId' in result.body,false);
  assert.equal(calls.find(x=>x[0]==='upsertMethod')[1].actorUserId,'owner-1');
});

test('organization publication passes canonical actor and explicit publish choice to authorization service', async () => {
  const { api, calls } = setup();
  const result = await api({ method:'PATCH', url:'/contact-cards/organizations/org-opaque/settings', session:{userId:'org-admin'}, body:{headline:'Company',publish:true} });
  assert.equal(result.status,200);
  assert.equal(result.body.isPublished,true);
  const call = calls.find(x=>x[0]==='updateOrgSettings')[1];
  assert.equal(call.actorUserId,'org-admin');
  assert.equal(call.organizationId,'org-opaque');
  assert.deepEqual(call.patch,{headline:'Company'});
  assert.equal(call.publish,true);
});

test('organization method management never returns internal organization IDs', async () => {
  const { api, calls } = setup();
  const result = await api({ method:'POST', url:'/contact-cards/organizations/org-opaque/methods', session:{userId:'org-admin'}, body:{type:'phone',value:'+37400000000'} });
  assert.equal(result.status,201);
  assert.equal('organizationId' in result.body,false);
  assert.equal(calls.find(x=>x[0]==='upsertOrgMethod')[1].actorUserId,'org-admin');
});

test('profile settings fail closed when the canonical profile service is not wired', async () => {
  const { api } = setup({ profileService: null });
  const result = await api({ method:'GET', url:'/contact-cards/me/settings', session:{userId:'owner-1'} });
  assert.equal(result.status,503);
  assert.equal(result.body.error,'PROFILE_SERVICE_UNAVAILABLE');
  assert.equal(result.headers['cache-control'],'no-store');
});

test('contact method creation ignores caller-supplied method IDs and owner IDs', async () => {
  const { api, calls } = setup();
  const result = await api({
    method:'POST', url:'/contact-cards/me/methods', session:{userId:'owner-1'},
    body:{methodId:'attacker-chosen',userId:'attacker',type:'email',value:'owner@example.test'},
  });
  assert.equal(result.status,201);
  const call = calls.find(x=>x[0]==='upsertMethod')[1];
  assert.equal(call.actorUserId,'owner-1');
  assert.equal(call.method.methodId,undefined);
  assert.equal(call.method.userId,undefined);
});

test('owner can list all their contact methods including unpublished entries', async () => {
  const { api, calls } = setup();
  const result = await api({method:'GET',url:'/contact-cards/me/methods',session:{userId:'owner-1'}});
  assert.equal(result.status,200);
  assert.equal(result.body.data[0].isPublished,false);
  assert.equal('userId' in result.body.data[0],false);
  assert.equal(calls.find(x=>x[0]==='listMethods')[1].actorUserId,'owner-1');
});

test('organization method listing passes authenticated actor and organization selector to canonical authorization service', async () => {
  const { api, calls } = setup();
  const result = await api({method:'GET',url:'/contact-cards/organizations/org-opaque/methods',session:{userId:'org-admin'}});
  assert.equal(result.status,200);
  const call = calls.find(x=>x[0]==='listOrgMethods')[1];
  assert.equal(call.actorUserId,'org-admin');
  assert.equal(call.organizationId,'org-opaque');
});
