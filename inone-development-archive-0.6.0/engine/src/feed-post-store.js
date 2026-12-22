import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ID = /^[a-f0-9]{32}$/u;
const KEY = /^[A-Za-z0-9._~-]{16,128}$/u;
const AUDIENCES = new Set(['ALL', 'CONTACTS', 'ORGANIZATION', 'GROUP', 'ONLY_ME']);
const PAGE_SIZE = 20;
const COMMENT_PAGE_SIZE = 20;
const MAX_CAPTION = 2000;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const fail = (code) => { const error = new Error(code); error.code = code; throw error; };

const normalizeCommentBody = (value) => {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').replace(/\r\n?/gu, '\n').trim();
  return normalized.length >= 1 && normalized.length <= 4000 ? normalized : null;
};
const normalizeCaption = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').replace(/\r\n?/gu, '\n').trim();
  return normalized.length <= MAX_CAPTION ? (normalized || null) : null;
};

function organizationMemberSql(orgExpression, userExpression) {
  return "(\n"
    + " EXISTS (SELECT 1 FROM org_members direct_member WHERE direct_member.org_id = " + orgExpression
    + " AND direct_member.user_id = " + userExpression + ")\n"
    + " OR EXISTS (SELECT 1 FROM org_links link\n"
    + " JOIN org_members linked_member ON linked_member.org_id = CASE WHEN link.org_a = " + orgExpression
    + " THEN link.org_b ELSE link.org_a END AND linked_member.user_id = " + userExpression + "\n"
    + " JOIN organizations linked_org ON linked_org.org_id = linked_member.org_id AND linked_org.status = 'approved'\n"
    + " WHERE link.status = 'active' AND (link.org_a = " + orgExpression + " OR link.org_b = " + orgExpression + ")\n"
    + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations linked_purge WHERE linked_purge.org_id = linked_member.org_id"
    + " AND linked_purge.target_user_id = " + userExpression
    + " AND linked_purge.state IN ('awaiting_mls', 'awaiting_device_purge')))\n)";
}

function visibilitySql(alias, viewerExpression) {
  const organizationAccess = organizationMemberSql('target_org.org_id', viewerExpression);
  const groupOrganizationAccess = organizationMemberSql('group_org.org_id', viewerExpression);
  return "(\n"
    + alias + ".owner_id = " + viewerExpression + "\n"
    + " OR " + alias + ".audience = 'ALL'\n"
    + " OR (" + alias + ".audience = 'ORGANIZATION' AND EXISTS (\n"
    + " SELECT 1 FROM organizations target_org WHERE target_org.org_id = " + alias + ".audience_target_id"
    + " AND target_org.status = 'approved'\n"
    + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations target_purge WHERE target_purge.org_id = target_org.org_id"
    + " AND target_purge.target_user_id = " + viewerExpression
    + " AND target_purge.state IN ('awaiting_mls', 'awaiting_device_purge'))\n"
    + " AND " + organizationAccess + "))\n"
    + " OR (" + alias + ".audience = 'GROUP' AND EXISTS (\n"
    + " SELECT 1 FROM rooms target_group JOIN room_members target_member"
    + " ON target_member.room_id = target_group.room_id AND target_member.user_id = " + viewerExpression + "\n"
    + " WHERE target_group.room_id = " + alias + ".audience_target_id"
    + " AND target_group.kind = 'group'\n"
    + " AND NOT EXISTS (SELECT 1 FROM direct_conversation_backings direct_backing WHERE direct_backing.room_id = target_group.room_id)\n"
    + " AND (target_group.org_id IS NULL OR EXISTS (\n"
    + " SELECT 1 FROM organizations group_org WHERE group_org.org_id = target_group.org_id"
    + " AND group_org.status = 'approved'\n"
    + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations group_purge WHERE group_purge.org_id = group_org.org_id"
    + " AND group_purge.target_user_id = " + viewerExpression
    + " AND group_purge.state IN ('awaiting_mls', 'awaiting_device_purge'))\n"
    + " AND " + groupOrganizationAccess + "))\n ))\n )";
}

function validateAudience(audience, targetId) {
  if (!AUDIENCES.has(audience)) fail('FEED_POST_INVALID');
  const needsTarget = audience === 'ORGANIZATION' || audience === 'GROUP';
  if (needsTarget) {
    if (typeof targetId !== 'string' || targetId.length < 1 || targetId.length > 256
      || targetId !== targetId.trim() || /[\u0000-\u001f\u007f]/u.test(targetId)) {
      fail('FEED_POST_INVALID');
    }
  } else if (targetId !== undefined && targetId !== null) {
    fail('FEED_POST_INVALID');
  }
  // The canonical contacts domain is not implemented. Never infer contacts from chats or profiles.
  if (audience === 'CONTACTS') fail('FEED_AUDIENCE_UNAVAILABLE');
}

