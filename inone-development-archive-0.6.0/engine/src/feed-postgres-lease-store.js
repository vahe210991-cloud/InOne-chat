/**
 * PostgreSQL implementation of the Feed durable lease/fencing contract.
 *
 * All lease decisions use PostgreSQL clock_timestamp(); no application clock
 * or process-local state participates in ownership or expiry checks.
 */
function validatePool(pool) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('Feed PostgreSQL lease store requires a pg Pool');
  }
}

function validateJobId(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{32}$/u.test(value)) {
    throw new TypeError('Invalid Feed job ID');
  }
}

function validateOwnerId(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128
    || !/^[a-zA-Z0-9._:-]+$/u.test(value)) {
    throw new TypeError('Invalid Feed worker owner ID');
  }
}

function validateLeaseDuration(value) {
  if (!Number.isSafeInteger(value) || value < 1_000 || value > 15 * 60 * 1000) {
    throw new RangeError('Feed lease duration must be between 1 second and 15 minutes');
  }
}

function validateToken(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TypeError('Invalid Feed fencing token');
  }
}

async function inTransaction(pool, operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function createFeedPostgresLeaseStore({ pool }) {
  validatePool(pool);

  return Object.freeze({
    async acquireLease({ jobId, ownerId, leaseDurationMs }) {
      validateJobId(jobId);
      validateOwnerId(ownerId);
      validateLeaseDuration(leaseDurationMs);

      return inTransaction(pool, async (client) => {
        // Lock job + media together. SKIP LOCKED makes concurrent workers
        // contend safely without waiting on the same eligible job.
        const { rows } = await client.query(
          `SELECT job.media_id
             FROM feed_media_jobs job
             JOIN feed_media media ON media.media_id = job.media_id
            WHERE job.job_id = $1
              AND job.state IN ('queued', 'processing')
              AND (job.lease_expires_at IS NULL OR job.lease_expires_at <= clock_timestamp())
              AND media.processing_status IN ('quarantined', 'processing')
            FOR UPDATE OF job, media SKIP LOCKED`,
          [jobId],
        );
        if (!rows[0]) return null;

        const { rows: claimed } = await client.query(
          `UPDATE feed_media_jobs
              SET state = 'processing',
                  lease_owner = $2,
                  lease_expires_at = clock_timestamp() + ($3::bigint * interval '1 millisecond'),
                  fencing_token = fencing_token + 1,
                  attempts = attempts + 1,
                  updated_at = clock_timestamp()
            WHERE job_id = $1
            RETURNING fencing_token`,
          [jobId, ownerId, leaseDurationMs],
        );
        if (claimed.length !== 1) throw new Error('Feed lease claim lost its locked job row');
        const mediaUpdate = await client.query(
          `UPDATE feed_media
              SET processing_status = 'processing',
                  updated_at = clock_timestamp()
            WHERE media_id = $1
              AND processing_status IN ('quarantined', 'processing')`,
          [rows[0].media_id],
        );
        if (mediaUpdate.rowCount !== 1) throw new Error('Feed lease claim lost its locked media row');
        return { fencingToken: Number(claimed[0].fencing_token) };
      });
    },

    async renewLease({ jobId, ownerId, fencingToken, leaseDurationMs }) {
      validateJobId(jobId);
      validateOwnerId(ownerId);
      validateToken(fencingToken);
      validateLeaseDuration(leaseDurationMs);
      const { rowCount } = await pool.query(
        `UPDATE feed_media_jobs
            SET lease_expires_at = clock_timestamp() + ($4::bigint * interval '1 millisecond'),
                updated_at = clock_timestamp()
          WHERE job_id = $1
            AND lease_owner = $2
            AND fencing_token = $3
            AND state = 'processing'
            AND lease_expires_at > clock_timestamp()`,
        [jobId, ownerId, fencingToken, leaseDurationMs],
      );
      return rowCount === 1;
    },

    async isLeaseCurrent({ jobId, ownerId, fencingToken }) {
      validateJobId(jobId);
      validateOwnerId(ownerId);
      validateToken(fencingToken);
      const { rows } = await pool.query(
        `SELECT 1
           FROM feed_media_jobs job
           JOIN feed_media media ON media.media_id = job.media_id
          WHERE job.job_id = $1
            AND job.lease_owner = $2
            AND job.fencing_token = $3
            AND job.state = 'processing'
            AND job.lease_expires_at > clock_timestamp()
            AND media.processing_status = 'processing'`,
        [jobId, ownerId, fencingToken],
      );
      return rows.length === 1;
    },

    async releaseLease({ jobId, ownerId, fencingToken }) {
      validateJobId(jobId);
      validateOwnerId(ownerId);
      validateToken(fencingToken);
      const { rowCount } = await pool.query(
        `UPDATE feed_media_jobs
            SET lease_owner = NULL,
                lease_expires_at = NULL,
                updated_at = clock_timestamp()
          WHERE job_id = $1
            AND lease_owner = $2
            AND fencing_token = $3
            AND state = 'processing'
            AND lease_expires_at > clock_timestamp()`,
        [jobId, ownerId, fencingToken],
      );
      return rowCount === 1;
    },

    async finalizeReadyIfCurrent({ jobId, ownerId, fencingToken, mediaId, artifactManifest }) {
      validateJobId(jobId);
      validateOwnerId(ownerId);
      validateToken(fencingToken);
      if (typeof mediaId !== 'string' || !/^[a-f0-9]{32}$/u.test(mediaId)) {
        throw new TypeError('Invalid Feed media ID');
      }
      if (!Array.isArray(artifactManifest) || artifactManifest.length < 1
        || artifactManifest.length > 32) {
        throw new TypeError('Invalid Feed artifact manifest');
      }

      return inTransaction(pool, async (client) => {
        // Lock order is always job then media, matching acquireLease.
        const { rows } = await client.query(
          `SELECT media.media_id
             FROM feed_media_jobs job
             JOIN feed_media media ON media.media_id = job.media_id
            WHERE job.job_id = $1
              AND job.media_id = $4
              AND job.lease_owner = $2
              AND job.fencing_token = $3
              AND job.state = 'processing'
              AND job.lease_expires_at > clock_timestamp()
              AND media.processing_status = 'processing'
            FOR UPDATE OF job, media`,
          [jobId, ownerId, fencingToken, mediaId],
        );
        if (!rows[0]) return false;

        const mediaUpdate = await client.query(
          `UPDATE feed_media
              SET processing_status = 'ready',
                  artifact_manifest = $2::jsonb,
                  ready_at = clock_timestamp(),
                  updated_at = clock_timestamp()
            WHERE media_id = $1 AND processing_status = 'processing'`,
          [mediaId, JSON.stringify(artifactManifest)],
        );
        if (mediaUpdate.rowCount !== 1) return false;

        const jobUpdate = await client.query(
          `UPDATE feed_media_jobs
              SET state = 'ready',
                  lease_owner = NULL,
                  lease_expires_at = NULL,
                  updated_at = clock_timestamp()
            WHERE job_id = $1
              AND media_id = $2
              AND lease_owner = $3
              AND fencing_token = $4
              AND state = 'processing'
              AND lease_expires_at > clock_timestamp()`,
          [jobId, mediaId, ownerId, fencingToken],
        );
        if (jobUpdate.rowCount !== 1) throw new Error('Feed READY transaction lost its locked job row');
        return true;
      });
    },
  });
}
