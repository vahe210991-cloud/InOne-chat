import { URL } from 'node:url';

const json = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  if (status === 204 || body == null) return res.end();
  res.setHeader('content-type', 'application/json; charset=utf-8');
  return res.end(JSON.stringify(body));
};

/**
 * Mount after canonical JSON body parsing.
 * Public share resolution deliberately does not require an InOne account.
 * The host MUST provide an IP-aware rate limiter for public requests.
 */
export function createContactCardHttpHandler({ service, authenticate, checkRate }) {
  if (!service || typeof authenticate !== 'function' || typeof checkRate !== 'function') {
    throw new TypeError('service, authenticate and checkRate are required');
  }

  return async function handleContactCard(req, res, { body = {}, session = null } = {}) {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const isResolve = req.method === 'POST' && path === '/contact-cards/resolve';
    const isRoute = path === '/contact-cards/me' || path === '/contact-cards/shares' ||
      path.startsWith('/contact-cards/shares/') || isResolve ||
      path.startsWith('/contact-cards/subjects/') || path === '/contact-cards/contacts';
    if (!isRoute) return false;

    // Resolve is a bearer-link operation. Do not force sign-in, but rate-limit it
    // by client IP/device at the host boundary to prevent token guessing/scraping.
    const auth = isResolve ? null : (session ?? await authenticate(req));
    if (!isResolve && !auth?.userId) return json(res, 401, { error: 'unauthorized' });
    if (!(await checkRate(auth?.userId ?? null, req, { publicRoute: isResolve }))) {
      return json(res, 429, { error: 'too_many_requests' });
    }

    let result;
    if (req.method === 'GET' && path === '/contact-cards/me') {
      result = await service.subjectCard(auth.userId, 'personal', auth.userId);
      return result ? json(res, 200, result) : json(res, 404, { error: 'not_found' });
    }
    if (req.method === 'POST' && path === '/contact-cards/shares') {
      result = await service.createShare(auth.userId, body, req.headers['idempotency-key']);
      return json(res, result.status, result.body);
    }
    if (req.method === 'GET' && path === '/contact-cards/shares') {
      const raw = url.searchParams.get('limit');
      result = await service.listShares(auth.userId, { limit: raw == null ? 25 : Number(raw), cursor: url.searchParams.get('cursor') });
      return json(res, result.status, result.body);
    }
    const revoke = path.match(/^\/contact-cards\/shares\/([A-Za-z0-9_-]{1,128})$/);
    if (req.method === 'DELETE' && revoke) {
      result = await service.revokeShare(auth.userId, revoke[1]);
      return json(res, result.status, result.body);
    }
    if (isResolve) {
      result = await service.resolveShare(body.token);
      return json(res, result.status, result.body);
    }
    if (req.method === 'POST' && path === '/contact-cards/contacts') {
      result = await service.addContactFromShare(auth.userId, body.token);
      return json(res, result.status, result.body);
    }
    const subject = path.match(/^\/contact-cards\/subjects\/(personal|business|organization)\/([^/]{1,256})$/);
    if (req.method === 'GET' && subject) {
      let subjectId;
      try { subjectId = decodeURIComponent(subject[2]); } catch { return json(res, 400, { error: 'invalid_subject_id' }); }
      result = await service.subjectCard(auth.userId, subject[1], subjectId);
      return result ? json(res, 200, result) : json(res, 404, { error: 'not_found' });
    }
    return json(res, 405, { error: 'method_not_allowed' });
  };
}
