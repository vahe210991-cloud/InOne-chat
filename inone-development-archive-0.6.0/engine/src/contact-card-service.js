import {
  createShareId, createShareToken, hashShareToken, normalizeIdempotencyKey,
  normalizeShareRequest, shareIsUsable,
} from './contact-card-rules.js';

const unavailable = () => ({ status: 404, body: { error: 'not_found' } });
const encodeCursor = (row) => Buffer.from(JSON.stringify([String(row.createdAt), row.shareId]), 'utf8').toString('base64url');
const decodeCursor = (value) => {
  if (value == null) return null;
  if (typeof value !== 'string' || value.length > 512) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed) || parsed.length !== 2 || !/^\d{1,16}$/.test(parsed[0]) ||
        typeof parsed[1] !== 'string' || parsed[1].length > 128) return undefined;
    return parsed;
  } catch { return undefined; }
};

export function createContactCardService({ pool, publicUrl, now = () => Date.now() }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('PostgreSQL pool is required');
  const origin = new URL(publicUrl);
  if (origin.protocol !== 'https:' && origin.hostname !== 'localhost' && origin.hostname !== '127.0.0.1') {
    throw new TypeError('publicUrl must use HTTPS');
  }
  const canonicalOrigin = origin.origin;

  async function subjectCard(userId, subjectType, subjectId, db = pool) {
    if (subjectType === 'personal') {
      if (subjectId !== userId) return null;
      const { rows } = await db.query(
        `SELECT p.user_id AS "subjectId", p.nickname AS name
           FROM profiles p JOIN accounts a ON a.user_id = p.user_id
          WHERE p.user_id = $1`, [userId],
      );
      if (!rows[0]) return null;
      return { subjectType, subjectId: rows[0].subjectId, name: rows[0].name, fields: { nickname: rows[0].name } };
    }
    if (subjectType === 'organization' || subjectType === 'business') {
      const { rows } = await db.query(
        `SELECT o.org_id AS "subjectId", o.name
           FROM organizations o JOIN org_members m ON m.org_id = o.org_id
          WHERE o.org_id = $1 AND m.user_id = $2 AND o.status = 'approved'`,
        [subjectId, userId],
      );
      if (!rows[0]) return null;
      return { subjectType, subjectId: rows[0].subjectId, name: rows[0].name, fields: { name: rows[0].name } };
    }
    return null;
  }

  async function createShare(userId, input, idempotencyHeader) {
    const idempotencyKey = normalizeIdempotencyKey(idempotencyHeader);
    if (!idempotencyKey) return { status: 400, body: { error: 'invalid_idempotency_key' } };
    const normalized = normalizeShareRequest(input, now());
    if (normalized.error) return { status: 400, body: { error: normalized.error } };
    if (!(await subjectCard(userId, normalized.value.subjectType, normalized.value.subjectId))) return unavailable();
    const existing = await pool.query(
      'SELECT share_id FROM contact_card_shares WHERE owner_user_id = $1 AND idempotency_key = $2',
      [userId, idempotencyKey],
    );
    if (existing.rows[0]) return { status: 409, body: { error: 'idempotency_key_already_used' } };

    const token = createShareToken();
    const shareId = createShareId();
    try {
      await pool.query(
        `INSERT INTO contact_card_shares
          (share_id, owner_user_id, subject_type, subject_id, token_hash, created_at, expires_at, use_limit, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [shareId, userId, normalized.value.subjectType, normalized.value.subjectId, hashShareToken(token),
          normalized.value.createdAt, normalized.value.expiresAt, normalized.value.useLimit, idempotencyKey],
      );
    } catch (error) {
      if (error.code === '23505') return { status: 409, body: { error: 'idempotency_key_already_used' } };
      throw error;
    }
    return { status: 201, body: {
      shareId, subjectType: normalized.value.subjectType, subjectId: normalized.value.subjectId,
      createdAt: normalized.value.createdAt, expiresAt: normalized.value.expiresAt,
      useLimit: normalized.value.useLimit, token, url: new URL(`/c/${token}`, canonicalOrigin).toString(),
    } };
  }

  async function listShares(userId, { limit = 25, cursor = null } = {}) {
    const pageSize = Number.isSafeInteger(limit) ? Math.min(100, Math.max(1, limit)) : 25;
    const decoded = decodeCursor(cursor);
    if (decoded === undefined) return { status: 400, body: { error: 'invalid_cursor' } };
    const { rows } = await pool.query(
      `SELECT share_id AS "shareId", subject_type AS "subjectType", subject_id AS "subjectId",
              created_at AS "createdAt", expires_at AS "expiresAt", revoked_at AS "revokedAt",
              use_limit AS "useLimit", use_count AS "useCount"
         FROM contact_card_shares
        WHERE owner_user_id = $1
          AND ($2::bigint IS NULL OR (created_at, share_id) < ($2::bigint, $3::text))
        ORDER BY created_at DESC, share_id DESC LIMIT $4`,
      [userId, decoded?.[0] ?? null, decoded?.[1] ?? null, pageSize + 1],
    );
    const hasMore = rows.length > pageSize;
    const items = rows.slice(0, pageSize);
    return { status: 200, body: { items, nextCursor: hasMore && items.length ? encodeCursor(items.at(-1)) : null } };
  }

  async function revokeShare(userId, shareId) {
    const result = await pool.query(
      `UPDATE contact_card_shares SET revoked_at = $3
        WHERE share_id = $1 AND owner_user_id = $2 AND revoked_at IS NULL RETURNING share_id`,
      [shareId, userId, now()],
    );
    return result.rowCount ? { status: 204, body: null } : unavailable();
  }

  async function resolveShare(token) {
    const tokenHash = hashShareToken(token);
    if (!tokenHash) return unavailable();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT share_id, owner_user_id, subject_type, subject_id, expires_at, revoked_at, use_limit, use_count
           FROM contact_card_shares WHERE token_hash = $1 FOR UPDATE`, [tokenHash],
      );
      const row = rows[0];
      if (!shareIsUsable(row, now())) { await client.query('ROLLBACK'); return unavailable(); }
      const card = await subjectCard(row.owner_user_id, row.subject_type, row.subject_id, client);
      if (!card) { await client.query('ROLLBACK'); return unavailable(); }
      await client.query('UPDATE contact_card_shares SET use_count = use_count + 1 WHERE share_id = $1', [row.share_id]);
      await client.query('COMMIT');
      return { status: 200, body: { ...card, shareId: row.share_id } };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }

  async function addContactFromShare(ownerUserId, token) {
    const tokenHash = hashShareToken(token);
    if (!tokenHash) return unavailable();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT share_id, owner_user_id, subject_type, subject_id, expires_at, revoked_at, use_limit, use_count
           FROM contact_card_shares WHERE token_hash = $1 FOR UPDATE`, [tokenHash],
      );
      const share = rows[0];
      if (!shareIsUsable(share, now()) || share.subject_type !== 'personal' ||
          share.subject_id !== share.owner_user_id || share.owner_user_id === ownerUserId) {
        await client.query('ROLLBACK');
        return unavailable();
      }
      const card = await subjectCard(share.owner_user_id, 'personal', share.subject_id, client);
      if (!card) { await client.query('ROLLBACK'); return unavailable(); }
      await client.query(
        `INSERT INTO user_contacts (owner_user_id, contact_user_id, created_at, source)
         VALUES ($1,$2,$3,'card_share') ON CONFLICT (owner_user_id, contact_user_id) DO NOTHING`,
        [ownerUserId, share.owner_user_id, now()],
      );
      await client.query('UPDATE contact_card_shares SET use_count = use_count + 1 WHERE share_id = $1', [share.share_id]);
      await client.query('COMMIT');
      return { status: 200, body: { inContacts: true } };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { client.release(); }
  }

  return Object.freeze({ subjectCard, createShare, listShares, revokeShare, resolveShare, addContactFromShare });
}
