# Contact Card main-sync authorization slice

Date: 2026-12-09
Branch: `integration/contact-card-main-sync-2026-12-09`
Base: `main` at `114e047b400ccbf7b57dfea14cf1fbdd3d068428`

## Why a clean branch was created

The previous Contact Card integration branch diverged from current `main`: GitHub comparison reported 112 commits ahead and 895 behind. It was not a safe base for continued integration. A clean branch was created from the exact current main head. No changes were made to main.

## Implemented

- Canonical organization-manager authorizer using current engine store methods.
- Canonical share-context authorization for personal, business and organization cards. Caller-provided role/status claims are ignored.
- Contact Card profile/share services, PostgreSQL stores, token utilities and HTTP adapter.
- OpenAPI contract and 71 focused backend tests.
- Contact Card migrations ported to `0038`-`0040`, after current main's `0036-organization-purge-ledger` and `0037-device-cleanup-signing-keys`.
- Baseline schema, migration registry and PostgreSQL new/legacy migration acceptance tests updated.
- Runtime composition module joining canonical store methods, profile/share services, trusted-IP pseudonymization and rate limiting. It does not invent a contacts table; add-to-contacts returns `CONTACTS_UNAVAILABLE` until a canonical contacts service exists.
- Dedicated exact-SHA GitHub Actions validation for backend, migration integrity and PostgreSQL.
- Ported the reusable Flutter Contact Card package, API transport, personal/organization settings screens, view screen and focused tests. Added the package as a local dependency in `mobile/pubspec.yaml` and `mobile/pubspec.lock`.
- Added the profile-screen callback entry point. The protected app root still does not pass the callback, so the menu entry is not yet reachable in the running app.

## Verification already passed

On exact SHA `368e46821624c97d8c519a60fd94d5f4be0fe640`:
- Contact Card backend and OpenAPI tests: 71 passed, 0 failed.
- Migration registry/schema integrity: 3 passed, 0 failed.
- PostgreSQL new and legacy migration tests: 3 passed, 0 failed.
- `npm ci`: 0 vulnerabilities reported.

The runtime composition module and focused tests were added afterward. The latest exact-SHA run is pending.

The mobile package and screen port is on the current branch head. The repository's existing `flutter-mobile.yml` workflow is path-triggered by `mobile/**` and will run Flutter analysis and tests on the PR head.

## Integration blockers

- The canonical request loop is in `engine/src/server.js`, a path included in protected PR #210. It has not been edited. The runtime factory is not yet wired into the live HTTP server.
- Canonical `store.js` and `store-memory.js` are also protected paths. No parallel contacts store is being created.
- The app root navigation file is protected by PR #210. Mobile screens and package are now ported, but the profile callback cannot yet be passed from the app root; organization settings navigation also remains unwired.
- Until canonical server and mobile integration are complete, Contact Card remains disabled and no public route is active.

## Safety boundaries

- Raw share tokens are returned once and never persisted; only token hashes are stored.
- Public resolve rate-limits before token lookup and returns indistinguishable unavailable responses.
- Organization roles, membership and approval are read from canonical storage, never caller claims.
- Viewing a card, adding an InOne contact, saving an OS phone contact and permission to message remain separate operations.
- Existing unknown-sender first-message delivery and its accept/block UI must remain unchanged.
- No merge to main was performed.
