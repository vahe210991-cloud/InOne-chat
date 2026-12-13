# InOne functionality catalog audit — Stage 1

**Date:** 2026-12-11  
**Status:** IN PROGRESS — initial source-backed inventory published  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Base branch/SHA:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Task branch:** `audit/inone-functionality-catalog-2026-12-11`

## 1. Task and actual result

Started the repository-wide functionality discovery stage. Published the initial canonical catalog and eight supporting Markdown inventories under `docs/product-functionality/`.

The GitHub recursive tree returned **1,463 paths** with `truncated=false`. The canonical backend handler `inone-development-archive-0.6.0/engine/src/server.js` was fetched and reviewed at **3,738 lines**. The current SQL schema was fetched and first-pass table families were indexed. The recursive tree also confirms 36 canonical backend JavaScript modules, 100 backend test files, 38 SQL migration files (0002–0039), 45 Dart files in the current UI source directory (34 screen files plus 11 shared/model/theme/widget files), and a separate legacy HTML manifest with 24 screens. The current mobile API contract, Flutter app shell, repository layer, integration docs, product decisions and latest lifecycle audit were reviewed.

The audit confirmed that the repository contains distinct current production sources, historical/experimental engine material, UI references, planned product architecture and placeholders. These categories are separated in the catalog to prevent double-counting or treating drafts as implementation.

## 2. Published artifacts

- `docs/product-functionality/00-MASTER-FUNCTIONALITY-CATALOG.md`
- `docs/product-functionality/01-api-functionality.md`
- `docs/product-functionality/02-module-functionality.md`
- `docs/product-functionality/03-data-domain-inventory.md`
- `docs/product-functionality/04-ui-screen-inventory.md`
- `docs/product-functionality/05-integrations-events-background.md`
- `docs/product-functionality/06-planned-and-unimplemented.md`
- `docs/product-functionality/07-coverage-gaps-evidence.md`
- `docs/product-functionality/08-audit-methodology-source-map.md`

## 3. Initial findings

- Identified initial domains for identity, recovery, account security, devices, profile, user search, direct/group messaging, rooms/channels, MLS, files/attachments, sync, push, organizations, organization requests, purge, administration, config, email/SMS, Calls, Feed, monetization, CRM, Calendar, AI assistant, integrations and operations.
- Verified source-tree counts: 36 canonical backend JavaScript modules, 100 backend test files, 38 SQL migrations (0002–0039), 45 current UI Dart files (34 screen files), and 24 legacy HTML approval screens.
- Identified schema families covering identity/security, messaging, rooms, MLS, files/push, organizations, audit and background delivery.
- Published a first-pass API-to-UI coverage matrix and client/native method inventory.
- Found actionable API/UI gaps: no current people-search UI for `GET /users/search`; no active contact/block routes or first-contact Accept/Block controls; Google/Apple login is explicitly blocked in the app shell; account backup-email/phone/PIN/step-up flows have no active UI wiring found; notification screen is not reachable and unread counts are disabled; CRM screen files are not wired into the app shell.
- Found DirectConversation tables and a concurrency test in migration 0039, but no dedicated canonical server route or store method in the current source pass. Active chat creation uses room/MLS flow; the direct-conversation schema's role remains unresolved.
- Found the existing screen/API generator references missing legacy paths and uses a limited route allowlist; it is not a complete current coverage tool.
- Reconciled native MLS flag evidence: current app source and `engine/test/api-contract.test.js` both assert `defaultValue: true`; older API integration/continuity documents say false and require documentation/rollout-policy reconciliation.
- Corrected the first-pass API inventory to use `PUT /sendToDevice/:eventType/:txnId`, exact KeyPackage claim/release patterns, and encrypted replacement/redaction behavior after rechecking the handler source.

## 4. Acceptance criteria

| Criterion | Result |
|---|---|
| Repository tree enumerated | PASS — 1,463 paths, recursive response not truncated |
| Canonical backend handler inspected | PASS — 3,738 source lines fetched; first-pass route handlers identified |
| Canonical SQL schema inspected | PASS — table families indexed |
| Current mobile/API contract inspected | PASS — screen groups and route contract read |
| Initial master Markdown catalog published | PASS — branch contains initial document |
| Every source function fully inventoried | NOT RUN / IN PROGRESS |
| Every API method/path normalized | NOT RUN / IN PROGRESS |
| Every store method mapped to domain functions | NOT RUN |
| Every DB migration and relationship mapped | NOT RUN |
| Every Flutter screen/control mapped to API | NOT RUN |
| Full integrations/background event catalog | NOT RUN |
| Runtime tests/builds/device checks | NOT RUN |

