# Mobile interaction coverage system — initial implementation

**Date:** 2026-12-13  
**Status:** IN PROGRESS / NOT ACCEPTED  
**Repository:** `vahe210991-cloud/InOne-chat`  
**WBS:** Beta 1.0 — QA, CI and E2E (10% weight); no WBS percentage or weight changed  
**Screen/API mapping:** current screen groups in `docs/product-functionality/04-ui-screen-inventory.md`; API contracts in `mobile/API-CONTRACTS-BETA-1.md`  
**Base:** `main` / `8be933b0a364a97f5a56df1040187a97fd1b4c42`  
**Task branch:** `qa/mobile-interaction-coverage-2026-12-13`

## 1. Actual result

Implemented the first slice of a machine-readable interaction-coverage system:

- Added `mobile/interaction_coverage/screen-registry.json`, listing all 34 current mobile screen-source files and separating Beta 1.0 screens, shared UI state components, and three Beta 2.0 CRM placeholders.
- Added `mobile/tool/audit_interaction_coverage.mjs`. It discovers callback-bearing source lines, checks explicit action contracts, expected behavior, test-file existence and named behavior-test presence, then generates JSON and Markdown reports.
- Added thirteen Flutter widget behavior tests: seven for SC-01 (empty-form rejection, credential submission, keyboard submit, Google/Apple provider dispatch, registration and recovery navigation) and six for CH-01 (filter state, selected-chat callback, two search entry points, profile-tab navigation and protected-chat creation callback).
- Added a mandatory audit step to `.github/workflows/flutter-mobile.yml` with `--enforce`; the coverage report is uploaded even if the gate fails.
- Added canonical Engine B `npm test` to the same Flutter validation workflow, alongside its existing `flutter analyze` and `flutter test` steps.
- Linked the registry and gate from the current UI inventory.

This is an initial implementation, not a complete interaction audit. Forty-two callback contracts across twelve screens (SC-01–SC-04, SC-06–SC-12 and CH-01) currently map to named tests. The other Beta 1.0 screens/actions are deliberately left uncovered; CI must fail rather than infer readiness.

## 2. Related PR and supersession review

Reviewed live open PRs and complete changed-path inventories:

- [PR #80](https://github.com/vahe210991-cloud/InOne-chat/pull/80): readiness checklist and continuity/report files only. No changed path overlaps this implementation.
- [PR #177](https://github.com/vahe210991-cloud/InOne-chat/pull/177): agent operating/test policy and documentation only. No changed path overlaps this implementation.
- [PR #176](https://github.com/vahe210991-cloud/InOne-chat/pull/176): chat/group implementation, including app shell, Messages screen and its dedicated widget tests. Those paths were not modified in this task. Its implementation remains separate and open.
- All three PRs remain open in their existing states. No PR was closed, merged, rebased, or otherwise modified. No predecessor is claimed as superseded.

## 3. Acceptance criteria

| Criterion | Status | Evidence / limitation |
|---|---|---|
| Register all current agreed Flutter screen-source files | PASS (source-file inventory) | 34 files listed in the machine-readable registry. This does not assert that every file is an approved Beta 1.0 production screen. |
| Reconcile every screen to a stable screen ID and API contract | BLOCKED / PARTIAL | Existing stable IDs are used where source/catalog evidence supports them. Missing or ambiguous screen-level mappings must be reconciled; no routes or IDs are invented. |
| Register every button, switch, link and interactive element | BLOCKED / PARTIAL | 42 action contracts are mapped across twelve screens. Seventeen other required Beta 1.0 screen files still need action-by-action mapping. |
| Define expected behavior for every action | BLOCKED / PARTIAL | Expected behavior is specified for the twelve mapped auth/chat screens only. Remaining actions need source/contract review. |
| Add real interaction behavior tests | IN PROGRESS | 39 auth/chat widget tests exercise validation, callback arguments, filtering, selected-item routing, success effects and navigation callbacks. No test is accepted until executed. |
| Integrate into GitHub Actions | IMPLEMENTED / NOT RUN | Flutter workflow now runs the strict audit and uploads reports; no exact-head CI result was available at report creation. |
| Produce uncovered/non-working action report | IMPLEMENTED / NOT RUN | Script emits JSON/Markdown to the build directory and GitHub Step Summary; workflow uploads both. No generated report artifact is claimed before CI execution. |
| Block full screen readiness without required action coverage | IMPLEMENTED / NOT RUN | `--enforce` exits nonzero for missing action mappings, missing named tests, empty action inventory on required screens, or invalid source mappings. Exact workflow execution remains pending. |

## 4. Verification

| Check | Status |
|---|---|
| `flutter analyze lib test integration_test` (mobile) | NOT RUN — no local complete checkout/test runner in this session |
| `flutter test` (mobile) | NOT RUN — no local complete checkout/test runner in this session |
| `npm test` (`inone-development-archive-0.6.0/engine`) | NOT RUN locally; added to the Flutter GitHub Actions workflow |
| Interaction coverage audit | NOT RUN locally; scheduled in GitHub Actions |
| Exact-SHA GitHub Actions | NOT RUN at report creation |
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
- `mobile/test/interaction/sc01_login_interactions_test.dart`
- `mobile/test/interaction/ch01_messages_interactions_test.dart`
- `mobile/test/interaction/auth_flow_interactions_test.dart`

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

1. Complete source-backed action extraction for every required Beta 1.0 screen; resolve ambiguous screen IDs against the approved catalog and API contract.
2. Add explicit expected outcomes and executable widget behavior tests for SC-02–SC-12, including validation, failure/loading/success and back/navigation behavior.
3. Cover RQ-01–RQ-04 and PS-01–PS-03, including document selection/upload outcomes and confirmation/decision dialogs.
4. Complete CH-02, groups, organization, profile and settings; reconcile overlapping chat tests with PR #176 without editing its branch or duplicating its unique work.
5. Run `flutter analyze`, `flutter test`, and Engine B `npm test` on one exact final SHA; inspect every applicable GitHub Actions job and artifact, fix evidenced failures, and retain Draft status until all gates are green.

## 8. WBS and release decision

WBS v1.1 remains unchanged. No implementation or verification percentage is raised. Beta 2.0 CRM placeholders remain outside mandatory Beta 1.0 interaction acceptance. The task is **IN PROGRESS / NOT ACCEPTED**. Do not mark any screen fully ready while a required action is uncovered or lacks an executed behavior test.
