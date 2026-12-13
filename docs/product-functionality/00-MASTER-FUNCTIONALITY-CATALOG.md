# InOne — Master Functionality Catalog

**Status:** IN PROGRESS — initial source-backed inventory  
**Audit baseline:** `main` at `424a27479b575b9bd266c0a61fb1d151ea2f5f23` (2026-12-11)  
**Audit branch:** `audit/inone-functionality-catalog-2026-12-11`  
**Canonical repository:** `vahe210991-cloud/InOne-chat`

> This is the canonical index for the functionality-discovery stage. It is not a completion claim. Every entry must be reconciled against source, contracts, tests, screen code and product decisions before being marked complete.

## 1. Purpose and scope

Discover and record every capability that is implemented, partially implemented, contractually defined, documented as planned, or present only in historical/experimental source across the repository and its integrations.

The owner-approved Beta 1.0 product target is the full InOne ecosystem on **Android, iOS, Windows and macOS**, preserving the existing design system, with **Armenian, Russian and English** localization. **Linux is explicitly excluded** and **Web is not a Beta 1.0 release requirement**; both are outside the Beta 1.0 release gate. This audit does not authorize new product scope or implementation.

## 2. Evidence and status rules

| Status | Meaning |
|---|---|
| `IMPLEMENTED` | Current canonical source contains the behavior; runtime acceptance is tracked separately. |
| `PARTIAL` | Some layers or lifecycle steps exist; a material part is missing or gated. |
| `API_ONLY` | Backend route/service exists; user-facing UI flow is absent or incomplete. |
| `UI_ONLY` | UI/source screen exists without a verified live backend contract. |
| `DEFINED` | Explicitly specified in an approved decision/contract, implementation not confirmed. |
| `PLANNED` | Proposal, roadmap or draft only; not an implemented capability. |
| `HISTORICAL` | Retained archive/prototype/legacy UI; not canonical production implementation. |
| `UNVERIFIED` | Evidence is insufficient or sources conflict. |
| `SYSTEM_ONLY` | Internal/system operation; no standalone end-user screen expected. |

A source implementation is not proof of successful runtime operation. CI, device, production and owner acceptance are recorded independently. A planned/draft API is never listed as an existing endpoint.

## 3. Canonical source boundaries discovered

Repository structure counts at the audited main SHA: 1,463 total tree paths; 36 canonical backend JavaScript modules; 100 backend test files; 38 SQL migrations (0002–0039) plus the base schema; 45 current Flutter UI Dart files (34 screen files and 11 shared/model/theme/widget files); 24 screens in the separate legacy HTML approval manifest.

| Area | Current source of evidence | Audit treatment |
|---|---|---|
| Backend/API | `inone-development-archive-0.6.0/engine/src/` | Canonical Beta 1.0 Node/PostgreSQL backend per repository mandate and mobile API contract. |
| Backend persistence | `inone-development-archive-0.6.0/engine/src/store.js`, `store-memory.js`, `schema.sql`, `migrations/` | Canonical data and persistence behavior. |
| Mobile app | `mobile/lib/` | Current Flutter/Dart application source. |
| Native cryptographic engine | `inone-development-archive-0.6.0/engine/mobile-mls/` and `mobile/rust/` | Canonical Engine B and Flutter/Rust bridge. |
| API/UI contract | `mobile/API-CONTRACTS-BETA-1.md`, `mobile/API-INTEGRATION.md` | Contract reference; every entry must be reconciled with current handlers and screen implementation. |
| UI references | root-level Flutter gallery files, `Ui.zip` history and `мусорный ящик/HTML-архив/` | Preserve provenance; not automatically live production UI. |
| Historical engine/prototype | `inone-engine-poc-0.6.0/` | Historical/experimental evidence only; do not count as canonical runtime. |
| 0.7 screen plan | `inone-development-0.7/` | Historical plan awaiting owner acceptance; do not confuse with current production app. |
| Calls | `development/architecture/calls/` | Architecture and draft contracts; not evidence of implemented Calls APIs. |