## 5. Execution limitations

This session used GitHub read-only source/tree fetches and repository-native documentation writes. No complete local clone or Codespace was created. No local grep, full repository execution, test suite, build, runtime endpoint call, production check or device test was performed. Under repository rules, this is a first-pass documentation stage and **does not satisfy the full-audit completion gate**.

No application code, SQL migration, configuration, workflow, feature flag, release gate or product scope was changed. No PR was merged. WBS v1.1 and Beta 1.0/Beta 2.0 boundaries remain unchanged.

## 6. Previous five tasks

1. Establish the live repository baseline and read all mandatory agent/repository instructions.
2. Reconcile canonical backend, current Flutter UI, native Engine B and historical source boundaries.
3. Reuse existing Feed/Profile and Calls audits rather than duplicate their prior conclusions.
4. Review the latest revoked-device cleanup lifecycle audit and preserve its open gaps.
5. Create a stable, linked Markdown catalog structure with explicit evidence/status rules.

## 7. Next five tasks

1. Normalize every concrete HTTP method/path from `server.js`, including object-store routes, regex handlers, test-only routes and early guards; reconcile with API contract and route tests.
2. Reconcile the existing legacy screen/API generator (stale paths and limited allowlist), then inventory all exported/store methods, domain services, feature flags, jobs, events and all 38 SQL migration files numbered 0002–0039 plus the base schema.
3. Map every current Flutter screen, widget, action, repository call, Rust bridge method and platform-specific flow to the function IDs.
4. Audit integration/provider code and background workers, including email, FCM/APNs, SMS, object storage, Google/Apple and Propo contract boundaries.
5. Run a second completeness pass with a complete repository working copy when available; then publish reconciled function totals, coverage denominator and remaining gaps.

## 8. WBS and release scope

WBS v1.1 is unchanged. No implementation or verification percentage is recalculated from this inventory. The catalog includes Beta 1.0, Beta 2.0, Beta 3.0 and ecosystem-level planned capabilities but keeps their release boundaries explicit.

## 9. GitHub references

- Base SHA: `424a27479b575b9bd266c0a61fb1d151ea2f5f23`
- Task branch: `audit/inone-functionality-catalog-2026-12-11`
- Master catalog: [00-MASTER-FUNCTIONALITY-CATALOG.md](../product-functionality/00-MASTER-FUNCTIONALITY-CATALOG.md)
- API inventory: [01-api-functionality.md](../product-functionality/01-api-functionality.md)
- Evidence ledger: [07-coverage-gaps-evidence.md](../product-functionality/07-coverage-gaps-evidence.md)

**Conclusion:** Stage 1 created the durable catalog structure and first source-backed domain inventory. The complete functionality audit remains IN PROGRESS and must not be represented as complete.


## 10. Stage 2 — API/storage/test source normalization (2026-12-12)

- Route inventory: 126 handler rows / 128 normalized HTTP method-path pairs. One pair is test-only and two are operational probes. The remaining 125 include end-user, admin, integration and system APIs, so they are not a user-feature count.
- Storage reference resolution: 190 unique `storage.*` references extracted from canonical `server.js`; 190/190 matched in both PostgreSQL and Memory store implementations. An initial declaration-only parser missed Memory arrow-function properties; the false positive was corrected. This confirms name resolution only, not semantic parity.
- Test source inventory: 100 backend `*.test.js` files plus 2 helper JS files; Flutter 24 test files plus 1 integration test file. No tests were executed.
- Added [14-api-storage-reference-crosswalk-stage2.md](../product-functionality/14-api-storage-reference-crosswalk-stage2.md), updated route/auth/test cross-references and advanced GAP-002 to IN PROGRESS.
- Route-by-route auth, schema, store/table, test assertion and UI-control mapping remains IN PROGRESS. Runtime, build, test and device validation remain NOT RUN.
- No application code, migration, configuration, workflow, WBS, release gate or main-branch changes.



## 11. Stage 3 — active Flutter API/UI control crosswalk (2026-12-12)