export function createFeedPostStore({ pool, cursorSecret, randomId = () => randomBytes(16).toString('hex') }) {
  if (!pool || typeof pool.connect !== 'function') throw new TypeError('PostgreSQL pool required');
  if (typeof cursorSecret !== 'string' || Buffer.byteLength(cursorSecret) < 32) {
    throw new TypeError('Cursor secret must be at least 32 bytes');
  }

  const tx = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const value = await fn(client);
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };

  const dto = async (client, id, viewerId) => {
    const postQuery = await client.query(
      "SELECT p.post_id, p.owner_id, p.caption, p.audience, p.revision, p.created_at, p.updated_at, profile.nickname "
      + "FROM feed_posts p JOIN profiles profile ON profile.user_id = p.owner_id "
      + "WHERE p.post_id = $1 AND p.status = 'published' AND " + visibilitySql('p', '$2'),
      [id, viewerId],
    );
    const post = postQuery.rows[0];
    if (!post || typeof post.nickname !== 'string' || !post.nickname.trim()) return null;

    const mediaQuery = await client.query(
      "SELECT post_media.media_id, post_media.position, media.kind, media.ready_at "
      + "FROM feed_post_media post_media JOIN feed_media media ON media.media_id = post_media.media_id "
      + "WHERE post_media.post_id = $1 AND media.processing_status = 'ready' ORDER BY post_media.position",
      [id],
    );
    return {
      postId: post.post_id,
      caption: post.caption,
      audience: post.audience,
      author: { nickname: post.nickname },
      media: mediaQuery.rows.map((item) => ({
        mediaId: item.media_id,
        kind: item.kind,
        position: item.position,
        readyAt: item.ready_at.toISOString(),
      })),
      createdAt: post.created_at.toISOString(),
      updatedAt: post.updated_at.toISOString(),
      revision: Number(post.revision),
      commentsCount: Number((await client.query("SELECT COUNT(*)::bigint AS count FROM feed_comments WHERE post_id = $1 AND status = 'published'", [id])).rows[0].count),
      isMine: viewerId !== null && post.owner_id === viewerId,
    };
  };

  const sign = (payload) => {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return encoded + '.' + createHmac('sha256', cursorSecret).update(encoded).digest('base64url');
  };

  const parse = (token, scope, ownerId, viewerId) => {
    if (token == null) return null;
    if (typeof token !== 'string' || token.length > 1024) fail('FEED_POST_INVALID');
    const parts = token.split('.');
    if (parts.length !== 2) fail('FEED_POST_INVALID');
    const expected = createHmac('sha256', cursorSecret).update(parts[0]).digest();
    const actual = Buffer.from(parts[1], 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) fail('FEED_POST_INVALID');
    let payload;
    try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); }
    catch { fail('FEED_POST_INVALID'); }
    if (payload?.v !== 1 || payload.scope !== scope || payload.viewerId !== viewerId
      || (scope === 'mine' && payload.ownerId !== ownerId)
      || typeof payload.createdAt !== 'string' || !Number.isFinite(Date.parse(payload.createdAt))
      || !ID.test(payload.postId ?? '')) fail('FEED_POST_INVALID');
    return payload;
  };

  const assertAudienceTarget = async (client, ownerId, audience, targetId) => {
    if (audience === 'ORGANIZATION') {
      const query = await client.query(
        "SELECT EXISTS (SELECT 1 FROM organizations target_org WHERE target_org.org_id = $2"
        + " AND target_org.status = 'approved'"
        + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations target_purge WHERE target_purge.org_id = target_org.org_id"
        + " AND target_purge.target_user_id = $1 AND target_purge.state IN ('awaiting_mls', 'awaiting_device_purge'))"
        + " AND " + organizationMemberSql('target_org.org_id', '$1') + ") AS allowed",
        [ownerId, targetId],
      );
      if (!query.rows[0]?.allowed) fail('FEED_AUDIENCE_NOT_AVAILABLE');
    } else if (audience === 'GROUP') {
      const query = await client.query(
        "SELECT EXISTS (SELECT 1 FROM rooms target_group"
        + " JOIN room_members target_member ON target_member.room_id = target_group.room_id AND target_member.user_id = $1"
        + " WHERE target_group.room_id = $2 AND target_group.kind = 'group'"
        + " AND NOT EXISTS (SELECT 1 FROM direct_conversation_backings direct_backing WHERE direct_backing.room_id = target_group.room_id)"
        + " AND (target_group.org_id IS NULL OR EXISTS (SELECT 1 FROM organizations target_org"
        + " WHERE target_org.org_id = target_group.org_id AND target_org.status = 'approved'"
        + " AND NOT EXISTS (SELECT 1 FROM org_purge_operations target_purge WHERE target_purge.org_id = target_org.org_id"
        + " AND target_purge.target_user_id = $1 AND target_purge.state IN ('awaiting_mls', 'awaiting_device_purge'))"
        + " AND " + organizationMemberSql('target_org.org_id', '$1') + "))) AS allowed",
        [ownerId, targetId],
      );
      if (!query.rows[0]?.allowed) fail('FEED_AUDIENCE_NOT_AVAILABLE');
    }
  };

  const commentDto = async (client, commentId, viewerId) => {
    const query = await client.query(
      "SELECT c.comment_id, c.post_id, c.body, c.created_at, c.updated_at, c.revision, c.author_id, profile.nickname "
      + "FROM feed_comments c JOIN feed_posts p ON p.post_id = c.post_id JOIN profiles profile ON profile.user_id = c.author_id "
      + "WHERE c.comment_id = $1 AND c.status = 'published' AND p.status = 'published' AND " + visibilitySql('p', '$2'),
      [commentId, viewerId],
    );
    const row = query.rows[0];
    if (!row || typeof row.nickname !== 'string' || !row.nickname.trim()) return null;
    return {
      commentId: row.comment_id, postId: row.post_id, body: row.body,
      author: { nickname: row.nickname }, createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(), revision: Number(row.revision), isMine: row.author_id === viewerId,
    };
  };

  return Object.freeze({
    async create({ ownerId, caption: rawCaption, mediaIds, idempotencyKey, audience, audienceTargetId = null }) {
      const caption = normalizeCaption(rawCaption);
      validateAudience(audience, audienceTargetId);
      if ((rawCaption !== undefined && rawCaption !== null && caption === null)
        || !Array.isArray(mediaIds) || !mediaIds.length || mediaIds.some((id) => !ID.test(id ?? ''))
        || new Set(mediaIds).size !== mediaIds.length || !KEY.test(idempotencyKey ?? '')) {
        fail('FEED_POST_INVALID');
      }
      const keyHash = hash(idempotencyKey);
      const fingerprint = hash(JSON.stringify({ v: 2, caption, mediaIds, audience, audienceTargetId }));

      return tx(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [ownerId + '|' + keyHash]);
        const existing = await client.query(
          'SELECT post_id, request_fingerprint FROM feed_posts WHERE owner_id = $1 AND idempotency_key_hash = $2 FOR UPDATE',
          [ownerId, keyHash],
        );
        if (existing.rows[0]) {
          if (existing.rows[0].request_fingerprint !== fingerprint) fail('FEED_POST_IDEMPOTENCY_CONFLICT');
          const post = await dto(client, existing.rows[0].post_id, ownerId);
          if (!post) fail('FEED_POST_NOT_FOUND');
          return { post, replayed: true };
        }

        await assertAudienceTarget(client, ownerId, audience, audienceTargetId);
        const ready = await client.query(
          "SELECT media.media_id FROM feed_media media "
          + "JOIN feed_upload_reservations reservation ON reservation.media_id = media.media_id "
          + "AND reservation.owner_id = media.owner_id AND reservation.state = 'committed' "
          + "WHERE media.media_id = ANY($1::text[]) AND media.owner_id = $2 "
          + "AND media.processing_status = 'ready' AND media.ready_at IS NOT NULL "
          + "AND media.terminal_failed_at IS NULL "
          + "AND NOT EXISTS (SELECT 1 FROM feed_post_media existing_media WHERE existing_media.media_id = media.media_id) "
          + "FOR UPDATE OF media, reservation",
          [mediaIds, ownerId],
        );
        if (ready.rowCount !== mediaIds.length) fail('FEED_POST_MEDIA_NOT_READY');

        const postId = randomId();
        if (!ID.test(postId ?? '')) throw new TypeError('Invalid post ID');
        await client.query(
          "INSERT INTO feed_posts(post_id, owner_id, caption, audience, audience_target_id, status, revision, idempotency_key_hash, request_fingerprint) "
          + "VALUES($1, $2, $3, $4, $5, 'published', 1, $6, $7)",
          [postId, ownerId, caption, audience, audienceTargetId, keyHash, fingerprint],
        );
        for (let index = 0; index < mediaIds.length; index += 1) {
          await client.query(
            'INSERT INTO feed_post_media(post_id, media_id, position) VALUES($1, $2, $3)',
            [postId, mediaIds[index], index],
          );
        }
        const post = await dto(client, postId, ownerId);
        if (!post) fail('FEED_POST_NOT_FOUND');
        return { post, replayed: false };
      });
    },

    async get(id, viewerId) {
      if (!ID.test(id ?? '')) return null;
      return dto(pool, id, viewerId);
    },

    async list({ scope, ownerId = null, viewerId = null, cursor = null }) {
      if (!['feed', 'mine'].includes(scope) || typeof viewerId !== 'string' || !viewerId
        || (scope === 'mine' && (!ownerId || ownerId !== viewerId))) fail('FEED_POST_INVALID');
      const before = parse(cursor, scope, ownerId, viewerId);
      const values = [viewerId];
      let where = "p.status = 'published' AND " + visibilitySql('p', '$1');
      if (scope === 'mine') {
        values.push(ownerId);
        where += ' AND p.owner_id = $' + values.length;
      }
      if (before) {
        values.push(before.createdAt, before.postId);
        where += ' AND (p.created_at, p.post_id) < ($' + (values.length - 1) + '::timestamptz, $' + values.length + '::text)';
      }
      values.push(PAGE_SIZE + 1);
      const query = await pool.query(
        'SELECT p.post_id, p.created_at FROM feed_posts p WHERE ' + where
        + ' ORDER BY p.created_at DESC, p.post_id DESC LIMIT $' + values.length,
        values,
      );
      const hasMore = query.rows.length > PAGE_SIZE;
      const rows = query.rows.slice(0, PAGE_SIZE);
      const posts = [];
      for (const row of rows) {
        const post = await dto(pool, row.post_id, viewerId);
        if (post) posts.push(post);
      }
      const last = rows.at(-1);
      return {
        posts,
        nextCursor: hasMore && last ? sign({
          v: 1, scope, viewerId, ...(scope === 'mine' ? { ownerId } : {}),
          createdAt: last.created_at.toISOString(), postId: last.post_id,
        }) : null,
      };
    },

    async createComment({ postId, authorId, body: rawBody, idempotencyKey }) {
      const body = normalizeCommentBody(rawBody);
      if (!ID.test(postId ?? '') || body === null || !KEY.test(idempotencyKey ?? '')) fail('FEED_COMMENT_INVALID');
      const keyHash = hash(idempotencyKey);
      const fingerprint = hash(JSON.stringify({ v: 1, postId, body }));
      return tx(async (client) => {
        const postQuery = await client.query(
          "SELECT p.post_id, p.owner_id FROM feed_posts p WHERE p.post_id = $1 AND p.status = 'published' AND " + visibilitySql('p', '$2') + " FOR UPDATE",
          [postId, authorId],
        );
        const post = postQuery.rows[0];
        if (!post) fail('FEED_POST_NOT_FOUND');
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [authorId + '|feed-comment|' + keyHash]);
        const existing = await client.query('SELECT comment_id, request_fingerprint FROM feed_comments WHERE author_id = $1 AND idempotency_key_hash = $2 FOR UPDATE', [authorId, keyHash]);
        if (existing.rows[0]) {
          if (existing.rows[0].request_fingerprint !== fingerprint) fail('FEED_COMMENT_IDEMPOTENCY_CONFLICT');
          const replay = await commentDto(client, existing.rows[0].comment_id, authorId);
          if (!replay) fail('FEED_COMMENT_NOT_FOUND');
          return { comment: replay, replayed: true };
        }
        const commentId = randomId();
        if (!ID.test(commentId ?? '')) throw new TypeError('Invalid comment ID');
        const inserted = await client.query("INSERT INTO feed_comments(comment_id, post_id, author_id, body, status, revision, idempotency_key_hash, request_fingerprint) VALUES($1, $2, $3, $4, 'published', 1, $5, $6) RETURNING created_at, updated_at", [commentId, postId, authorId, body, keyHash, fingerprint]);
        if (post.owner_id !== authorId) {
          await client.query("INSERT INTO notifications(recipient_id, type, title, body, created_at, mention, target_type, target_id, source_feed_comment_id) VALUES($1, 'feed_comment', 'New comment', 'Someone commented on your post', $2, FALSE, 'feed_post', $3, $4) ON CONFLICT (recipient_id, source_feed_comment_id) WHERE source_feed_comment_id IS NOT NULL DO NOTHING", [post.owner_id, inserted.rows[0].created_at, postId, commentId]);
        }
        const profile = await client.query('SELECT nickname FROM profiles WHERE user_id = $1', [authorId]);
        return { comment: { commentId, postId, body, author: { nickname: profile.rows[0]?.nickname }, createdAt: inserted.rows[0].created_at.toISOString(), updatedAt: inserted.rows[0].updated_at.toISOString(), revision: 1, isMine: true }, replayed: false };
      });
    },

    async listComments({ postId, viewerId, cursor = null }) {
      if (!ID.test(postId ?? '') || typeof viewerId !== 'string' || !viewerId) fail('FEED_COMMENT_INVALID');
      const access = await pool.query("SELECT 1 FROM feed_posts p WHERE p.post_id = $1 AND p.status = 'published' AND " + visibilitySql('p', '$2'), [postId, viewerId]);
      if (!access.rowCount) fail('FEED_POST_NOT_FOUND');
      let before = null;
      if (cursor !== null) {
        if (typeof cursor !== 'string' || cursor.length > 1024) fail('FEED_COMMENT_INVALID');
        const parts = cursor.split('.');
        if (parts.length !== 2) fail('FEED_COMMENT_INVALID');
        const expected = createHmac('sha256', cursorSecret).update(parts[0]).digest();
        const actual = Buffer.from(parts[1], 'base64url');
        if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) fail('FEED_COMMENT_INVALID');
        let payload;
        try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); } catch { fail('FEED_COMMENT_INVALID'); }
        if (payload?.v !== 1 || payload.postId !== postId || payload.viewerId !== viewerId || typeof payload.createdAt !== 'string' || !Number.isFinite(Date.parse(payload.createdAt)) || !ID.test(payload.commentId ?? '')) fail('FEED_COMMENT_INVALID');
        before = payload;
      }
      const values = [postId, viewerId];
      let where = "p.post_id = $1 AND p.status = 'published' AND " + visibilitySql('p', '$2') + " AND c.status = 'published'";
      if (before) { values.push(before.createdAt, before.commentId); where += ' AND (c.created_at, c.comment_id) > (
      if (!ID.test(mediaId ?? '') || typeof variant !== 'string'
        || !/^[a-z][a-z0-9_-]{0,31}$/u.test(variant) || typeof viewerId !== 'string' || !viewerId) return null;
      const query = await pool.query(
        "SELECT media.artifact_manifest, media.quarantine_object_key FROM feed_media media "
        + "JOIN feed_post_media post_media ON post_media.media_id = media.media_id "
        + "JOIN feed_posts p ON p.post_id = post_media.post_id "
        + "WHERE media.media_id = $1 AND media.processing_status = 'ready' AND p.status = 'published' "
        + "AND p.owner_id = media.owner_id AND " + visibilitySql('p', '$2'),
        [mediaId, viewerId],
      );
      const row = query.rows[0];
      if (!row || !Array.isArray(row.artifact_manifest) || row.artifact_manifest.length < 1 || row.artifact_manifest.length > 32) return null;
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm']);
      const variants = new Set();
      const objectIds = new Set();
      let selected = null;
      for (const item of row.artifact_manifest) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
          || Object.keys(item).sort().join(',') !== 'byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
          || typeof item.variant !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant) || variants.has(item.variant)
          || typeof item.objectId !== 'string' || !ID.test(item.objectId) || item.objectId === row.quarantine_object_key
          || objectIds.has(item.objectId) || !allowedTypes.has(item.contentType)
          || !Number.isSafeInteger(item.byteLength) || item.byteLength <= 0
          || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(item.sha256)
          || (item.width !== null && (!Number.isSafeInteger(item.width) || item.width <= 0))
          || (item.height !== null && (!Number.isSafeInteger(item.height) || item.height <= 0))
          || (item.durationMs !== null && (!Number.isSafeInteger(item.durationMs) || item.durationMs <= 0))) return null;
        variants.add(item.variant);
        objectIds.add(item.objectId);
        if (item.variant === variant) selected = item;
      }
      return selected ? { objectId: selected.objectId, contentType: selected.contentType, byteLength: selected.byteLength } : null;
    },

    async update({ postId, ownerId, caption: rawCaption, expectedRevision }) {
      const caption = normalizeCaption(rawCaption);
      if (!ID.test(postId ?? '') || (rawCaption !== null && caption === null)
        || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) fail('FEED_POST_INVALID');
      return tx(async (client) => {
        const updated = await client.query(
          "UPDATE feed_posts SET caption = $3, revision = revision + 1, updated_at = clock_timestamp() "
          + "WHERE post_id = $1 AND owner_id = $2 AND status = 'published' AND revision = $4 RETURNING post_id",
          [postId, ownerId, caption, expectedRevision],
        );
        if (!updated.rowCount) {
          const existing = await client.query('SELECT 1 FROM feed_posts WHERE post_id = $1 AND owner_id = $2', [postId, ownerId]);
          if (!existing.rowCount) fail('FEED_POST_NOT_FOUND');
          fail('FEED_POST_REVISION_CONFLICT');
        }
        return dto(client, postId, ownerId);
      });
    },

    async delete({ postId, ownerId }) {
      if (!ID.test(postId ?? '')) fail('FEED_POST_INVALID');
      return tx(async (client) => {
        const updated = await client.query(
          "UPDATE feed_posts SET status = 'deleting', revision = revision + 1, updated_at = clock_timestamp() "
          + "WHERE post_id = $1 AND owner_id = $2 AND status = 'published' RETURNING post_id",
          [postId, ownerId],
        );
        if (!updated.rowCount) {
          const existing = await client.query('SELECT status FROM feed_posts WHERE post_id = $1 AND owner_id = $2', [postId, ownerId]);
          if (!existing.rowCount) fail('FEED_POST_NOT_FOUND');
          if (existing.rows[0].status === 'deleting') return { postId, state: 'deleting' };
          fail('FEED_POST_NOT_FOUND');
        }
        await client.query(
          "INSERT INTO feed_post_cleanup_outbox(post_id, state) VALUES($1, 'queued') ON CONFLICT(post_id) DO NOTHING",
          [postId],
        );
        return { postId, state: 'deleting' };
      });
    },
  });
}
 + (values.length - 1) + '::timestamptz, 
      if (!ID.test(mediaId ?? '') || typeof variant !== 'string'
        || !/^[a-z][a-z0-9_-]{0,31}$/u.test(variant) || typeof viewerId !== 'string' || !viewerId) return null;
      const query = await pool.query(
        "SELECT media.artifact_manifest, media.quarantine_object_key FROM feed_media media "
        + "JOIN feed_post_media post_media ON post_media.media_id = media.media_id "
        + "JOIN feed_posts p ON p.post_id = post_media.post_id "
        + "WHERE media.media_id = $1 AND media.processing_status = 'ready' AND p.status = 'published' "
        + "AND p.owner_id = media.owner_id AND " + visibilitySql('p', '$2'),
        [mediaId, viewerId],
      );
      const row = query.rows[0];
      if (!row || !Array.isArray(row.artifact_manifest) || row.artifact_manifest.length < 1 || row.artifact_manifest.length > 32) return null;
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm']);
      const variants = new Set();
      const objectIds = new Set();
      let selected = null;
      for (const item of row.artifact_manifest) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
          || Object.keys(item).sort().join(',') !== 'byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
          || typeof item.variant !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant) || variants.has(item.variant)
          || typeof item.objectId !== 'string' || !ID.test(item.objectId) || item.objectId === row.quarantine_object_key
          || objectIds.has(item.objectId) || !allowedTypes.has(item.contentType)
          || !Number.isSafeInteger(item.byteLength) || item.byteLength <= 0
          || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(item.sha256)
          || (item.width !== null && (!Number.isSafeInteger(item.width) || item.width <= 0))
          || (item.height !== null && (!Number.isSafeInteger(item.height) || item.height <= 0))
          || (item.durationMs !== null && (!Number.isSafeInteger(item.durationMs) || item.durationMs <= 0))) return null;
        variants.add(item.variant);
        objectIds.add(item.objectId);
        if (item.variant === variant) selected = item;
      }
      return selected ? { objectId: selected.objectId, contentType: selected.contentType, byteLength: selected.byteLength } : null;
    },

    async update({ postId, ownerId, caption: rawCaption, expectedRevision }) {
      const caption = normalizeCaption(rawCaption);
      if (!ID.test(postId ?? '') || (rawCaption !== null && caption === null)
        || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) fail('FEED_POST_INVALID');
      return tx(async (client) => {
        const updated = await client.query(
          "UPDATE feed_posts SET caption = $3, revision = revision + 1, updated_at = clock_timestamp() "
          + "WHERE post_id = $1 AND owner_id = $2 AND status = 'published' AND revision = $4 RETURNING post_id",
          [postId, ownerId, caption, expectedRevision],
        );
        if (!updated.rowCount) {
          const existing = await client.query('SELECT 1 FROM feed_posts WHERE post_id = $1 AND owner_id = $2', [postId, ownerId]);
          if (!existing.rowCount) fail('FEED_POST_NOT_FOUND');
          fail('FEED_POST_REVISION_CONFLICT');
        }
        return dto(client, postId, ownerId);
      });
    },

    async delete({ postId, ownerId }) {
      if (!ID.test(postId ?? '')) fail('FEED_POST_INVALID');
      return tx(async (client) => {
        const updated = await client.query(
          "UPDATE feed_posts SET status = 'deleting', revision = revision + 1, updated_at = clock_timestamp() "
          + "WHERE post_id = $1 AND owner_id = $2 AND status = 'published' RETURNING post_id",
          [postId, ownerId],
        );
        if (!updated.rowCount) {
          const existing = await client.query('SELECT status FROM feed_posts WHERE post_id = $1 AND owner_id = $2', [postId, ownerId]);
          if (!existing.rowCount) fail('FEED_POST_NOT_FOUND');
          if (existing.rows[0].status === 'deleting') return { postId, state: 'deleting' };
          fail('FEED_POST_NOT_FOUND');
        }
        await client.query(
          "INSERT INTO feed_post_cleanup_outbox(post_id, state) VALUES($1, 'queued') ON CONFLICT(post_id) DO NOTHING",
          [postId],
        );
        return { postId, state: 'deleting' };
      });
    },
  });
}
 + values.length + '::text)'; }
      values.push(COMMENT_PAGE_SIZE + 1);
      const query = await pool.query("SELECT c.comment_id, c.post_id, c.body, c.created_at, c.updated_at, c.revision, c.author_id, profile.nickname FROM feed_comments c JOIN feed_posts p ON p.post_id = c.post_id JOIN profiles profile ON profile.user_id = c.author_id WHERE " + where + " ORDER BY c.created_at ASC, c.comment_id ASC LIMIT $" + values.length, values);
      const hasMore = query.rows.length > COMMENT_PAGE_SIZE;
      const rows = query.rows.slice(0, COMMENT_PAGE_SIZE);
      const last = rows.at(-1);
      return { items: rows.map((row) => ({ commentId: row.comment_id, postId: row.post_id, body: row.body, author: { nickname: row.nickname }, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), revision: Number(row.revision), isMine: row.author_id === viewerId })), nextCursor: hasMore && last ? (() => { const encoded = Buffer.from(JSON.stringify({ v: 1, postId, viewerId, createdAt: last.created_at.toISOString(), commentId: last.comment_id })).toString('base64url'); return encoded + '.' + createHmac('sha256', cursorSecret).update(encoded).digest('base64url'); })() : null };
    },

    async updateComment({ commentId, authorId, body: rawBody, expectedRevision }) {
      const body = normalizeCommentBody(rawBody);
      if (!ID.test(commentId ?? '') || body === null || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) fail('FEED_COMMENT_INVALID');
      return tx(async (client) => {
        const updated = await client.query("UPDATE feed_comments c SET body = $3, revision = revision + 1, updated_at = clock_timestamp() WHERE c.comment_id = $1 AND c.author_id = $2 AND c.status = 'published' AND c.revision = $4 AND EXISTS (SELECT 1 FROM feed_posts p WHERE p.post_id = c.post_id AND p.status = 'published' AND " + visibilitySql('p', '$2') + ") RETURNING c.comment_id, c.post_id, c.body, c.created_at, c.updated_at, c.revision", [commentId, authorId, body, expectedRevision]);
        if (!updated.rowCount) {
          const existing = await client.query("SELECT c.revision FROM feed_comments c JOIN feed_posts p ON p.post_id = c.post_id WHERE c.comment_id = $1 AND c.author_id = $2 AND c.status = 'published' AND p.status = 'published' AND " + visibilitySql('p', '$2'), [commentId, authorId]);
          if (!existing.rowCount) fail('FEED_COMMENT_NOT_FOUND');
          fail('FEED_COMMENT_REVISION_CONFLICT');
        }
        const row = updated.rows[0];
        const profile = await client.query('SELECT nickname FROM profiles WHERE user_id = $1', [authorId]);
        return { commentId: row.comment_id, postId: row.post_id, body: row.body, author: { nickname: profile.rows[0]?.nickname }, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString(), revision: Number(row.revision), isMine: true };
      });
    },

    async deleteComment({ commentId, authorId }) {
      if (!ID.test(commentId ?? '')) fail('FEED_COMMENT_INVALID');
      return tx(async (client) => {
        const deleted = await client.query("UPDATE feed_comments c SET body = '', status = 'deleted', revision = revision + 1, updated_at = clock_timestamp(), deleted_at = clock_timestamp() WHERE c.comment_id = $1 AND c.author_id = $2 AND c.status = 'published' AND EXISTS (SELECT 1 FROM feed_posts p WHERE p.post_id = c.post_id AND p.status = 'published' AND " + visibilitySql('p', '$2') + ") RETURNING c.post_id", [commentId, authorId]);
        if (!deleted.rowCount) fail('FEED_COMMENT_NOT_FOUND');
        await client.query('DELETE FROM notifications WHERE source_feed_comment_id = $1', [commentId]);
        return { commentId, postId: deleted.rows[0].post_id, state: 'deleted' };
      });
    },
    async getMediaArtifact(mediaId, variant, viewerId) {
      if (!ID.test(mediaId ?? '') || typeof variant !== 'string'
        || !/^[a-z][a-z0-9_-]{0,31}$/u.test(variant) || typeof viewerId !== 'string' || !viewerId) return null;
      const query = await pool.query(
        "SELECT media.artifact_manifest, media.quarantine_object_key FROM feed_media media "
        + "JOIN feed_post_media post_media ON post_media.media_id = media.media_id "
        + "JOIN feed_posts p ON p.post_id = post_media.post_id "
        + "WHERE media.media_id = $1 AND media.processing_status = 'ready' AND p.status = 'published' "
        + "AND p.owner_id = media.owner_id AND " + visibilitySql('p', '$2'),
        [mediaId, viewerId],
      );
      const row = query.rows[0];
      if (!row || !Array.isArray(row.artifact_manifest) || row.artifact_manifest.length < 1 || row.artifact_manifest.length > 32) return null;
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm']);
      const variants = new Set();
      const objectIds = new Set();
      let selected = null;
      for (const item of row.artifact_manifest) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
          || Object.keys(item).sort().join(',') !== 'byteLength,contentType,durationMs,height,objectId,sha256,variant,width'
          || typeof item.variant !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/u.test(item.variant) || variants.has(item.variant)
          || typeof item.objectId !== 'string' || !ID.test(item.objectId) || item.objectId === row.quarantine_object_key
          || objectIds.has(item.objectId) || !allowedTypes.has(item.contentType)
          || !Number.isSafeInteger(item.byteLength) || item.byteLength <= 0
          || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(item.sha256)
          || (item.width !== null && (!Number.isSafeInteger(item.width) || item.width <= 0))
          || (item.height !== null && (!Number.isSafeInteger(item.height) || item.height <= 0))
          || (item.durationMs !== null && (!Number.isSafeInteger(item.durationMs) || item.durationMs <= 0))) return null;
        variants.add(item.variant);
        objectIds.add(item.objectId);
        if (item.variant === variant) selected = item;
      }
      return selected ? { objectId: selected.objectId, contentType: selected.contentType, byteLength: selected.byteLength } : null;
    },

    async update({ postId, ownerId, caption: rawCaption, expectedRevision }) {
      const caption = normalizeCaption(rawCaption);
      if (!ID.test(postId ?? '') || (rawCaption !== null && caption === null)
        || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) fail('FEED_POST_INVALID');
      return tx(async (client) => {
        const updated = await client.query(
          "UPDATE feed_posts SET caption = $3, revision = revision + 1, updated_at = clock_timestamp() "
          + "WHERE post_id = $1 AND owner_id = $2 AND status = 'published' AND revision = $4 RETURNING post_id",
          [postId, ownerId, caption, expectedRevision],
        );
        if (!updated.rowCount) {
          const existing = await client.query('SELECT 1 FROM feed_posts WHERE post_id = $1 AND owner_id = $2', [postId, ownerId]);
          if (!existing.rowCount) fail('FEED_POST_NOT_FOUND');
          fail('FEED_POST_REVISION_CONFLICT');
        }
        return dto(client, postId, ownerId);
      });
    },

    async delete({ postId, ownerId }) {
      if (!ID.test(postId ?? '')) fail('FEED_POST_INVALID');
      return tx(async (client) => {
        const updated = await client.query(
          "UPDATE feed_posts SET status = 'deleting', revision = revision + 1, updated_at = clock_timestamp() "
          + "WHERE post_id = $1 AND owner_id = $2 AND status = 'published' RETURNING post_id",
          [postId, ownerId],
        );
        if (!updated.rowCount) {
          const existing = await client.query('SELECT status FROM feed_posts WHERE post_id = $1 AND owner_id = $2', [postId, ownerId]);
          if (!existing.rowCount) fail('FEED_POST_NOT_FOUND');
          if (existing.rows[0].status === 'deleting') return { postId, state: 'deleting' };
          fail('FEED_POST_NOT_FOUND');
        }
        await client.query(
          "INSERT INTO feed_post_cleanup_outbox(post_id, state) VALUES($1, 'queued') ON CONFLICT(post_id) DO NOTHING",
          [postId],
        );
        return { postId, state: 'deleting' };
      });
    },
  });
}
