# Agent handoff — Contact Card integration

**Date:** 2026-12-03  
**Current branch:** `integration/contact-card-claude-package-2026-12-03`  
**Base main SHA:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`  
**Starting head:** re-fetch the live branch head before work.  
**Previous report:** `development/reports/2026-12-03-contact-card-claude-package-integration-intake.md`

## Current findings

- Claude package `inone_contact_card 0.2.0` and OpenAPI `1.1.0` are an integration candidate, not production-ready. QR/NFC/BLE/deep links/Wallet are not implemented in the supplied package.
- Flutter app is in `mobile/`; reuse `mobile/lib/core/network/api_client.dart`, `InOneTheme/InOneColors`, and the existing profile screen. Do not create a second HTTP/session stack.
- OpenAPI 1.1 and the earlier backend foundation differ in share request DTO, card projection, idempotency replay response, add-contact route and business/organization context.
- Canonical backend is `inone-development-archive-0.6.0/engine/` per `docs/continuity/BACKEND-SOURCE-OF-TRUTH.md` (package `inone-backend`; directory name is historical, not inactive). `inone-engine-poc-0.6.0/` is not the canonical Node backend. The canonical schema/routes/search review found no contacts/contact-cards/share persistence or domain service. Do not mount routes into the POC or invent an existing contacts route. Smallest safe boundary: add a dedicated Contact Card service + migration inside the canonical backend, reusing its account/profile and organization membership ownership checks.
- The API client supports unauthenticated requests, but only public share resolution may use that capability.
- Package import and app integration are still blocked. Tests/builds/migrations/Actions have not been run for this feature.

## Mandatory invariants

1. Do not modify any file, workflow, migration or branch belonging to PR #210. Do not touch MLS, chat encryption or secure storage.
2. Preserve unknown-sender behavior: first message is delivered; recipient sees “Принять” and “Заблокировать”. Contact-card work must not change it.
3. Card viewing, adding to InOne contacts, saving to phone contacts and permission to message are separate actions.
4. Never expose internal IDs, passwords, PINs, session tokens, MLS credentials/keys or secrets on a card.
5. Store only a cryptographic hash of share tokens; return raw token once. Never persist or log raw tokens, including in analytics, errors, crash reports or `toString()`.
6. Public resolve must use host-provided IP/device-aware rate limiting and indistinguishable 404 responses for invalid, expired, revoked and unavailable tokens.
7. A vCard without a verified InOne subject must never trigger InOne contact creation.
8. No merge to `main` without explicit owner authorization.

## Assignment

Continue the implementation on GitHub only.

### Step 1. Establish source of truth
- Fetch current `main` and task branch refs; record exact SHAs and compare.
- Identify the authoritative production backend package/service and its contacts/privacy model. Inspect routes, authorization, organization membership, DTO projections, DB schema and tests.
- If no authoritative backend contacts service exists in the current repository, document the blocker and propose the smallest safe backend boundary. Do not mount routes into the temporary in-memory POC server.

### Step 2. Reconcile backend contract
- Implement OpenAPI 1.1 DTOs: `context`, `channel`, optional `organizationId`, `ttlSeconds`; full `ContactCard` including `kind`, `subject`, `displayName`, `contacts`, four explicit `viewer` booleans and `updatedAt`.
- Implement replay semantics `409 SHARE_TOKEN_ALREADY_ISSUED` with `details.shareId` only if it can be done safely without storing raw tokens. Preserve one-time token semantics and idempotency.
- Reuse an existing verified contacts endpoint if compatible; otherwise add the OpenAPI route with idempotent semantics and authorization checks. Do not create parallel contact stores.
- Confirm personal/business/organization data ownership and visibility before exposing any field. Default-deny fields not explicitly authorized.

### Step 3. Flutter package integration
- Import the supplied package source and tests under `mobile/packages/inone_contact_card`; preserve provenance and license metadata.
- Add a local dependency only after verifying all package files and Dart/Flutter constraints.
- Implement transport over the existing `ApiClient`; unauthenticated transport only for resolve.
- Map styles to `InOneColors`/`InOneTheme`, icons/avatar to app widgets, and localization keys to the actual EN/HY/RU ARB files.
- Add profile entry point. Add deep links only after canonical host and app/universal-link ownership are verified.

### Step 4. Verification and handoff
- Run formatting, package tests, Flutter analyze/widget tests, backend tests, migration tests and security tests only after implementation is ready.
- Record exact SHA, commands, exit codes and skipped checks. No “PASS” without an actual run.
- Update report, session log and continuity docs. Keep branch unmerged and PR Draft unless owner explicitly authorizes otherwise.

## Response style required from the agent

- Use short answers and concise status reports.
- Include only results, blockers, changed files, commit SHA and next action.
- Do not write internal reasoning, chain-of-thought, speculative narration or long explanations.
- Do not send progress filler. Report only verified facts.


## Source-of-truth correction (2026-12-03)

- Canonical backend: `inone-development-archive-0.6.0/engine/`, package `inone-backend`; see `docs/continuity/BACKEND-SOURCE-OF-TRUTH.md`.
- Canonical backend currently has no verified contacts/contact-card store, routes or domain service. Use a dedicated service and migration there, not a parallel identity/org store.
- Exact original OpenAPI YAML and Claude package source are not tracked in this branch. Do not guess schemas or import a partial package. Make the source archive/YAML available before implementation.
- Corrected findings are recorded in `development/reports/2026-12-03-contact-card-claude-package-integration-intake.md`.


## Owner archive follow-up — 2026-12-03

The owner has now supplied `files(1).zip` in chat. It contains the 39-file package archive and OpenAPI 1.1 YAML. Source audit is recorded in the intake report, section 12.

Before implementation:
1. OpenAPI defect: global BearerAuth currently applies to `POST /contact-cards/resolve`. Add operation-level `security: []` so public resolve is actually public.
2. Preserve package provenance. The archive has no LICENSE file/license field; do not invent one. Confirm owner authorization for internal use/distribution before publishing.
3. App ApiClient currently discards non-2xx JSON/headers and has no arbitrary header/query parameters. Extend the existing client with structured response support for idempotency and Retry-After; do not create a second HTTP stack.
4. No app ARB/AppLocalizations/l10n.yaml exists. Do not pretend the EN/HY/RU snippets are merged; establish localization infrastructure or owner-approved strategy.
5. No QR/NFC/BLE/deep-link/address-book dependencies or canonical link host/association configuration were verified. Keep those adapters disabled until explicit decisions and domain ownership are available.
6. The uploaded archive is not yet in the GitHub branch. Do not claim package import. Preserve all 39 files and source provenance when importing it.
7. Supplier-reported 109 Dart tests are historical, not current-repository verification. Run repository tests only after the implementation is complete.

The current source audit and exact blockers are in `development/reports/2026-12-03-contact-card-claude-package-integration-intake.md` section 12.
