import { randomBytes } from 'node:crypto';

const ID = /^[a-f0-9]{32}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;

function validatePool(pool) {
  if (!pool || typeof pool.connect !== 'function') throw new TypeError('Feed job store requires a pg Pool');
}
function validateId(value, label) {
  if (typeof value !== 'string' || !ID.test(value)) throw new TypeError(`Invalid Feed ${label}`);
}
function validateReceipt(receipt) {
  if (!receipt || !['image', 'video'].includes(receipt.kind)
    || !Number.isSafeInteger(receipt.byteLength) || receipt.byteLength <= 0
    || typeof receipt.sha256 !== 'string' || !SHA256.test(receipt.sha256)
    || typeof receipt.objectKey !== 'string' || !ID.test(receipt.objectKey)) {
    throw new TypeError('Invalid trusted Feed quarantine receipt');
  }
}
async function transaction(pool, fn) {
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
}

/**
 * Durable Feed intake/dispatch store. Only server-generated IDs and the
 * quarantine writer's verified receipt are accepted. No client metadata.
 */
export function createFeedPostgresJobStore({
  pool,
  randomId = () => randomBytes(16).toString('hex'),
}) {
  validatePool(pool);
  if (typeof randomId !== 'function') throw new TypeError('Feed ID generator must be a function');

  return Object.freeze({
    async isQuarantineObjectReferenced(objectKey) {
      validateId(objectKey, 'quarantine object ID');
      const { rowCount } = await pool.query(
        'SELECT 1 FROM feed_media WHERE quarantine_object_key = $1 LIMIT 1',
        [objectKey],
      );
      return rowCount > 0;
    },

    async enqueue({ ownerId, ownerDeviceKey, receipt, mediaId = randomId(), jobId = randomId() }) {
      if (typeof ownerId !== 'string' || ownerId.length < 1 || ownerId.length > 128
        || typeof ownerDeviceKey !== 'string' || ownerDeviceKey.length < 1 || ownerDeviceKey.length > 256) {
        throw new TypeError('Invalid Feed media owner');
      }
      validateReceipt(receipt);
      validateId(mediaId, 'media ID');
      validateId(jobId, 'job ID');
      if (!ownerDeviceKey.startsWith(`${ownerId}|`) || ownerDeviceKey.length <= ownerId.length + 1) {
        throw new TypeError('Invalid Feed owner device key');
      }
      return transaction(pool, async (client) => {
        const activeDevice = await client.query(
          'SELECT 1 FROM devices WHERE device_key = $1 AND user_id = $2 AND revoked = FALSE FOR SHARE',
          [ownerDeviceKey, ownerId],
        );
        if (activeDevice.rowCount !== 1) {
          const error = new Error('Feed upload device is no longer active');
          error.code = 'FEED_UPLOAD_DEVICE_REVOKED';
          throw error;
        }
        await client.query(
          `INSERT INTO feed_media
            (media_id, owner_id, owner_device_key, kind, quarantine_object_key,
             source_byte_length, source_sha256)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [mediaId, ownerId, ownerDeviceKey, receipt.kind, receipt.objectKey,
            receipt.byteLength, receipt.sha256],
        );
        await client.query(
          'INSERT INTO feed_media_jobs (job_id, media_id) VALUES ($1, $2)',
          [jobId, mediaId],
        );
        return Object.freeze({ mediaId, jobId, state: 'queued' });
      });
    },

    async claimNextJob({ ownerId, leaseDurationMs }) {
      if (typeof ownerId !== 'string' || ownerId.length < 8 || ownerId.length > 128
        || !/^[a-zA-Z0-9._:-]+$/u.test(ownerId)) throw new TypeError('Invalid Feed worker owner ID');
      if (!Number.isSafeInteger(leaseDurationMs) || leaseDurationMs < 1000 || leaseDurationMs > 900000) {
        throw new RangeError('Invalid Feed lease duration');
      }
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          `SELECT job.job_id, job.media_id
             FROM feed_media_jobs job
             JOIN feed_media media ON media.media_id = job.media_id
            WHERE job.state IN ('queued', 'processing')
              AND (job.lease_expires_at IS NULL OR job.lease_expires_at <= clock_timestamp())
              AND media.processing_status IN ('quarantined', 'processing')
            ORDER BY job.created_at, job.job_id
            LIMIT 1
            FOR UPDATE OF job, media SKIP LOCKED`,
        );
        if (!rows[0]) return null;
        const claimed = await client.query(
          `UPDATE feed_media_jobs
              SET state = 'processing', lease_owner = $2,
                  lease_expires_at = clock_timestamp() + ($3::bigint * interval '1 millisecond'),
                  fencing_token = fencing_token + 1, attempts = attempts + 1,
                  updated_at = clock_timestamp()
            WHERE job_id = $1
            RETURNING fencing_token`,
          [rows[0].job_id, ownerId, leaseDurationMs],
        );
        const media = await client.query(
          `UPDATE feed_media SET processing_status = 'processing', updated_at = clock_timestamp()
            WHERE media_id = $1 AND processing_status IN ('quarantined', 'processing')`,
          [rows[0].media_id],
        );
        if (claimed.rowCount !== 1 || media.rowCount !== 1) {
          throw new Error('Feed dispatch claim lost its locked rows');
        }
        const detail = await client.query(
          `SELECT media.media_id, media.kind, media.quarantine_object_key,
                  media.source_byte_length, media.source_sha256
             FROM feed_media media WHERE media.media_id = $1`,
          [rows[0].media_id],
        );
        const row = detail.rows[0];
        if (!row || !Number.isSafeInteger(Number(row.source_byte_length))
          || typeof row.source_sha256 !== 'string') {
          throw new Error('Feed job is missing its trusted quarantine receipt');
        }
        return Object.freeze({
          jobId: rows[0].job_id,
          mediaId: row.media_id,
          kind: row.kind,
          quarantineObjectId: row.quarantine_object_key,
          quarantineRecord: Object.freeze({
            kind: row.kind,
            byteLength: Number(row.source_byte_length),
            sha256: row.source_sha256,
          }),
          lease: Object.freeze({
            jobId: rows[0].job_id,
            ownerId,
            fencingToken: Number(claimed.rows[0].fencing_token),
          }),
        });
      });
    },

    async markFailed({ jobId, ownerId, fencingToken }) {
      validateId(jobId, 'job ID');
      if (typeof ownerId !== 'string' || ownerId.length < 8 || ownerId.length > 128) {
        throw new TypeError('Invalid Feed worker owner ID');
      }
      if (!Number.isSafeInteger(fencingToken) || fencingToken < 1) throw new TypeError('Invalid Feed fencing token');
      return transaction(pool, async (client) => {
        const { rowCount } = await client.query(
          `UPDATE feed_media_jobs
              SET state = 'failed', lease_owner = NULL, lease_expires_at = NULL,
                  updated_at = clock_timestamp()
            WHERE job_id = $1 AND lease_owner = $2 AND fencing_token = $3
              AND state = 'processing' AND lease_expires_at > clock_timestamp()`,
          [jobId, ownerId, fencingToken],
        );
        if (rowCount !== 1) return false;
        await client.query(
          `UPDATE feed_media SET processing_status = 'rejected', updated_at = clock_timestamp()
            WHERE media_id = (SELECT media_id FROM feed_media_jobs WHERE job_id = $1)`,
          [jobId],
        );
        return true;
      });
    },
  });
}
