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
 * Native Node HTTP adapter. Mount from the canonical server after its existing
 * authentication/body parsing, passing the authenticated session and parsed body.
 * Returns false for paths it does not own; it never logs request bodies or tokens.
 */
export function createContactCardHttpHandler({ service, authenticate, checkRate = async () => true }) {
  if (!service || typeof authenticate !== 'function') throw new TypeError('service and authenticate are required');

  return async function handleContactCard(req, res, { body = {}, session = null } = {}) {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const isRoute = path === '/contact-cards/me' || path === '/contact-cards/shares' ||
      path.startsWith('/contact-cards/shares/') || path === '/contact-cards/resolve' ||
      path.startsWith('/contact-cards/subjects/') || path === '/contact-cards/contacts';
    if (!isRoute) return false;

    const auth = session ?? await authenticate(req);
    if (!auth?.userId) return json(res, 401, { error: 'unauthorized' });

    const rate = await checkRate(auth.userId, req);
    if (!rate) return json(res, 429, { error: 'too_many_requests' });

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
      const limitRaw = url.searchParams.get('limit');
      const limit = limitRaw == null ? 25 : Number(limitRaw);
      result = await service.listShares(auth.userId, { limit, cursor: url.searchParams.get('cursor') });
      return json(res, result.status, result.body);
    }
    const revoke = path.match(/^\/contact-cards\/shares\/([A-Za-z0-9_-]{1,128})$/);
    if (req.method === 'DELETE' && revoke) {
      result = await service.revokeShare(auth.userId, revoke[1]);
      return json(res, result.status, result.body);
    }
    if (req.method === 'POST' && path === '/contact-cards/resolve') {
      result = await service.resolveShare(body.token);
      return json(res, result.status, result.body);
    }
    if (req.method === 'POST' && path === '/contact-cards/contacts') {
      result = await service.addContact(auth.userId, body.contactUserId);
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
