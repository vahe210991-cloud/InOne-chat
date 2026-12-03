import { ContactCardServiceError } from './share-service.js';

const CONTEXTS = new Set(['personal', 'business', 'organization']);
const SUBJECT_TYPES = new Set(['user', 'organization']);
const ADD_SOURCES = new Set(['qr', 'nfc', 'link', 'bluetooth', 'search']);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readHeader(headers, wanted) {
  if (headers instanceof Map) {
    for (const [key, value] of headers) {
      if (String(key).toLowerCase() === wanted) return String(value);
    }
    return null;
  }
  if (isRecord(headers)) {
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === wanted) return String(value);
    }
  }
  return null;
}

function decodeSegment(value) {
  try {
    const decoded = decodeURIComponent(value);
    if (!decoded || decoded.length > 128 || /[\u0000-\u001f\u007f]/.test(decoded)) return null;
    return decoded;
  } catch {
    return null;
  }
}

function safeError(error) {
  if (error instanceof ContactCardServiceError) {
    const details = {};
    if (error.code === 'SHARE_TOKEN_ALREADY_ISSUED' &&
        typeof error.details?.shareId === 'string') {
      details.shareId = error.details.shareId;
    }
    if (error.code === 'RATE_LIMITED' &&
        Number.isSafeInteger(error.details?.retryAfterSeconds)) {
      details.retryAfterSeconds = Math.max(1, Math.min(3600, error.details.retryAfterSeconds));
    }
    return {
      status: error.status,
      body: {
        statusCode: error.status,
        error: error.code,
        message: error.status === 404 ? 'Contact card unavailable' : 'Contact Card request rejected',
        ...(Object.keys(details).length ? { details } : {}),
      },
      headers: error.code === 'RATE_LIMITED' && details.retryAfterSeconds
        ? { 'retry-after': String(details.retryAfterSeconds) }
        : {},
    };
  }
  return {
    status: 500,
    body: { statusCode: 500, error: 'INTERNAL_ERROR', message: 'Internal server error' },
    headers: {},
  };
}

function response(status, body, extraHeaders = {}) {
  return {
    handled: true,
    status,
    headers: {
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...(status === 204 ? {} : { 'content-type': 'application/json; charset=utf-8' }),
      ...extraHeaders,
    },
    body: status === 204 ? null : body,
  };
}

function badRequest() {
  throw new ContactCardServiceError(400, 'VALIDATION_FAILED');
}

/**
 * Dependency-injected HTTP adapter for the canonical engine.
 *
 * The engine must call this handler for POST /contact-cards/resolve before
 * applying its normal require-auth middleware. For all other routes it passes
 * the already-authenticated server session. No identity is read from the
 * request body, query or arbitrary headers.
 *
 * getTrustedClientKey receives only request metadata assembled by the trusted
 * HTTP server/proxy layer (for example the socket address after trusted-proxy
 * normalization). It must never trust a caller-provided X-Forwarded-For value.
 */
