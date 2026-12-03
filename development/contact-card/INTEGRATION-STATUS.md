# Contact Card integration status

Updated: 2026-12-03

## Completed in the isolated integration branch

- Imported the inone_contact_card 0.2.0 package under packages/inone_contact_card/.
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

## Still pending before feature activation

1. HTTP route registration and production wiring. The canonical engine server.js is currently changed by PR #210 and remains protected from edits in this branch.
2. Canonical own-card and subject-card projection using the real profile, visibility, contact and organization-membership sources.
3. Wiring the add-to-contacts callback to the canonical contacts service. Adding a contact must not grant permission to message.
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
