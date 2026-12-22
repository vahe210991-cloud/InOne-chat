const ID = /^[a-f0-9]{32}$/u;
const OWNER = /^[A-Za-z0-9._:-]{8,128}$/u;

function validateOwner(ownerId) {
  if (typeof ownerId !== 'string' || !OWNER.test(ownerId)) {
    throw new TypeError('Invalid Feed cleanup worker owner ID');
  }
}

function validatePostId(postId) {
  if (typeof postId !== 'string' || !ID.test(postId)) {
    throw new TypeError('Invalid Feed cleanup post ID');
  }
}

async function transaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Fenced PostgreSQL outbox for physical Feed rendition deletion.
 * Object keys remain internal to this worker-only store and never enter DTOs.
 */
export function createFeedPostCleanupStore({ pool }) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('Feed post cleanup store requires a PostgreSQL pool');
  }

  return Object.freeze({
    async claim({ ownerId, limit = 10, leaseMs = 5 * 60_000 } = {}) {
      validateOwner(ownerId);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
        throw new RangeError('Feed post cleanup batch size must be 1..50');
      }
      if (!Number.isSafeInteger(leaseMs) || leaseMs < 10_000 || leaseMs > 15 * 60_000) {
        throw new RangeError('Feed post cleanup lease must be 10 seconds..15 minutes');
      }
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          `WITH candidates AS (
             SELECT post_id
               FROM feed_post_cleanup_outbox
              WHERE (
                (state IN ('queued', 'failed') AND next_attempt_at <= clock_timestamp())
                OR (state = 'processing' AND lease_expires_at <= clock_timestamp())
              )
              ORDER BY next_attempt_at, created_at, post_id
              LIMIT $1
              FOR UPDATE SKIP LOCKED
           )
           UPDATE feed_post_cleanup_outbox AS outbox
              SET state = 'processing',
                  attempts = attempts + 1,
                  lease_owner = $2,
                  lease_expires_at = clock_timestamp() + ($3::bigint * interval '1 millisecond'),
                  fencing_token = fencing_token + 1,
                  updated_at = clock_timestamp()
             FROM candidates
            WHERE outbox.post_id = candidates.post_id
            RETURNING outbox.post_id, outbox.fencing_token`,
          [limit, ownerId, leaseMs],
        );
        return rows.map((row) => Object.freeze({
          postId: row.post_id,
          fencingToken: Number(row.fencing_token),
        }));
      });
    },

    async getArtifacts({ postId, ownerId, fencingToken }) {
      validatePostId(postId);
      validateOwner(ownerId);
      if (!Number.isSafeInteger(fencingToken) || fencingToken < 1) {
        throw new TypeError('Invalid Feed post cleanup fencing token');
      }
      const lease = await pool.query(
        `SELECT outbox.post_id
           FROM feed_post_cleanup_outbox outbox
           JOIN feed_posts post ON post.post_id = outbox.post_id
          WHERE outbox.post_id = $1
            AND outbox.state = 'processing'
            AND outbox.lease_owner = $2
            AND outbox.fencing_token = $3
            AND outbox.lease_expires_at > clock_timestamp()
            AND post.status = 'deleting'`,
        [postId, ownerId, fencingToken],
      );
      if (!lease.rowCount) return null;

      const { rows } = await pool.query(
        `SELECT media.media_id, media.quarantine_object_key, media.artifact_manifest
           FROM feed_post_media post_media
           JOIN feed_media media ON media.media_id = post_media.media_id
          WHERE post_media.post_id = $1
          ORDER BY post_media.position`,
        [postId],
      );
      const seen = new Set();
      const objectIds = [];
      for (const row of rows) {
        const manifest = row.artifact_manifest;
        if (!Array.isArray(manifest) || manifest.length > 32) {
          throw new Error('Feed post cleanup encountered an invalid artifact manifest');
        }
        for (const artifact of manifest) {
          const objectId = artifact?.objectId;
          if (typeof objectId !== 'string' || !ID.test(objectId)
            || objectId === row.quarantine_object_key || seen.has(objectId)) {
            throw new Error('Feed post cleanup encountered an invalid artifact object ID');
          }
          seen.add(objectId);
          objectIds.push(objectId);
        }
      }
      return Object.freeze(objectIds);
    },

    async complete({ postId, ownerId, fencingToken }) {
      validatePostId(postId);
      validateOwner(ownerId);
      if (!Number.isSafeInteger(fencingToken) || fencingToken < 1) {
        throw new TypeError('Invalid Feed post cleanup fencing token');
      }
      return transaction(pool, async (client) => {
        const lease = await client.query(
          `UPDATE feed_post_cleanup_outbox
              SET state = 'complete',
                  lease_owner = NULL,
                  lease_expires_at = NULL,
                  last_error_code = NULL,
                  updated_at = clock_timestamp()
            WHERE post_id = $1
              AND state = 'processing'
              AND lease_owner = $2
              AND fencing_token = $3
              AND lease_expires_at > clock_timestamp()
            RETURNING post_id`,
          [postId, ownerId, fencingToken],
        );
        if (lease.rowCount !== 1) return false;
        const post = await client.query(
          `UPDATE feed_posts
              SET status = 'deleted',
                  deleted_at = clock_timestamp(),
                  updated_at = clock_timestamp()
            WHERE post_id = $1 AND status = 'deleting'`,
          [postId],
        );
        if (post.rowCount !== 1) {
          throw new Error('Feed post cleanup completion did not match a deleting post');
        }
        return true;
      });
    },

    async recordFailure({ postId, ownerId, fencingToken, errorCode = 'CLEANUP_FAILED' }) {
      validatePostId(postId);
      validateOwner(ownerId);
      if (!Number.isSafeInteger(fencingToken) || fencingToken < 1) {
        throw new TypeError('Invalid Feed post cleanup fencing token');
      }
      const safeCode = typeof errorCode === 'string' && /^[A-Z0-9_]{1,64}$/u.test(errorCode)
        ? errorCode
        : 'CLEANUP_FAILED';
      const result = await pool.query(
        `UPDATE feed_post_cleanup_outbox
            SET state = 'failed',
                lease_owner = NULL,
                lease_expires_at = NULL,
                last_error_code = $4,
                next_attempt_at = clock_timestamp()
                  + (LEAST(3600, 5 * power(2, LEAST(attempts, 10))) * interval '1 second'),
                updated_at = clock_timestamp()
          WHERE post_id = $1
            AND state = 'processing'
            AND lease_owner = $2
            AND fencing_token = $3
            AND lease_expires_at > clock_timestamp()`,
        [postId, ownerId, fencingToken, safeCode],
      );
      return result.rowCount === 1;
    },
  });
}
