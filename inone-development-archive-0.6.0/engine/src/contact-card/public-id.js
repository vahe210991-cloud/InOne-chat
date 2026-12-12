import { randomBytes } from 'node:crypto';

const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** A 128-bit random identifier, independent of every internal InOne identifier. */
export function createPublicInOneId() {
  return randomBytes(16).toString('base64url');
}

export function isPublicInOneId(value) {
  return typeof value === 'string' && PUBLIC_ID_PATTERN.test(value);
}
