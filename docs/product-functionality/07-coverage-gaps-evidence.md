# InOne functionality coverage gaps and evidence ledger

**Status:** IN PROGRESS

## Confirmed first-pass gaps / reconciliation targets

| ID | Gap or question | Evidence | State |
|---|---|---|---|
| GAP-001 | Complete normalized API route count and method/path matrix | 3,738-line canonical `server.js`; route regex and method branches | IN PROGRESS |
| GAP-002 | Full store method to API/domain mapping | 190 unique `storage.*` references in `server.js` resolve in both `store.js` and `store-memory.js`; semantic store-to-route/table mapping remains incomplete | IN PROGRESS |
| GAP-003 | Every DB table/migration to feature mapping | `schema.sql`, migrations 0001–0039 | NOT STARTED |
| GAP-004 | Every Flutter screen/control to typed repository/API mapping | Stage 3 maps 21 active screen classes, 31 direct app-shell calls among 40 repository methods, and disabled callbacks; full per-control state/platform mapping remains | IN PROGRESS |
| GAP-005 | First-contact Accept/Block workflow missing from current source pass | Owner requires first message delivery without gating; recipient sees Accept/Block beside sender when not a contact. No contact/block endpoint or control found in canonical server/store or current messages/thread/app shell | MISSING API + UI |
| GAP-006 | Native MLS feature-flag documentation mismatch | Current app source and `api-contract.test.js` both assert default true; older API integration/continuity docs say default false | DOCS STALE / OWNER ROLLOUT RECONCILIATION |
| GAP-007 | Web platform capability and actual build path | Owner target includes Web; current Flutter source/platform configuration requires audit | NOT STARTED |
| GAP-008 | Calls API draft vs real implementation | Calls docs are drafts; current server route recheck required | NOT STARTED |
| GAP-009 | Calendar root UI vs Beta 2.0 WBS boundary | Root Flutter calendar files and WBS/plan | CONFLICT / RECONCILE |
| GAP-010 | HTML/UI archive vs production Flutter UI | root archive, mobile source, continuity | IN PROGRESS |
| GAP-011 | Full integration inventory and provider runtime proof | SMTP, FCM, SMS, Google/Apple, Propo, object store | IN PROGRESS |
| GAP-012 | Notification, attachment and organization purge completeness | 2026-12-11 lifecycle audit | PARTIAL; documented residuals remain |
| GAP-013 | Existing screen/API audit generator references removed paths and a limited route allowlist | `scripts/audit-screen-api-contracts.mjs` references legacy `mobile/assets` and `mobile/lib/claude_*` paths absent from current tree; corresponding artifacts are archived under `мусорный ящик/HTML-архив/` | STALE TOOLING / REPLACEMENT REQUIRED |
| GAP-014 | DirectConversation V2 has database model/guards but no confirmed service/API/UI path | Migration 0039 creates aggregate/member/backing tables plus three PostgreSQL guard triggers; one conditional PostgreSQL race test exists. No DirectConversation reference was found in canonical server/store/memory source; active chat still uses room/MLS flow | DB MODEL + GUARDS / SERVICE API + UI NOT WIRED |
| GAP-015 | Google/Apple provider login is blocked in the active app shell | Backend provider auth routes exist, but app shell displays an explicit blocked message because native provider verification is not connected | API_ONLY / UI BLOCKED |
| GAP-016 | People search API has no active Flutter screen mapping | `GET /users/search` exists; active Messages search opens public-room discovery, while `SR-01` exists only in the legacy HTML archive | API_ONLY / MISSING ACTIVE UI |
| GAP-017 | In-app notification center is not reachable from the active app shell | Notification screen file exists but app shell does not reference it; push registration and routing are separate | SCREEN FILE ONLY / NOT WIRED |
| GAP-018 | Unread-count UI is explicitly disabled in active Messages screen | App shell passes `unreadCountsAvailable: false` to `InOneMessagesScreen` | UI PARTIAL |
| GAP-019 | CRM screen files are not wired to active app navigation | Leads, Deals Board and Deal Detail classes are not referenced by active app shell; Beta 2.0 WBS places CRM outside Beta 1.0 | PLACEHOLDER / NOT WIRED |
| GAP-020 | Workspace notification/customize/add shortcuts are disabled | Active app shell passes null callbacks for notifications, customize, see-all and add | UI NOT WIRED |
| GAP-021 | Typed repository methods still require caller and UI disposition | 31 of 40 typed repository methods are referenced directly by the active app shell; 9 have no direct `_repositories.method()` call there and require lifecycle/alternate-caller or unused-method disposition | IN PROGRESS / CALLER TRACE |
| GAP-022 | Native bridge method-to-test and platform runtime mapping | All 40 Dart bridge methods have source-level adapter/Rust API targets; FRB codegen is workflow-generated and has a dedicated contract checker. Exact-SHA generated binding, Android/iOS runtime and method-to-test mapping remain | IN PROGRESS / RUNTIME PROOF REQUIRED |
| GAP-023 | Table-to-store/worker/API ownership map is not complete | 58 of 62 schema tables have SQL references in `store.js`; `email_deliveries` is worker-owned; `push_deliveries` is store + worker; three DirectConversation tables have no current service/store/memory reference | IN PROGRESS / STATIC SQL CANDIDATES |
| GAP-024 | Route-to-table transaction and test trace is incomplete | All 126 handler blocks now map to direct storage method names and source ranges; exact table/transaction semantics, indirect worker/helper calls, tests and UI remain | IN PROGRESS / ROUTE CROSSWALK |
| GAP-025 | Route-level authorization predicates and negative tests need full review | All 126 handler blocks have provisional local access-marker labels; exact predicate logic, global barriers, deployment ingress and per-route denial assertions remain open | IN PROGRESS / SECURITY REVIEW |
| GAP-026 | Full API request/response DTO and validation contract is not yet normalized | Candidate direct body/query fields, inline statuses and response keys extracted for all 126 handler blocks; destructuring, nested DTOs, validation constraints and helper errors remain | IN PROGRESS / API CONTRACT |
| GAP-027 | API error responses are not yet a complete localized machine-readable contract | 273 distinct literal error strings and 35 literal stable codes found across route blocks; message-only branches, helper errors, retryability and approved ru/en/hy copy remain | IN PROGRESS / ERROR CONTRACT |
| GAP-028 | Room-name length/normalization rules differ by endpoint | Create/rename uses `normalizeRoomName` (1–64 chars, collapses whitespace); room settings uses `validateRoomSettings` (1–100 chars, trims only) | CONFIRMED VALIDATION INCONSISTENCY / OWNER DECISION |
| GAP-029 | Several validation boundaries lack explicit tests in the inspected suite | Password min, email max, accepted nickname boundaries, room-name mismatch, login throttle ceiling, invite maxima, per-kind asset limits and MLS application max need explicit boundary assertions or repository-wide test proof | IN PROGRESS / TEST COVERAGE |
| GAP-030 | Web platform is not supported by current native bridge/generator evidence | Platform generator accepts only Android/iOS; FRB generation uses `--no-web`; no web target, browser bridge, web workflow, service worker or browser storage design found | NOT IMPLEMENTED / OWNER ARCHITECTURE DECISION |

