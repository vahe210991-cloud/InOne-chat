import { createHash, randomBytes } from 'node:crypto';
import { Transform } from 'node:stream';
import { mkdir, statfs } from 'node:fs/promises';

const ID = /^[a-f0-9]{32}$/u;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const IMAGE_LIMIT_BYTES = 20 * 1024 * 1024;

function detectMediaKind(header) {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) return 'image';
  if (header.length >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image';
  if (header.length >= 12 && header.toString('ascii', 0, 4) === 'RIFF'
    && header.toString('ascii', 8, 12) === 'WEBP') return 'image';
  if (header.length >= 12 && header.toString('ascii', 4, 8) === 'ftyp') return 'video';
  if (header.length >= 4 && header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return 'video';
  return null;
}

/**
 * Streams raw media into quarantine and creates its durable job only after
 * byte count, media signature and SHA-256 have been verified.
 */
export function createFeedUploadIntake({
  objectStore,
  jobStore,
  globalCeilingBytes = null,
  minFreeBytes = null,
  randomId = () => randomBytes(16).toString('hex'),
}) {
  if (!objectStore || typeof objectStore.putStream !== 'function'
    || typeof objectStore.remove !== 'function') throw new TypeError('Feed upload requires a streaming object store');
  if (!jobStore || typeof jobStore.enqueue !== 'function'
    || typeof jobStore.reserveUpload !== 'function'
    || typeof jobStore.getUploadReservation !== 'function'
    || typeof jobStore.releaseUploadReservation !== 'function') {
    throw new TypeError('Feed upload requires a quota-aware durable job store');
  }
  if (typeof randomId !== 'function') throw new TypeError('Feed object ID generator must be a function');

  return Object.freeze({
    async upload({ ownerId, ownerDeviceId, request, contentLength, idempotencyKey, isOwnerDeviceActive }) {
      if (typeof ownerId !== 'string' || ownerId.length < 1 || ownerId.length > 128
        || typeof ownerDeviceId !== 'string' || ownerDeviceId.length < 1 || ownerDeviceId.length > 256) {
        throw new TypeError('Invalid Feed upload owner');
      }
      if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > MAX_UPLOAD_BYTES) {
        const error = new RangeError('Invalid Feed upload size');
        error.code = 'FEED_UPLOAD_SIZE';
        throw error;
      }
      if (typeof isOwnerDeviceActive !== 'function') throw new TypeError('Feed device verifier is required');
      if (typeof idempotencyKey !== 'string'
        || !/^[A-Za-z0-9._~-]{16,128}$/u.test(idempotencyKey)) {
        const error = new Error('Feed upload requires a 16..128 character Idempotency-Key');
        error.code = 'FEED_UPLOAD_IDEMPOTENCY_REQUIRED';
        throw error;
      }
      const idempotencyKeyHash = createHash('sha256').update(idempotencyKey).digest('hex');

      let objectKey = randomId();
      if (typeof objectKey !== 'string' || !ID.test(objectKey)) throw new TypeError('Invalid Feed object ID');
      let reservationId = null;
      let attemptedReservationId = null;
      let received = 0;
      let header = Buffer.alloc(0);
      let detectedKind = null;
      const digest = createHash('sha256');
      const verifier = new Transform({
        transform(chunk, _encoding, callback) {
          received += chunk.length;
          if (received > contentLength || received > MAX_UPLOAD_BYTES) {
            const error = new Error('Feed upload exceeds its declared size');
            error.code = 'FEED_UPLOAD_SIZE';
            callback(error);
            return;
          }
          digest.update(chunk);
          if (header.length < 16) {
            header = Buffer.concat([header, chunk]).subarray(0, 16);
            detectedKind = detectMediaKind(header);
          }
          if (detectedKind === 'image' && received > IMAGE_LIMIT_BYTES) {
            const error = new Error('Feed image exceeds the image size limit');
            error.code = 'FEED_UPLOAD_SIZE';
            callback(error);
            return;
          }
          callback(null, chunk);
        },
        flush(callback) {
          const kind = detectMediaKind(header);
          if (received !== contentLength) {
            const error = new Error('Feed upload body length does not match Content-Length');
            error.code = 'FEED_UPLOAD_LENGTH';
            callback(error);
            return;
          }
          if (!kind) {
            const error = new Error('Unsupported or invalid Feed media signature');
            error.code = 'FEED_UPLOAD_TYPE';
            callback(error);
            return;
          }
          if (kind === 'image' && received > IMAGE_LIMIT_BYTES) {
            const error = new Error('Feed image exceeds the image size limit');
            error.code = 'FEED_UPLOAD_SIZE';
            callback(error);
            return;
          }
          callback();
        },
      });

      try {
        if (!Number.isSafeInteger(globalCeilingBytes) || globalCeilingBytes <= 0
          || !Number.isSafeInteger(minFreeBytes) || minFreeBytes <= 0) {
          const error = new Error('Feed global storage ceiling and low-disk watermark must be configured');
          error.code = 'FEED_STORAGE_NOT_CONFIGURED';
          throw error;
        }
        if (typeof objectStore.root !== 'string' || objectStore.root.length === 0) {
          const error = new Error('Feed upload requires a dedicated filesystem object-store root');
          error.code = 'FEED_STORAGE_NOT_CONFIGURED';
          throw error;
        }
        let freeBytes;
        try {
          await mkdir(objectStore.root, { recursive: true, mode: 0o700 });
          const filesystem = await statfs(objectStore.root);
          freeBytes = Number(filesystem.bavail) * Number(filesystem.bsize);
        } catch {
          const error = new Error('Feed storage filesystem is unavailable');
          error.code = 'FEED_STORAGE_LOW_DISK';
          throw error;
        }
        if (!Number.isSafeInteger(freeBytes) || freeBytes - contentLength < minFreeBytes) {
          const error = new Error('Feed storage low-disk watermark reached');
          error.code = 'FEED_STORAGE_LOW_DISK';
          throw error;
        }
        attemptedReservationId = randomId();
        if (typeof attemptedReservationId !== 'string' || !ID.test(attemptedReservationId)) {
          throw new TypeError('Invalid Feed reservation ID');
        }
        const reservation = await jobStore.reserveUpload({
          ownerId,
          objectKey,
          byteLength: contentLength,
          idempotencyKeyHash,
          globalCeilingBytes,
          availableBytes: freeBytes,
          minFreeBytes,
          reservationId: attemptedReservationId,
        });
        if (reservation.state === 'committed') {
          request.resume?.();
          return Object.freeze({
            mediaId: reservation.mediaId,
            jobId: reservation.jobId,
            state: reservation.jobState,
            kind: reservation.kind,
            byteLength: reservation.byteLength,
          });
        }
        reservationId = reservation.reservationId;
        objectKey = (await jobStore.getUploadReservation(reservationId))?.objectKey ?? objectKey;
        await objectStore.putStream(objectKey, request, { transform: verifier });
        const kind = detectMediaKind(header);
        if (!(await isOwnerDeviceActive(ownerId, ownerDeviceId))) {
          const error = new Error('Feed upload device is no longer active');
          error.code = 'FEED_UPLOAD_DEVICE_REVOKED';
          throw error;
        }
        const receipt = Object.freeze({
          objectKey,
          kind,
          byteLength: received,
          sha256: digest.digest('hex'),
        });
        const queued = await jobStore.enqueue({
          ownerId,
          ownerDeviceKey: `${ownerId}|${ownerDeviceId}`,
          receipt,
          reservationId,
        });
        return Object.freeze({ ...queued, kind, byteLength: received });
      } catch (error) {
        let reservation = null;
        const lookupReservationId = reservationId ?? attemptedReservationId;
        if (lookupReservationId) {
          try {
            // FOR UPDATE in the store waits out an ambiguous enqueue commit before
            // deciding whether this object is still only a reservation.
            reservation = await jobStore.getUploadReservation(lookupReservationId);
          } catch {
            // If PostgreSQL cannot resolve the reservation, preserve bytes and quota.
            throw error;
          }
        }
        if (reservation?.state === 'committed') throw error;
        if (reservation && ['pending', 'cleaning'].includes(reservation.state)) {
          try {
            await objectStore.remove(objectKey);
            const remaining = await objectStore.getStream(objectKey);
            if (remaining) {
              remaining.destroy?.();
              throw new Error('Feed quarantine object deletion could not be confirmed');
            }
            await jobStore.releaseUploadReservation(lookupReservationId);
          } catch (cleanupError) {
            throw new AggregateError(
              [error, cleanupError],
              'Feed upload failed and its reservation/object cleanup remains pending',
            );
          }
        }
        throw error;
      }
    },
  });
}

export const FEED_UPLOAD_MAX_BYTES = MAX_UPLOAD_BYTES;
export const FEED_IMAGE_MAX_BYTES = IMAGE_LIMIT_BYTES;
