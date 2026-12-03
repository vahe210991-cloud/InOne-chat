# HTTP route integration contract

The isolated HTTP adapter is in engine/src/contact-card/http-api.js. It returns a transport-neutral response object and does not read the database or create its own session.

When the canonical server router is available for integration:

1. Dispatch POST /contact-cards/resolve to this handler before the normal require-auth middleware. It is intentionally public.
2. For every other Contact Card route, pass the already-authenticated session object with canonical session.userId.
3. Pass requestMeta assembled by the trusted HTTP server. getTrustedClientKey must derive a stable rate-limit key from trusted socket/proxy context, never from a raw caller-supplied forwarding header.
4. Supply canonical callbacks for own-card projection, subject-card projection and adding contacts. The organization callback must verify current canonical membership and approved state; organizationId in the URL/query is only a selector.
5. Keep isFeatureEnabled default-off until production dependencies, rate limiting and feature availability have been accepted.
6. Serialize the returned status, headers and body without dropping Cache-Control: no-store. A 204 response has no body.

The handler does not alter messaging permission. Adding a contact and permission to message remain separate. Existing unknown-sender first-message delivery and Accept/Block UI behavior must remain unchanged.

server.js is currently part of PR #210 and is not edited from this branch. This module is tested independently and must be registered there only after the protected-path boundary is clear.