## Evidence references

- Canonical backend handler: `inone-development-archive-0.6.0/engine/src/server.js`.
- Backend bootstrap and workers: `inone-development-archive-0.6.0/engine/src/main.js`.
- Persistence: `inone-development-archive-0.6.0/engine/src/store.js`, `store-memory.js`, `schema.sql`, `migrations/`.
- Native client: `inone-development-archive-0.6.0/engine/mobile-mls/`.
- Flutter/Rust bridge: `mobile/rust/`, `mobile/lib/core/mls/`.
- Active mobile host: `mobile/lib/app/inone_mobile_app.dart`.
- Screen API contract: `mobile/API-CONTRACTS-BETA-1.md`.
- API integration: `mobile/API-INTEGRATION.md`.
- Latest lifecycle audit: `development/reports/2026-12-11-revoked-device-cleanup-lifecycle-audit.md`.
- Prior Feed/Profile audit: `development/reports/2026-11-26-feed-profile-beta1-audit.md`.
- Calls architecture archive: `development/architecture/calls/README.md`.

## Stage 13 platform support/runtime matrix (2026-12-12)

- [25 — Platform support/runtime matrix](25-platform-support-runtime-matrix-stage13.md) confirms Android/iOS generated native build paths and identifies Web as unsupported by current generator/FRB architecture.
- Android has emulator Keystore/SQLCipher smoke path; iOS has unsigned simulator/device build path but physical Keychain/APNs acceptance remains open.
- GAP-030 requires an owner decision on browser MLS/key storage/background sync/push architecture or explicit scope change.