## 4. Functionality domains (initial index)

The following domains are confirmed as audit areas by current source, schema, contracts or explicit architecture records. Individual function IDs and layer coverage are being expanded in the linked inventories.

| Domain ID | Domain | Initial status | Primary evidence |
|---|---|---|---|
| IDN | Identity, registration and authentication | PARTIAL | `server.js`, identity plan, mobile auth screens/session |
| REC | Account recovery and admission cancellation | PARTIAL | recovery routes/rules, recovery deep link, auth screens |
| SEC | Account security, PIN and step-up verification | PARTIAL | PIN, biometric/email step-up and provider routes |
| DEV | Device inventory, approval, revocation and signing keys | PARTIAL | device/approval routes, mobile device model and security UI |
| PRF | Personal profile and locale | PARTIAL | `GET /profile`, `PATCH /profile/locale`; expanded profile editing absent in prior audit |
| SRH | Privacy-limited user search | API_ONLY / PARTIAL | `GET /users/search`; search screen flow remains to reconcile |
| MSG | Personal/direct conversations and messaging | PARTIAL | DirectConversation migration, MLS routes, mobile chat/thread UI |
| ROM | Rooms, groups and channels | PARTIAL | room routes, membership/settings/invites, mobile screens |
| MLS | End-to-end encrypted messaging protocol | PARTIAL / GATED | Engine B, Rust bridge, SQLCipher, MLS routes; native rollout/physical acceptance gated |
| ATT | Files and encrypted attachments | PARTIAL | file/object routes, MLS attachment crypto, mobile encrypted document/attachment paths |
| SYNC | Synchronization, inbox/outbox, delivery/read markers | PARTIAL | `/sync`, room events/read markers, native durable inbox/outbox |
| NTF | Push registration and delivery | PARTIAL | FCM/FID routes, push worker/outbox, mobile push lifecycle |
| ORG | Organizations, members, roles and settings | PARTIAL | organization routes/schema/UI |
| ORQ | Organization creation requests and documents | PARTIAL | org request/document/decision routes and screens |
| PUR | Organization/device data purge and revocation lifecycle | PARTIAL | purge routes, purge coordinator, native cleanup |
| ADM | Platform administration and audit logs | PARTIAL | platform roles, org request decision, admin logs and admin screens |
| CFG | Configuration, feature flags, maintenance and readiness | IMPLEMENTED / SYSTEM_ONLY | `/config`, `/config/public`, health/readiness, feature flag store |
| MAIL | Email delivery and templates | IMPLEMENTED / SYSTEM_ONLY | SMTP/outbox/worker/template modules |
| SMS | SMS and phone verification/recovery delivery | PARTIAL / CONFIG-GATED | phone routes, SMS sender/config; live provider acceptance not implied |
| CALL | Personal calls and conference capabilities | PLANNED / DEFINED | Calls ADRs and draft REST/WebSocket contracts only |
| FEED | Feed, posts and social interactions | UNVERIFIED / NOT PRESENT IN CANONICAL SOURCE REVIEW | prior Feed/Profile audit found no Feed/post implementation; owner scope decision still required |
| COM | Monetization, creator economy and commercial services | PLANNED | monetization ADR and growth strategy; implementation not established |
| CRM | Leads, deals, pipeline and CRM workflows | PLANNED / PLACEHOLDER | Beta 2.0 WBS and placeholder screens |
| CAL | Calendar and tasks | PLANNED / SEPARATE SCOPE | Beta 2.0 WBS; root calendar UI source needs provenance/status reconciliation |
| AI | Cindy / AI assistant | PLANNED | Beta 2.0 WBS only |
| INT | External integrations, including Propo | DEFINED / UNVERIFIED | integration briefs and provider-auth code; exact live contract/use must be audited |
| OPS | Runtime operations, backups, monitoring and release controls | PARTIAL / SYSTEM_ONLY | config, backup scripts, workflows and operations runbook |

## 5. Product boundary safeguards