export function createContactCardHttpApi({
  shareService,
  buildMyCard,
  buildSubjectCard,
  addToContacts,
  getTrustedClientKey,
  isFeatureEnabled,
}) {
  if (!shareService ||
      typeof shareService.issueShare !== 'function' ||
      typeof shareService.listShares !== 'function' ||
      typeof shareService.resolveShare !== 'function' ||
      typeof shareService.revokeShare !== 'function') {
    throw new TypeError('Contact Card share service is incomplete');
  }
  for (const [name, fn] of Object.entries({
    buildMyCard, buildSubjectCard, addToContacts, getTrustedClientKey, isFeatureEnabled,
  })) {
    if (typeof fn !== 'function') throw new TypeError(`${name} must be a function`);
  }

  return async function handleContactCardRequest(input) {
    const method = String(input?.method ?? '').toUpperCase();
    let url;
    try {
      url = input?.url instanceof URL
        ? input.url
        : new URL(String(input?.url ?? ''), 'https://inone.internal');
    } catch {
      return { handled: false };
    }
    const path = url.pathname;
    const isPublicResolve = method === 'POST' && path === '/contact-cards/resolve';
    const actorUserId = isRecord(input?.session) && typeof input.session.userId === 'string'
      ? input.session.userId
      : null;

    const knownPrefix = path === '/contact-cards' || path.startsWith('/contact-cards/') ||
      path === '/contacts' || path.startsWith('/contacts/');
    if (!knownPrefix) return { handled: false };

    try {
      if (!isPublicResolve && !actorUserId) {
        return response(401, { statusCode: 401, error: 'UNAUTHORIZED', message: 'Authentication required' });
      }
      if (!await isFeatureEnabled({ actorUserId, method, path })) {
        throw new ContactCardServiceError(403, 'FEATURE_DISABLED');
      }

      if (method === 'GET' && path === '/contact-cards/me') {
        const context = url.searchParams.get('context') ?? 'personal';
        const organizationId = url.searchParams.get('organizationId');
        if (!CONTEXTS.has(context) || (context === 'personal' && organizationId !== null) ||
            (context !== 'personal' && !organizationId)) badRequest();
        const card = await buildMyCard({ actorUserId, context, organizationId });
        if (!card) throw new ContactCardServiceError(409, 'CONTACT_CARD_NOT_CONFIGURED');
        if (card?.viewer?.isOwner !== true) throw new Error('owner card projector returned an invalid viewer');
        return response(200, card);
      }

      if (method === 'POST' && path === '/contact-cards/shares') {
        if (!isRecord(input.body) ||
            !CONTEXTS.has(input.body.context) ||
            !['qr', 'nfc', 'link', 'bluetooth'].includes(input.body.channel)) badRequest();
        const issued = await shareService.issueShare({
          actorUserId,
          request: input.body,
          idempotencyKey: readHeader(input.headers, 'idempotency-key'),
        });
        return response(201, issued);
      }

      if (method === 'GET' && path === '/contact-cards/shares') {
        const context = url.searchParams.get('context') ?? 'personal';
        const organizationId = url.searchParams.get('organizationId');
        const rawLimit = url.searchParams.get('limit');
        const limit = rawLimit === null ? 20 : Number(rawLimit);
        const cursor = url.searchParams.get('cursor');
        if (!CONTEXTS.has(context) || !Number.isSafeInteger(limit) ||
            (context === 'personal' && organizationId !== null) ||
            (context !== 'personal' && !organizationId)) badRequest();
        const page = await shareService.listShares({
          actorUserId, context, organizationId, limit, cursor,
        });
        return response(200, page);
      }

      const shareMatch = path.match(/^\/contact-cards\/shares\/([^/]+)$/);
      if (method === 'DELETE' && shareMatch) {
        const shareId = decodeSegment(shareMatch[1]);
        if (!shareId) throw new ContactCardServiceError(404, 'CONTACT_CARD_UNAVAILABLE');
        await shareService.revokeShare({ actorUserId, shareId });
        return response(204, null);
      }

      if (isPublicResolve) {
        const token = isRecord(input.body) ? input.body.token : null;
        let trustedClientKey;
        try {
          trustedClientKey = await getTrustedClientKey(input.requestMeta ?? {});
        } catch {
          throw new ContactCardServiceError(503, 'RESOLVE_RATE_LIMIT_UNAVAILABLE');
        }
        const resolved = await shareService.resolveShare({ token, trustedClientKey });
        return response(200, resolved);
      }

      const subjectMatch = path.match(/^\/contact-cards\/subjects\/([^/]+)\/([^/]+)$/);
      if (method === 'GET' && subjectMatch) {
        const subjectType = decodeSegment(subjectMatch[1]);
        const subjectId = decodeSegment(subjectMatch[2]);
        const context = url.searchParams.get('context') ?? 'personal';
        const organizationId = url.searchParams.get('organizationId');
        if (!subjectType || !SUBJECT_TYPES.has(subjectType) || !subjectId ||
            !CONTEXTS.has(context) || context === 'organization') {
          throw new ContactCardServiceError(404, 'CONTACT_CARD_UNAVAILABLE');
        }
        const card = await buildSubjectCard({
          actorUserId, subjectType, subjectId, context, organizationId,
        });
        if (!card) throw new ContactCardServiceError(404, 'CONTACT_CARD_UNAVAILABLE');
        return response(200, card);
      }

      const contactMatch = path.match(/^\/contacts\/([^/]+)\/([^/]+)$/);
      if (method === 'PUT' && contactMatch) {
        const subjectType = decodeSegment(contactMatch[1]);
        const subjectId = decodeSegment(contactMatch[2]);
        if (!subjectType || !SUBJECT_TYPES.has(subjectType) || !subjectId ||
            !isRecord(input.body) || !ADD_SOURCES.has(input.body.source)) badRequest();
        const result = await addToContacts({
          actorUserId,
          subjectType,
          subjectId,
          source: input.body.source,
          idempotencyKey: readHeader(input.headers, 'idempotency-key'),
        });
        if (!isRecord(result) || typeof result.contactId !== 'string' ||
            typeof result.alreadyExisted !== 'boolean') {
          throw new Error('canonical contacts service returned an invalid result');
        }
        // Deliberately does not grant permission to message.
        return response(200, {
          contactId: result.contactId,
          inContacts: true,
          alreadyExisted: result.alreadyExisted,
        });
      }

      return response(404, { statusCode: 404, error: 'NOT_FOUND', message: 'Not found' });
    } catch (error) {
      const mapped = safeError(error);
      return response(mapped.status, mapped.body, mapped.headers);
    }
  };
}
