import { randomUUID } from 'node:crypto';
import {
  createShareToken,
  fingerprintShareRequest,
  hashIdempotencyKey,
  hashShareToken,
  isShareToken,
} from './share-token.js';

const VIEWER_FOR_PUBLIC_RESOLVE = Object.freeze({
  isOwner: false,
  inContacts: false,
  canAddToContacts: false,
  canOpenProfile: false,
});

export class ContactCardServiceError extends Error {
  constructor(status, code, details = undefined) {
    super(code);
    this.name = 'ContactCardServiceError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  toString() {
    return `ContactCardServiceError(${this.status}, ${this.code})`;
  }
}

function unavailable() {
  // Deliberately identical for malformed, unknown, expired, revoked and unavailable shares.
  return new ContactCardServiceError(404, 'CONTACT_CARD_UNAVAILABLE');
}

function requiredId(value, label) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128) {
    throw new ContactCardServiceError(422, 'VALIDATION_FAILED');
  }
  return value;
}

function epoch(value) {
  const n = value instanceof Date ? value.getTime() : Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function iso(value) {
  const n = epoch(value);
  if (!Number.isFinite(n)) throw new Error('invalid persisted share timestamp');
  return new Date(n).toISOString();
}

function validateAuthorizedSubject(actorUserId, request, subject) {
  if (!subject || typeof subject !== 'object') {
    throw new ContactCardServiceError(403, 'FORBIDDEN');
  }
  const orgId = request.organizationId ?? null;
  const valid = request.context === 'personal'
    ? subject.subjectType === 'user' &&
      subject.subjectId === actorUserId &&
      subject.organizationId == null
    : request.context === 'business'
      ? subject.subjectType === 'user' &&
        subject.subjectId === actorUserId &&
        subject.organizationId === orgId
      : subject.subjectType === 'organization' &&
        subject.subjectId === orgId &&
        subject.organizationId === orgId;
  if (!valid) throw new ContactCardServiceError(403, 'FORBIDDEN');
}

function validateCanonicalLinkBase(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError('invalid Contact Card link base URL');
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password ||
      url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new TypeError('Contact Card links require a canonical HTTPS origin');
  }
  return url.origin;
}

function encodeShareCursor(record) {
  return Buffer.from(JSON.stringify([record.createdAt, record.shareId]), 'utf8').toString('base64url');
}

function decodeShareCursor(cursor) {
  if (cursor == null || cursor === '') return null;
  if (typeof cursor !== 'string' || cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(cursor)) {
    throw new ContactCardServiceError(400, 'VALIDATION_FAILED');
  }
  try {
    const raw = Buffer.from(cursor, 'base64url');
    if (raw.toString('base64url') !== cursor) throw new Error('non-canonical cursor');
    const value = JSON.parse(raw.toString('utf8'));
    if (!Array.isArray(value) || value.length !== 2 ||
        !Number.isSafeInteger(value[0]) || value[0] < 0 ||
        typeof value[1] !== 'string' || value[1].length < 1 || value[1].length > 128) {
      throw new Error('invalid cursor shape');
    }
    return { createdAt: value[0], shareId: value[1] };
  } catch {
    throw new ContactCardServiceError(400, 'VALIDATION_FAILED');
  }
}

function shareDto(record) {
  return {
    id: record.shareId,
    context: record.context,
    channel: record.channel,
    createdAt: iso(record.createdAt),
    expiresAt: iso(record.expiresAt),
    ...(record.organizationId ? { organizationId: record.organizationId } : {}),
  };
}

/**
 * Service boundary for Contact Card share issuance and public resolution.
 *
 * store.insertShare must atomically return { status: 'created' } or
 * { status: 'idempotency_conflict' }. It must persist only tokenHash,
 * idempotencyKeyHash and requestFingerprint, never raw tokens or keys.
 * authorizeContext must consult canonical account/org membership and publication
 * state; organizationId supplied by the caller is only a selector.
 */