- Beta 1.0 and Beta 2.0 must remain separately classified according to approved WBS v1.1.
- Tasks, Calendar, Cindy and CRM remain outside Beta 1.0 unless the owner explicitly changes scope.
- Calls architecture states Beta 1.0 personal 1:1 calls, Beta 2.0 Conference, Beta 3.0 tariffs. The Calls API document is explicitly a draft.
- Feed/Post scope remains an owner decision; do not create public profile/post visibility or new follow/block semantics.
- Preserve existing privacy model and fail-closed authorization.
- Do not treat archived prototypes, HTML reference assets, demo data or test-only endpoints as production user capabilities.

## 6. Current discrepancies requiring explicit reconciliation

1. `mobile/lib/app/inone_mobile_app.dart` declares `INONE_MLS_NATIVE_ENABLED` with `defaultValue: true`, and `engine/test/api-contract.test.js` explicitly asserts this. Older `mobile/API-INTEGRATION.md` and continuity/source-of-truth documents state default false. Current source + test agree with each other; older operational/release documentation is stale or the rollout decision needs owner reconciliation. No change is made by this audit.
2. Some screen/API documents are historical and contain superseded routes or implementation status. Current server source and the latest contract matrix take precedence after exact reconciliation.
3. Root calendar Flutter files and calendar screens appear in the repository, while Beta 2.0 WBS classifies Tasks + Calendar outside Beta 1.0. Their provenance, target platform and activation status must be explicitly classified, not assumed to be production scope.
4. The current repository tree contains the canonical archived engine, the historical POC engine and the 0.7 screen plan. They must not be counted as three active backends.

## 7. Linked audit artifacts

- [API inventory](01-api-functionality.md)
- [Canonical API route and handler inventory](11-api-route-handler-inventory.md)
- [Module/function inventory](02-module-functionality.md)
- [Data and domain model inventory](03-data-domain-inventory.md)
- [Mobile screens and UI inventory](04-ui-screen-inventory.md)
- [Integrations, events and background work](05-integrations-events-background.md)
- [Planned and unimplemented capabilities](06-planned-and-unimplemented.md)
- [Coverage gaps and evidence ledger](07-coverage-gaps-evidence.md)
- [Audit methodology and source map](08-audit-methodology-source-map.md)
- [Client and native bridge function inventory](09-client-and-native-function-inventory.md)
- [API-to-UI first-pass coverage matrix](10-api-ui-first-pass-coverage-matrix.md)

## 8. Completion gate

This catalog remains `IN PROGRESS` until:
- every current source path relevant to runtime behavior is classified;
- all route handlers, non-HTTP operations, domain services, migrations, events and integrations are inventoried;
- every feature is cross-linked to backend, API, data, UI and test evidence;
- historical/experimental/placeholder/planned material is separated from current production behavior;
- all contradictions and unknowns are explicitly listed;
- a second completeness pass finds no unclassified relevant source area.

**No overall coverage percentage is published until the denominator is reproducible and the full source inventory is verified.**


### API security and access control

- [12 — API authentication and authorization inventory](12-api-authentication-authorization-inventory.md): source-backed first-pass classification of global gates, public proof-gated flows, account/device/resource authorization and remaining route-by-route work. Status remains IN PROGRESS.

