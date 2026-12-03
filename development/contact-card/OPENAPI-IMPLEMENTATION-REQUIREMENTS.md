# Contact Card API contract review and implementation requirements

Date: 2026-12-03
Scope: isolated Contact Card work only. This document does not modify or supersede PR #210.

## Findings from the supplied v1.1 OpenAPI contract

1. The document declares global `security: BearerAuth`, which also applies to `POST /contact-cards/resolve`. That operation is intended to resolve a share token before the recipient has signed in, so it MUST explicitly declare `security: []`. Otherwise generated clients and gateways will require a bearer token and the public share flow will fail.
2. The contract says every response carries `Cache-Control: no-store`, but the response objects do not explicitly model that header. The backend and gateway must enforce it for every Contact Card response, including errors; the contract should expose it as a reusable response header so generated clients and contract tests can verify it.
3. `Retry-After` is needed on 429 responses. The mobile repository reads this header and caps its UI retry hint at one hour. It must not automatically retry a token resolution or share-creation request.
4. The API client's current high-level `get/post` methods throw for non-2xx and discard the response body and headers. This is incompatible with the package transport contract, which needs to interpret 404/409/429 distinctly and read `Retry-After`.

## Implemented transport foundation

The existing `mobile/lib/core/network/api_client.dart` now exposes `requestRaw` and `ApiHttpResponse`:

- preserves status code, decoded JSON body, and response headers;
- returns HTTP 4xx/5xx as normal responses for feature-specific interpretation;
- supports query parameters and caller-supplied feature headers such as `Idempotency-Key`;
- controls bearer authentication through the existing `authenticated` argument and rejects caller-supplied Authorization headers;
- disables redirects and retains existing timeout/network error classification;
- clears request-body and authorization references in the existing cleanup path.

The existing API surface remains unchanged. No second HTTP client, token provider, or session stack is introduced.

## Required operation-level security

| Operation | Authentication |
|---|---|
| `GET /contact-cards/me` | Bearer |
| `POST /contact-cards/shares` | Bearer |
| `GET /contact-cards/shares` | Bearer |
| `DELETE /contact-cards/shares/{shareId}` | Bearer |
| `POST /contact-cards/resolve` | **No bearer token** |
| `GET /contact-cards/subjects/{subjectType}/{subjectId}` | Bearer |
| `PUT /contacts/{subjectType}/{subjectId}` | Bearer |

Public resolve is not permission to expose arbitrary profiles. It accepts only a valid, unexpired, unrevoked, high-entropy share token and returns only the allowlisted projection bound to that share.

## Required response and privacy controls

- Apply `Cache-Control: no-store` to success and error responses; also use `Pragma: no-cache` where legacy intermediaries require it.
- Never place a share token in a URL, query string, response header, log, analytics event, tracing attribute, exception message, or crash report.
- Persist only a cryptographic hash of the raw share token. Return the raw token once.
- Use indistinguishable 404 status/body behavior for malformed, unknown, expired, revoked, or owner-unavailable tokens.
- Public resolution must be rate-limited using the host's trusted client-IP/device-aware mechanism. Do not trust arbitrary forwarded headers unless the proxy chain is configured and validated.
- Return `Retry-After` on 429 responses. Do not automatically retry non-idempotent share issuance or token resolution.
- Use strict allowlists for card fields. Never serialize credentials, PINs, session tokens, device secrets, MLS keys, internal database identifiers, or moderation/security metadata.
- Validate organization membership and publication state from the canonical backend store. A caller-provided `organizationId` is a selector, never proof of authorization.

## Contact semantics that must not regress

- Adding a subject to contacts does not grant permission to message.
- The first message from a non-contact continues to be delivered. The recipient sees `Принять` and `Заблокировать` beside the sender.
- Viewing a card, adding an InOne contact, saving to the device address book, and permission to message remain separate actions.
- A vCard without a verified InOne subject is device-address-book data only; it must never create an InOne contact.

## Integration sequence

1. Import the supplied package into `packages/inone_contact_card/` without changing its domain rules.
2. Fix the OpenAPI contract's public-resolve security declaration and explicit response headers.
3. Implement a package transport adapter over `ApiClient.requestRaw`.
4. Add the Contact Card service/repository and migration as new isolated backend files; defer route registration until the server integration point has been rechecked against PR #210.
5. Wire new UI components only after verifying each app integration file against the then-current PR #210 changed-file list.
6. Run focused package/mobile/backend tests on the exact resulting commit, then required CI workflows.

## Current scope boundary

The current PR #210 file list includes backend `server.js`, `store.js`, `package.json`, organization tests, and several Flutter organization/session/MLS files. None of those files is modified by the Contact Card commits. Do not edit them while PR #210 remains open.