- Inspected the active Flutter app-shell screen switch and callback wiring.
- 21 distinct screen classes are constructed by the active app shell; the current UI source tree has 34 screen files. Unreferenced files require classification, not automatic deletion.
- 31 of 40 typed repository methods are directly called by the active app shell; 9 have no direct app-shell call and need alternate caller/lifecycle or unused-method disposition.
- Mapped active login, registration, recovery, platform request, organization/workspace, MLS messages/thread, attachments, locale and device-management callbacks to API/repository/session/native operation families.
- Recorded explicitly blocked/disabled UI affordances: Google/Apple login; workspace notifications/customization/see-all/add; organization cover/add/remove shortcuts; profile avatar edit; unread counts.
- Confirmed Messages Search opens public-room discovery rather than people search.
- Added [15-active-client-api-ui-control-crosswalk-stage3.md](../product-functionality/15-active-client-api-ui-control-crosswalk-stage3.md). Per-control states, all platform variants, native bridge parity and exact route-to-control mapping remain IN PROGRESS.
- No tests, builds, runtime endpoint probes or device acceptance executed; no application code or release gates changed.



## 12. Stage 4 — Flutter/Rust MLS bridge crosswalk (2026-12-12)

- Mapped all 40 Dart `MlsSessionBridge` methods to the production adapter and corresponding Rust API exports in `mobile/rust/src/api/session.rs`.
- Documented JSON DTO aliases for incoming/outbox methods and top-level open/resume/purge lifecycle exports.
- Confirmed FRB bindings are intentionally generated in CI: the checked-in Rust generated module is a placeholder; `openmls-frb-codegen.yml` runs deterministic generation and `frb_ci.mjs` checks interface/adapter/generated API set parity.
- Inventoried 27 internal organization control-store functions in `api/control.rs`; they are internal orchestration, not separate user-facing bridge controls.
- Counted 64 inline Rust tests across session (30), control (26), secure_store (6) and lib (2); found one Flutter MLS secure-store integration test.
- No tests were executed by this audit. Android Keystore, iOS Keychain, Web parity and exact-SHA generated bridge runtime proof remain open.
- Added [16-flutter-rust-bridge-crosswalk-stage4.md](../product-functionality/16-flutter-rust-bridge-crosswalk-stage4.md). Route-to-bridge-to-UI and method-to-test mapping remains IN PROGRESS.



## 13. Stage 5 — SQL schema and migration-to-feature inventory (2026-12-12)

- Counted 62 `CREATE TABLE` definitions in canonical `schema.sql` and 38 SQL migrations numbered 0002–0039.
- Grouped all 62 tables into identity/security, rooms/collaboration, messaging/delivery, MLS, files, push, flags, organizations/admin, DirectConversation and operations.
- Added a per-migration domain/feature map for all 38 migrations.
- Reconciled DirectConversation V2 evidence: migration 0039 contains three tables, three PostgreSQL guard triggers and one conditional PostgreSQL concurrency/integrity test. The test is skipped unless `DATABASE_URL` is set. No DirectConversation route or table access was found in canonical server/store/memory source; active chat uses room/MLS backing.
- DirectConversation is now classified as DB MODEL + GUARDS + CONDITIONAL DB TEST / NO SERVICE API OR ACTIVE UI MAPPING, not merely inert schema and not a completed feature.
- Added [17-sql-schema-migration-feature-map-stage5.md](../product-functionality/17-sql-schema-migration-feature-map-stage5.md). Table-to-store/route/transaction/test/UI ownership remains IN PROGRESS.
- No migrations, builds, tests or runtime DB upgrades were executed; no application code or release gates changed.



## 14. Stages 6–7 — table ownership and API route-to-storage crosswalk (2026-12-12)

- Static SQL reference extraction found 58 of 62 schema tables referenced in `store.js`; `email_deliveries` is owned by `email-delivery.js`; `push_deliveries` is processed by `push-delivery.js` and store cleanup; the three DirectConversation tables have no current canonical server/store/memory SQL caller.
- Added [18-store-table-access-map-stage6.md](../product-functionality/18-store-table-access-map-stage6.md) with candidate method references per table and worker ownership.
- Mapped all 126 route-handler blocks to source line ranges and direct `storage.*` calls in [19-api-route-storage-call-crosswalk-stage7.md](../product-functionality/19-api-route-storage-call-crosswalk-stage7.md).
- 123 handler blocks contain direct storage calls; three do not (healthz, conditional test UI, recovery-link GET); readiness calls storage ping.
- Direct call mapping does not yet include all indirect helpers, worker effects, transaction/locking semantics, exact test assertions or UI control mapping.
- No test or migration execution; all changes documentation-only.



## 15. Stages 7–8 — route-to-storage and authorization marker matrices (2026-12-12)

