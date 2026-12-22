import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
const ID=/^[a-f0-9]{32}$/u, KEY=/^[A-Za-z0-9._~-]{16,128}$/u, PAGE_SIZE=20, MAX_CAPTION=2000;
const hash=v=>createHash('sha256').update(v).digest('hex');
const fail=code=>{const e=new Error(code);e.code=code;throw e;};
const normalizeCaption=v=>{if(v===undefined||v===null)return null;if(typeof v!=='string')return null;const s=v.normalize('NFC').replace(/\r\n?/gu,'\n').trim();return s.length<=MAX_CAPTION?(s||null):null;};
const AUDIENCES=new Set(['ALL','CONTACTS','ORGANIZATION','GROUP','ONLY_ME']);
function organizationMemberSql(org,user){
 return "(\n EXISTS (SELECT 1 FROM org_members direct_member WHERE direct_member.org_id = "+org+" AND direct_member.user_id = "+user+")\n"
 + " OR EXISTS (SELECT 1 FROM org_links link JOIN org_members linked_member ON linked_member.org_id = CASE WHEN link.org_a = "+org+" THEN link.org_b ELSE link.org_a END AND linked_member.user_id = "+user
 + " JOIN organizations linked_org ON linked_org.org_id = linked_member.org_id AND linked_org.status = 'approved'"
 + " WHERE link.status = 'active' AND (link.org_a = "+org+" OR link.org_b = "+org+")"
 + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations linked_purge WHERE linked_purge.org_id = linked_member.org_id AND linked_purge.target_user_id = "+user+" AND linked_purge.state IN ('awaiting_mls','awaiting_device_purge')))\n)";
}
function visibilitySql(a,v){
 const oa=organizationMemberSql("target_org.org_id",v);
 const ga=organizationMemberSql("group_org.org_id",v);
 return "(\n "+a+".owner_id = "+v+" OR "+a+".audience = 'ALL'\n"
 + " OR ("+a+".audience = 'ORGANIZATION' AND EXISTS (SELECT 1 FROM organizations target_org WHERE target_org.org_id = "+a+".audience_target_id AND target_org.status = 'approved'"
 + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations target_purge WHERE target_purge.org_id = target_org.org_id AND target_purge.target_user_id = "+v+" AND target_purge.state IN ('awaiting_mls','awaiting_device_purge'))"
 + " AND "+oa+"))\n"
 + " OR ("+a+".audience = 'GROUP' AND EXISTS (SELECT 1 FROM rooms target_group JOIN room_members target_member ON target_member.room_id = target_group.room_id AND target_member.user_id = "+v
 + " WHERE target_group.room_id = "+a+".audience_target_id AND target_group.kind = 'group' AND (target_group.org_id IS NULL OR EXISTS (SELECT 1 FROM organizations group_org WHERE group_org.org_id = target_group.org_id AND group_org.status = 'approved'"
 + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations group_purge WHERE group_purge.org_id = group_org.org_id AND group_purge.target_user_id = "+v+" AND group_purge.state IN ('awaiting_mls','awaiting_device_purge'))"
 + " AND "+ga+"))))\n )";
}

