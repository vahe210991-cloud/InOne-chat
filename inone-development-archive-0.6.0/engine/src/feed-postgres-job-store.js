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
    async assertStorageReady({ globalCeilingBytes }) {
      if (!Number.isSafeInteger(globalCeilingBytes) || globalCeilingBytes <= 0) {
        const error = new Error('Feed global storage ceiling is not configured');
        error.code = 'FEED_STORAGE_NOT_CONFIGURED';
        throw error;
      }
      const schema = await pool.query(`
        SELECT
          to_regclass('feed_storage_accounts') IS NOT NULL AS has_accounts,
          to_regclass('feed_storage_global') IS NOT NULL AS has_global,
          to_regclass('feed_storage_unaccounted_objects') IS NOT NULL AS has_unaccounted,
          to_regclass('feed_upload_reservations') IS NOT NULL AS has_reservations,
          to_regclass('feed_upload_reservations_idempotency') IS NOT NULL AS has_idempotency_index,
          to_regclass('feed_upload_reservations_expiry') IS NOT NULL AS has_reservation_expiry_index,
          EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'feed_upload_reservations'
                     AND column_name = 'idempotency_key_hash') AS has_idempotency_column,
          EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'feed_media'
                     AND column_name = 'retention_expires_at') AS has_retention_deadline,
          EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'feed_media'
                     AND column_name = 'quarantine_deleted_at') AS has_delete_receipt
      `);
      if (!schema.rows[0] || Object.values(schema.rows[0]).some((ready) => ready !== true)) {
        throw new Error('Feed storage schema is incomplete; upload startup is blocked');
      }
      const { rows } = await pool.query(
        'SELECT used_bytes, reserved_bytes, unaccounted_objects FROM feed_storage_global WHERE singleton = TRUE',
      );
      if (!rows[0]) throw new Error('Feed global storage ledger is not initialized');
      if (Number(rows[0].unaccounted_objects) > 0) {
        const error = new Error('Feed storage contains legacy objects without byte accounting');
        error.code = 'FEED_STORAGE_RECONCILIATION_REQUIRED';
        throw error;
      }
      const usedBytes = BigInt(rows[0].used_bytes);
      const reservedBytes = BigInt(rows[0].reserved_bytes);
      if (usedBytes + reservedBytes > BigInt(globalCeilingBytes)) {
        const error = new Error('Configured Feed global storage ceiling is below current usage');
        error.code = 'FEED_STORAGE_GLOBAL_LIMIT';
        throw error;
      }
      return Object.freeze({
        usedBytes: Number(usedBytes),
        reservedBytes: Number(reservedBytes),
      });
    },

    async getUploadStatus({ mediaId, ownerId }) {
      validateId(mediaId, 'media ID');
      if (typeof ownerId !== 'string' || ownerId.length < 1 || ownerId.length > 128) {
        throw new TypeError('Invalid Feed status owner');
      }
      const { rows } = await pool.query(
        'SELECT media.media_id, media.kind, media.processing_status, media.source_byte_length, ' +
        'media.created_at, media.updated_at, media.ready_at, job.state AS job_state ' +
        'FROM feed_media media JOIN feed_media_jobs job ON job.media_id = media.media_id ' +
        'WHERE media.media_id = $1 AND media.owner_id = $2 LIMIT 1',
        [mediaId, ownerId],
      );
      const row = rows[0];
      if (!row) return null;

      const byteLength = Number(row.source_byte_length);
      if (!['image', 'video'].includes(row.kind)
        || !Number.isSafeInteger(byteLength) || byteLength <= 0
        || !['queued', 'processing', 'ready', 'failed', 'cancelled'].includes(row.job_state)) {
        throw new Error('Feed upload status row is invalid');
      }
      const toIso = (value, label) => {
        if (value === null || value === undefined) return null;
        const date = value instanceof Date ? value : new Date(value);
        if (!Number.isFinite(date.getTime())) throw new Error('Feed upload status ' + label + ' is invalid');
        return date.toISOString();
      };
      const state = row.job_state === 'failed' ? 'rejected' : row.job_state;
      const readyAt = toIso(row.ready_at, 'ready timestamp');
      if (state === 'ready' && row.processing_status !== 'ready') {
        throw new Error('Feed READY job does not have READY media state');
      }
      if (state === 'ready' && readyAt === null) {
        throw new Error('Feed READY status is missing its committed timestamp');
      }
      const createdAt = toIso(row.created_at, 'creation timestamp');
      const updatedAt = toIso(row.updated_at, 'update timestamp');
      if (createdAt === null || updatedAt === null) {
        throw new Error('Feed upload status is missing its persisted timestamps');
      }
      return Object.freeze({
        mediaId: row.media_id,
        state,
        kind: row.kind,
        byteLength,
        createdAt,
        updatedAt,
        readyAt,
      });
    },
    async getQuarantineRecord(objectKey) {
      validateId(objectKey, 'quarantine object ID');
      const { rows } = await pool.query(
        `SELECT kind, source_byte_length, source_sha256
           FROM feed_media
          WHERE quarantine_object_key = $1
            AND quarantine_deleted_at IS NULL
          LIMIT 1`,
        [objectKey],
      );
      if (!rows[0]) return null;
      const byteLength = Number(rows[0].source_byte_length);
      if (!['image', 'video'].includes(rows[0].kind)
        || !Number.isSafeInteger(byteLength) || byteLength <= 0
        || typeof rows[0].source_sha256 !== 'string'
        || !SHA256.test(rows[0].source_sha256)) {
        const error = new Error('Feed quarantine receipt is missing or invalid');
        error.code = 'FEED_QUARANTINE_RECEIPT_INVALID';
        throw error;
      }
      return Object.freeze({
        kind: rows[0].kind,
        byteLength,
        sha256: rows[0].source_sha256,
      });
    },

    async isQuarantineObjectReferenced(objectKey) {
      validateId(objectKey, 'quarantine object ID');
      const { rowCount } = await pool.query(
        'SELECT 1 FROM feed_media WHERE quarantine_object_key = $1 LIMIT 1',
        [objectKey],
      );
      return rowCount > 0;
    },
    async reserveUpload({ ownerId, objectKey, byteLength, idempotencyKeyHash, globalCeilingBytes, availableBytes, minFreeBytes, ttlMs = 30 * 60_000, reservationId = randomId() }) {
      if (typeof ownerId !== 'string' || ownerId.length < 1 || ownerId.length > 128) {
        throw new TypeError('Invalid Feed storage owner');
      }
      validateId(objectKey, 'quarantine object ID');
      validateId(reservationId, 'reservation ID');
      if (typeof idempotencyKeyHash !== 'string' || !SHA256.test(idempotencyKeyHash)) {
        const error = new Error('Feed upload requires a valid idempotency key');
        error.code = 'FEED_UPLOAD_IDEMPOTENCY_REQUIRED';
        throw error;
      }
      if (!Number.isSafeInteger(byteLength) || byteLength <= 0) throw new TypeError('Invalid Feed reservation byte length');
      if (!Number.isSafeInteger(globalCeilingBytes) || globalCeilingBytes <= 0
        || !Number.isSafeInteger(availableBytes) || availableBytes < 0
        || !Number.isSafeInteger(minFreeBytes) || minFreeBytes <= 0) {
        const error = new Error('Feed global storage ceiling is not configured');
        error.code = 'FEED_STORAGE_NOT_CONFIGURED';
        throw error;
      }
      if (!Number.isSafeInteger(ttlMs) || ttlMs < 60_000 || ttlMs > 24 * 60 * 60_000) {
        throw new RangeError('Invalid Feed reservation lifetime');
      }
      if (byteLength > 1024 * 1024 * 1024) {
        const error = new Error('Feed account storage quota exceeded');
        error.code = 'FEED_STORAGE_QUOTA';
        throw error;
      }
      return transaction(pool, async (client) => {
        const existing = await client.query(
          `SELECT reservation_id, declared_bytes, state
             FROM feed_upload_reservations
            WHERE owner_id = $1 AND idempotency_key_hash = $2
            FOR UPDATE`,
          [ownerId, idempotencyKeyHash],
        );
        let effectiveReservationId = reservationId;
        let reuseReleased = false;
        if (existing.rowCount) {
          const row = existing.rows[0];
          if (Number(row.declared_bytes) !== byteLength) {
            const error = new Error('Feed idempotency key was reused with a different content length');
            error.code = 'FEED_UPLOAD_IDEMPOTENCY_CONFLICT';
            throw error;
          }
          if (row.state === 'committed') {
            const committed = await client.query(
              `SELECT media.media_id, media.kind, media.source_byte_length,
                      job.job_id, job.state AS job_state
                 FROM feed_media media
                 JOIN feed_media_jobs job ON job.media_id = media.media_id
                JOIN feed_upload_reservations reservation ON reservation.media_id = media.media_id
                WHERE reservation.reservation_id = $1`,
              [row.reservation_id],
            );
            if (!committed.rows[0]) throw new Error('Committed Feed reservation is missing its durable job');
            return Object.freeze({
              reservationId: row.reservation_id,
              state: 'committed',
              mediaId: committed.rows[0].media_id,
              jobId: committed.rows[0].job_id,
              kind: committed.rows[0].kind,
              byteLength: Number(committed.rows[0].source_byte_length),
              jobState: committed.rows[0].job_state,
            });
          }
          if (row.state !== 'released') {
            const error = new Error('An upload with this idempotency key is already in progress');
            error.code = 'FEED_UPLOAD_IN_PROGRESS';
            throw error;
          }
          effectiveReservationId = row.reservation_id;
          reuseReleased = true;
        }

        await client.query(
          'INSERT INTO feed_storage_accounts (owner_id) VALUES ($1) ON CONFLICT (owner_id) DO NOTHING',
          [ownerId],
        );
        const account = await client.query(
          'UPDATE feed_storage_accounts SET reserved_bytes = reserved_bytes + $2, updated_at = clock_timestamp() WHERE owner_id = $1 AND used_bytes + reserved_bytes + $2 <= $3 RETURNING owner_id',
          [ownerId, byteLength, 1024 * 1024 * 1024],
        );
        if (account.rowCount !== 1) {
          const error = new Error('Feed account storage quota exceeded');
          error.code = 'FEED_STORAGE_QUOTA';
          throw error;
        }
        const globalSnapshot = await client.query(
          'SELECT used_bytes, reserved_bytes, unaccounted_objects FROM feed_storage_global WHERE singleton = TRUE FOR UPDATE',
        );
        if (globalSnapshot.rowCount !== 1) throw new Error('Feed global storage ledger is not initialized');
        if (Number(globalSnapshot.rows[0].unaccounted_objects) > 0) {
          const error = new Error('Feed storage contains legacy objects without byte accounting');
          error.code = 'FEED_STORAGE_RECONCILIATION_REQUIRED';
          throw error;
        }
        const globalUsed = BigInt(globalSnapshot.rows[0].used_bytes);
        const globalReserved = BigInt(globalSnapshot.rows[0].reserved_bytes);
        const diskCeiling = globalUsed + BigInt(availableBytes) - BigInt(minFreeBytes);
        const configuredCeiling = BigInt(globalCeilingBytes);
        const effectiveCeiling = diskCeiling < configuredCeiling ? diskCeiling : configuredCeiling;
        const withinGlobalLimits = effectiveCeiling >= 0n
          && globalUsed + globalReserved + BigInt(byteLength) <= effectiveCeiling;
        const global = withinGlobalLimits
          ? await client.query(
            'UPDATE feed_storage_global SET reserved_bytes = reserved_bytes + $1, updated_at = clock_timestamp() WHERE singleton = TRUE RETURNING singleton',
            [byteLength],
          )
          : { rowCount: 0 };
        if (global.rowCount !== 1) {
          const error = new Error('Feed global storage ceiling or low-disk watermark reached');
          error.code = 'FEED_STORAGE_GLOBAL_LIMIT';
          throw error;
        }
        if (reuseReleased) {
          await client.query(
            `UPDATE feed_upload_reservations
                SET object_key = $2, declared_bytes = $3, state = 'pending',
                    media_id = NULL, expires_at = clock_timestamp() + ($4::bigint * interval '1 millisecond'),
                    cleanup_attempts = 0, cleanup_next_attempt_at = clock_timestamp(),
                    updated_at = clock_timestamp()
              WHERE reservation_id = $1 AND state = 'released'`,
            [effectiveReservationId, objectKey, byteLength, ttlMs],
          );
        } else {
          await client.query(
            `INSERT INTO feed_upload_reservations
              (reservation_id, owner_id, object_key, declared_bytes, idempotency_key_hash, expires_at)
             VALUES ($1, $2, $3, $4, $5,
                     clock_timestamp() + ($6::bigint * interval '1 millisecond'))`,
            [effectiveReservationId, ownerId, objectKey, byteLength, idempotencyKeyHash, ttlMs],
          );
        }
        return Object.freeze({ reservationId: effectiveReservationId, state: 'pending' });
      });
    },

    async getUploadReservation(reservationId) {
      validateId(reservationId, 'reservation ID');
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          'SELECT reservation_id, owner_id, object_key, declared_bytes, state, media_id FROM feed_upload_reservations WHERE reservation_id = $1 FOR UPDATE',
          [reservationId],
        );
        if (!rows[0]) return null;
        return Object.freeze({
          reservationId: rows[0].reservation_id,
          ownerId: rows[0].owner_id,
          objectKey: rows[0].object_key,
          byteLength: Number(rows[0].declared_bytes),
          state: rows[0].state,
          mediaId: rows[0].media_id,
        });
      });
    },

    async releaseUploadReservation(reservationId) {
      validateId(reservationId, 'reservation ID');
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          'SELECT owner_id, declared_bytes, state FROM feed_upload_reservations WHERE reservation_id = $1 FOR UPDATE',
          [reservationId],
        );
        if (!rows[0]) return false;
        const row = rows[0];
        if (row.state === 'released') return true;
        if (!['pending', 'cleaning'].includes(row.state)) return false;
        const bytes = Number(row.declared_bytes);
        const account = await client.query(
          'UPDATE feed_storage_accounts SET reserved_bytes = reserved_bytes - $2, updated_at = clock_timestamp() WHERE owner_id = $1 AND reserved_bytes >= $2 RETURNING owner_id',
          [row.owner_id, bytes],
        );
        const global = await client.query(
          'UPDATE feed_storage_global SET reserved_bytes = reserved_bytes - $1, updated_at = clock_timestamp() WHERE singleton = TRUE AND reserved_bytes >= $1 RETURNING singleton',
          [bytes],
        );
        if (account.rowCount !== 1 || global.rowCount !== 1) throw new Error('Feed reservation ledger underflow');
        await client.query(
          "UPDATE feed_upload_reservations SET state = 'released', updated_at = clock_timestamp() WHERE reservation_id = $1",
          [reservationId],
        );
        return true;
      });
    },

    async enqueue({ ownerId, ownerDeviceKey, receipt, reservationId, mediaId = randomId(), jobId = randomId() }) {
      if (typeof ownerId !== 'string' || ownerId.length < 1 || ownerId.length > 128
        || typeof ownerDeviceKey !== 'string' || ownerDeviceKey.length < 1 || ownerDeviceKey.length > 256) {
        throw new TypeError('Invalid Feed media owner');
      }
      validateReceipt(receipt);
      validateId(reservationId, 'reservation ID');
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
        const reservation = await client.query(
          `SELECT owner_id, object_key, declared_bytes, state
             FROM feed_upload_reservations
            WHERE reservation_id = $1 AND expires_at > clock_timestamp()
            FOR UPDATE`,
          [reservationId],
        );
        const reserved = reservation.rows[0];
        if (!reserved || reserved.state !== 'pending' || reserved.owner_id !== ownerId
          || reserved.object_key !== receipt.objectKey
          || Number(reserved.declared_bytes) !== receipt.byteLength) {
          const error = new Error('Feed upload reservation is missing, expired or mismatched');
          error.code = 'FEED_UPLOAD_RESERVATION_INVALID';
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
        const bytes = receipt.byteLength;
        const account = await client.query(
          'UPDATE feed_storage_accounts SET reserved_bytes = reserved_bytes - $2, used_bytes = used_bytes + $2, updated_at = clock_timestamp() WHERE owner_id = $1 AND reserved_bytes >= $2 RETURNING owner_id',
          [ownerId, bytes],
        );
        const global = await client.query(
          'UPDATE feed_storage_global SET reserved_bytes = reserved_bytes - $1, used_bytes = used_bytes + $1, updated_at = clock_timestamp() WHERE singleton = TRUE AND reserved_bytes >= $1 RETURNING singleton',
          [bytes],
        );
        if (account.rowCount !== 1 || global.rowCount !== 1) throw new Error('Feed reservation ledger underflow');
        await client.query(
          `UPDATE feed_upload_reservations
              SET state = 'committed', media_id = $2, updated_at = clock_timestamp()
            WHERE reservation_id = $1`,
          [reservationId, mediaId],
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

    async requeueFailed(jobId) {
      validateId(jobId, 'job ID');
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          `SELECT job.media_id, media.quarantine_deleted_at
             FROM feed_media_jobs job
             JOIN feed_media media ON media.media_id = job.media_id
            WHERE job.job_id = $1 AND job.state = 'failed'
              AND media.processing_status = 'rejected'
            FOR UPDATE OF job, media`,
          [jobId],
        );
        const row = rows[0];
        if (!row || row.quarantine_deleted_at) return false;
        await client.query(
          `UPDATE feed_media_jobs
              SET state = 'queued', lease_owner = NULL, lease_expires_at = NULL,
                  updated_at = clock_timestamp()
            WHERE job_id = $1`,
          [jobId],
        );
        await client.query(
          `UPDATE feed_media
              SET processing_status = 'quarantined', terminal_failed_at = NULL,
                  retention_expires_at = NULL, cleanup_attempts = 0,
                  cleanup_next_attempt_at = clock_timestamp(), updated_at = clock_timestamp()
            WHERE media_id = $1`,
          [row.media_id],
        );
        return true;
      });
    },

    async claimExpiredReservations({ limit = 50 } = {}) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new RangeError('Invalid Feed cleanup batch size');
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          `SELECT reservation_id, object_key
             FROM feed_upload_reservations
            WHERE state IN ('pending', 'cleaning')
              AND expires_at <= clock_timestamp()
              AND cleanup_next_attempt_at <= clock_timestamp()
            ORDER BY expires_at, reservation_id
            LIMIT $1
            FOR UPDATE SKIP LOCKED`,
          [limit],
        );
        if (!rows.length) return [];
        await client.query(
          `UPDATE feed_upload_reservations
              SET state = 'cleaning',
                  cleanup_next_attempt_at = clock_timestamp() + interval '60 seconds',
                  updated_at = clock_timestamp()
            WHERE reservation_id = ANY($1::text[])`,
          [rows.map((row) => row.reservation_id)],
        );
        return rows.map((row) => Object.freeze({
          reservationId: row.reservation_id,
          objectKey: row.object_key,
        }));
      });
    },

    async recordReservationCleanupFailure(reservationId) {
      validateId(reservationId, 'reservation ID');
      await pool.query(
        `UPDATE feed_upload_reservations
            SET cleanup_attempts = cleanup_attempts + 1,
                cleanup_next_attempt_at = clock_timestamp()
                  + (LEAST(3600, 5 * power(2, LEAST(cleanup_attempts, 10))) * interval '1 second'),
                updated_at = clock_timestamp()
          WHERE reservation_id = $1 AND state = 'cleaning'`,
        [reservationId],
      );
    },

    async claimQuarantineCleanup({ limit = 50 } = {}) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new RangeError('Invalid Feed cleanup batch size');
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          `SELECT media.media_id, media.owner_id, media.quarantine_object_key,
                  media.source_byte_length, job.state AS job_state
             FROM feed_media media
             JOIN feed_media_jobs job ON job.media_id = media.media_id
            WHERE media.quarantine_deleted_at IS NULL
              AND media.source_byte_length IS NOT NULL
              AND media.cleanup_next_attempt_at <= clock_timestamp()
              AND media.processing_status IN ('ready', 'rejected', 'deleting', 'deleted')
              AND (
                job.state = 'ready'
                OR (job.state = 'failed' AND media.retention_expires_at <= clock_timestamp())
              )
            ORDER BY COALESCE(media.retention_expires_at, media.ready_at), media.media_id
            LIMIT $1
            FOR UPDATE OF media, job SKIP LOCKED`,
          [limit],
        );
        if (!rows.length) return [];
        await client.query(
          `UPDATE feed_media
              SET processing_status = 'deleting',
                  cleanup_next_attempt_at = clock_timestamp() + interval '60 seconds',
                  updated_at = clock_timestamp()
            WHERE media_id = ANY($1::text[])`,
          [rows.map((row) => row.media_id)],
        );
        return rows.map((row) => Object.freeze({
          mediaId: row.media_id,
          ownerId: row.owner_id,
          objectKey: row.quarantine_object_key,
          byteLength: Number(row.source_byte_length),
          jobState: row.job_state,
        }));
      });
    },

    async recordQuarantineDeleted({ mediaId, objectKey }) {
      validateId(mediaId, 'media ID');
      validateId(objectKey, 'quarantine object ID');
      return transaction(pool, async (client) => {
        const { rows } = await client.query(
          `SELECT media.owner_id, media.quarantine_object_key, media.source_byte_length,
                  media.quarantine_deleted_at, media.retention_expires_at,
                  (media.retention_expires_at IS NOT NULL AND media.retention_expires_at <= clock_timestamp()) AS retention_due,
                  job.state AS job_state
             FROM feed_media media
             JOIN feed_media_jobs job ON job.media_id = media.media_id
            WHERE media.media_id = $1
            FOR UPDATE OF media, job`,
          [mediaId],
        );
        const row = rows[0];
        if (!row || row.quarantine_object_key !== objectKey) return false;
        if (row.quarantine_deleted_at) return true;
        if (row.source_byte_length === null || !Number.isSafeInteger(Number(row.source_byte_length)) || Number(row.source_byte_length) <= 0) {
          throw new Error('Feed media is missing its accounted source byte length');
        }
        if (row.job_state === 'failed' && !row.retention_due) return false;
        if (!['ready', 'failed'].includes(row.job_state)) return false;
        const bytes = Number(row.source_byte_length);
        const account = await client.query(
          'UPDATE feed_storage_accounts SET used_bytes = used_bytes - $2, updated_at = clock_timestamp() WHERE owner_id = $1 AND used_bytes >= $2 RETURNING owner_id',
          [row.owner_id, bytes],
        );
        const global = await client.query(
          'UPDATE feed_storage_global SET used_bytes = used_bytes - $1, updated_at = clock_timestamp() WHERE singleton = TRUE AND used_bytes >= $1 RETURNING singleton',
          [bytes],
        );
        if (account.rowCount !== 1 || global.rowCount !== 1) throw new Error('Feed physical storage ledger underflow');
        await client.query(
          `UPDATE feed_media
              SET quarantine_deleted_at = clock_timestamp(),
                  processing_status = CASE WHEN $2 = 'failed' THEN 'deleted' ELSE 'ready' END,
                  updated_at = clock_timestamp()
            WHERE media_id = $1`,
          [mediaId, row.job_state],
        );
        return true;
      });
    },

    async recordQuarantineCleanupFailure(mediaId) {
      validateId(mediaId, 'media ID');
      await pool.query(
        `UPDATE feed_media media
            SET processing_status = CASE
                  WHEN EXISTS (SELECT 1 FROM feed_media_jobs job WHERE job.media_id = media.media_id AND job.state = 'ready')
                    THEN 'ready' ELSE 'rejected' END,
                cleanup_attempts = cleanup_attempts + 1,
                cleanup_next_attempt_at = clock_timestamp()
                  + (LEAST(3600, 5 * power(2, LEAST(cleanup_attempts, 10))) * interval '1 second'),
                updated_at = clock_timestamp()
          WHERE media_id = $1 AND quarantine_deleted_at IS NULL`,
        [mediaId],
      );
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
          `WITH failure_clock AS MATERIALIZED (
             SELECT clock_timestamp() AS failed_at
           )
           UPDATE feed_media media
              SET processing_status = 'rejected',
                  terminal_failed_at = failure_clock.failed_at,
                  retention_expires_at = failure_clock.failed_at + interval '72 hours',
                  cleanup_next_attempt_at = failure_clock.failed_at,
                  updated_at = failure_clock.failed_at
             FROM failure_clock
            WHERE media.media_id = (SELECT media_id FROM feed_media_jobs WHERE job_id = $1)`,
          [jobId],
        );
        return true;
      });
    },
  });
}