- [13 — API route-to-test coverage map](13-api-route-test-coverage-map.md): first-pass map of source-confirmed backend authorization/security test clusters, conditional PostgreSQL race tests, explicit unmapped route families and audit limits. Status: IN PROGRESS; test execution is not claimed.
- [14 — API/storage reference crosswalk, stage 2](14-api-storage-reference-crosswalk-stage2.md): reconciled route/method counts, 190 server storage references, PostgreSQL/Memory method-name resolution and test inventory counts. Status: IN PROGRESS; no tests executed.
- [15 — Active client API/UI control crosswalk, stage 3](15-active-client-api-ui-control-crosswalk-stage3.md): traces active app-shell screens, callbacks, typed repository call sites and explicitly disabled UI actions. Status: IN PROGRESS; runtime/device acceptance not claimed.
- [16 — Flutter/Rust MLS bridge crosswalk, stage 4](16-flutter-rust-bridge-crosswalk-stage4.md): maps all 40 Dart bridge methods to Rust exports, FRB generation contract, internal control store and Rust test source. Status: IN PROGRESS; generated build/runtime not claimed.
- [17 — SQL schema and migration-to-feature inventory, stage 5](17-sql-schema-migration-feature-map-stage5.md): maps all 62 current schema tables and 38 migrations (0002–0039) to domain functionality, including corrected DirectConversation V2 evidence. Status: IN PROGRESS; table/store/runtime mapping not complete.
- [18 — Store/table SQL access map, stage 6](18-store-table-access-map-stage6.md): identifies 58 tables referenced in PostgreSQL store SQL, email/push worker-owned tables, and three DirectConversation tables without a current service/store caller. Status: IN PROGRESS; static SQL references require method-level verification.
- [19 — API route-to-storage call crosswalk, stage 7](19-api-route-storage-call-crosswalk-stage7.md): maps all 126 handler blocks to direct storage method calls and source line ranges. Status: IN PROGRESS; table/transaction/test/UI proof remains open.
- [20 — API route authentication marker matrix, stage 8](20-api-route-auth-marker-matrix-stage8.md): gives each of 126 handler blocks a provisional local access-marker class and records observed auth/role/capability/device/proof markers. Status: IN PROGRESS; full predicate and negative-test review remains open.
- [21 — API request/response field inventory, stage 9](21-api-request-response-field-inventory-stage9.md): extracts direct body/query fields, status codes and inline response keys for all 126 handler blocks. Status: IN PROGRESS; complete DTO/validation/error contracts remain open.
- [22 — API error and UX-state inventory, stage 10](22-api-error-ux-state-inventory-stage10.md): records 273 distinct literal error strings and 35 stable literal error codes across 126 handler blocks. Status: IN PROGRESS; code coverage and localized copy remain open.
- [23 — Validation and form constraints, stage 11](23-validation-and-form-constraints-stage11.md): records account, phone, recovery, rate-limit, room, asset, MLS and provider validation rules; identifies the room-name 64/100-character discrepancy. Status: IN PROGRESS; route/test/UI reconciliation remains open.
- [24 — Validation-to-test crosswalk, stage 12](24-validation-test-crosswalk-stage12.md): links major validation rules to exact backend test cases and identifies missing boundary assertions. Status: IN PROGRESS; tests not executed.
- [25 — Platform support/runtime matrix, stage 13](25-platform-support-runtime-matrix-stage13.md): audits Android/iOS generated build pipelines, records Windows and macOS as owner-approved Beta 1.0 requirements whose implementation still needs proof; Linux is excluded, and keeps Web outside the Beta 1.0 release gate. Status: IN PROGRESS; desktop source/runtime audit required.
- [27 — Desktop Beta 1.0 source evidence and acceptance gap](27-desktop-beta1-source-evidence-and-acceptance-gap.md): records direct repository evidence that current platform generation, FRB configuration, Rust keyring declarations and CI inventory establish Android/iOS only; Windows and macOS remain required but unproven; Linux is excluded. Minimum supported OS versions still need owner confirmation.

### API exact route/test assertion matrix — stage 14

- [26 — API exact route → test assertion matrix, stage 14](26-api-exact-route-test-assertion-matrix-stage14.md): first body-inspected mappings for identity, provider/step-up, search, file transfer, organization/room authorization, MLS and sync; exact CI workflow commands and PostgreSQL conditional-test gates are recorded. Status remains IN PROGRESS: one-row-per-128-operation normalization and artifact TAP counts are outstanding. No coverage percentage is claimed.

- **CI execution evidence update:** decoded logs for exact SHA `05c3687dfade0075f560df6a2cff4046f0e8ce2f` confirm backend Node suite 489 tests (477 pass, 0 fail, 12 skipped) and PostgreSQL suite 243 tests (243 pass, 0 fail, 0 skipped). Five conditional PostgreSQL race/rollback tests were skipped in Node and passed in PostgreSQL. These are execution totals, not coverage percentages.