- Added [19-api-route-storage-call-crosswalk-stage7.md](../product-functionality/19-api-route-storage-call-crosswalk-stage7.md), mapping all 126 handler blocks to source ranges and direct `storage.*` calls. 123 have direct store calls; 3 do not.
- Added [20-api-route-auth-marker-matrix-stage8.md](../product-functionality/20-api-route-auth-marker-matrix-stage8.md), classifying all 126 handler blocks by local markers: 103 authenticated, 19 public/proof/system, 1 signed/device-bound transfer, 2 operational and 1 test-only.
- The access classes are provisional source markers, not security certification. Exact authorization predicates, cross-cutting barriers, denial assertions and deployment ingress remain to be reviewed.
- No tests, builds, migrations or runtime probes were executed. All changes documentation-only.



## 16. Stage 9 — API request/response field inventory (2026-12-12)

- Added [21-api-request-response-field-inventory-stage9.md](../product-functionality/21-api-request-response-field-inventory-stage9.md).
- Extracted candidate direct body properties, query keys, status codes and inline response keys from all 126 handler blocks.
- This static extraction does not fully infer destructured request properties, nested DTOs, dynamic response objects, delegated store return shapes, helper-generated errors, binary headers or exact validation constraints.
- Full request/response schemas, stable error-code catalog, localized UX mapping, Dart model reconciliation and exact route test assertions remain IN PROGRESS.
- No OpenAPI contract declared complete; no tests or endpoint calls executed.



## 17. Stages 9–10 — API DTO fields and error UX-state inventory (2026-12-12)

- Added [21-api-request-response-field-inventory-stage9.md](../product-functionality/21-api-request-response-field-inventory-stage9.md), extracting candidate direct body/query fields, statuses and inline response keys for all 126 route-handler blocks.
- Added [22-api-error-ux-state-inventory-stage10.md](../product-functionality/22-api-error-ux-state-inventory-stage10.md), extracting 273 distinct literal error strings and 35 stable literal error codes.
- Static extraction does not infer complete DTOs, validation constraints, nested/dynamic response shapes or helper-generated errors.
- Raw English error strings are not approved UI copy. Stable code coverage, privacy-safe behavior, retryability and Russian/English/Armenian localization remain IN PROGRESS.
- No OpenAPI spec, tests or endpoint runtime calls claimed.



## 18. Stage 11 — validation and form constraints (2026-12-12)

- Added [23-validation-and-form-constraints-stage11.md](../product-functionality/23-validation-and-form-constraints-stage11.md).
- Catalogued account identity, password, phone, recovery, email codes, login throttling, rate limits, room settings, invites, capabilities, appearance/assets, documents, MLS payload and provider verification constraints.
- Confirmed GAP-028: create/rename room names are normalized to 1–64 chars with collapsed whitespace, while the room settings endpoint allows 1–100 chars and only trims. Requires owner/engineering resolution before UX/UI input limits are finalized.
- Current `sms.js` is an in-memory outbox stub; production SMS provider, delivery receipts and retry behavior remain unconfirmed.
- No application code or tests changed/executed.



## 19. Stage 12 — validation rule to test crosswalk (2026-12-12)

- Added [24-validation-test-crosswalk-stage12.md](../product-functionality/24-validation-test-crosswalk-stage12.md) with exact test names/line references across identity, phone, recovery, room, permissions, invites, appearance, MLS and files.
- Confirmed GAP-028 room-name validation discrepancy and recorded it as an owner/engineering decision, not silently normalized in the audit.
- Added GAP-029 for boundary assertions requiring proof/addition: password min, email max, accepted nickname boundaries, room-name limits, login throttle ceiling, invite maxima, per-kind asset limits and MLS application size.
- Phone tests explicitly assert SMS is unavailable while no production SMS provider is connected; current SMS implementation is an in-memory stub.
- No tests executed. Test-source evidence is not a passing test result.



## 20. Stage 13 — platform support/runtime matrix (2026-12-12)

- Added [25-platform-support-runtime-matrix-stage13.md](../product-functionality/25-platform-support-runtime-matrix-stage13.md).
- Confirmed Android and iOS projects are generated by CI bootstrap; Android workflow includes three-ABI APK verification and emulator Keystore/SQLCipher smoke; iOS workflow builds unsigned simulator and device apps.
- Physical iOS Keychain, signed distribution, APNs/FCM delivery and Android physical-device acceptance remain open.
- Web is not supported by current source evidence: generator only accepts Android/iOS, FRB generation uses `--no-web`, and no Web target/workflow/browser MLS bridge/service worker/browser storage design was found.
- Added GAP-030 requiring owner decision on Web architecture or scope.
- No platform build or device test executed by this audit.

