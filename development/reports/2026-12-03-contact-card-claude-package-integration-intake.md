# Contact Card — integration intake and contract reconciliation

**Date:** 2026-12-03  
**Source package:** owner upload `files.zip`; Claude package `inone_contact_card 0.2.0`, OpenAPI `1.1.0`  
**Base:** `main` at `f3a14d6c0871dbd050b321bc7215c560ba64cab6`  
**Task branch:** `integration/contact-card-claude-package-2026-12-03`  
**Status:** intake review PASS; production integration BLOCKED; tests NOT RUN.

## 1. Source inventory

The uploaded archive contains:
- `INTEGRATION-STATUS.md`;
- `inone_contact_card_package_v0.2.zip` (51 entries, including Flutter package source, tests, fixtures, package README, OpenAPI copy, documentation and EN/HY/RU localization snippets);
- `contact-cards.openapi.v1.1.yaml`.

The author explicitly states that no repository branch/commit/PR was created, widget tests and application integration were not run, and platform features (QR scanning/generation, NFC, BLE, system contacts, deep links and Wallet passes) are not implemented.

## 2. Repository facts checked

- Flutter application is under `mobile/`, not at repository root.
- Existing shared API client: `mobile/lib/core/network/api_client.dart`.
- Existing light/dark theme: `mobile/lib/ui_dart_source/theme/inone_theme.dart` and `inone_colors.dart`.
- Existing profile screen: `mobile/lib/ui_dart_source/screens/main/inone_profile_screen.dart`.
- Current `mobile/pubspec.yaml` does not declare a local Contact Card package.
- Current app uses a project-owned `ApiClient` with bearer-token injection, HTTPS enforcement and normalized `ApiException`; the package's `ContactCardTransport` must be adapted to this client, not given an independent HTTP/session stack.

## 3. Contract reconciliation findings

1. **Share issuance idempotency:** package/OpenAPI 1.1 requires replay of the same key and body to return `409 SHARE_TOKEN_ALREADY_ISSUED` with `details.shareId`, then the client revokes that orphan and issues once under a fresh key. Existing backend foundation returns `409 idempotency_key_already_used` and does not expose the required `shareId`. This is a blocking mismatch; do not weaken the one-time-token rule or persist raw tokens to simulate replay.
2. **Share payload:** OpenAPI 1.1 uses `context`, `channel`, optional `organizationId` and `ttlSeconds`; existing backend service was initially designed around `subjectType`, `subjectId`, and a different share model. A DTO/adapter decision is required before exposing production routes.
3. **Card response:** OpenAPI 1.1 requires `kind`, `subject`, `displayName`, `contacts`, `viewer` (four explicit booleans) and `updatedAt`. Existing backend projection returns a smaller shape and does not yet implement the full viewer/visibility projection.
4. **Resolve auth:** share resolution is intentionally public in the current backend HTTP adapter. The host must apply IP/device-aware rate limiting. Client transport must support an unauthenticated request for this one operation only.
5. **Add contact:** OpenAPI says `PUT /contacts/{subjectType}/{subjectId}`, idempotently, with `source`; current backend adapter has a separate `/contact-cards/contacts` route. Repository policy says reuse an existing contacts route if present; verify existing route before choosing the final path.
6. **Context and subjects:** OpenAPI permits personal/business/organization contexts, while existing backend maps business and organization to approved organization membership. Separate business-profile data and organization publication rules remain unverified.
7. **Canonical link host:** package validates exact HTTPS host and `/c/{token}`; production canonical host and universal/app-link ownership are not yet confirmed.

## 4. Integration decision

Do not mount or expose the current backend routes yet. First adapt the backend DTO/service to OpenAPI 1.1 without changing MLS, messaging acceptance rules, or unrelated contacts behavior. Then implement the Flutter transport adapter over `ApiClient`, map `InOneColors` into the package `ThemeExtension`, map the app icon set and image widget, merge localization keys into the actual ARB source, and add the profile entry point.

The package's standalone vCard parser/writer can be integrated independently after source import and package tests. A vCard import must never call the InOne add-contact endpoint because it has no InOne subject.

## 5. Security invariants

- Store only a cryptographic hash of share tokens; return raw token once.
- Keep tokens out of logs, analytics, crash messages and `toString()`.
- Public resolve is rate-limited by client IP/device and returns indistinguishable 404s for invalid, expired, revoked and unavailable shares.
- Card viewing, adding to InOne contacts, saving to phone contacts and permission to message remain distinct.
- Adding a contact does not alter the unknown-sender first-message rule (message delivered; Accept/Block actions remain).
- No internal IDs, credentials, PINs, session tokens, MLS keys or secrets on a card.
- PR #210 and all MLS/secure-storage paths remain untouched.

