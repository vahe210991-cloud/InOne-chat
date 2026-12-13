# Contact Card main-sync authorization slice

Date: 2026-12-09
Branch: `integration/contact-card-main-first-2026-12-10`
Base: `main` at `114e047b400ccbf7b57dfea14cf1fbdd3d068428`

## Why a clean branch was created

The previous Contact Card integration branch diverged from current `main`: GitHub comparison reported 112 commits ahead and 895 behind. It was not a safe base for continued integration. A clean branch was created from the exact current main head. No changes were made to main.

## Implemented

- Canonical organization-manager and share-context authorizers. Caller-supplied role/status claims are ignored.
- Contact Card profile/share services, PostgreSQL stores, token utilities, HTTP adapter and OpenAPI contract.
- PostgreSQL migrations remapped to `0038`-`0040`, after current main's `0036-organization-purge-ledger` and `0037-device-cleanup-signing-keys`. Baseline schema, migration registry and new/legacy PostgreSQL tests were updated.
- Runtime composition module joining canonical store methods, profile/share services, trusted-IP HMAC pseudonymization and rate limiting. It does not create a parallel contacts table; add-to-contacts returns `CONTACTS_UNAVAILABLE` until a canonical contacts service exists.
- Reusable Flutter Contact Card package, vCard/share-link parsing, transport, settings/view screens, raw HTTP response support and focused tests.
- Local package dependency added to mobile manifests. Personal and organization profile screens expose callback entry points for Contact Card settings.
- Package validation workflow added. The existing Flutter mobile workflow also runs on the changed `mobile/**` paths.
- Package license status documented as pending; package remains internal-only and is not approved for external distribution.

## Verification history

Passed on exact SHA `368e46821624c97d8c519a60fd94d5f4be0fe640`:
- Backend/OpenAPI Contact Card tests: 71 passed, 0 failed.

Passed on exact SHA `187527a2c7411240a2e4e07358ff0e142993f294`:
- Canonical authorization: 10 passed.
- Migration integrity: 3 passed.
- PostgreSQL new and legacy migration tests: 3 passed.
- `npm ci`: 0 vulnerabilities reported.

A later runtime test run exposed a JavaScript syntax error in the newly added composition module. The escaped template delimiters were corrected in commit `673afa3c095d4fc5695ebfddd5834485fc72a3bc`. The latest backend, Flutter app and standalone package workflows are pending on the current PR head; the earlier failed run is not counted as a pass.

## Integration blockers

- The canonical request loop is in `engine/src/server.js`, a path included in protected PR #210. It has not been edited. The runtime factory is not yet wired into the live HTTP server.
- Canonical `store.js` and `store-memory.js` are also protected paths. No parallel contacts store is being created.
- `mobile/lib/app/inone_mobile_app.dart` is protected. The new profile callbacks are not yet passed by the app root, so navigation is not reachable in the running app.
- Contact Card remains disabled; no public route is active until the protected integration points are resolved and acceptance passes.

## Safety boundaries

- Raw share tokens are returned once and never persisted; only token hashes are stored.
- Public resolve rate-limits before token lookup and returns indistinguishable unavailable responses.
- Organization roles, membership and approval are read from canonical storage, never caller claims.
- Viewing a card, adding an InOne contact, saving an OS phone contact and permission to message remain separate operations.
- Existing unknown-sender first-message delivery and its accept/block UI must remain unchanged.
- No merge to main was performed.