## Stage 12 validation-to-test crosswalk (2026-12-12)

- [24 — Validation-to-test crosswalk](24-validation-test-crosswalk-stage12.md) links validation rules to exact test file/name/line evidence.
- Identifies boundary assertions requiring proof or addition: password min, email max, accepted nickname boundaries, GAP-028 room-name mismatch, login throttle ceiling, invite maxima, per-kind asset limits and MLS application max.
- No tests executed; conditional PostgreSQL cases require exact CI verification.

## Stage 11 validation and form constraints (2026-12-12)

- [23 — Validation and form constraints](23-validation-and-form-constraints-stage11.md) maps account, phone, recovery, room, invite, appearance, file, MLS, provider and rate-limit rules.
- Confirmed discrepancy: create/rename room name limit is 64 characters and collapses whitespace; settings update allows 100 characters and only trims. GAP-028 requires owner/engineering decision before form constraints are finalized.
- Production SMS provider remains unconfirmed; current `sms.js` is an in-memory outbox stub.

## Stage 10 API error and UX-state inventory (2026-12-12)

- [22 — API error and UX-state inventory](22-api-error-ux-state-inventory-stage10.md) records 273 literal error strings and 35 stable literal codes across 126 handler blocks.
- Raw English strings are not approved UI copy. Stable code coverage, security-safe generic responses, retryability and Russian/English/Armenian localization remain open.

## Stage 9 API request/response field extraction (2026-12-12)

- [21 — API request/response field inventory](21-api-request-response-field-inventory-stage9.md) records candidate body/query fields, status codes and inline response keys for all 126 handler blocks.
- This is static extraction only; complete types, validation, nested DTOs, dynamic response shapes and localized error mapping remain open.

## Stage 8 API route authentication marker mapping (2026-12-12)

- [20 — API route authentication marker matrix](20-api-route-auth-marker-matrix-stage8.md) classifies all 126 handler blocks by local access markers: 103 authenticated, 19 public/proof/system, 1 signed/device-bound transfer, 2 operational and 1 test-only.
- Counts are provisional handler-block classes, not unique endpoint security certification. Global middleware/barriers and exact role/capability predicates require manual review.
- Route-level negative test mapping remains incomplete.

## Stage 7 API route-to-storage call mapping (2026-12-12)

- [19 — API route-to-storage call crosswalk](19-api-route-storage-call-crosswalk-stage7.md) records all 126 handler blocks and direct storage methods.
- 123 handler blocks contain direct `storage.*` calls; 3 have no direct store call (healthz, conditional test UI, recovery-link GET). Readiness uses storage ping.
- Indirect helpers, worker queues, exact table/transaction effects, tests and UI mapping remain open.

## Stage 6 table-to-store/worker SQL mapping (2026-12-12)

