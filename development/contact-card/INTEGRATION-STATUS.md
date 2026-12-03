# Contact Card integration status

Updated: 2026-12-03

## Completed in the isolated integration branch

- Added an integration-adapted inone_contact_card 0.2.0 package under packages/inone_contact_card/. The supplied 39-file archive is not yet fully imported byte-for-byte: the current package tree contains 25 files; the upstream test/fixture suites remain outstanding.
- Added it as a local path dependency of the mobile app and updated the lockfile.
- Connected the package transport to the existing ApiClient; no parallel HTTP/session stack was introduced.
- Public POST /contact-cards/resolve omits Authorization. All other package operations use the existing authenticated session.
- The app transport rejects responses that do not carry Cache-Control: no-store.
- Mapped the approved light/dark InOne color tokens to InOneContactCardStyle and registered the extension in InOneTheme.
- Added an injectable My Contact Card preview screen with loading, retry and typed error states. It is ready for navigation wiring but is not yet linked from the profile screen.
- Added the OpenAPI 1.1 contract. The public resolve operation explicitly overrides global bearer security with security: []; successful and reusable error responses define no-store headers.
- Added a dependency-injected HTTP API adapter with no-store response headers, public resolve handling, trusted-client rate-limit identity, owner-scoped share listing/revocation, and canonical contacts/card projector callbacks.
- Added active-share listing with opaque cursor pagination to the PostgreSQL store and share service. Organization-scoped listing requires canonical context authorization.
- Backend share tokens are 256-bit random base64url values; only SHA-256 digests are persisted. The raw token is returned once.
- Added the PostgreSQL share table, migration registration, store adapter and dependency-injected share service.
- Added package, mobile transport/widget, backend HTTP/contract and migration tests.

## Verified acceptance run

Commit: e5b5642c699c81c5d249097a8b36523e77cdf456

- Backend Contact Card tests: 37 passed, 0 failed.
- Migration registry/integrity tests: 4 passed, 0 failed.
- PostgreSQL new and legacy migration tests: 3 passed, 0 failed.
- Mobile app analyze: no issues.
- Mobile API, transport, theme and My Contact Card screen tests: 21 passed.
- Standalone package analyze: no issues.
- Standalone package tests: 7 passed.

GitHub Actions: https://github.com/vahe210991-cloud/InOne-chat/actions/runs/47063310284

## Data projection blockers

See DATA-PROJECTION-BLOCKERS.md. Existing profiles expose nickname, private email, locale and created_at; phone verification has no publication consent; no contacts table or organization publish flag exists. The project privacy decision forbids new public-by-default or visibility semantics without owner approval. D1-D4 from the supplied package specification remain open. Do not bind card projectors or contact creation until those decisions are made.

## Owner-approved publication model

Approved on 2026-12-03. Migration 0037 adds:
- Separate opaque public IDs, never derived from internal account or organization IDs.
- Personal display name and InOne ID as separate opt-in fields.
- Separate business-card headline, organization name and description with individual opt-in.
- Contact methods with independent publication flags, default false. Existing verified email and phone are not copied or automatically exposed.
- Organization card publication default false, with publisher and publication timestamp recorded. Public projection additionally requires organization status = approved.
- Missing settings are private. Public user projection does not query email or the phone-verification table.

The profile store now implements owner-scoped personal settings, contact-method publication, and public user/approved-organization projection. Production HTTP wiring and canonical authorization for organization edits remain pending.

## Still pending before feature activation

1. HTTP route registration and production wiring. The canonical engine server.js is currently changed by PR #210 and remains protected from edits in this branch.
2. Owner decisions D1-D4 and canonical own-card/subject-card projection. Existing schema does not define public contact fields, business-card data, organization publish state or updatedAt.
3. A canonical contacts store/service does not currently exist in the canonical engine. Do not invent a parallel store; add/wire contact creation only after the owner approves the model and a canonical service exists. Adding a contact must not grant permission to message.
4. Contact Card feature-flag/module-availability gate, default-off until backend acceptance.
5. Profile navigation. The preview screen exists but is not yet linked from the profile UI.
6. Canonical deep-link host and app/universal-link registration.
7. QR generation/scanning, NFC, Bluetooth, OS address-book integration and system share sheet.
8. Apple Wallet and Google Wallet passes. The archive does not provide issuer credentials or a Wallet API contract.

The HTTP adapter is tested independently, but none of its endpoints is active in production until the canonical engine router registers it and supplies the real projectors, contact service and feature gate. The package's exchange selector is presentation only; it does not claim QR, NFC, Bluetooth or Wallet exchanges are operational.

## Localization and licensing

- English, Armenian and Russian ARB snippets are preserved under packages/inone_contact_card/l10n_snippets/. They have not been merged into app ARB files because the app's localization generation/ownership path still needs confirmation.
- The supplied package archive contained no LICENSE file. Keep the package within this project until distribution rights are confirmed.

## PR #210 isolation

No file changed by PR #210 is modified by this branch. Before each commit, its current changed-file list is refreshed and checked for path overlap. Do not merge this branch into main without explicit owner authorization.


## Upstream package completeness

The supplied inner archive SHA-256 is bcf5a1d8d8a4e3d28774fc4e6edf19c7950ee0ad8ca3d63f3c6473a4d83e9bb7 (74,063 bytes). A per-file upstream SHA-256 manifest is stored in UPSTREAM-PACKAGE-MANIFEST.sha256. The tracked package currently has 25 files; the full 39-file upstream source/test/fixture set is not yet restored. Do not describe the upstream 109-test suite as imported or passed.
