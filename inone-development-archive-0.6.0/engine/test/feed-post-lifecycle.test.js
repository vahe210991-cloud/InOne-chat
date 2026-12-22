import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from '../src/server.js';
import { createFeedPostgresJobStore } from '../src/feed-postgres-job-store.js';
import { createFeedPostStore } from '../src/feed-post-store.js';
import { createMemoryObjectStore } from '../src/object-store.js';
import { ChatClient, DEFAULT_PASSWORD } from '../src/client.js';
import { storeForTest } from './helpers.js';
const PEPPER=randomBytes(32).toString('hex'), OWNER='@feed-post-owner:example.test', OTHER='@feed-post-other:example.test';
const JPEG=Buffer.from([0xff,0xd8,0xff,0xe0,0x00,0x10,0x4a,0x46,0x49,0x46,0x00,0x01,0x02,0x03]);
async function request(base,method,path,token,body,headers={}){const r=await fetch(base+path,{method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});const t=await r.text();return {status:r.status,json:t?JSON.parse(t):{}};}
test('Feed post lifecycle enforces READY ownership, idempotency, revision fencing and immediate delete visibility', {skip:!process.env.DATABASE_URL},async()=>{
 const db=await storeForTest(PEPPER);const objectStore={...createMemoryObjectStore(),root:'/tmp'};const feedObjectStore={...createMemoryObjectStore(),root:'/tmp'};const feedOutputStore=createMemoryObjectStore();
 const postStore=createFeedPostStore({pool:db.pool,cursorSecret:PEPPER});
 const srv=createServer({pinPepper:PEPPER,store:db.store,objectStore,feedJobStore:createFeedPostgresJobStore({pool:db.pool}),feedObjectStore,feedOutputStore,feedPostStore:postStore,feedUploadEnabled:true,feedStorageMaxBytes:100*1024*1024,feedStorageMinFreeBytes:1,registrationMode:'open',requirePhone:false});
 await new Promise(r=>srv.server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${srv.server.address().port}`;
 try{
  const owner=await ChatClient.create(base,OWNER,'feed-post-device',DEFAULT_PASSWORD),other=await ChatClient.create(base,OTHER,'feed-post-other',DEFAULT_PASSWORD);
  await db.store.setNicknameForTests(OWNER,'Feed Owner');await db.store.setNicknameForTests(OTHER,'Other Owner');
  const up=await fetch(base+'/feed/media',{method:'POST',headers:{authorization:`Bearer ${owner.token}`,'content-length':String(JPEG.length),'idempotency-key':'feed-post-media-upload-0001'},body:JPEG});assert.equal(up.status,202);const {mediaId}=await up.json();
  await db.pool.query("UPDATE feed_media SET processing_status='ready',ready_at=clock_timestamp() WHERE media_id=$1",[mediaId]);
  await db.pool.query("UPDATE feed_media_jobs SET state='ready' WHERE media_id=$1",[mediaId]);
  const objectId='abcdefabcdefabcdefabcdefabcdefab';
  await feedOutputStore.put(objectId,JPEG);
  const artifact=[{variant:'preview',contentType:'image/jpeg',byteLength:JPEG.length,sha256:createHash('sha256').update(JPEG).digest('hex'),width:null,height:null,durationMs:null,objectId}];
  await db.pool.query('UPDATE feed_media SET artifact_manifest=$2::jsonb WHERE media_id=$1',[mediaId,JSON.stringify(artifact)]);
  await db.pool.query("UPDATE feed_upload_reservations SET state='committed' WHERE media_id=$1",[mediaId]);
  const created=await request(base,'POST','/feed/posts',owner.token,{caption:'First post',mediaIds:[mediaId],audience:'ALL'},{'idempotency-key':'feed-post-create-key-0001'});
  assert.equal(created.status,201);assert.equal(created.json.author.nickname,'Feed Owner');assert.equal(created.json.revision,1);assert.equal(created.json.media.length,1);assert.equal('ownerId' in created.json,false);
  const replay=await request(base,'POST','/feed/posts',owner.token,{caption:'First post',mediaIds:[mediaId],audience:'ALL'},{'idempotency-key':'feed-post-create-key-0001'});assert.equal(replay.status,200);assert.equal(replay.json.postId,created.json.postId);
  const conflict=await request(base,'POST','/feed/posts',owner.token,{caption:'different',mediaIds:[mediaId],audience:'ALL'},{'idempotency-key':'feed-post-create-key-0001'});assert.equal(conflict.status,409);
  const foreign=await request(base,'GET',`/feed/posts/${created.json.postId}`,other.token);assert.equal(foreign.status,200);
  const anonymous=await fetch(base+`/feed/media/${mediaId}/preview`);assert.equal(anonymous.status,401);await anonymous.arrayBuffer();
  const delivered=await fetch(base+`/feed/media/${mediaId}/preview`,{headers:{authorization:`Bearer ${other.token}`}});
  assert.equal(delivered.status,200);assert.equal(delivered.headers.get('content-type'),'image/jpeg');assert.equal(delivered.headers.get('cache-control'),'private, no-store');assert.deepEqual(Buffer.from(await delivered.arrayBuffer()),JPEG);
  const forgedAudience=await request(base,'PATCH',`/feed/posts/${created.json.postId}`,owner.token,{caption:'Edited',expectedRevision:1,audience:'ALL'});assert.equal(forgedAudience.status,400);
  const edit=await request(base,'PATCH',`/feed/posts/${created.json.postId}`,owner.token,{caption:'Edited',expectedRevision:1});assert.equal(edit.status,200);assert.equal(edit.json.revision,2);assert.equal(edit.json.caption,'Edited');
  const foreignEdit=await request(base,'PATCH',`/feed/posts/${created.json.postId}`,other.token,{caption:'Hijack',expectedRevision:2});assert.equal(foreignEdit.status,404);
  const staleEdit=await request(base,'PATCH',`/feed/posts/${created.json.postId}`,owner.token,{caption:'Stale',expectedRevision:1});assert.equal(staleEdit.status,409);assert.equal(staleEdit.json.code,'revision_conflict');
  const feed=await request(base,'GET','/feed',other.token);assert.equal(feed.status,200);assert.equal(feed.json.posts[0].postId,created.json.postId);
  const del=await request(base,'DELETE',`/feed/posts/${created.json.postId}`,owner.token);assert.equal(del.status,200);assert.equal(del.json.state,'deleting');
  const hidden=await request(base,'GET',`/feed/posts/${created.json.postId}`,other.token);assert.equal(hidden.status,404);
  const hiddenMedia=await fetch(base+`/feed/media/${mediaId}/preview`,{headers:{authorization:`Bearer ${other.token}`}});assert.equal(hiddenMedia.status,404);await hiddenMedia.arrayBuffer();
  assert.equal((await db.pool.query('SELECT state FROM feed_post_cleanup_outbox WHERE post_id=$1',[created.json.postId])).rows[0].state,'queued');
 }finally{await new Promise((r,j)=>srv.server.close(e=>e?j(e):r()));await db.close();}
});