- [18 — Store/table SQL access map](18-store-table-access-map-stage6.md) records 58 tables with SQL references in `store.js`, email/push worker owners, and the three DirectConversation tables with no current service/store reference.
- Method-to-table association is static SQL reference extraction and requires manual review of each function body and transaction boundary.
- Candidate worker tests: email delivery DB tests and push delivery DB tests; no tests were executed.

## Stage 5 SQL schema/migration inventory (2026-12-12)

- [17 — SQL schema and migration-to-feature inventory](17-sql-schema-migration-feature-map-stage5.md) records 62 base schema table declarations and all 38 migrations (0002–0039).
- DirectConversation migration 0039 includes integrity guard triggers and a PostgreSQL race test, not merely inert table definitions. The test is conditional on `DATABASE_URL`; it was not executed. No server/store API path was found.
- Table-to-store, route, transaction, retention and test ownership mapping remains IN PROGRESS.

## Stage 4 Flutter/Rust bridge mapping (2026-12-12)

- [16 — Flutter/Rust MLS bridge crosswalk](16-flutter-rust-bridge-crosswalk-stage4.md) maps all 40 Dart bridge methods to Rust API targets, records 27 internal control-store functions, 64 inline Rust tests and the single Flutter MLS secure-store integration test.
- FRB output is generated in CI by design; the checked-in Rust generated module is a placeholder. The workflow and `frb_ci.mjs` verify generation/contract, but exact-SHA results must be checked before claiming acceptance.
- Android Keystore, iOS Keychain, Web parity and bridge method-to-test mapping remain open.

## Stage 3 active client/UI mapping (2026-12-12)

- [15 — Active client API/UI control crosswalk](15-active-client-api-ui-control-crosswalk-stage3.md) traces active screen constructors, callbacks and API/native operation families.
- Active app shell constructs 21 distinct screen classes; 31 of 40 typed repository methods are called directly by the app shell. Nine repository methods require an alternate caller/lifecycle or unused-method disposition.
- Provider login, notifications, workspace customization/add shortcuts, profile avatar edit and some organization actions are explicitly disabled by null/blocked callbacks.
- People search remains distinct from public-room search. Messages Search opens public-room discovery.

## Stage 2 source-level normalization (2026-12-12)

- [14 — API/storage reference crosswalk](14-api-storage-reference-crosswalk-stage2.md) records route and method counts, corrected storage-reference resolution, candidate test-family map and remaining route-level work.
- No store parity defect is confirmed by method-name resolution. The first declaration-only parser missed arrow-function properties; this was corrected before classifying the result.
- Route-by-route authentication and test evidence remain IN PROGRESS in documents 12 and 13.

## Verification status

- Full recursive Git tree fetched: 1,463 paths, GitHub reported `truncated=false`.
- Current canonical backend handler fetched and source-reviewed at 3,738 lines.
- Route manifest: 126 handler rows / 128 normalized method-path pairs; 1 test-only and 2 operational probe pairs separated.
- All 190 unique server storage references resolve by name in both PostgreSQL and Memory stores; semantic transaction/return-shape parity remains unverified.
- Backend test inventory: 100 `*.test.js` files plus 2 helper JS files; Flutter: 24 test files plus 1 integration test. Test execution NOT RUN.
- Canonical engine tree counts: 36 backend JavaScript modules, 100 backend test files, 38 migrations numbered 0002–0039.
- Current Flutter UI source directory: 45 Dart files, including 34 screen files; legacy HTML approval manifest: 24 screens.
- Current SQL schema fetched; table families inventoried at first pass.
- Mobile API contract and current UI shell source inspected.
- No local clone/Codespace was created in this session; full repository execution, local grep, build/test execution and Git-history verification are NOT RUN.
- No runtime endpoint was called. No server or deployment was started.
- No application code, migrations, configuration or release gates were changed.

## GAP-031 — exact route-to-test assertion closure