### API route normalization and assertion matrix — stage 15

- [28 — API route ID manifest and current-main assertion matrix, stage 15](28-api-route-id-and-current-assertion-matrix-stage15.md): synchronized with main after 105-commit divergence; normalizes the 128 legacy operations plus 19 mounted Contact Card operations into 147 method/path IDs. Current inherited tally: 15 VERIFIED, 42 PARTIAL, 84 UNMAPPED, 5 NEEDS_RUNTIME, 1 CONFLICT. These are conservative evidence statuses, not coverage percentages.
- New Contact Card audit identifies the production contacts-add adapter mismatch (test mock returns 200 while runtime always returns 503 CONTACTS_UNAVAILABLE), non-self subject lookup fail-closed behavior, missing method mutation assertions, and lack of exact-SHA CI evidence for the dedicated Contact Card test workflow.
- Stage 14 remains a historical snapshot; its 128-operation total is not the current main route total.

- **CI checkpoint after stage 15 synchronization:** on intermediate source-identical head `14bf36521c0b5d6262697f0c409023d09e1aaeb0`, Backend Node suite passed 493 tests (481 pass, 0 fail, 12 skipped). P0 SBOM, lockfile, Rust format/bridge, room-list and PIN/recovery jobs passed; PostgreSQL, OpenMLS, RustSec and exact-SHA acceptance were cancelled after subsequent PR synchronization. Final docs-only head `f657cdd9dcefa9b2453e776a36cfa3ee67d3944b` has no returned workflow run. No full CI pass is claimed.

### Contact Card runtime, storage and CI evidence — stage 16

- [29 — Contact Card runtime, storage and CI evidence, stage 16](29-contact-card-runtime-storage-ci-evidence-stage16.md): inspected runtime composition, profile/share services, PostgreSQL stores, ten Contact Card test files (73 declared tests), migration assertions and dedicated workflow selection. Status: IN PROGRESS; no exact-SHA Contact Card workflow execution evidence.
- Important distinction: profile/share store unit tests use mocked `pool.query`; the server integration test uses a fake pool. Real PostgreSQL assertions exist in `migrate.test.js` for migration-created tables, defaults, indexes, opaque references and constraints, but do not prove end-to-end persisted API lifecycle.
- Confirmed production/test conflict remains: add-to-contacts adapter mock asserts success while production runtime returns 503 `CONTACTS_UNAVAILABLE`. No production implementation changed.
- Dedicated workflow runs 73 Contact Card tests plus migration integrity and PostgreSQL migration tests, but neither `npm test` nor `npm run test:db` includes the Contact Card test files. Current P0 CI does not substitute for that workflow.

### Feed Beta 1.0 runtime integration and CI evidence — stage 17

- [30 — Feed Beta 1.0 runtime integration and CI evidence, stage 17](30-feed-beta1-runtime-integration-and-ci-evidence-stage17.md): maps Feed source foundations, server/startup wiring, persistence, APIs, Flutter paths, test selection and exact-main CI logs. Status: IN PROGRESS; no connected production Feed lifecycle.
- Current main has 81 declared Feed tests across 12 files, but standard scripts select only 10: four worker-supervisor tests in `npm test` and six PostgreSQL lease tests in `npm run test:db`. The other 71 are not selected by either standard script.
- Exact current-main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`, run `49006145482`: all four selected worker-supervisor tests passed in Backend Node Suite; all six selected PostgreSQL lease tests passed in PostgreSQL suite (249/249 suite total). Supervisor tests use fake Docker spawn; lease tests use real PostgreSQL 16.
- SCOPE-001 explicitly approves Feed for Beta 1.0. Nevertheless no Feed API/routes, post persistence/association, job enqueue/dispatch, production startup wiring or native Flutter Feed UI were found. Feed remains NOT COMPLETE / NOT ACCEPTED.
