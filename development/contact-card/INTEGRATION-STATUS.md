# Contact Card integration status

Updated: 2026-12-03

## Completed in the isolated integration branch

- Imported the inone_contact_card 0.2.0 package under packages/inone_contact_card/.
- Added it as a local path dependency of the mobile app and updated the lockfile.
- Connected the package transport to the existing ApiClient; no parallel HTTP/session stack was introduced.
- Public POST /contact-cards/resolve omits Authorization. All other package operations use the existing authenticated session.
- The app transport rejects responses that do not carry Cache-Control: no-store.
- Mapped the approved light/dark InOne color tokens to InOneContactCardStyle and registered the extension in InOneTheme.
- Added the OpenAPI 1.1 contract. The public resolve operation explicitly overrides global bearer security with security: []; successful and reusable error responses define no-store headers.
- Added package behavior tests, app transport tests and backend contract tests.
- Backend share tokens are 256-bit random base64url values; only SHA-256 digests are persisted. The raw token is returned once.
- Added the PostgreSQL share table, migration registration, store adapter and dependency-injected share service.

## Verified at the last completed acceptance run

Commit: 32788caf33c9f1e5c7efb12e1fbdfd72a636c8cd

- Backend Contact Card tests: 24 passed.
- Migration registry/integrity tests: 4 passed.
- PostgreSQL new and legacy migration tests: 3 passed.
- Mobile app analyze: no issues.
- Mobile API and Contact Card transport tests: 18 passed.
- Standalone package analyze: no issues.
- Standalone package tests: 7 passed.

Run: https://github.com/vahe210991-cloud/InOne-chat/actions/runs/47060910701

## Still pending before feature activation

1. HTTP route registration and production wiring. The canonical engine server.js is currently changed by PR #210 and remains protected from edits in this branch.
2. Canonical own-card and subject-card projection using the real profile, visibility, contact and organization-membership sources.
3. Active-share listing and cursor pagination in the backend store/service.
4. Reuse of the canonical contacts service for PUT /contacts/{subjectType}/{subjectId}; adding a contact must not grant permission to message.
5. Contact Card feature-flag/module-availability gate, default-off until backend acceptance.
6. Profile navigation and screen-level loading/error states.
7. Canonical deep-link host and app/universal-link registration.
8. QR generation/scanning, NFC, Bluetooth, OS address-book integration and system share sheet.
9. Apple Wallet and Google Wallet passes. The archive does not provide issuer credentials or a Wallet API contract.

The package contains a presentation-only channel selector; it does not claim that QR, NFC, Bluetooth or Wallet exchanges are operational.

## Localization and licensing

- English, Armenian and Russian ARB snippets are preserved under packages/inone_contact_card/l10n_snippets/. They have not been merged into app ARB files because the app's localization generation/ownership path still needs confirmation.
- The supplied package archive contained no LICENSE file. Keep the package within this project until distribution rights are confirmed.

## PR #210 isolation

No file changed by PR #210 is modified by this branch. Before each commit, its current changed-file list is refreshed and checked for path overlap. Do not merge this branch into main without explicit owner authorization.
