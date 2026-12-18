# Mobile interaction coverage system — staged implementation

**Date:** 2026-12-13\
**Status:** IN PROGRESS / NOT ACCEPTED\
**Repository:** `vahe210991-cloud/InOne-chat`\
**WBS:** Beta 1.0 — QA, CI and E2E (10% weight); no WBS percentage or weight changed\
**Screen/API mapping:** current screen groups in `docs/product-functionality/04-ui-screen-inventory.md`; API contracts in `mobile/API-CONTRACTS-BETA-1.md`\
**Base:** `main` / `8be933b0a364a97f5a56df1040187a97fd1b4c42`\
**Task branch:** `qa/mobile-interaction-coverage-2026-12-13`

## 1. Actual result

Implemented the first slice of a machine-readable interaction-coverage system:

- Added `mobile/interaction_coverage/screen-registry.json`, listing all 39 registered release screen/contract entries, including 34 Flutter source files, shared UI state screens, CRM screens and API-only contract entries.
- Added `mobile/tool/audit_interaction_coverage.mjs`. It discovers callback-bearing source lines, checks explicit action contracts, expected behavior, test-file existence and named behavior-test presence, then generates JSON and Markdown reports.
- Added 74 Flutter widget behavior tests across five interaction test files, covering auth, chat/thread, organization, profile/workspace/settings, request documents and platform-admin decisions.
- Added a mandatory audit step to `.github/workflows/flutter-mobile.yml` with `--enforce`; the coverage report is uploaded even if the gate fails.
- Added canonical Engine B `npm test` to the same Flutter validation workflow, alongside its existing `flutter analyze` and `flutter test` steps.
- Linked the registry and gate from the current UI inventory.

Current inventory: 39 registry entries, including 34 Flutter source files and five API-only contract entries. Per owner clarification, ALL 39 entries are release-required, including shared UI states and CRM screens. No screen or contract entry is excluded from the release gate. The currently mapped 119 callback occurrences retain their tested/not-wired/blocked dispositions; 74 Flutter widget tests are source artifacts, not executed results. Screens with missing source, API contracts or host wiring remain BLOCKED. The task is NOT ACCEPTED.

## 2. Related PR and supersession review

Reviewed live open PRs and complete changed-path inventories:

- [PR #80](https://github.com/vahe210991-cloud/InOne-chat/pull/80): readiness checklist and continuity/report files only. No changed path overlaps this implementation.
- [PR #177](https://github.com/vahe210991-cloud/InOne-chat/pull/177): agent operating/test policy and documentation only. No changed path overlaps this implementation.
- [PR #176](https://github.com/vahe210991-cloud/InOne-chat/pull/176): chat/group implementation, including app shell, Messages screen and its dedicated widget tests. Those paths were not modified in this task. Its implementation remains separate and open.
- All three PRs remain open in their existing states. No PR was closed, merged, rebased, or otherwise modified. No predecessor is claimed as superseded.

## 3. Acceptance criteria

| Criterion | Status | Evidence / limitation |
|---|---|---|
| Register all agreed screens and API-only requirements | PASS (inventory) / BLOCKED (implementation) | 39 entries: 34 source files plus five API-only groups; all 39 required for release. |
| Reconcile every screen to a stable screen ID and API contract | BLOCKED | Nine required screens are explicitly blocked: SCREEN-195, D06, ST-01, ST-03, SC-05, SR-01, GR-01, GR-02 and GR-04. No route is inferred. |
| Register every button, switch, link and interactive element | PARTIAL / BLOCKED | 119 callback occurrences have explicit dispositions: 94 tested, 13 not wired, 12 blocked. Static preflight is not runtime acceptance. |
| Define expected behavior for every action | PARTIAL / BLOCKED | Each of 119 callback occurrences has an expected behavior and a tested/not-wired/blocked disposition. Not-wired and blocked actions prevent readiness. |
| Add real interaction behavior tests | IN PROGRESS / NOT RUN | 74 widget tests invoke and assert interaction outcomes. Flutter execution is pending. |
| Integrate into GitHub Actions | IMPLEMENTED / QUEUED | Flutter workflow runs audit, analyze, widget tests and Engine B npm test. Latest exact-head runs are queued; no green result yet. |
| Produce uncovered/non-working action report | IMPLEMENTED / NOT RUN | JSON/Markdown report generation and artifact upload are configured; no generated artifact is claimed until the workflow executes. |
| Block full screen readiness without required action coverage | IMPLEMENTED / NOT RUN | `--enforce` fails for missing source, API-only blockers, blocked routes, not-wired actions, uncovered callbacks, missing tests and duplicate IDs. Workflow execution pending. |

## 4. Verification

| Check | Status |
|---|---|
| `flutter analyze lib test integration_test` (mobile) | NOT RUN locally; exact-head GitHub Actions queued |
| `flutter test` (mobile) | NOT RUN locally; exact-head GitHub Actions queued |
| `npm test` (`inone-development-archive-0.6.0/engine`) | NOT RUN locally; exact-head Flutter workflow queued |
| Interaction coverage audit | NOT RUN; scheduled in queued Flutter workflow |
| Exact-SHA GitHub Actions | NOT PASS; latest Flutter/iOS/FRB/P0 queued; exact gate pending |
| Android/iOS physical-device interaction checks | NOT RUN |
| `git diff --check` / full local diff review | BLOCKED — repository-native GitHub editing only; no complete local working copy |

The current connector session can read and write GitHub repository files but does not provide a complete local Git checkout or an interactive Flutter test runner. Test source files and workflow configuration are not test results. Task acceptance remains **NOT ACCEPTED** until all required exact-SHA checks complete successfully and the uncovered-action count reaches zero.

## 5. Exact changes and GitHub evidence

- Base SHA: `8be933b0a364a97f5a56df1040187a97fd1b4c42`
- Branch: `qa/mobile-interaction-coverage-2026-12-13`
- Registry commit: `f5e7694dda9daf91fa4c7a362b142e5d1d9b6e85`
- SC-01 behavior tests commits: `b12cc4810da8611e8db614ba766d2dfe621961d8`, `84938e1a9cdcc1caebd1fb9697c81570c2e6f5b6`
- SC-01 keyboard-submit contract commit: `15054e5aaa718495a8598327ca31fc4bad02844c`
- SC-01 keyboard test API correction commit: `72b578a527b2844904ffd80b7b8b522162c2a858`
- CH-01 widget tests commit: `015d510557ca48b0908f50597bfffab4d2e27557`
- CH-01 action registry commits: `13609d9da03bea0350edb7579d0d27f0d5a32606`, `ae85bb9ac9d5b348a331b9b612bf6f9b6b3ea941`, `8fdc3ef2b3e15158f6bbbe242d33851d5a3814a1`
- SC-02–SC-12 auth behavior test commit: `b46ad6747805e95f1150f271efd957371f17a317`
- SC-02–SC-12 keyboard behavior test commit: `ed84acbb5bb5941448b644a12d6e78fc08203a12`
- SC-02–SC-12 action registry commit: `7e09a430e2f69bdd3a72499606d17a28a88f0f64`
- CH-01 header filter behavior test commit: `94ae1a1a4b8234a9fb1c0d32e6486e8e0e94fd6a`
- Audit script initial commit: `f35180adfd34615f328dcdfd833bd9f90b389299`
- Audit callback matcher reset correction: `a822ec2893dcf9efc746bad927d446af55dc8e31`
- Flutter coverage gate commit: `2bed1ebb7c9e80db7e470c65389d1311b56987fd`
- Engine npm test CI commit: `11805bcb635169cd99a585d8597216d0398818c3`
- Screen inventory documentation commit: `ec6046a46c90b5b801d33282309309458bfc248e`

Paths added:
- `mobile/interaction_coverage/screen-registry.json`
- `mobile/tool/audit_interaction_coverage.mjs`
- five interaction test files under `mobile/test/interaction/`

Paths updated:
- `.github/workflows/flutter-mobile.yml`
- `docs/product-functionality/04-ui-screen-inventory.md`

## 6. Five previous tasks / inputs

1. Reuse the source-backed screen inventory from the 2026-12-11 functionality catalog audit.
2. Reconcile the current Flutter UI source and stable screen groups against `mobile/API-CONTRACTS-BETA-1.md`.
3. Preserve the acceptance criteria and test evidence discipline from Draft PR #80.
4. Preserve the operating/test execution policy documented by Draft PR #177.
5. Avoid duplicating chat/group UI behavior tests and source work in Draft PR #176.

## 7. Five next tasks

1. Obtain a successful exact-head Flutter mobile workflow run, including Node audit, `flutter analyze`, `flutter test` and Engine B `npm test`.
2. Resolve D06 scope and its approved screen/API contract with the owner; do not invent a route.
3. Inspect iOS and FRB workflows plus the exact-SHA acceptance gate; rerun cancelled jobs when GitHub permits.
4. Add targeted negative/loading/retry/duplicate-submit cases where current tests cover only primary success/cancel outcomes.
5. Reconcile any remaining screen-ID/API ambiguities, then retain Draft until every required check is green and no required screen is BLOCKED.

## 8. WBS and release decision

WBS v1.1 remains unchanged. No implementation or verification percentage is raised. CRM screens and shared UI states are included in release scope and remain mandatory for interaction acceptance. The task is **IN PROGRESS / NOT ACCEPTED**. Do not mark any screen fully ready while a required action is uncovered or lacks an executed behavior test.


## 9. Continued work — authentication, applicant requests and platform-admin interactions

**Checkpoint:** 2026-12-13\
**Scope expanded:** SC-01–SC-04, SC-06–SC-12; RQ-01–RQ-04; PS-01–PS-03; CH-01 existing mapped slice.

### Added behavior-test coverage

- SC-01–SC-12 authentication screens present in the registry (SC-05 intentionally absent because the API contract says native provider nonce/verify integration is pending and there is no separate approved SC-05 screen): 11 screens, 34 mapped callback sites, 32 widget tests across SC-01 and SC-02–SC-12.
- RQ-01–RQ-04 and PS-01–PS-03: 7 screens, 27 mapped callback sites, 17 widget tests.
- CH-01 Messages: 1 screen, 8 mapped callback sites, 7 widget tests (existing branch slice, retained and preflight-checked).
- Combined current inventory: 34 screen-source files; 29 marked mandatory; 19 currently have action mappings; 69 action contracts; 56 widget tests across the four interaction test files.

### Real behavior assertions added

- Registration: required-field rejection, normalized email/nickname/phone, unchanged password, keyboard submission, callback arguments and success transition.
- Email verification: trimmed code, confirm and resend operations, keyboard submission and back navigation.
- Account creation and provider nickname: required-field rejection, normalized nickname/phone, preserved password, keyboard submission and success transition.
- Recovery: privacy-preserving success state, continuation navigation, recovery confirmation, reset code/password/PIN payload, cancellation-by-code payload and back navigation.
- Login waiting and logout: recheck dispatch, not-me navigation, logout operation, success transition, and cancel without logout.
- Applicant requests: minimum name validation, normalized request submission, document picker selection/cancel-safe state, document type selection, upload callback dispatch, download callback with the selected document, list/detail navigation.
- Platform administration: status filter changes the visible request set, request opening, owner-only decision navigation, document opening, approval/rejection confirmation dialogs, rejection cancellation without dispatch, and confirmed decision enum.
- These tests invoke the actual widget interactions and assert callbacks/payload/state. They are not finder-only button-presence checks.

### Static source-to-contract preflight (not test execution)

For the 19 mapped screens, callback-source preflight confirmed:
- SC-01–SC-04, SC-06–SC-12: every discovered callback line in each screen has a unique source-pattern mapping and an existing named behavior test.
- RQ-01–RQ-04 and PS-01–PS-03: same result, including document callbacks, chip state changes, picker/upload flow, owner gating and decision confirmation.
- CH-01: all 8 currently discovered callback lines map to named behavior tests.
- This is a source/test-name consistency preflight only. It is not a run of the Node audit, Flutter tests, or GitHub Actions.

### Current acceptance and remaining work

The remaining 10 mandatory screens have not yet been mapped to action contracts. The strict audit and exact-SHA CI must execute after the latest commits. The overall task remains **IN PROGRESS / NOT ACCEPTED**; no WBS progress percentage is raised.

### Five previous slices/inputs
1. Initial 34-file screen registry and fail-closed audit.
2. SC-01 login/provider/navigation behavior tests.
3. SC-02–SC-12 registration, email confirmation, account creation, recovery, waiting-login and logout behavior tests.
4. CH-01 message-list interaction coverage, preserved without taking over PR #176's distinct chat-thread/group changes.
5. API-contract checks for RQ/PS routes and authorization; no route was added or inferred.

### Five next slices
1. Cover CH-02 chat thread interactions, carefully reconciling PR #176 and its ownership of thread/group work.
2. Cover OR-01 organization lifecycle, member actions, owner/admin capability restrictions and confirmation behavior.
3. Cover PR-01 profile/device actions and ST-01–ST-03 settings/status interactions.
4. Cover remaining required shared/workspace screens, then reconcile any screen with no callback via explicit owner-approved waiver rather than silently passing.
5. Execute the Node audit, `flutter analyze`, `flutter test`, and Engine B `npm test` on the final exact SHA; inspect artifacts and fix all failures. Keep Draft until exact-SHA CI is green and mandatory uncovered actions equal zero.


## 10. Continued work — full mandatory-screen action inventory (2026-12-13)

### Current inventory and mapped behavior

- All 34 current Flutter screen-source files remain in the registry.
- 29 source files are marked mandatory Beta 1.0 candidates; 5 are shared/Beta 2.0 entries.
- 119 discovered callback occurrences across all 34 release-required source files now have explicit action contracts. Source-to-contract preflight used exact callback occurrence offsets, so multiple callbacks on one source line are counted independently.
- 74 Flutter widget tests exist across five interaction test files. Every one of the 119 registry action contracts points to an existing named test. Preflight found no missing named tests.
- Mapped groups: SC-00; SC-01–SC-04 and SC-06–SC-12; CH-01/CH-02; RQ-01–RQ-04; PS-01–PS-03; OR-01 (three Flutter files); PR-01; ST-01–ST-03.
- Behavior coverage includes real callback payloads, keyboard submission, accepted/rejected send semantics, document picker/type/upload/download, request filtering, owner-only navigation, approval/rejection confirmations, organization purge gating and confirmation, member-role/removal actions, profile/navigation, notification filters/push toggles, and workspace actions.

### D06 contract blocker

The main notification-feed widget identifies itself in source as Screen 06 / D06. It is distinct from ST-01, which is the device push-settings screen. The approved API contract does not define a notification-feed screen or its route/data contract. The registry therefore uses the source-backed ID `D06`, records all six feed callbacks and tests, but sets `contractStatus: BLOCKED` and keeps the screen required. The audit reports the screen BLOCKED even with complete callback coverage. Owner must confirm whether D06 is in Beta 1.0 and supply its approved screen/API contract, or explicitly exclude it. No route was invented.

### Audit correctness improvement

The audit now counts each callback occurrence separately, including multiple distinct callback properties on the same source line (for example bottom navigation `onSelected` and `onAdd`). Each action mapping must identify exactly one callback property and one unique source substring. It also treats an explicit contract blocker as BLOCKED. This avoids silently treating one mapped callback as coverage for every callback on the same line.

### Verification checkpoint

- Exact source callback-to-registry preflight across all 29 mandatory files: PASS, 119 discovered / 119 mapped, zero unmapped callback occurrences.
- Registry action-to-test-name preflight: PASS, 119/119 named tests found in their referenced test files.
- Widget test sources present: 74 tests.
- Node audit script execution: NOT RUN locally.
- Flutter analyze/test execution: NOT RUN locally.
- Engine B `npm test`: NOT RUN locally.
- GitHub Actions for current head at checkpoint: queued; no green conclusion available.
- Therefore overall task remains **IN PROGRESS / NOT ACCEPTED**. Test source and static preflight are not executed-test evidence.

### Five next tasks
1. Inspect exact-head Actions and generated report; fix any compilation, analyzer, widget-test, audit or Engine npm failures and rerun on the final SHA.
2. Resolve the D06 screen/API scope with the owner. Until then, retain BLOCKED status.
3. Add failure/loading/duplicate-submit/retry assertions where the current widget tests only cover the principal success/cancel paths.
4. Review the callback-discovery pattern against all widget source files and add explicit source-backed waivers for non-user-action callback plumbing only with owner approval.
5. Keep PR #293 Draft until exact-SHA CI is green, every required contract is resolved, and the audit reports zero mandatory uncovered actions and zero blocked screens.


## 11. Continued work — audit integrity and exact-head CI checkpoint (2026-12-13)

- Removed the newly introduced `remaining_beta1_screens_interactions_test.dart` after confirming it duplicated scenarios already covered by `remaining_screens_interactions_test.dart`. No unique scenario was retained only in the deleted file; the canonical interaction suite remains 74 tests across five files.
- Corrected duplicate organization screen identifiers. The owner-supplied source labels “Screen 190” and “Screen 195” are now represented as `SCREEN-190` and `SCREEN-195`; OR-01 remains reserved for the organization profile screen group. Workspace remains SC-00, matching the approved screen-group inventory.
- Strengthened `audit_interaction_coverage.mjs` to flag duplicate screen IDs and to report each callback's covered status using its exact source occurrence offset.
- Registry: 34 screen-source entries, 29 required Beta 1.0 candidates, 119 action contracts, 74 widget tests; D06 is the only explicit contract blocker. No Beta 2.0 scope or WBS percentage changed.
- Exact current head: `124fe344e3c7bb4546247147f59ac5819fbee97b`; base remains `8be933b0a364a97f5a56df1040187a97fd1b4c42`; PR #293 remains Draft.
- Exact-head Actions: Flutter mobile run [#49139611364](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49139611364), iOS run [#49139611334](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49139611334), and FRB run [#49139611462](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49139611462) were QUEUED at checkpoint. Exact-SHA gate [#49139611386](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49139611386) and P0 validation [#49139611275](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49139611275) were CANCELLED before any job steps. No tests are reported as passed.
- Local Flutter analyze/test, Node audit and Engine B npm test remain NOT RUN because no complete local checkout/runner is available through this session. Task remains NOT ACCEPTED.

### Five previous tasks
1. Establish the 34-file mobile screen registry and fail-closed coverage audit.
2. Map and test authentication, applicant-request and platform-admin actions.
3. Map and test chat-thread, organization, profile, workspace and settings callbacks.
4. Resolve D06 as an explicit contract blocker rather than assigning it to ST-01.
5. Preflight 119 source callback occurrences against 119 named action contracts and 74 widget tests.

### Five next tasks
1. Get exact-head Flutter mobile CI to execute; inspect the generated JSON/Markdown coverage artifact and fix all real failures.
2. Resolve D06 inclusion/API contract with the owner.
3. Inspect iOS and FRB jobs and exact-SHA acceptance; rerun cancelled jobs once GitHub permits.
4. Add missing negative, loading, retry and duplicate-submit behavior assertions without changing approved screens.
5. Re-run all applicable checks on one final exact SHA; keep PR #293 Draft and NOT ACCEPTED until green.


## 12. Continued work — full screen/API dispositions and readiness blockers (2026-12-13)

- Registry expanded from the 34 current Flutter source files to 39 entries by adding five API-only requirements from the approved screen inventory: SC-05, SR-01, GR-01, GR-02 and GR-04. These entries are required and explicitly BLOCKED because the native provider integration or Flutter screen source is absent. No routes or placeholder screens were invented.
- Current registry totals: 39 entries; 34 required entries; 34 source files; five API-only entries; five non-required shared/Beta 2.0 entries. The 119 callback occurrences across 34 source files have 94 `tested`, 13 `not_wired`, three `blocked` and nine `blocked_route` dispositions. Not-wired/blocked dispositions do not count as fully covered.
- Nine required screen integrations are BLOCKED: SCREEN-195 (multi-device purge gate), D06 (no approved feed API contract), ST-01 and ST-03 (not routed in active host), SC-05 (native provider verification), SR-01 (people-search UI absent), GR-01/GR-02/GR-04 (Flutter screen sources absent).
- D06 remains required and BLOCKED; the prior inactive/excluded disposition was superseded. The owner must confirm the screen scope and approved API contract or explicitly exclude it.
- Latest code head at this checkpoint: `a9347602aa8dc2c6a012364b18f411f3e4343ad0`; base `8be933b0a364a97f5a56df1040187a97fd1b4c42`; PR #293 remains Draft.
- Exact-head Actions: Flutter mobile #49140030232, iOS #49140030126, exact-SHA gate #49140030100, FRB #49140030099 and P0 validation #49140030087 are QUEUED. No tests have passed or completed at this checkpoint.
- The interaction test source inventory remains 74 widget tests across five files. Flutter analyze/test, Node audit and Engine B npm test remain NOT RUN until the queued workflow starts and completes. Task remains NOT ACCEPTED.

### Five previous tasks
1. Build the 34-source-file interaction registry and callback audit.
2. Add auth, request/document and platform-admin behavior tests.
3. Add chat, organization, profile, workspace and settings behavior tests.
4. Correct duplicate IDs and prevent false coverage rows for callback occurrences.
5. Add explicit source-backed dispositions for inactive, not-wired and blocked actions.

### Five next tasks
1. Inspect the latest exact-head Actions runs and the generated JSON/Markdown coverage artifact.
2. Fix only actual analyzer, widget-test, audit or Engine npm failures and rerun on a new exact SHA.
3. Resolve D06 scope/API, SCREEN-195 purge readiness, ST-01/ST-03 host routing, SC-05, SR-01 and GR-01/02/04 with approved contracts/implementation decisions.
4. Add/retain negative, loading, retry and duplicate-submit tests for the actions that are actually wired.
5. Keep PR #293 Draft and NOT ACCEPTED until every required screen has tested actions, no blockers/unwired actions remain, and all required exact-SHA CI is green.


## 12. Continued work — host reachability and API-only screen reconciliation (2026-12-13)

This section supersedes the earlier provisional counts in sections 9–11.

### Registry reconciliation

- Registry now contains **39 entries**: 34 existing Flutter screen-source files plus 5 required API-only screen groups without an active Flutter source.
- **34 entries are required Beta 1.0**: 29 source-backed screens and 5 API-only contract groups. The remaining 5 source files are shared/Beta 2.0 or reference scope.
- Source-backed organization IDs are distinct: `SCREEN-190` (organization picker), `SCREEN-195` (leave organization), and `OR-01` (organization profile). No duplicate screen IDs are intended.
- Required API-only entries: SC-05 (native provider verification), SR-01 (people search), GR-01 (group search/join), GR-02 (group create/manage), GR-04 (group permissions). Each is explicitly BLOCKED with a source-backed reason; no route or screen is fabricated.
- D06 is required but BLOCKED_NO_API_CONTRACT: source identifies Screen 06 / D06; the Beta 1.0 API contract does not define its notification-feed route/data contract.
- ST-01 and ST-03 are BLOCKED_NOT_ROUTED. SCREEN-195 is BLOCKED_PURGE_GATE because the active host keeps `_organizationPurgeReady = false`. These are active-host integration blockers, not missing widget tests.

### Action disposition reconciliation

- 119 discovered callback occurrences have 119 registry action contracts; static source mapping reports zero unmapped callback occurrences.
- 94 actions have `tested` disposition and named behavior tests.
- 13 actions are explicitly `not_wired` because the active host passes null or does not provide the callback.
- 3 actions are `blocked` by the organization purge gate.
- 9 actions are `blocked_route` by missing host routes or API contract.
- All action references with a test file/name resolve to an existing named test. Five canonical interaction test files contain 74 widget tests.
- A not-wired, blocked, blocked-route or API-only item cannot count as a fully covered screen. The audit now distinguishes behavior-tested, blocked, excluded/not-wired and unmapped actions; it handles null source paths without crashing and rejects duplicate screen IDs/action mappings.

### Verification and exact-head CI

- Static source-to-registry preflight: 119/119 callback occurrences mapped, zero unmapped.
- Registry-to-test-name preflight: all referenced named tests found; 74 widget test sources present.
- Node audit execution, `flutter analyze`, `flutter test`, and Engine B `npm test`: NOT RUN locally.
- Exact code head at this checkpoint: `a9347602aa8dc2c6a012364b18f411f3e4343ad0`; base SHA remains `8be933b0a364a97f5a56df1040187a97fd1b4c42`.
- Exact-head Actions: Flutter mobile #49140030232, iOS #49140030126 and OpenMLS FRB #49140030099 were QUEUED; exact-SHA gate #49140030100 and P0 validation #49140030087 were CANCELLED before any job steps. No green CI result is claimed.
- Overall task remains **IN PROGRESS / NOT ACCEPTED**. WBS weights and progress percentages remain unchanged.

### Five previous tasks
1. Build the 34-source-file Flutter registry and strict callback audit.
2. Add real authentication behavior tests for SC-01–SC-04 and SC-06–SC-12.
3. Add applicant request and platform-admin behavior tests for RQ-01–RQ-04 and PS-01–PS-03.
4. Add chat, organization, profile, workspace and settings component tests, then reconcile source IDs and remove duplicate test suite.
5. Reconcile active-host wiring: mark unwired callbacks, purge-gated leave actions, blocked routes and API-only screen groups explicitly instead of counting them as tested.

### Five next tasks
1. Obtain executed exact-head Flutter mobile/iOS/FRB and exact-SHA acceptance results; inspect the generated JSON/Markdown artifact and fix all evidenced failures.
2. Resolve D06 scope/API contract with the owner; do not infer a route.
3. Wire or formally exclude the 13 `not_wired` callbacks, with owner approval and actual host-level tests.
4. Complete SC-05, SR-01, GR-01, GR-02 and GR-04 implementation/contracts, or obtain explicit owner-approved scope exclusions.
5. Integrate the multi-device purge gate and route ST-01/ST-03 where required; keep PR Draft until all required screens are fully covered and exact-SHA CI is green.


## 13. Continued work — final audit script correction and latest CI queue (2026-12-13)

- Corrected the Node audit callback matcher to use the intended JavaScript regular-expression word/whitespace tokens and ensured strict enforcement respects API-only, host-integration and action dispositions. The gate now fails unless the generated report status is exactly PASS.
- Registry/action contracts did not change between code checkpoints `a9347602aa8dc2c6a012364b18f411f3e4343ad0` and `feb22411874b24d0a59cfada553a816f51f76eea`: 119 action contracts remain identical. The earlier static preflight therefore remains applicable to these unchanged contracts: 119/119 source patterns matched exactly one line; 106/106 tested/blocked action mappings resolve to named tests; 13 not-wired actions intentionally have no behavior test.
- Inventory remains 39 entries / 34 required / 5 non-required; 34 source files plus five API-only entries. Action dispositions: 94 tested, 13 not wired, 3 blocked, 9 blocked-route. Nine required integrations remain BLOCKED.
- Latest code checkpoint SHA: `feb22411874b24d0a59cfada553a816f51f76eea`; base SHA unchanged. PR #293 remains Draft.
- Exact-head Actions: Flutter mobile #49140390672, iOS #49140390649, FRB #49140390698 and P0 validation #49140390664 were QUEUED; exact-SHA gate #49140390696 was CANCELLED before job steps. No actual test result is PASS. The current report/session documentation update will create a new PR head and requires fresh exact-SHA Actions.
- Flutter analyze/test, Node audit and Engine B npm test remain NOT RUN locally. Task remains NOT ACCEPTED; WBS unchanged.

### Five previous tasks
1. Register all source-backed and API-only screen groups without inventing screens or routes.
2. Map 119 callback occurrences to explicit tested, not-wired, blocked or blocked-route dispositions.
3. Add 74 Flutter behavior test sources across five interaction test files.
4. Preserve nine integration blockers and 13 not-wired actions as readiness failures.
5. Correct audit regex/disposition handling and verify 119 unique source patterns plus 106 named test mappings.

### Five next tasks
1. Inspect the new exact-head Flutter/iOS/FRB/P0 runs and generated coverage artifact after the documentation commit.
2. Fix only CI-reported compile/analyze/test/audit/Engine failures, then rerun all applicable checks on one exact SHA.
3. Resolve D06 API/scope, SCREEN-195 purge, ST-01/ST-03 host routing, SC-05 provider, SR-01 people search and GR-01/02/04 group UI.
4. Wire or formally exclude all 13 not-wired actions only with owner-approved scope/contracts; add behavior tests for newly wired actions.
5. Keep PR #293 Draft and NOT ACCEPTED until all required actions are tested, all blocked/not-wired states are resolved, and exact-SHA CI is green.


## 11. Contract reconciliation and fail-closed blockers (2026-12-13)

### Registry shape
- The registry now contains 39 records: all 34 current Flutter screen-source files plus five contract-only entries.
- 34 required Beta 1.0 screen/flow entries comprise 29 required source files plus five contract-only entries. The five non-required source files are the three Beta 2.0 CRM placeholders and two shared UI-state components.
- The five contract-only blockers are SC-05 (native provider verification), SR-01 (people search), GR-01 (group search/join), GR-02 (group create/manage), and GR-04 (group permissions). They have no current Flutter screen source; no routes or placeholder screens were invented.

### Explicit product/integration blockers
- D06: the current source identifies Screen 06 / D06 and its component interactions are behavior-tested, but the approved API contract contains no notification-feed screen/route contract. Owner decision and contract are required.
- ST-01: push-settings widget behavior is tested, but `InOneNotificationsSettingsScreen` is not routed from the active app shell.
- ST-03: shared-state/banner catalog component is tested, but no active app-shell route exists.
- OR-01 leave flow: the active host keeps `_organizationPurgeReady = false`; the primary leave action is disabled and the confirmation dialog cannot be reached from the host. Isolated confirmation/cancel behavior is tested, but the active flow remains blocked.
- Several optional callbacks on CH-02, OR-01, PR-01 and SC-00 are passed as null by the active host. They are explicitly marked not-wired and must not be counted as available features or as fully covered screens.

### Gate integrity
- The Node audit now uses one callback occurrence offset per action, detects duplicate screen IDs and duplicate callback mappings, honors `contractStatus: BLOCKED`, distinguishes tested/mapped callbacks from blocked and not-wired callbacks, and only reports PASS when all required screens are mapped and the exact CI outcomes for Engine B `npm test`, `flutter analyze` and `flutter test` are successful.
- The Flutter workflow passes those three step outcomes into the audit. A test-name mapping is not treated as test execution; skipped, failed or unrun checks keep the report INCOMPLETE.
- Registry static preflight: 119 callback occurrences / 119 action contracts; 119 named-test mappings; 74 widget tests across five files. This remains static preflight, not executed-test evidence.

### Latest verification checkpoint
- Base SHA: `8be933b0a364a97f5a56df1040187a97fd1b4c42`.
- Task branch: `qa/mobile-interaction-coverage-2026-12-13`.
- Latest implementation checkpoint before this report update: `1b48d7e780aa4d9177161a9ffa2642a78dae5b22`.
- Exact-SHA Actions at that checkpoint: Flutter mobile, Flutter iOS, OpenMLS FRB generation, exact-SHA acceptance gate and P0 validation were QUEUED. No green conclusion or test execution is claimed.
- Local `flutter analyze`, `flutter test`, Engine B `npm test` and Node audit execution remain NOT RUN because no complete local checkout/runner is available in this session.
- Overall status remains **IN PROGRESS / NOT ACCEPTED**. Keep PR #293 Draft. Do not merge, change WBS percentages or weaken the strict gate to make the PR pass.



### CI gate versus product readiness
The audit has two deliberately separate outcomes. The CI audit gate checks that every discovered callback is accounted for by a tested, explicitly blocked or explicitly not-wired registry entry, that mappings/tests are valid, and that Engine B npm test plus Flutter analyze/test succeeded on the exact SHA. The coverage status remains INCOMPLETE whenever any required screen is blocked, excluded or not fully tested. This allows the automation infrastructure to have green CI without falsely marking unfinished screens as ready.


## 11. Owner scope clarification — all screens are release-required (2026-12-13)

The owner explicitly confirmed: **all screens are included in the release**. Therefore:
- All 39 registry entries are now marked `required: true`, including CRM, shared UI state screens and API-only contract entries.
- No Beta 2.0/shared screen is excluded from release acceptance. Scope labels are descriptive only and do not weaken the gate.
- Missing implementation, API mapping or host route is a BLOCKED release item, not an approved exclusion.
- Registry update commit: `803741885e907decd0d39164d20bbe2181fd085f`.
- The audit must be checked to ensure it treats every required registry entry as a mandatory release item. A missing source or contract-only entry must fail closed, not silently count as covered.
- Overall status remains **IN PROGRESS / NOT ACCEPTED** until all screens and actions have executable behavior tests and exact-SHA CI is green.


## 2026-12-13 — synchronized with live main (NOT ACCEPTED)

- Live main before synchronization: `ac3e0aed12199fba6eb3e38747fcb29a658c373c`. Previous task-branch head: `ceeb91009833341f5890178938e3bb9770426f5b`.
- Main contained the merged OpenMLS CI fixture repair from PR #292. Compared the complete PR #293 patch against main: 114 task commits ahead, 1 main commit behind, merge base `8be933b0a364a97f5a56df1040187a97fd1b4c42`; changed paths were reviewed.
- Created a genuine two-parent merge commit `9ad4c982c1fbf9d24e17d114620782a1550306a7` with first parent main `ac3e0aed12199fba6eb3e38747fcb29a658c373c` and second parent previous task head `ceeb91009833341f5890178938e3bb9770426f5b`. Main's OpenMLS workflow fix and its report/session/continuity updates were retained; three overlapping documentation files were reconciled by preserving the task-branch content and appending the exact main-only additions.
- Verified GitHub branch ref update succeeded. Post-merge comparison: branch is 115 commits ahead and **0 behind** live main; merge base equals current main. PR #293 remains open Draft and unmerged.
- Registry re-fetched from branch: 39 entries, all 39 required. No WBS or release-scope changes.
- Exact new-head Actions run: OpenMLS Flutter Rust Bridge generation `#49145672488`, status QUEUED; its only job `generate-and-validate` is QUEUED with no steps executed. Flutter analyze/test, Engine B npm test and interaction audit are NOT RUN on this merge SHA. No PASS is claimed.
- Status remains IN PROGRESS / NOT ACCEPTED. Do not merge; resolve the outstanding required-screen integration blockers and obtain green exact-SHA checks.


## 14. Exact-head CI failure repair — Dart test imports (2026-12-13)

### Failure evidence and root cause
- On prior head `b35708a711a152987ed7d9ada4c960c87e7910ab`, Flutter mobile workflow #49145773643 failed at Dart analysis. The compiler reported undefined `InOneMessages` in `test/interaction/remaining_screens_interactions_test.dart:386` and undefined `InOneRequestLabels` in `test/interaction/requests_admin_interactions_test.dart:171`. It also reported one unused import in `auth_flow_interactions_test.dart:13`. Flutter widget tests were skipped after analyzer failure.
- OpenMLS FRB validation #49145773628 failed on the same analyzer errors.
- Source inspection confirmed `InOneMessages` is declared in `lib/ui_dart_source/state/inone_state.dart`; `InOneRequestLabels` is declared in `lib/ui_dart_source/widgets/inone_request_widgets.dart`. The tests had omitted those direct imports.

### Change made
- Commit: `d5614461d6bcc1d05cf699f1c6aa615982b645a8`.
- `mobile/test/interaction/remaining_screens_interactions_test.dart`: added direct import of `state/inone_state.dart`.
- `mobile/test/interaction/requests_admin_interactions_test.dart`: added direct import of `widgets/inone_request_widgets.dart`.
- `mobile/test/interaction/auth_flow_interactions_test.dart`: removed unused import of `state/inone_state.dart`.
- No production UI, API, route, registry, coverage disposition or release-scope change.

### Verification status on the fix SHA
- GitHub ref update succeeded; exact code SHA is retrievable from branch. Branch comparison: 117 ahead / 0 behind live main.
- Fresh exact-SHA Actions at report creation: Flutter mobile #49152063760 IN_PROGRESS; OpenMLS FRB #49152063761 IN_PROGRESS; exact-SHA acceptance gate #49152063845 IN_PROGRESS; iOS #49152063770 QUEUED; recovered P0 #49152063764 QUEUED.
- Local Flutter analyze/test: NOT RUN. The new GitHub Actions results must be inspected before declaring the import repair verified.
- Overall task remains IN PROGRESS / NOT ACCEPTED. All 39 registry entries remain required; known API/host wiring blockers remain. WBS v1.1 unchanged.

### Five previous tasks
1. Establish the 39-entry required screen registry and strict callback audit.
2. Add and map widget tests across auth, requests/admin, chat, organization, profile, workspace and settings.
3. Reconcile API-only and host-routing blockers without inventing screens or routes.
4. Synchronize PR #293 with current main and run exact-SHA CI.
5. Inspect analyzer/FRB failures and trace each missing symbol to its defining Dart library.

### Five next tasks
1. Poll all five exact-SHA workflows and inspect each job/step on `d5614461d6bcc1d05cf699f1c6aa615982b645a8`.
2. Confirm Flutter analyzer succeeds, then diagnose and repair any widget-test failures.
3. Inspect coverage report artifact and verify Engine B npm test, Node audit and FRB outcomes.
4. Continue implementation of required blocked screens/routes only when source and approved API contracts support the work.
5. Keep PR #293 Draft and NOT ACCEPTED until all required screen behaviors and exact-SHA checks pass; do not merge without owner approval.
## 2026-12-14 — Flutter interaction CI repair and main synchronization (NOT ACCEPTED)

- Reconciled the task branch with live main `ddd9005cf7e9df3034928270129fcefbe54a25af` using two-parent merge commit `6e9b3396680bc70ed4c58157b3a222040da3f6cc`; compare is 123 ahead / 0 behind, merge base equals live main.
- First test repair commit: `a57be6a5d491024319fcdd569bcbb5824e083402`. Awaited all previously un-awaited `TestTextInput.receiveAction` calls in the affected widget suites and replaced selectors that did not resolve against the actual rendered controls.
- Follow-up code repair: `2daabca16e8380f6e9635b176232280c36cafce8`. PS-01 now asserts the duplicated pending label and targets the filter chip specifically. SC-09 enters recovery code, password and optional PIN through stable named-field keys; the shared field widget now exposes those keys.
- The prior exact-SHA CI failure on `75149236e2b0fa80d5db4f6896762873c65b922c` was diagnostic only: 210 widget tests passed and 21 failed. Analyzer, Engine B `npm test`, Flutter iOS and recovered-P0 validation passed on that earlier SHA.
- Verification of the repaired code on the synchronized final SHA is pending. Do not treat earlier green checks as current acceptance evidence. All 39 registry entries remain required; integration and API blockers remain unresolved. PR #293 stays Draft/open/unmerged; WBS v1.1 unchanged.


## 2026-12-14 — PR-01 Contact Card disposition correction

### Finding and correction
- Re-audited the active host and registry for PR-01. The registry incorrectly marked `PR-01.profile.contact-card` and `PR-01.profile.contact-settings` as `not_wired` and claimed the host did not pass their callbacks.
- The production host passes both callbacks when `INONE_CONTACT_CARD_ENABLED` is enabled; the compile-time default is `true`. The callbacks navigate to `contactCardPreview` and `contactCardSettings`, and both routes render their typed Contact Card screens/repositories.
- The existing named widget behavior test `PR-01 profile dispatches theme, avatar, contact card and menu actions` invokes and asserts both callbacks. Registry dispositions are corrected to `tested`; stale not-wired reasons are removed. No production code or API behavior changed.
- This is registry/source reconciliation plus component callback test evidence, not a new host-level navigation test. Full Contact Card host journey remains subject to its dedicated feature tests and exact-SHA CI.

### Other exclusions reviewed
- SC-00 notification/customize/see-all callbacks remain genuinely null in the active host; Beta 1.0 contract exposes only connected workspace modules and does not authorize inventing those flows. Add shortcut is also unset in this host.
- CH-02 call and project callbacks remain genuinely unpassed by the active host; no connected call/project action contract was identified in the reviewed source.
- OR-01 edit-cover and remove-member callbacks remain genuinely null; these are not false-positive exclusions.
- No screen scope, required flag, API route, feature gate, WBS weight or release criterion was weakened.

### Verification and acceptance
- Source/registry review completed against branch parent `4d273363e44a4854b6a240ea6b2cd1b14d802d42`; current branch was verified unchanged before commit.
- Flutter analyze/test, Engine B `npm test`, coverage audit and all exact-SHA Actions for the resulting commit: pending execution. Prior-SHA results do not transfer.
- Product coverage remains **NOT ACCEPTED** until the newly generated exact-SHA report and all required checks are reviewed. PR #293 remains Draft/open/unmerged.

### Five previous tasks
1. Establish all 39 required screen/contract records.
2. Map active callback occurrences to explicit behavior, blocked or not-wired dispositions.
3. Add named Flutter behavior tests for profile, workspace, organization and chat components.
4. Verify active host callback wiring and identify genuine null callbacks.
5. Separate green CI audit infrastructure from actual screen/product acceptance.

### Five next tasks
1. Inspect every exact-SHA Actions run triggered by this registry/report correction and download the regenerated coverage artifact.
2. Confirm the generated report recognizes both PR-01 Contact Card callbacks as mapped and recomputes totals without audit errors.
3. Add or extend a production-host navigation test for personal Contact Card preview/settings if the authenticated host test harness can initialize without weakening production dependencies.
4. Continue source-versus-registry audit for remaining exclusions and blocked screens, starting with SC-00 and host-routed settings.
5. Resolve real API/host blockers only against approved contracts; keep PR #293 Draft and do not merge.


## 2026-12-14 — ST-03 host routing

- Connected the existing shared-state/public-configuration reference catalog to the active app shell. Workspace now exposes a “Banners and states” module that opens `InOneBannersStatesScreen`; its menu callback returns to Workspace.
- Updated ST-03 registry integration status from `BLOCKED_NOT_ROUTED` to `CONNECTED` and mapped its existing named menu-dispatch widget test as `tested`. The screen content and system-state examples were not changed; no API routes were added.
- This resolves the previously reported ST-03 host-reachability blocker. Exact-SHA Flutter analyze/test, Engine B npm test, interaction audit and all required Actions for the resulting commit remain pending.
- Baseline at parent SHA `a3a42a863acfe56735e3eca0d9a2aea3b79b44fd`: 39 required screens, 26 fully covered, 9 blocked, 13 incomplete; 115/138 mapped, 12 blocked, 11 excluded, 0 uncovered; audit gate PASS. This is prior-SHA evidence only.

### Five previous tasks
1. Preserve all 39 Beta 1.0 screen/contract entries as required.
2. Correct false not-wired PR-01 Contact Card mappings against active host callbacks.
3. Verify the new exact-SHA CI and coverage artifact: all six workflows passed, audit PASS, coverage INCOMPLETE.
4. Recheck SC-00, CH-02 and OR-01 exclusions against active host wiring; retain genuine null callbacks.
5. Identify ST-01 and ST-03 as existing screens not reachable through the active host.

### Five next tasks
1. Verify all exact-SHA workflows and regenerated report for the ST-03 routing commit.
2. Add a host-level navigation assertion for Workspace → ST-03 → Workspace if the app test harness supports authenticated host setup without bypassing real session initialization.
3. Integrate ST-01 notification settings with persisted user preference and the current-device push registration status; do not let resume/login auto-registration override an explicit user opt-out.
4. Resolve remaining blocked screens only against approved source/contracts: D06, SCREEN-195, SC-05, SR-01, GR-01, GR-02 and GR-04.
5. Keep PR #293 Draft/open/unmerged; no release acceptance until all 39 required entries are verified on one exact SHA.


## 2026-12-14 — ST-01 push preference and host integration

- Added a secure-storage-backed push preference. Missing preference preserves existing default-on behavior; explicit opt-out is persisted before unregistering and is checked before login, resume, refresh and delayed FID events.
- Connected the existing ST-01 screen to Workspace and Profile navigation. The switch reflects the saved user preference; a separate status note is populated from the current device's existing typed `GET /devices/mine` result and `pushRegistered` field.
- Added lifecycle regression tests for persisted opt-out, login/resume/FID suppression and explicit opt-in. These tests are authored but await exact-SHA GitHub Actions execution.
- ST-01 registry is marked CONNECTED with action tests mapped; this is implementation status, not acceptance. Exact-SHA `flutter analyze`, `flutter test`, Android/iOS builds and coverage artifact remain pending.
- Branch: `qa/mobile-interaction-coverage-2026-12-13`; starting SHA: `87ae5ff91b568e4cca183ab4fa7829caef86b7e5`. PR #293 remains Draft/open/unmerged.

- Follow-up hardening: when a persisted opt-out is loaded or the authenticated session resumes, the lifecycle retries server/Firebase unregister cleanup instead of silently leaving a stale server registration. This cleanup path never registers while disabled.
