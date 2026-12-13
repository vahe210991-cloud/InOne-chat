import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContactCardProfileStore } from '../src/contact-card/profile-store.js';

const row = { user_id:'internal-id', public_id:'A'.repeat(22), subject_ref:'subject-ref-opaque', share_display_name:false, share_inone_id:false,
  headline:null, share_headline:false, organization_name:null, share_organization_name:false,
  description:null, share_description:false, updated_at:'10' };

test('ensures separate opaque public ID while all publication permissions remain disabled', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[row]}; } } });
  const result = await store.ensureUserProfile({userId:'internal-id',publicId:'A'.repeat(22),now:10});
  assert.match(call.sql,/ON CONFLICT \(user_id\) DO UPDATE SET user_id = EXCLUDED.user_id/);
  assert.equal(call.values[0],'internal-id');
  assert.equal(result.publicId,'A'.repeat(22));
  assert.equal(result.shareDisplayName,false);
  assert.equal(result.shareInoneId,false);
});

test('user updates accept only explicit allowlisted fields and boolean permissions', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[row]}; } } });
  await store.updateUserProfile({userId:'internal-id',patch:{shareDisplayName:true,shareInoneId:false,headline:'Engineer',shareHeadline:false},now:11});
  assert.match(call.sql,/share_display_name = \$2/);
  assert.match(call.sql,/share_inone_id = \$3/);
  assert.equal(call.values.at(-1),11);
  await assert.rejects(store.updateUserProfile({userId:'internal-id',patch:{email:true},now:11}),/Unknown/);
  await assert.rejects(store.updateUserProfile({userId:'internal-id',patch:{shareDisplayName:'yes'},now:11}),/boolean/);
});

test('contact method publication is explicitly false unless owner opts in', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[{
    method_id:'m1',method_type:'email',label:'work',value:'owner@example.test',is_published:false,
    sort_order:0,created_at:'10',updated_at:'10',
  }]}; } } });
  const method = await store.upsertUserMethod({methodId:'m1',userId:'u1',type:'email',label:'work',value:'owner@example.test',now:10});
  assert.equal(method.isPublished,false);
  assert.equal(call.values[5],false);
  assert.match(call.sql,/WHERE contact_card_user_methods.user_id=EXCLUDED.user_id/);
});

test('public user projection excludes email and phone and requires an explicit publishable field', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[{
    public_id:'A'.repeat(22),subject_ref:'subject-ref-opaque',share_inone_id:false,display_name:'Owner',headline:null,organization_name:null,
    description:null,updated_at:'12',
  }]}; } } });
  const card = await store.getPublicUserProfile({userId:'internal-id'});
  assert.equal(card.inoneId,null);
  assert.equal(card.subjectRef,'subject-ref-opaque');
  assert.equal(card.displayName,'Owner');
  assert.match(call.sql,/WHERE cp.user_id=\$1 AND \(cp.share_display_name=TRUE OR cp.share_inone_id=TRUE/);
  assert.doesNotMatch(call.sql,/p\.email|phones/);
});

test('organization public projection requires both explicit publication and approved status', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[]}; } } });
  assert.equal(await store.getPublicOrganizationProfile({organizationId:'org1'}),null);
  assert.match(call.sql,/cp.is_published=TRUE AND o.status='approved'/);
});

test('organization can publish or unpublish existing content without an unrelated profile edit', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[]}; } } });
  await store.updateOrganizationProfile({organizationId:'org1',patch:{},actorUserId:'admin1',publish:false,now:21});
  assert.deepEqual(call.values,['org1',false,null,null,21]);
  assert.match(call.sql,/is_published=\$2/);
});

test('organization publication records the actor and clears publication metadata on unpublish', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[]}; } } });
  await store.updateOrganizationProfile({organizationId:'org1',patch:{headline:'Construction'},actorUserId:'admin1',publish:true,now:20});
  assert.deepEqual(call.values,['org1','Construction',true,'admin1',20,20]);
  assert.match(call.sql,/published_by_user_id=\$4/);
});

test('owner method listing includes private entries only for that owner', async () => {
  let call;
  const store = createContactCardProfileStore({ pool:{ async query(sql,values){ call={sql,values}; return {rows:[{
    method_id:'m1',method_type:'email',label:'work',value:'private@example.test',
    is_published:false,sort_order:0,created_at:'1',updated_at:'2',
  }]}; } } });
  const methods = await store.listUserMethods({userId:'owner-1'});
  assert.equal(methods.length,1);
  assert.equal(methods[0].isPublished,false);
  assert.deepEqual(call.values,['owner-1']);
  assert.doesNotMatch(call.sql,/is_published=TRUE/);
});


test('user profile updates return the opaque subject reference', async () => {
  let call;
  const updated = { ...row, share_display_name: true };
  const store = createContactCardProfileStore({ pool: { async query(sql, values) {
    call = { sql, values };
    return { rows: [updated] };
  } } });
  const result = await store.updateUserProfile({
    userId: 'internal-id', patch: { shareDisplayName: true }, now: 11,
  });
  assert.match(call.sql, /RETURNING user_id, public_id, subject_ref,/);
  assert.equal(result.subjectRef, 'subject-ref-opaque');
});

test('organization profile updates return the opaque subject reference', async () => {
  let call;
  const updated = {
    org_id: 'org-1', public_id: 'A'.repeat(22), subject_ref: 'org-subject-ref',
    headline: 'Construction', description: null, is_published: true,
    published_by_user_id: 'admin-1', published_at: '20', updated_at: '20',
  };
  const store = createContactCardProfileStore({ pool: { async query(sql, values) {
    call = { sql, values };
    return { rows: [updated] };
  } } });
  const result = await store.updateOrganizationProfile({
    organizationId: 'org-1', patch: { headline: 'Construction' },
    actorUserId: 'admin-1', publish: true, now: 20,
  });
  assert.match(call.sql, /RETURNING org_id,public_id,subject_ref,/);
  assert.equal(result.subject_ref, 'org-subject-ref');
});