## 6. Acceptance state

| Item | State |
|---|---|
| Uploaded archive inventory | PASS |
| Existing Flutter API client/theme/profile source inspection | PASS |
| OpenAPI 1.1 vs backend DTO/service reconciliation | PASS (mismatches documented) |
| Package source imported into application | BLOCKED |
| Backend adapted to OpenAPI 1.1 | BLOCKED |
| Production route mounting | BLOCKED |
| Flutter transport/theme/icon/avatar/localization/route wiring | BLOCKED |
| QR, NFC, BLE, deep links, Apple/Google Wallet | NOT IMPLEMENTED |
| Automated tests/builds | NOT RUN |
| Runtime acceptance | NOT ACCEPTED |

## 7. Next five tasks

1. Verify current contacts controller/service and determine whether a compatible idempotent route already exists.
2. Rework Contact Card backend DTO/service to the OpenAPI 1.1 shape, including the replay response semantics without storing raw tokens.
3. Import package source under `mobile/packages/inone_contact_card`, add the local dependency and preserve original source/test fixtures.
4. Implement the transport adapter over `ApiClient`; bind style, icons, avatar, and EN/HY/RU localization to the real app.
5. Add the profile entry point and verified navigation/deep-link handling; only then run package, app, backend and migration checks on one exact SHA.

## 8. Five previous tasks / provenance

- Backend migration and isolated service/rules/HTTP adapter authored on the prior feature branch.
- Public resolve made unauthenticated with mandatory host rate-limiting seam.
- Contact Card backend foundation report and author integration task recorded.
- Claude package 0.2.0 and OpenAPI 1.1.0 received from owner in `files.zip`.
- Current app API client, theme and profile screen inspected on the live repository tree.

## 9. Git and verification

Working mode: repository-native GitHub API. No local clone/Codespace used.  
No application source or migration files changed in this intake stage.  
No tests, builds, migrations, Actions or device checks were run.  
No PR was opened and no merge performed.  
WBS v1.1 remains unchanged: Beta 1.0 baseline 42% implementation / 31% verification; no percentage increase is claimed.


## 10. Canonical backend source-of-truth correction — 2026-12-03

The earlier statement that no authoritative production backend package had been identified is corrected.

- `docs/continuity/BACKEND-SOURCE-OF-TRUTH.md` explicitly designates `inone-development-archive-0.6.0/engine/` as the canonical InOne Beta 1.0 Node.js backend. Its npm package is `inone-backend`; the directory name is historical and does not mean inactive.
- `inone-engine-poc-0.6.0/` is not the canonical Node backend. Do not add Contact Card routes there.
- Canonical backend evidence inspected: `package.json` (Node >=22; PostgreSQL dependency and test scripts), `src/main.js` (PostgreSQL pool -> `createStore` -> `createServer`), `src/server.js`, `src/store.js`, `src/schema.sql`, and `migrations/0020-organizations.sql`.
- Existing ownership model includes account/profile ownership and approved organizations with `org_members` roles. Organization membership must be checked through the canonical store; caller-supplied `organizationId` is not authorization.
- Searches scoped to the canonical backend found no contacts/contact-cards/share tables, contact-card routes or contacts domain service. Existing `profiles`, `accounts`, `organizations` and `org_members` are not a substitute for a contacts store. Search absence alone is not treated as proof of a route's nonexistence; source/schema inspection supports the current finding.
- Smallest safe backend boundary: add a dedicated Contact Card domain service and PostgreSQL persistence/migration within the canonical backend; expose only explicit authenticated owner-scoped issue/revoke/add operations and a public resolve operation with the host rate-limit seam. Reuse existing identity/profile and organization membership ownership checks. Do not create a parallel account or organization store. Define a strict allowlist projection before returning any personal/business/organization field.

## 11. Current blockers and decision

- The Claude package and OpenAPI YAML are described in the earlier intake inventory but are not present as tracked files in the task branch. The complete original schemas/enums and package source cannot be verified from this GitHub-only session.
- Do not implement guessed DTO enums, migrations or Flutter imports without the exact OpenAPI 1.1 document and package archive being accessible in the repository/task context.
- No application source, backend source, migration, test or workflow was changed in this continuation. Tests/builds/migrations/Actions remain NOT RUN.
- Next action: make the exact supplied OpenAPI YAML and package archive available to the GitHub implementation task, then implement against `inone-development-archive-0.6.0/engine/` and `mobile/`. Keep this branch isolated and unmerged.
