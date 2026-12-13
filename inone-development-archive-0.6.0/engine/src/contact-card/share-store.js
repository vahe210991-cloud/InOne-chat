const INSERT_SHARE = `
  INSERT INTO contact_card_shares (
    share_id, owner_user_id, subject_type, subject_id, context, channel,
    organization_id, token_hash, idempotency_key_hash, request_fingerprint,
    created_at, expires_at, revoked_at
  ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
`;

function assertDigest(value, required = false) {
  if (value === null && !required) return;
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) {
    throw new TypeError('Contact Card store accepts digests only');
  }
}

function mapShare(row) {
  if (!row) return null;
  return {
    shareId: row.share_id,
    ownerUserId: row.owner_user_id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    context: row.context,
    channel: row.channel,
    organizationId: row.organization_id,
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    revokedAt: row.revoked_at === null ? null : Number(row.revoked_at),
  };
}

/**
 * PostgreSQL adapter for Contact Card shares. The adapter accepts only the
 * already-hashed token/idempotency values produced by share-token.js.
 * It never accepts or persists a raw share token.
 */
export function createContactCardShareStore({ pool }) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('PostgreSQL pool is required');
  }

  return Object.freeze({
    async insertShare(record) {
      assertDigest(record?.tokenHash, true);
      assertDigest(record?.idempotencyKeyHash);
      assertDigest(record?.requestFingerprint);
      if ((record.idempotencyKeyHash == null) !== (record.requestFingerprint == null)) {
        throw new TypeError('Contact Card idempotency digests must be supplied together');
      }
      try {
        await pool.query(INSERT_SHARE, [
          record.shareId,
          record.ownerUserId,
          record.subjectType,
          record.subjectId,
          record.context,
          record.channel,
          record.organizationId,
          record.tokenHash,
          record.idempotencyKeyHash,
          record.requestFingerprint,
          record.createdAt,
          record.expiresAt,
          record.revokedAt,
        ]);
        return { status: 'created' };
      } catch (error) {
        if (error?.code === '23505' &&
            error?.constraint === 'contact_card_shares_owner_idempotency') {
          return { status: 'idempotency_conflict' };
        }
        throw error;
      }
    },

    async findShareByIdempotency({ ownerUserId, idempotencyKeyHash }) {
      const { rows } = await pool.query(
        `SELECT share_id, request_fingerprint
           FROM contact_card_shares
          WHERE owner_user_id = $1 AND idempotency_key_hash = $2
          LIMIT 1`,
        [ownerUserId, idempotencyKeyHash],
      );
      return rows[0]
        ? { shareId: rows[0].share_id, requestFingerprint: rows[0].request_fingerprint }
        : null;
    },

    async findShareByTokenHash(tokenHash) {
      const { rows } = await pool.query(
        `SELECT share_id, owner_user_id, subject_type, subject_id, context, channel,
                organization_id, created_at, expires_at, revoked_at
           FROM contact_card_shares
          WHERE token_hash = $1
          LIMIT 1`,
        [tokenHash],
      );
      return mapShare(rows[0]);
    },

    async listShares({ ownerUserId, now, limit, context, organizationId, cursor }) {
      if (typeof ownerUserId !== 'string' || !ownerUserId ||
          !Number.isSafeInteger(now) || now < 0 ||
          !Number.isSafeInteger(limit) || limit < 1 || limit > 51 ||
          (context !== null && !['personal', 'business', 'organization'].includes(context)) ||
          (organizationId !== null && typeof organizationId !== 'string') ||
          (cursor !== null && (!Number.isSafeInteger(cursor.createdAt) ||
            typeof cursor.shareId !== 'string' || !cursor.shareId))) {
        throw new TypeError('Invalid Contact Card share listing query');
      }
      const { rows } = await pool.query(
        `SELECT share_id, owner_user_id, subject_type, subject_id, context, channel,
                organization_id, created_at, expires_at, revoked_at
           FROM contact_card_shares
          WHERE owner_user_id = $1
            AND revoked_at IS NULL
            AND expires_at > $2
            AND ($3::TEXT IS NULL OR context = $3)
            AND ($4::TEXT IS NULL OR organization_id = $4)
            AND ($5::BIGINT IS NULL OR (created_at, share_id) < ($5::BIGINT, $6::TEXT))
          ORDER BY created_at DESC, share_id DESC
          LIMIT $7`,
        [ownerUserId, now, context, organizationId, cursor?.createdAt ?? null,
          cursor?.shareId ?? null, limit],
      );
      return rows.map(mapShare);
    },

    async revokeShare({ ownerUserId, shareId, revokedAt }) {
      const { rowCount } = await pool.query(
        `UPDATE contact_card_shares
            SET revoked_at = COALESCE(revoked_at, $3)
          WHERE owner_user_id = $1 AND share_id = $2`,
        [ownerUserId, shareId, revokedAt],
      );
      return rowCount === 1;
    },
  });
}