export function createContactCardShareService({
  store,
  authorizeContext,
  buildResolvedCard,
  consumeResolveRateLimit,
  clampTtlSeconds,
  linkBaseUrl,
  now = () => Date.now(),
  idFactory = randomUUID,
  tokenFactory = createShareToken,
}) {
  if (!store || typeof store.insertShare !== 'function' ||
      typeof store.findShareByIdempotency !== 'function' ||
      typeof store.findShareByTokenHash !== 'function' ||\n      typeof store.listShares !== 'function') {
    throw new TypeError('Contact Card share store adapter is incomplete');
  }
  for (const [name, fn] of Object.entries({
    authorizeContext,
    buildResolvedCard,
    consumeResolveRateLimit,
    clampTtlSeconds,
    now,
    idFactory,
    tokenFactory,
  })) {
    if (typeof fn !== 'function') throw new TypeError(`${name} must be a function`);
  }
  const canonicalOrigin = validateCanonicalLinkBase(linkBaseUrl);

  async function issueShare({ actorUserId, request, idempotencyKey = null }) {
    requiredId(actorUserId, 'actorUserId');
    const requestFingerprint = fingerprintShareRequest(request);
    const idempotencyKeyHash = hashIdempotencyKey(idempotencyKey);
    const subject = await authorizeContext({
      actorUserId,
      context: request.context,
      organizationId: request.organizationId ?? null,
    });
    validateAuthorizedSubject(actorUserId, request, subject);

    const ttlSeconds = await clampTtlSeconds({
      context: request.context,
      channel: request.channel,
      requestedTtlSeconds: request.ttlSeconds ?? null,
    });
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 60 || ttlSeconds > 31_536_000) {
      throw new Error('invalid server Contact Card TTL policy');
    }

    const createdAt = now();
    if (!Number.isSafeInteger(createdAt) || createdAt < 0) throw new Error('invalid service clock');
    const expiresAt = createdAt + ttlSeconds * 1000;
    const shareId = requiredId(idFactory(), 'shareId');
    const token = tokenFactory();
    if (!isShareToken(token)) throw new Error('share token generator returned an invalid token');

    const record = {
      shareId,
      ownerUserId: actorUserId,
      subjectType: subject.subjectType,
      subjectId: subject.subjectId,
      context: request.context,
      channel: request.channel,
      organizationId: subject.organizationId ?? null,
      tokenHash: hashShareToken(token),
      idempotencyKeyHash,
      requestFingerprint: idempotencyKeyHash ? requestFingerprint : null,
      createdAt,
      expiresAt,
      revokedAt: null,
    };

    const inserted = await store.insertShare(record);
    if (inserted?.status === 'idempotency_conflict') {
      if (!idempotencyKeyHash) throw new ContactCardServiceError(409, 'CONFLICT');
      const previous = await store.findShareByIdempotency({
        ownerUserId: actorUserId,
        idempotencyKeyHash,
      });
      if (!previous) throw new ContactCardServiceError(409, 'CONFLICT');
      if (previous.requestFingerprint !== requestFingerprint) {
        throw new ContactCardServiceError(422, 'IDEMPOTENCY_KEY_REUSED');
      }
      throw new ContactCardServiceError(409, 'SHARE_TOKEN_ALREADY_ISSUED', {
        shareId: previous.shareId,
      });
    }
    if (inserted?.status !== 'created') throw new Error('share store returned an invalid insert result');

    // Raw token is returned once and is not part of the persisted record.
    return {
      share: shareDto(record),
      token,
      url: new URL(`/c/${token}`, canonicalOrigin).toString(),
    };
  }

  async function resolveShare({ token, trustedClientKey, viewerUserId = null }) {
    if (viewerUserId !== null) requiredId(viewerUserId, 'viewerUserId');
    if (typeof trustedClientKey !== 'string' || trustedClientKey.length < 1) {
      throw new ContactCardServiceError(503, 'RESOLVE_RATE_LIMIT_UNAVAILABLE');
    }
    const limit = await consumeResolveRateLimit({ trustedClientKey });
    if (!limit || limit.allowed !== true) {
      const retryAfter = Number.isSafeInteger(limit?.retryAfterSeconds)
        ? Math.max(1, Math.min(3600, limit.retryAfterSeconds))
        : 60;
      throw new ContactCardServiceError(429, 'RATE_LIMITED', { retryAfterSeconds: retryAfter });
    }
    if (!isShareToken(token)) throw unavailable();

    const record = await store.findShareByTokenHash(hashShareToken(token));
    const expiresAt = record ? epoch(record.expiresAt) : NaN;
    if (!record || record.revokedAt != null || !Number.isFinite(expiresAt) || expiresAt <= now()) {
      throw unavailable();
    }
    const card = await buildResolvedCard({
      subjectType: record.subjectType,
      subjectId: record.subjectId,
      context: record.context,
      organizationId: record.organizationId ?? null,
      viewerUserId,
      viewer: viewerUserId === null ? VIEWER_FOR_PUBLIC_RESOLVE : null,
    });
    if (!card) throw unavailable();
    return {
      card,
      share: {
        context: record.context,
        channel: record.channel,
        expiresAt: iso(record.expiresAt),
      },
    };
  }

  async function listShares({
    actorUserId,
    context = 'personal',
    organizationId = null,
    limit = 20,
    cursor = null,
  }) {
    requiredId(actorUserId, 'actorUserId');
    if (!['personal', 'business', 'organization'].includes(context) ||
        !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
        (context === 'personal' && organizationId !== null) ||
        (context !== 'personal' && (typeof organizationId !== 'string' || !organizationId))) {
      throw new ContactCardServiceError(400, 'VALIDATION_FAILED');
    }
    const pageCursor = decodeShareCursor(cursor);
    const subject = await authorizeContext({ actorUserId, context, organizationId });
    validateAuthorizedSubject(actorUserId, { context, organizationId }, subject);
    const currentTime = now();
    if (!Number.isSafeInteger(currentTime) || currentTime < 0) throw new Error('invalid service clock');
    const records = await store.listShares({
      ownerUserId: actorUserId,
      now: currentTime,
      limit: limit + 1,
      context,
      organizationId,
      cursor: pageCursor,
    });
    if (!Array.isArray(records)) throw new Error('share store returned an invalid listing result');
    const hasMore = records.length > limit;
    const page = records.slice(0, limit);
    const last = page.at(-1);
    return {
      data: page.map(shareDto),
      pagination: {
        hasMore,
        ...(hasMore && last ? { nextCursor: encodeShareCursor(last) } : {}),
      },
    };
  }

  async function revokeShare({ actorUserId, shareId }) {
    requiredId(actorUserId, 'actorUserId');
    requiredId(shareId, 'shareId');
    // Store adapter must scope the update by both owner and share ID.
    const revoked = await store.revokeShare({ ownerUserId: actorUserId, shareId, revokedAt: now() });
    if (!revoked) throw unavailable();
    return { revoked: true };
  }

  return Object.freeze({ issueShare, resolveShare, listShares, revokeShare });
}