- **Evidence:** stage 14 matrix `26-api-exact-route-test-assertion-matrix-stage14.md`; canonical route/handler source index 11; handler-to-storage line ranges 19; test-source bodies for identity, step-up, file transfer, room joins, organization management/links and CI workflow `validate-published-p0.yml`.
- **Confirmed:** current route inventory remains 126 handler blocks / 128 method-path pairs. Several route families have concrete HTTP assertions; many route pairs remain only partially mapped or unmapped. No reproducible VERIFIED/PARTIAL/UNMAPPED total is published until every normalized operation has its own stable row.
- **CI:** exact current audit SHA `05c3687dfade0075f560df6a2cff4046f0e8ce2f` has successful P0 validation run 48918651313 and exact-SHA gate 48918651321. Node job runs `npm test`; PostgreSQL 16 job sets `DATABASE_URL` and runs `npm run test:db`. Retained TAP artifacts exist, but their archive contents and exact pass/fail/skip totals were not readable in this pass.
- **Conditional tests:** `org-access-joins.test.js` F-02 PostgreSQL and `org-links.test.js` F-04/F-05/F-03/F-02 PostgreSQL cases are skipped in the Node job without `DATABASE_URL` and eligible in the DB job. The DB workflow invocation is confirmed; individual TAP outcomes still require artifact-log extraction.
- **Next action:** normalize all 128 operations and inspect the retained backend/PostgreSQL TAP logs before publishing status counts. No production defect is inferred solely from missing test mapping.

### GAP-031 execution evidence refinement

Decoded job logs for run `48918651313` (exact SHA `05c3687dfade0075f560df6a2cff4046f0e8ce2f`) establish:

- Backend Node: 489 tests, 477 passed, 0 failed, 12 skipped, 0 cancelled.
- PostgreSQL integration: 243 tests, 243 passed, 0 failed, 0 skipped, 0 cancelled.
- The five identified PostgreSQL conditional cases in `org-access-joins.test.js` and `org-links.test.js` each show `# SKIP` in Node suite and `ok` in PostgreSQL suite.

Aggregate: 732 test executions reported by the two separate suites, 720 passes, 0 failures, 12 skips. This is not a unique-test count because suites can overlap; do not use it as a coverage denominator.

## GAP-032 — Contact Card production adapter and route coverage gaps

- **Source:** current main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`; `engine/src/contact-card/http-api.js`, `runtime.js`, `server.js`; `engine/test/contact-card-http-api.test.js`.
- **Confirmed conflict:** `PUT /contacts/:subjectType/:subjectId` adapter test injects a mock `addToContacts` and asserts 200, while production runtime `addToContacts` always throws 503 `CONTACTS_UNAVAILABLE`. The test does not prove a production contact write.
- **Confirmed unavailable path:** `GET /contact-cards/subjects/:subjectType/:subjectId` has no HTTP adapter test; production `buildSubjectCard` returns `null` for non-self subjects, so other-user/organization lookups fail closed with 404.
- **Coverage gaps:** no direct HTTP tests for user method PUT/DELETE, organization method PUT/DELETE, or successful organization-settings GET. The 18 tests in `contact-card-http-api.test.js` cover selected adapter behavior using mocks.
- **Status:** CONFLICT for contacts PUT; UNMAPPED for non-self subject GET and four method mutations; PARTIAL for the remaining Contact Card method/path operations. Product decision needed: intentionally defer these capabilities or complete them before Beta 1.0.

## GAP-033 — Contact Card CI execution not proven on current main

- Dedicated workflow `.github/workflows/contact-card-auth-validation.yml` runs `node --test test/contact-card-*.test.js`, migration-integrity and migration tests under PostgreSQL 16, but `npm test` and `npm run test:db` do not include the Contact Card test files.
- Workflow push trigger is limited to `integration/contact-card-main-first-2026-12-10`; pull_request trigger is path-filtered to Contact Card/server/schema/test files.
- No workflow run/check-run evidence was returned for current main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`, selective-port commit `771fb41eab7cad125efda0a764f37d3d35739ecb`, or PR #237 head `426b419ed8ab54c11d511869c8944f63ffc3c26a`. PR #268's docs-only changes do not trigger that path-filtered workflow.
- **Status:** NOT_EXECUTED / NOT_PROVEN from available exact-SHA evidence. Do not infer execution from test files or workflow existence.

