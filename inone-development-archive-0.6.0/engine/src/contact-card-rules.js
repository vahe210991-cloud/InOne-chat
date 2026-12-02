import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export const CONTACT_CARD_TYPES = new Set(['personal', 'business', 'organization']);
export const SHARE_TOKEN_BYTES = 32;
export const SHARE_TOKEN_TTL_MAX_MS = 30 * 24 * 60 * 60 * 1000;
export const SHARE_TOKEN_TTL_DEFAULT_MS = 7 * 24 * 60 * 60 * 1000;
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createShareToken() {
  return randomBytes(SHARE_TOKEN_BYTES).toString('base64url');
}

export function hashShareToken(token) {
  if (typeof token !== 'string' || !SHARE_TOKEN_PATTERN.test(token)) return null;
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function safeTokenHashEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function normalizeShareRequest(input, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'invalid_body' };
  const { subjectType, subjectId, expiresInMs, useLimit } = input;
  if (!CONTACT_CARD_TYPES.has(subjectType)) return { error: 'invalid_subject_type' };
  if (typeof subjectId !== 'string' || subjectId.length < 1 || subjectId.length > 256 || /[\u0000-\u001f\u007f]/.test(subjectId)) return { error: 'invalid_subject_id' };
  const ttl = expiresInMs === undefined ? SHARE_TOKEN_TTL_DEFAULT_MS : expiresInMs;
  if (!Number.isSafeInteger(ttl) || ttl < 60_000 || ttl > SHARE_TOKEN_TTL_MAX_MS) return { error: 'invalid_expiry' };
  if (useLimit !== undefined && (!Number.isSafeInteger(useLimit) || useLimit < 1 || useLimit > 1000)) return { error: 'invalid_use_limit' };
  return { value: { subjectType, subjectId, createdAt: now, expiresAt: now + ttl, useLimit: useLimit ?? null } };
}

export function createShareId() {
  return randomUUID();
}

export function normalizeIdempotencyKey(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{8,128}$/.test(value) ? value : null;
}

export function shareIsUsable(row, now = Date.now()) {
  return Boolean(row && !row.revoked_at && Number(row.expires_at) > now &&
    (row.use_limit == null || Number(row.use_count) < Number(row.use_limit)));
}
