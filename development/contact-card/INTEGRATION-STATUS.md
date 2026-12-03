# Contact Card integration status

Updated: 2026-12-03 (latest verified Contact Card UI slice)

## Completed in the isolated integration branch

- Added an integration-adapted inone_contact_card 0.2.0 package under packages/inone_contact_card/. The supplied 39-file archive is not yet fully imported byte-for-byte: the current package tree contains 25 files; the upstream test/fixture suites remain outstanding.
- Added it as a local path dependency of the mobile app and updated the lockfile.
- Connected the package transport to the existing ApiClient; no parallel HTTP/session stack was introduced.
- Public POST /contact-cards/resolve omits Authorization. All other package operations use the existing authenticated session.
- The app transport rejects responses that do not carry Cache-Control: no-store.
- Mapped the approved light/dark InOne color tokens to InOneContactCardStyle and registered the extension in InOneTheme.
- Added an injectable My Contact Card preview screen with loading, retry and typed error states.
- Added personal Contact Card privacy/settings UI with independent opt-in switches and private-by-default contact methods.
- Added organization Contact Card settings UI for publication state, description/headline and independently published contact methods. Organization publication remains opt-in.
- Added an optional My Contact Card entry callback to the profile screen. The protected app composition file is still changed by PR #210, so the callback is not yet passed from the root navigator; no protected file was edited.
- Added the OpenAPI 1.1 contract. The public resolve operation explicitly overrides global bearer security with security: []; successful and reusable error responses define no-store headers.
- Added a dependency-injected HTTP API adapter with no-store response headers, public resolve handling, trusted-client rate-limit identity, owner-scoped share listing/revocation, and canonical contacts/card projector callbacks.
- Added active-share listing with opaque cursor pagination to the PostgreSQL store and share service. Organization-scoped listing requires canonical context authorization.
- Backend share tokens are 256-bit random base64url values; only SHA-256 digests are persisted. The raw token is returned once.
- Added the PostgreSQL share table, migration registration, store adapter and dependency-injected share service.
- Added authenticated owner settings and contact-method HTTP routes to the isolated adapter, with matching OpenAPI schemas and no-store responses. Personal and organization methods are private by default; organization publication is explicit.
- Added a canonical organization-manager authorization adapter that checks `hasAccount`, `orgRoleOf` and `orgStatus` on the existing engine store. It ignores caller-supplied role/status claims and returns the canonical organization state; it is not yet wired into the protected server composition.

## Verified acceptance run

Latest verified commit: 51b147a032a149c54381ec5aaa538b93d589cb3d

- Backend Contact Card tests: 65 passed, 0 failed.
- Migration registry/integrity tests: 6 passed, 0 failed.
- PostgreSQL new and legacy migration tests: 3 passed, 0 failed.
- Flutter app/API/Contact Card analyze: no issues.
- Flutter API and Contact Card tests: 32 passed.
- Standalone package analyze: no issues.
- Standalone package tests: 7 passed.

GitHub Actions: https://github.com/vahe210991-cloud/InOne-chat/actions/runs/47105595025

## Approved data model

The project owner approved the Contact Card publication model on 2026-12-03. See DATA-PROJECTION-BLOCKERS.md for the resolved rules and remaining integration boundaries. D1-D4 are no longer product-decision blockers; implementation is in migrations 0037-0038 and the profile store/service.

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

1. Register the isolated Contact Card adapter in the canonical engine HTTP router. The canonical server.js remains protected because it is currently changed by PR #210.
2. Inject canonical authorization callbacks. Organization settings must use the real approved organization plus owner/admin membership store; share issuance must use the same canonical policy. The profile service fails closed unless this callback authorizes the actor.
3. The canonical contacts service/table is still absent from the engine schema. Do not create a parallel contacts store. Add-to-contacts remains unbound and must not grant message permission.
4. Complete mobile navigation wiring after PR #210 no longer protects `mobile/lib/app/inone_mobile_app.dart`; personal and organization settings widgets/repositories are implemented but not yet reachable from the root app navigation.
5. Configure the canonical deep-link host and app/universal-link registration.
6. Implement QR generation/scanning, NFC, Bluetooth, OS address-book integration and system share sheet.
7. Apple Wallet and Google Wallet passes need issuer/platform integration.
8. The supplied package is not fully restored: 25 of 39 upstream files are tracked; the supplier-reported 109-test suite is not imported or claimed as passed.
9. Localization snippets are preserved but not merged into app ARB files until localization generation ownership is confirmed. The supplied archive has no LICENSE; keep it project-internal until distribution rights are confirmed.

## Localization and licensing

- English, Armenian and Russian ARB snippets are preserved under packages/inone_contact_card/l10n_snippets/. They have not been merged into app ARB files because the app's localization generation/ownership path still needs confirmation.
- The supplied package archive contained no LICENSE file. Keep the package within this project until distribution rights are confirmed.

## PR #210 isolation

No file changed by PR #210 is modified by this branch. Before each commit, its current changed-file list is refreshed and checked for path overlap. Do not merge this branch into main without explicit owner authorization.


## Upstream package completeness

The supplied inner archive SHA-256 is bcf5a1d8d8a4e3d28774fc4e6edf19c7950ee0ad8ca3d63f3c6473a4d83e9bb7 (74,063 bytes). A per-file upstream SHA-256 manifest is stored in UPSTREAM-PACKAGE-MANIFEST.sha256. The tracked package currently has 25 files; the full 39-file upstream source/test/fixture set is not yet restored. Do not describe the upstream 109-test suite as imported or passed.