## GAP-034 — Contact Card storage and end-to-end execution evidence

- **Evidence:** stage 16 `29-contact-card-runtime-storage-ci-evidence-stage16.md`; current-main `engine/src/contact-card/runtime.js`, `profile-store.js`, `share-store.js`; test files `contact-card-profile-store.test.js`, `contact-card-share-store.test.js`, `contact-card-server-integration.test.js`; migration test `test/migrate.test.js`; dedicated workflow `.github/workflows/contact-card-auth-validation.yml`.
- **Confirmed:** the 73 tests in ten `contact-card-*.test.js` files are source-level test inventory only. Profile/share store tests use mocked `pool.query`; canonical server integration uses a fake pool and deliberately avoids PostgreSQL for invalid-token requests. The dedicated workflow additionally runs migration-integrity and migration tests with PostgreSQL 16; migration assertions verify Contact Card tables, defaults, indexes, opaque subject refs, and selected constraints.
- **CI gap:** neither standard `npm test` nor `npm run test:db` includes Contact Card test files. No completed dedicated workflow run/check was found for current main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`, selective port commit `771fb41eab7cad125efda0a764f37d3d35739ecb`, PR #237 head `426b419ed8ab54c11d511869c8944f63ffc3c26a`, or audit head reviewed in stage 16.
- **Status:** NOT_EXECUTED / NOT_PROVEN for exact-SHA Contact Card CI; PARTIAL for actual DB integration of store/service lifecycle.
- **Next action:** add real PostgreSQL store and server-composition lifecycle tests, then obtain exact-SHA dedicated workflow evidence. Do not infer execution from declared tests or migration workflow presence.

## GAP-035 — Feed Beta 1.0 foundation is not wired into a product lifecycle

- **Scope authority:** owner-approved SCOPE-001 in `development/decisions/FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md`; Feed is in Beta 1.0 scope.
- **Evidence:** stage 17 `30-feed-beta1-runtime-integration-and-ci-evidence-stage17.md`; canonical `engine/src/main.js` and `server.js`; Feed modules `feed-runtime.js`, `feed-postgres-lease-store.js`, `feed-worker-supervisor.js`, `feed-media-processor-adapter.js`; migration 0040; current repository tree.
- **Confirmed:** encrypted storage, media policy, quarantine, processor, Docker supervisor and PostgreSQL lease primitives exist, but canonical startup imports none of the Feed runtime/worker/lease modules; server has no Feed HTTP routes; no post/post-media persistence or enqueue/dispatch API path is present; no native Flutter Feed UI/repository/package path exists.
- **Test inventory:** 81 declared tests in 12 files. `npm test` includes only four Feed worker-supervisor tests; `npm run test:db` includes only six Feed PostgreSQL lease tests. The other 71 tests are absent from both standard scripts.
- **Execution evidence:** exact main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`, Actions run `49006145482`: Node job `150734089733` had 493 tests / 481 pass / 0 fail / 12 skipped, with Feed supervisor tests 111–114 passing. PostgreSQL job `150734089674` had 249 / 249 pass / 0 fail / 0 skipped, with Feed lease tests 35–40 passing against PostgreSQL 16.
- **Limits:** worker-supervisor tests use fake `spawn` and synthetic cgroup files, not a real Docker/cgroup host. PostgreSQL lease tests are genuine DB concurrency tests, but do not demonstrate a production worker or post lifecycle.
- **Status:** P1 functional integration gap / NOT COMPLETE / NOT ACCEPTED. No production defect in the tested lease adapter is inferred.
- **Next action:** implement and test the Feed orchestration, post/API/media lifecycle, job dispatch and native UI in scoped PRs; add all Feed tests to dedicated CI; complete real-host worker acceptance before activation.