export function createFeedPostStore({pool,cursorSecret,randomId=()=>randomBytes(16).toString('hex')}){
 if(!pool||typeof pool.connect!=='function')throw new TypeError('PostgreSQL pool required');
 if(typeof cursorSecret!=='string'||Buffer.byteLength(cursorSecret)<32)throw new TypeError('Cursor secret must be at least 32 bytes');
 const tx=async fn=>{const c=await pool.connect();try{await c.query('BEGIN');const v=await fn(c);await c.query('COMMIT');return v;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}};
 const dto=async(c,id,viewer)=>{const q=await c.query("SELECT p.post_id,p.owner_id,p.caption,p.audience,p.revision,p.created_at,p.updated_at,pr.nickname FROM feed_posts p JOIN profiles pr ON pr.user_id=p.owner_id WHERE p.post_id=$1 AND p.status='published' AND "+visibilitySql('p','$2'),[id,viewer]);const p=q.rows[0];if(!p||typeof p.nickname!=='string'||!p.nickname.trim())return null;const m=await c.query("SELECT pm.media_id,pm.position,f.kind,f.ready_at FROM feed_post_media pm JOIN feed_media f ON f.media_id=pm.media_id WHERE pm.post_id=$1 AND f.processing_status='ready' ORDER BY pm.position",[id]);return {postId:p.post_id,caption:p.caption,audience:p.audience,author:{nickname:p.nickname},media:m.rows.map(x=>({mediaId:x.media_id,kind:x.kind,position:x.position,readyAt:x.ready_at.toISOString()})),createdAt:p.created_at.toISOString(),updatedAt:p.updated_at.toISOString(),revision:Number(p.revision),isMine:viewer!==null&&p.owner_id===viewer};};
 const sign=payload=>{const b=Buffer.from(JSON.stringify(payload)).toString('base64url');return b+'.'+createHmac('sha256',cursorSecret).update(b).digest('base64url');};
 const parse=(token,scope,owner)=>{if(token==null)return null;if(typeof token!=='string'||token.length>1024)fail('FEED_POST_INVALID');const a=token.split('.');if(a.length!==2)fail('FEED_POST_INVALID');const expected=createHmac('sha256',cursorSecret).update(a[0]).digest(),got=Buffer.from(a[1],'base64url');if(got.length!==expected.length||!timingSafeEqual(got,expected))fail('FEED_POST_INVALID');let p;try{p=JSON.parse(Buffer.from(a[0],'base64url').toString());}catch{fail('FEED_POST_INVALID');}if(p?.v!==1||p.scope!==scope||(scope==='mine'&&p.ownerId!==owner)||typeof p.createdAt!=='string'||!Number.isFinite(Date.parse(p.createdAt))||!ID.test(p.postId??''))fail('FEED_POST_INVALID');return p;};
const assertAudienceTarget=async(c,ownerId,audience,targetId)=>{if(audience==='ORGANIZATION'){const q=await c.query("SELECT EXISTS(SELECT 1 FROM organizations target_org WHERE target_org.org_id=$2 AND target_org.status='approved' AND NOT EXISTS(SELECT 1 FROM org_purge_operations target_purge WHERE target_purge.org_id=target_org.org_id AND target_purge.target_user_id=$1 AND target_purge.state IN ('awaiting_mls','awaiting_device_purge')) AND "+organizationMemberSql('target_org.org_id','$1')+") AS allowed",[ownerId,targetId]);if(!q.rows[0]?.allowed)fail('FEED_AUDIENCE_NOT_AVAILABLE');}else if(audience==='GROUP'){const q=await c.query("SELECT EXISTS(SELECT 1 FROM rooms target_group JOIN room_members target_member ON target_member.room_id=target_group.room_id AND target_member.user_id=$1 WHERE target_group.room_id=$2 AND target_group.kind='group' AND (target_group.org_id IS NULL OR EXISTS(SELECT 1 FROM organizations target_org WHERE target_org.org_id=target_group.org_id AND target_org.status='approved' AND NOT EXISTS(SELECT 1 FROM org_purge_operations target_purge WHERE target_purge.org_id=target_org.org_id AND target_purge.target_user_id=$1 AND target_purge.state IN ('awaiting_mls','awaiting_device_purge')) AND "+organizationMemberSql('target_org.org_id','$1')+"))) AS allowed",[ownerId,targetId]);if(!q.rows[0]?.allowed)fail('FEED_AUDIENCE_NOT_AVAILABLE');}};
 return Object.freeze({
  async create({ownerId,caption:raw,mediaIds,idempotencyKey,audience,audienceTargetId=null}){const caption=normalizeCaption(raw);if(!AUDIENCES.has(audience))fail('FEED_POST_INVALID');const needsTarget=audience==='ORGANIZATION'||audience==='GROUP';if(needsTarget?typeof audienceTargetId!=='string'||!audienceTargetId.length||audienceTargetId.length>256||audienceTargetId!==audienceTargetId.trim()||/[\\u0000-\\u001f\\u007f]/u.test(audienceTargetId):audienceTargetId!==null)fail('FEED_POST_INVALID');if(audience==='CONTACTS')fail('FEED_AUDIENCE_UNAVAILABLE');if((raw!==undefined&&raw!==null&&caption===null)||!Array.isArray(mediaIds)||!mediaIds.length||mediaIds.some(x=>!ID.test(x??''))||new Set(mediaIds).size!==mediaIds.length||!KEY.test(idempotencyKey??''))fail('FEED_POST_INVALID');const keyHash=hash(idempotencyKey),fingerprint=hash(JSON.stringify({v:2,caption,mediaIds,audience,audienceTargetId}));return tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',[ownerId+'|'+keyHash]);const old=await c.query('SELECT post_id,request_fingerprint FROM feed_posts WHERE owner_id=$1 AND idempotency_key_hash=$2 FOR UPDATE',[ownerId,keyHash]);if(old.rows[0]){if(old.rows[0].request_fingerprint!==fingerprint)fail('FEED_POST_IDEMPOTENCY_CONFLICT');const post=await dto(c,old.rows[0].post_id,ownerId);if(!post)fail('FEED_POST_NOT_FOUND');return {post,replayed:true};}
   await assertAudienceTarget(c,ownerId,audience,audienceTargetId);
   const ready=await c.query("SELECT f.media_id FROM feed_media f JOIN feed_upload_reservations r ON r.media_id=f.media_id AND r.owner_id=f.owner_id AND r.state='committed' WHERE f.media_id=ANY($1::text[]) AND f.owner_id=$2 AND f.processing_status='ready' AND f.ready_at IS NOT NULL AND f.terminal_failed_at IS NULL AND NOT EXISTS(SELECT 1 FROM feed_post_media x WHERE x.media_id=f.media_id) FOR UPDATE OF f,r",[mediaIds,ownerId]);if(ready.rowCount!==mediaIds.length)fail('FEED_POST_MEDIA_NOT_READY');
   const postId=randomId();if(!ID.test(postId??''))throw new TypeError('Invalid post ID');await c.query("INSERT INTO feed_posts(post_id,owner_id,caption,audience,audience_target_id,status,revision,idempotency_key_hash,request_fingerprint) VALUES($1,$2,$3,$4,$5,'published',1,$6,$7)",[postId,ownerId,caption,audience,audienceTargetId,keyHash,fingerprint]);for(let i=0;i<mediaIds.length;i++)await c.query('INSERT INTO feed_post_media(post_id,media_id,position) VALUES($1,$2,$3)',[postId,mediaIds[i],i]);const post=await dto(c,postId,ownerId);if(!post)fail('FEED_POST_NOT_FOUND');return {post,replayed:false};});},
  async get(id,viewer){if(!ID.test(id??''))return null;return dto(pool,id,viewer);},
  async list({scope,ownerId=null,viewerId=null,cursor=null}){if(!['feed','mine'].includes(scope)||typeof viewerId!=='string'||!viewerId||(scope==='mine'&&(!ownerId||ownerId!==viewerId)))fail('FEED_POST_INVALID');const b=parse(cursor,scope,ownerId,viewerId),v=[viewerId];let where="p.status='published' AND "+visibilitySql('p','$1');if(scope==='mine'){v.push(ownerId);where+=' AND p.owner_id=
  async getMediaArtifact(mediaId,variant,viewerId){
   if(!ID.test(mediaId??'')||typeof variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(variant))return null;
   const q=await pool.query("SELECT f.artifact_manifest, f.quarantine_object_key FROM feed_media f JOIN feed_post_media pm ON pm.media_id=f.media_id JOIN feed_posts p ON p.post_id=pm.post_id WHERE f.media_id=$1 AND f.processing_status='ready' AND p.status='published' AND p.owner_id=f.owner_id AND "+visibilitySql('p','$2'),[mediaId,viewerId]);
   if(!q.rows[0]||!Array.isArray(q.rows[0].artifact_manifest)||q.rows[0].artifact_manifest.length<1||q.rows[0].artifact_manifest.length>32)return null;
   const allowed=new Set(['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']),seen=new Set(),objectIds=new Set();let selected=null;
   for(const item of q.rows[0].artifact_manifest){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
      ||typeof item.variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant)||seen.has(item.variant)
      ||typeof item.objectId!=='string'||!ID.test(item.objectId)||item.objectId===q.rows[0].quarantine_object_key||objectIds.has(item.objectId)||!allowed.has(item.contentType)
      ||!Number.isSafeInteger(item.byteLength)||item.byteLength<=0||typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(item.sha256)
      ||(item.width!==null&&(!Number.isSafeInteger(item.width)||item.width<=0))||(item.height!==null&&(!Number.isSafeInteger(item.height)||item.height<=0))
      ||(item.durationMs!==null&&(!Number.isSafeInteger(item.durationMs)||item.durationMs<=0)))return null;
    seen.add(item.variant);objectIds.add(item.objectId);if(item.variant===variant)selected=item;
   }
   return selected?{objectId:selected.objectId,contentType:selected.contentType,byteLength:selected.byteLength}:null;
  },
  async update({postId,ownerId,caption:raw,expectedRevision}){const caption=normalizeCaption(raw);if(!ID.test(postId??'')||(raw!==null&&caption===null)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET caption=$3,revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' AND revision=$4 RETURNING post_id",[postId,ownerId,caption,expectedRevision]);if(!q.rowCount){const e=await c.query('SELECT 1 FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');fail('FEED_POST_REVISION_CONFLICT');}return dto(c,postId,ownerId);});},
  async delete({postId,ownerId}){if(!ID.test(postId??''))fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET status='deleting',revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' RETURNING post_id",[postId,ownerId]);if(!q.rowCount){const e=await c.query('SELECT status FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');if(e.rows[0].status==='deleting')return {postId,state:'deleting'};fail('FEED_POST_NOT_FOUND');}await c.query("INSERT INTO feed_post_cleanup_outbox(post_id,state) VALUES($1,'queued') ON CONFLICT(post_id) DO NOTHING",[postId]);return {postId,state:'deleting'};});}
 });
}
+v.length;}if(b){v.push(b.createdAt,b.postId);where+=' AND (p.created_at,p.post_id)<(
  async getMediaArtifact(mediaId,variant){
   if(!ID.test(mediaId??'')||typeof variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(variant))return null;
   const q=await pool.query("SELECT f.artifact_manifest, f.quarantine_object_key FROM feed_media f JOIN feed_post_media pm ON pm.media_id=f.media_id JOIN feed_posts p ON p.post_id=pm.post_id WHERE f.media_id=$1 AND f.processing_status='ready' AND p.status='published' AND p.owner_id=f.owner_id",[mediaId]);
   if(!q.rows[0]||!Array.isArray(q.rows[0].artifact_manifest)||q.rows[0].artifact_manifest.length<1||q.rows[0].artifact_manifest.length>32)return null;
   const allowed=new Set(['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']),seen=new Set(),objectIds=new Set();let selected=null;
   for(const item of q.rows[0].artifact_manifest){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
      ||typeof item.variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant)||seen.has(item.variant)
      ||typeof item.objectId!=='string'||!ID.test(item.objectId)||item.objectId===q.rows[0].quarantine_object_key||objectIds.has(item.objectId)||!allowed.has(item.contentType)
      ||!Number.isSafeInteger(item.byteLength)||item.byteLength<=0||typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(item.sha256)
      ||(item.width!==null&&(!Number.isSafeInteger(item.width)||item.width<=0))||(item.height!==null&&(!Number.isSafeInteger(item.height)||item.height<=0))
      ||(item.durationMs!==null&&(!Number.isSafeInteger(item.durationMs)||item.durationMs<=0)))return null;
    seen.add(item.variant);objectIds.add(item.objectId);if(item.variant===variant)selected=item;
   }
   return selected?{objectId:selected.objectId,contentType:selected.contentType,byteLength:selected.byteLength}:null;
  },
  async update({postId,ownerId,caption:raw,expectedRevision}){const caption=normalizeCaption(raw);if(!ID.test(postId??'')||(raw!==null&&caption===null)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET caption=$3,revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' AND revision=$4 RETURNING post_id",[postId,ownerId,caption,expectedRevision]);if(!q.rowCount){const e=await c.query('SELECT 1 FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');fail('FEED_POST_REVISION_CONFLICT');}return dto(c,postId,ownerId);});},
  async delete({postId,ownerId}){if(!ID.test(postId??''))fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET status='deleting',revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' RETURNING post_id",[postId,ownerId]);if(!q.rowCount){const e=await c.query('SELECT status FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');if(e.rows[0].status==='deleting')return {postId,state:'deleting'};fail('FEED_POST_NOT_FOUND');}await c.query("INSERT INTO feed_post_cleanup_outbox(post_id,state) VALUES($1,'queued') ON CONFLICT(post_id) DO NOTHING",[postId]);return {postId,state:'deleting'};});}
 });
}
+(v.length-1)+'::timestamptz,
  async getMediaArtifact(mediaId,variant){
   if(!ID.test(mediaId??'')||typeof variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(variant))return null;
   const q=await pool.query("SELECT f.artifact_manifest, f.quarantine_object_key FROM feed_media f JOIN feed_post_media pm ON pm.media_id=f.media_id JOIN feed_posts p ON p.post_id=pm.post_id WHERE f.media_id=$1 AND f.processing_status='ready' AND p.status='published' AND p.owner_id=f.owner_id",[mediaId]);
   if(!q.rows[0]||!Array.isArray(q.rows[0].artifact_manifest)||q.rows[0].artifact_manifest.length<1||q.rows[0].artifact_manifest.length>32)return null;
   const allowed=new Set(['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']),seen=new Set(),objectIds=new Set();let selected=null;
   for(const item of q.rows[0].artifact_manifest){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
      ||typeof item.variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant)||seen.has(item.variant)
      ||typeof item.objectId!=='string'||!ID.test(item.objectId)||item.objectId===q.rows[0].quarantine_object_key||objectIds.has(item.objectId)||!allowed.has(item.contentType)
      ||!Number.isSafeInteger(item.byteLength)||item.byteLength<=0||typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(item.sha256)
      ||(item.width!==null&&(!Number.isSafeInteger(item.width)||item.width<=0))||(item.height!==null&&(!Number.isSafeInteger(item.height)||item.height<=0))
      ||(item.durationMs!==null&&(!Number.isSafeInteger(item.durationMs)||item.durationMs<=0)))return null;
    seen.add(item.variant);objectIds.add(item.objectId);if(item.variant===variant)selected=item;
   }
   return selected?{objectId:selected.objectId,contentType:selected.contentType,byteLength:selected.byteLength}:null;
  },
  async update({postId,ownerId,caption:raw,expectedRevision}){const caption=normalizeCaption(raw);if(!ID.test(postId??'')||(raw!==null&&caption===null)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET caption=$3,revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' AND revision=$4 RETURNING post_id",[postId,ownerId,caption,expectedRevision]);if(!q.rowCount){const e=await c.query('SELECT 1 FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');fail('FEED_POST_REVISION_CONFLICT');}return dto(c,postId,ownerId);});},
  async delete({postId,ownerId}){if(!ID.test(postId??''))fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET status='deleting',revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' RETURNING post_id",[postId,ownerId]);if(!q.rowCount){const e=await c.query('SELECT status FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');if(e.rows[0].status==='deleting')return {postId,state:'deleting'};fail('FEED_POST_NOT_FOUND');}await c.query("INSERT INTO feed_post_cleanup_outbox(post_id,state) VALUES($1,'queued') ON CONFLICT(post_id) DO NOTHING",[postId]);return {postId,state:'deleting'};});}
 });
}
+v.length+'::text)';}v.push(PAGE_SIZE+1);const q=await pool.query('SELECT p.post_id,p.created_at FROM feed_posts p WHERE '+where+' ORDER BY p.created_at DESC,p.post_id DESC LIMIT 
  async getMediaArtifact(mediaId,variant){
   if(!ID.test(mediaId??'')||typeof variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(variant))return null;
   const q=await pool.query("SELECT f.artifact_manifest, f.quarantine_object_key FROM feed_media f JOIN feed_post_media pm ON pm.media_id=f.media_id JOIN feed_posts p ON p.post_id=pm.post_id WHERE f.media_id=$1 AND f.processing_status='ready' AND p.status='published' AND p.owner_id=f.owner_id",[mediaId]);
   if(!q.rows[0]||!Array.isArray(q.rows[0].artifact_manifest)||q.rows[0].artifact_manifest.length<1||q.rows[0].artifact_manifest.length>32)return null;
   const allowed=new Set(['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']),seen=new Set(),objectIds=new Set();let selected=null;
   for(const item of q.rows[0].artifact_manifest){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
      ||typeof item.variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant)||seen.has(item.variant)
      ||typeof item.objectId!=='string'||!ID.test(item.objectId)||item.objectId===q.rows[0].quarantine_object_key||objectIds.has(item.objectId)||!allowed.has(item.contentType)
      ||!Number.isSafeInteger(item.byteLength)||item.byteLength<=0||typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(item.sha256)
      ||(item.width!==null&&(!Number.isSafeInteger(item.width)||item.width<=0))||(item.height!==null&&(!Number.isSafeInteger(item.height)||item.height<=0))
      ||(item.durationMs!==null&&(!Number.isSafeInteger(item.durationMs)||item.durationMs<=0)))return null;
    seen.add(item.variant);objectIds.add(item.objectId);if(item.variant===variant)selected=item;
   }
   return selected?{objectId:selected.objectId,contentType:selected.contentType,byteLength:selected.byteLength}:null;
  },
  async update({postId,ownerId,caption:raw,expectedRevision}){const caption=normalizeCaption(raw);if(!ID.test(postId??'')||(raw!==null&&caption===null)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET caption=$3,revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' AND revision=$4 RETURNING post_id",[postId,ownerId,caption,expectedRevision]);if(!q.rowCount){const e=await c.query('SELECT 1 FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');fail('FEED_POST_REVISION_CONFLICT');}return dto(c,postId,ownerId);});},
  async delete({postId,ownerId}){if(!ID.test(postId??''))fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET status='deleting',revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' RETURNING post_id",[postId,ownerId]);if(!q.rowCount){const e=await c.query('SELECT status FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');if(e.rows[0].status==='deleting')return {postId,state:'deleting'};fail('FEED_POST_NOT_FOUND');}await c.query("INSERT INTO feed_post_cleanup_outbox(post_id,state) VALUES($1,'queued') ON CONFLICT(post_id) DO NOTHING",[postId]);return {postId,state:'deleting'};});}
 });
}
+v.length,v);const more=q.rows.length>PAGE_SIZE,rows=q.rows.slice(0,PAGE_SIZE),posts=[];for(const r of rows){const p=await dto(pool,r.post_id,viewerId);if(p)posts.push(p);}const last=rows.at(-1);return {posts,nextCursor:more&&last?sign({v:1,scope,viewerId,...(scope==='mine'?{ownerId}:{}),createdAt:last.created_at.toISOString(),postId:last.post_id}):null};},
  async getMediaArtifact(mediaId,variant){
   if(!ID.test(mediaId??'')||typeof variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(variant))return null;
   const q=await pool.query("SELECT f.artifact_manifest, f.quarantine_object_key FROM feed_media f JOIN feed_post_media pm ON pm.media_id=f.media_id JOIN feed_posts p ON p.post_id=pm.post_id WHERE f.media_id=$1 AND f.processing_status='ready' AND p.status='published' AND p.owner_id=f.owner_id",[mediaId]);
   if(!q.rows[0]||!Array.isArray(q.rows[0].artifact_manifest)||q.rows[0].artifact_manifest.length<1||q.rows[0].artifact_manifest.length>32)return null;
   const allowed=new Set(['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']),seen=new Set(),objectIds=new Set();let selected=null;
   for(const item of q.rows[0].artifact_manifest){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).sort().join(',')!=='byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
      ||typeof item.variant!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant)||seen.has(item.variant)
      ||typeof item.objectId!=='string'||!ID.test(item.objectId)||item.objectId===q.rows[0].quarantine_object_key||objectIds.has(item.objectId)||!allowed.has(item.contentType)
      ||!Number.isSafeInteger(item.byteLength)||item.byteLength<=0||typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/u.test(item.sha256)
      ||(item.width!==null&&(!Number.isSafeInteger(item.width)||item.width<=0))||(item.height!==null&&(!Number.isSafeInteger(item.height)||item.height<=0))
      ||(item.durationMs!==null&&(!Number.isSafeInteger(item.durationMs)||item.durationMs<=0)))return null;
    seen.add(item.variant);objectIds.add(item.objectId);if(item.variant===variant)selected=item;
   }
   return selected?{objectId:selected.objectId,contentType:selected.contentType,byteLength:selected.byteLength}:null;
  },
  async update({postId,ownerId,caption:raw,expectedRevision}){const caption=normalizeCaption(raw);if(!ID.test(postId??'')||(raw!==null&&caption===null)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET caption=$3,revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' AND revision=$4 RETURNING post_id",[postId,ownerId,caption,expectedRevision]);if(!q.rowCount){const e=await c.query('SELECT 1 FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');fail('FEED_POST_REVISION_CONFLICT');}return dto(c,postId,ownerId);});},
  async delete({postId,ownerId}){if(!ID.test(postId??''))fail('FEED_POST_INVALID');return tx(async c=>{const q=await c.query("UPDATE feed_posts SET status='deleting',revision=revision+1,updated_at=clock_timestamp() WHERE post_id=$1 AND owner_id=$2 AND status='published' RETURNING post_id",[postId,ownerId]);if(!q.rowCount){const e=await c.query('SELECT status FROM feed_posts WHERE post_id=$1 AND owner_id=$2',[postId,ownerId]);if(!e.rowCount)fail('FEED_POST_NOT_FOUND');if(e.rows[0].status==='deleting')return {postId,state:'deleting'};fail('FEED_POST_NOT_FOUND');}await c.query("INSERT INTO feed_post_cleanup_outbox(post_id,state) VALUES($1,'queued') ON CONFLICT(post_id) DO NOTHING",[postId]);return {postId,state:'deleting'};});}
 });
}
