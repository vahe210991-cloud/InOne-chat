import { createHash, randomBytes } from 'node:crypto';

// Contact Card bearer tokens are independent from account/session/MLS credentials.
const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22,128}$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._~-]{16,64}$/;
const CONTEXTS = new Set(['personal', 'business', 'organization']);
const CHANNELS = new Set(['qr', 'nfc', 'link', 'bluetooth']);

/** Generate 256 bits of entropy as an unpadded base64url token. */
export function createShareToken() {
  return randomBytes(32).toString('base64url');
}

/** Validate a token without logging or echoing its value. */
export function isShareToken(value) {
  return typeof value === 'string' && SHARE_TOKEN_PATTERN.test(value);
}

/** Store this digest, never the raw share token. */
export function hashShareToken(token) {
  if (!isShareToken(token)) throw new TypeError('invalid share token');
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Hash a client idempotency key before persistence. */
export function hashIdempotencyKey(key) {
  if (key === undefined || key === null) return null;
  if (typeof key !== 'string' || !IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new TypeError('invalid idempotency key');
  }
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

/**
 * Stable request fingerprint for detecting idempotency-key reuse with a
 * different request. Only allowlisted semantic fields participate.
 */
export function fingerprintShareRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('invalid share request');
  }
  const { context, channel, organizationId = null, ttlSeconds = null } = input;
  if (!CONTEXTS.has(context) || !CHANNELS.has(channel)) {
    throw new TypeError('invalid share request');
  }
  if (organizationId !== null &&
      (typeof organizationId !== 'string' || organizationId.length < 1 || organizationId.length > 128)) {
    throw new TypeError('invalid organization id');
  }
  if (ttlSeconds !== null &&
      (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 31_536_000)) {
    throw new TypeError('invalid share lifetime');
  }
  if ((context === 'personal' && organizationId !== null) ||
      (context !== 'personal' && organizationId === null)) {
    throw new TypeError('organization id does not match share context');
  }
  const canonical = JSON.stringify([context, channel, organizationId, ttlSeconds]);
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}
