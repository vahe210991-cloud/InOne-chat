# InOne Beta 1.0 — Readiness Report

**Audit date:** 2026-12-31
**Repository:** `vahe210991-cloud/InOne-chat`
**Base:** `main` at `5f8c5d526077fa44005253b09ee79036e5f209fc`
**Branch:** `release/beta1-readiness-audit`
**Verdict:** **NOT READY FOR BETA 1.0 — Stage 1 evidence collection is complete; release blockers remain.**

## 1. Executive result

The live `main` SHA was independently read from GitHub commit search and matches the merge commit of PR #375. The repository is active and contains the Flutter mobile host, canonical Engine B backend, PostgreSQL migrations, Rust/OpenMLS client and Flutter Rust Bridge, plus platform and backend workflows.

This audit is an update, not a replacement of historical evidence. The prior release-readiness report in PR #362 is based on `c18d8bb4db2704aac419fe07da5561230f29655f`; its finding that native MLS defaults off is superseded by PR #363 / commit `414f242424bb2865b2bbddd4f67e24ff9db7bbe3`. The current source sets `INONE_MLS_NATIVE_ENABLED` default to `true`. That activation does **not** prove runtime/device acceptance.

## 2. Repository and GitHub state

> Historical rows and sections explicitly dated 2026-12-29 remain as audit history. Current-main SHA, CI and GitHub inventory values are superseded by sections 11 and 12 below.

| Check | Status | Evidence |
|---|---|---|
| Current main SHA | PASS | `5f8c5d526077fa44005253b09ee79036e5f209fc` (PR #381 merge) |
| PR #381 merge | PASS | Merged to main; merge commit equals current main SHA `5f8c5d526077fa44005253b09ee79036e5f209fc` |
| PRs #377–#381 exact-head CI | PASS | Each merged MLS fix passed its exact-head acceptance and applicable Engine/PostgreSQL/OpenMLS/Rust/Flutter/native workflows; current-main P0/OpenMLS/Native MLS revalidation also passed |
| Current-main push CI | PARTIAL | On exact main SHA `5f8c5d526077fa44005253b09ee79036e5f209fc`: P0 52902973613, OpenMLS 52902973507, Native MLS 52902973515, Backend Compose 52902973460, Dev Container 52902973512 and Email/PostgreSQL 52902973518 passed; Flutter mobile 52902973488 and Flutter iOS 52902973506 were still in progress at inspection |
| Current-main combined status | PARTIAL | Backend, PostgreSQL, OpenMLS, Rust bridge and native MLS checks passed; Flutter mobile/iOS main-push workflows remained in progress at inspection |
| Open PR inventory | PASS | GitHub REST pagination: 66 open PRs, 61 target `main` and 5 target non-main branches. This includes new PR #382; 64 were open immediately before it was created |
| Closed PR inventory | PASS | GitHub REST pagination: 283 closed PRs, 147 merged and 136 closed unmerged; 273 unique closed-PR head branches, 199 still present as branch refs and 74 absent |
| Branch inventory | PASS | GitHub REST pagination returned 320 unique branch refs across four pages; all 65 open-PR head refs are present |
| Existing release audit overlap | PASS | PR #362 remains open and contains a 2026-12-27 audit based on an older main SHA; PR #357 contains branch/PR consolidation inventory; PR #352 contains broader project inventory |
| Root roadmap filenames | NOT VERIFIED | `PROJECT-ROADMAP.md`, `PROJECT-CHECKLIST.md`, and `INONE-ROADMAP.md` were not found at repository root. Canonical WBS is `development/PROGRESS-BASELINE.md`; domain plans live under `development/` |
| `docs/release/` | NOT VERIFIED | Directory did not exist on main at audit start; this PR introduces the requested release evidence documents |

### Concurrent PR handling

This audit does not copy, merge, close or delete concurrent branches. PR #374 integrates media work from #364/#365; PR #366 is a Media Engine architecture audit. PR #362 is a focused production-readiness report on an older baseline. PR #357 is a branch/PR inventory. These must be reviewed by exact changed paths and ancestry before any consolidation. No overlap is resolved by title similarity alone.

### Related open audit PRs — exact branch comparison

| PR | Branch | Compare against current main | Changed paths / disposition |
|---|---|---|---|
| #362 | `audit/release-readiness-2026-12-27` | Diverged: 8 commits ahead, 2 behind; merge base `c18d8bb4db2704aac419fe07da5561230f29655f` | Unique historical `development/reports/RELEASE-READINESS-AUDIT.md` (501 lines) and continuity/session-log changes. Its readiness conclusions are stale where superseded by PR #363. PR #376 does not delete or replace that historical report. Keep #362 open pending owner disposition; do not merge its stale branch wholesale. |
| #357 | `maintenance/branch-pr-consolidation-2026-12-26` | Diverged: 36 commits ahead, 5 behind; merge base `22629af8746bb136421630038a3cb88bea955d6e` | Unique `development/reports/2026-12-26-github-branches-consolidation-audit.md` (843 lines), development README and source-of-truth updates. PR #376 uses its historical inventory but independently verified 317 current refs. Keep #357 open; no branch consolidation/deletion is performed here. |

These comparisons show overlap in `development/SESSION-LOG.md` and continuity files. Since both branches are diverged, neither is safe to merge without a separate main-first selective integration. Their unique reports remain preserved on their original refs.

### Full branch/PR inventory classification

GitHub REST pagination (all pages, queried 2026-12-29):

- **320** unique branch refs.
- **65** open PRs: **60** target `main`, **5** target non-main branches.
- **277** closed PRs: **141 merged**, **136 closed without merge**.
- **65** branch refs are heads of open PRs; all exist.
- **199** branch refs are heads of closed PRs; **80** closed-PR head refs no longer exist.
- **55** branch refs have no associated open or closed PR head. They are review-only, not safe to delete automatically. They include Feed worker/comments work, auth/recovery, MLS cleanup/security, contact-card integration, backup/snapshot and temporary rebase branches.

The 55 no-PR-head refs are:

`artifacts/p0-bundles`, `audit/inone-ci-coverage-overlap-2026-12-25`, `audit/stage-3-api-backend-2026-11-11`, `backup/pr118-pre-main-sync-2026-11-21`, `backup/pr-87-pre-main-sync-2026-11-22`, `chore/feed-ui-source-drop-2026-12-12`, `development`, `docs/development-environment-2026-11-13`, `docs/feed-social-decisions-2026-12-15`, `docs/inone-architecture-skeleton-2026-11-18`, `docs/inone-identity-design-localization`, `docs/repository-branch-map-2026-11-18`, `engine-poc`, `feat/auth-senior-backend-implementation-2026-11-26`, `feat/feed-comments-beta1-2026-12-22`, `feat/feed-upload-worker-e2e-acceptance-2026-12-22`, `feat/recovery-confirmation-deep-links-2026-11-15`, `feature/beta1-contact-card-mobile-2026-11-27`, `feature/beta1-five-screens-isolated-2026-11-23`, `feature/beta1-nonoverlap-profile-workspace-2026-11-23`, `feature/beta1-profile-workspace-main-sync-2026-11-23`, `feature/contact-card-package-import-2026-12-02`, `feature/contact-card-package-review-2026-12-01`, `feature/email-delivery-service-2026-11-16`, `feature/feed-native-screen-integration-2026-12-12`, `fix/a2-temp-flutter-scaffold-and-ci-response-rule-2026-11-20`, `fix/android-path-provider-jni-smoke-2026-11-19`, `fix/auth-pin-security-continuation-2026-12-04`, `fix/feed-patch-integration`, `fix/mls-a1-ffi-path-validation-2026-11-19`, `integrate/pr59-on-current-flutter-2026-11-20`, `integration/beta1-notifications-2026-12-17`, `integration/contact-card-claude-package-2026-12-03`, `integration/g2-engine-b-pr90-regression-port-2026-11-23`, `integration/g2-org-requests-main-sync-2026-11-23`, `integration/g2-pr90-engine-b-main-2026-11-22`, `integration/pr131-on-main-2026-11-23`, `lockfile-refresh-pr116`, `security/native-cleanup-key-enrollment-main-sync-final-2026-12-10`, `security/native-cleanup-key-enrollment-sync-2026-12-10`, `security/native-cleanup-key-enrollment-synced-2026-12-10`, `security/openmls-092-compat-hardening-2026-11-27`, `security/remove-biometric-test-private-material-2026-12-10`, `security/secretless-test-signature-vectors-2026-12-10`, `stage0/identity-readiness-2026-11-13`, `tmp/beta1-pretest-rebase-2026-11-16`, `tmp/rebase-feed-post-lifecycle-2026-12-22`, `tmp/rebase-feed-worker-cleanup-2026-12-22`, `tmp/rebase-feed-worker-e2e-2026-12-22`, `tmp/rebase-pr71-2026-11-17`, `work/auth-security-beta1-post169-2026-11-29`, `work/chats-groups-contacts-beta1-2026-11-29`, `work/mls-membership-revocation-post169-2026-11-29`

### High-risk open-PR and branch relationships

- **#374 Media Engine integration:** branch is 91 commits ahead / 7 behind main. It contains the exact head of #366 as an ancestor (85 commits ahead, 0 behind from #366) and integrates merged-to-branch PRs #364/#365. It also changes `.github/workflows/flutter-ios-validation.yml`, which main changed in #375. Rebase/resolve this overlap and rerun exact-SHA CI before merge. Keep #366 open until #374 is accepted; then #366 can be closed as superseded.
- **#346 Feed comments API:** 35 ahead / 523 behind main. Its v2 branch diverges from orphan branch `feat/feed-comments-beta1-2026-12-22` (19 ahead / 13 behind); do not merge either branch wholesale. #347's contract branch is 10 ahead / 516 behind and needs reconciliation with the actual API implementation.
- **#299 six missing flows:** 252 ahead / 547 behind main, touching mobile auth, app host, migrations and MLS integration. This is not a safe direct merge; extract and test still-missing flows selectively against current main.
- **#176 chat/groups:** 58 ahead / 2,305 behind main, with broad engine, MLS client and mobile changes. Current main already contains parts of this work; do not merge the old branch wholesale.
- **#89 G2 document lifecycle:** 90 ahead / 2,867 behind main; targets a branch from #87, which was closed unmerged. Requires explicit ancestry/rebase review before any Beta 1 port.
- **#226 organization erasure audit:** 6 ahead / 1,275 behind main; it targets the branch from merged #207. Its audit remains useful, but no source integration is implied.
- **#249 Native MLS CI acceptance** and **#211 Calls Gate 0** are old documentation branches, not proof of current-main runtime acceptance.
- Five open PRs target non-main branches: #226, #89, #62, #51 and #29. Their target branches are associated with prior PR heads (#207, #87, #61/#79, #50 and #28 respectively). Treat them as stacked work, not independent main-ready PRs.


## 3. Canonical production paths

| Component | Current source of truth | Status |
|---|---|---|
| Flutter app | `mobile/` | PASS — production app entry and native UI sources present |
| Native MLS FFI | `mobile/rust/` | PASS — Rust crate is wired to the mobile app bridge |
| Canonical MLS client | `inone-development-archive-0.6.0/engine/mobile-mls/mls-client` | PASS — referenced by `mobile/rust/Cargo.toml` |
| Backend | `inone-development-archive-0.6.0/engine/` (Engine B) | PASS — canonical backend path used by current mobile/MLS workflows |
| Local persistence | SQLCipher through `rusqlite` in Rust MLS client and bridge | NOT VERIFIED — dependency and source path confirmed; runtime data-at-rest/device acceptance not performed in this audit |
| Protected platform key storage | Android `android-native-keyring-store`; iOS `apple-native-keyring-store` protected provider | NOT VERIFIED — dependencies and native bridge sources exist; physical KeyStore/Keychain behavior not accepted here |
| CI MLS coverage | `.github/workflows/mls-native-validation.yml` | PASS — workflow source runs locked canonical client and bridge cargo checks/tests, SQLCipher legacy fixture and iOS Keychain target build; current-main run still pending |
| Flutter/mobile CI | `.github/workflows/flutter-mobile.yml` | PASS — workflow source runs canonical Engine Node tests, Rust bridge tests, Flutter analyze/test and Android build; current-main run still pending |
| Exact-SHA acceptance | `.github/workflows/inone-acceptance.yml` | NOT VERIFIED — workflow exists; current-main exact acceptance run not yet confirmed complete |

The historical directory name `inone-development-archive-0.6.0` does not make Engine B a prototype. The mobile Cargo manifest points directly to its `mls-client`; the active workflow invokes that manifest and Engine B dependencies. Other POC and archive directories must not be mistaken for production paths.

## 4. Updated release findings

### 4.1 Native MLS and local security

**Source status: PASS. Runtime acceptance: NOT VERIFIED.**

- `mobile/lib/app/inone_mobile_app.dart` sets `INONE_MLS_NATIVE_ENABLED` default to `true`.
- The Rust bridge depends on the canonical Engine B `mls-client`.
- The client and bridge manifests use SQLCipher-backed rusqlite; Android and iOS have separate protected native key-store dependencies.
- The Flutter bridge decodes native `text`, `attachment` and `unreadable` message records and exposes explicit incoming ACK operations.
- No source review or build result alone proves durable persistence-before-ACK, recovery, epoch correctness, device revocation or two-device interoperability in a release build.

Required next proof: current exact-SHA native workflows; real Android/iOS installation; two-device send/receive; restart/offline/reconnect; Welcome/Commit; SQLCipher crash/reopen; key-loss fail-closed; member removal and epoch exclusion. No plaintext fallback is acceptable.

#### P1 source and test inventory — reconciled after PRs #377–#381

- **Invalid UTF-8:** PR #381 added the canonical inbound recovery regression. It verifies malformed bytes are retained as unreadable, the next valid message is readable and the room does not enter `RecoveryRequired`. PR-head exact-SHA CI passed; current-main Native MLS validation 52902973515 and P0 validation 52902973613 passed on `5f8c5d526077fa44005253b09ee79036e5f209fc`.
- **Durable inbox and ACK:** PR #378 added durable inbox/ACK ordering and recovery; PR #379 added ACK persistence across process/session restart. Exact-head workflows passed; current-main Native MLS validation 52902973515 and P0 validation 52902973613 passed.
- **Remove Commit and exclusion:** PR #377 added the real OpenMLS Remove Commit path/test; PR #380 added cryptographic rejection of post-removal ciphertext by the excluded member. Exact-head workflows passed; current-main OpenMLS validation 52902973507 and Native MLS validation 52902973515 passed.
- **Current-main server/native evidence:** P0 source validation 52902973613 passed Backend Node, PostgreSQL integration, Rust bridge checks/tests, OpenMLS tests, RustSec, room-list regression and SBOM. OpenMLS client validation 52902973507 passed the Rust client + real Engine integration suite. Native MLS validation 52902973515 passed canonical B MLS client regression tests, iOS Keychain native target build and persistent Flutter Rust bridge host tests.
- **Still open:** Key Package claim/replay, operation-id idempotency/race matrix and broader fault-injection cases remain separate acceptance items. Physical Android/iOS device acceptance, protected Keychain/Keystore runtime and two-device release acceptance are not implied by these CI runs.
- **Storage policy:** SQLCipher remains the local storage boundary; no Dart SQLCipher key or plaintext fallback is permitted. No WAL-specific recovery guarantee is claimed unless separately tested.

### 4.2 Calls

**Status: BLOCKED.**

Current source `mobile/lib/ui_dart_source/screens/main/inone_audio_call_screen.dart` declares `identityBindingVerified = false`. This is a deliberate fail-closed gate, not a reason to remove security checks. The approved AIRK/RAK/DIK design requires independent cryptographic review, native signing and signed DTLS transcript/fingerprint binding before media can be enabled. Existing call-control/signaling tests do not establish secure media identity or physical audio/video acceptance.

### 4.3 Registration, phone and recovery

**Status: BLOCKED for production enforcement; product policy is settled.**

Engine B config defaults `requirePhone` to true and `smsEnabled` to false. Production explicitly rejects SMS enablement until a real provider exists, which matches the owner decision. However, `INONE_REQUIRE_PHONE=false` can disable phone collection and the production validation block does not reject that override. The required-phone product decision is therefore NOT ENFORCED fail-closed in production configuration and is a P1 blocker. Phone must remain additional account information, never a recovery factor; recovery must use verified email independently of phone. See B14.

### 4.4 Organization leave and data purge

**Status: BLOCKED.**

The backend state machine, initiated/delegated MLS purge coordinator, target-device tombstone ledger and native executor are present. Native cleanup persists deny markers, removes legacy room rows, deletes isolated SQLCipher files/sidecars and protected database keys, verifies absence, then sends server ACK and clears the tombstone. Offline/revoked devices have a signed cleanup-only discovery/fetch/ACK path.

Two gaps remain decisive. First, `_leaveOrganization()` initiates the server operation and updates the UI but does not run `_runOrganizationLifecycleBarrier()` immediately; it also retains organization cover bytes `_organizationCoverBytes` and selected-room project state `_activeProject` in memory after deselecting the organization. The barrier currently runs during authenticated load, app resume and push navigation and returns without work when no authenticated native MLS session exists; the leave path must fail closed in that state. Second, the backend test suite simulates a sibling device ACK through the store rather than driving two independent native clients against a real server and persistent stores. `InOneEncryptedDocumentStore` stores organization-creation application documents owned by the applicant account, not existing-organization membership data. It must remain outside member-leave/member-removal purge; `purgeAccount` is the account-wide logout/revocation path. MLS attachment manifests and pending encrypted upload ciphertext are stored in `client_attachments` and `client_attachment_outbox` inside the isolated organization SQLCipher database, so deleting that database and its sidecars removes them. The audited native path did not identify a separate attachment staging directory. Preview/cache, queued file work, push subscription and OS-owned notification-copy boundaries still require physical-device verification. OR-01 physical Android/iOS acceptance remains NOT RUN. Do not flip `_organizationPurgeReady` until the immediate orchestration, real two-device server/SQLCipher test and physical Keychain/Keystore/filesystem acceptance pass.

### 4.5 Feed publishing and media

**Status: BLOCKED for production upload activation.**

Engine B config defaults `feedUploadEnabled` to false. The server requires a PostgreSQL job store and a dedicated encrypted quarantine object store when enabled. Production acceptance still requires a pinned decoder image, approved codec/rendition policy, finite resource limits, storage/quota/retention settings, isolated worker lifecycle and real-host operational tests. Feed publishing is in Beta 1.0 scope; the correct response is to complete the production path, not to treat the test decoder as production.

### 4.6 UI/action verification

**Status: BLOCKED.**

Current-main Flutter mobile run 52466525286 reports interaction coverage as INCOMPLETE: 34/41 screens fully covered, 2 blocked, 7 not accepted; 170/181 actions mapped to named behavior tests, 3 blocked and 8 not wired/inactive. Engine npm regression, Flutter analyze and Flutter tests passed in that run, but the audit workflow explicitly permits its CI integrity gate to pass while coverage remains incomplete. Therefore green test automation does not imply full Beta 1.0 screen acceptance. Existing widget/source-contract coverage cannot replace runtime proof for auth, organization, chat, calls, Feed and device security. Preserve visible controls and explicit fail-closed errors; do not hide incomplete functionality.

### 4.7 Release infrastructure and security operations

**Status: BLOCKED / NOT VERIFIED.**

No evidence was established in this audit for an accepted staging environment, production/staging secret separation, PostgreSQL restore rehearsal, monitored alert delivery, centralized redacted logs, tested rollback, signed reproducible Android/iOS release artifacts, or incident runbooks executed against staging. No production service or user data was accessed.

## 5. Acceptance status summary

| Area | Status | Why |
|---|---|---|
| Repository baseline and PR #375 provenance | PASS | Exact merge SHA confirmed |
| PR #375 exact-SHA CI | PASS | Six distinct required workflow categories succeeded on PR head |
| Current-main exact-SHA CI | NOT RUN | Three main push workflows were still running; backend/Compose and complete gate not yet established |
| Canonical Engine B / MLS path | PASS | Cargo manifest and workflows point to canonical source |
| Native MLS enabled by default | PASS | Current production Dart compile-time default is true |
| MLS cryptographic/runtime acceptance | NOT VERIFIED | No physical devices or two-device test performed in this audit |
| SQLCipher and protected key-store runtime | NOT VERIFIED | Source/dependencies present; device runtime proof absent |
| Invalid UTF-8 / durable inbox / Remove Commit | PASS (CI exact main SHA) | PRs #377–#381 merged; current main P0 52902973613, OpenMLS 52902973507 and Native MLS 52902973515 passed. Key Package replay/idempotency and physical-device acceptance remain open |
| Calls secure media identity | BLOCKED | Hard-coded identity gate remains false; independent review/native binding not complete |
| Phone required / SMS excluded | PASS (decision/config) | Defaults and owner decision align; E2E remains NOT VERIFIED |
| Email recovery independent of phone | NOT VERIFIED | Requires current-main real E2E execution |
| Feed upload production path | BLOCKED | Default closed; production decoder/storage/retention acceptance incomplete |
| User/org/chat E2E | NOT VERIFIED | Test assets exist; complete runtime acceptance not demonstrated |
| Physical Android/iOS acceptance | NOT RUN | Requires owner-provided physical devices and test session |
| Staging / backup restore / monitoring / rollback | NOT VERIFIED | No accepted operational evidence found |
| Release signing / reproducibility | NOT VERIFIED | Not exercised in this audit |
| Security review and release gate | NOT VERIFIED | No current consolidated security report or final approval |

## 6. Beta 1.0 blockers and sequencing

The actionable blockers, owners, proposed branches and acceptance criteria are maintained in [BETA1-BLOCKERS.md](BETA1-BLOCKERS.md). The acceptance matrix is in [BETA1-ACCEPTANCE-MATRIX.md](BETA1-ACCEPTANCE-MATRIX.md).

The owner-approved WBS v1.1 remains unchanged: Beta 1.0 baseline is 42% implementation / 31% verification. This audit does not revise progress percentages.

## 7. Previous five tasks

1. Complete current-main exact-SHA Actions and capture exact workflow results.
2. Audit current MLS production source and the PR #363 activation delta.
3. Reconcile the stale 2026-12-27 readiness report (PR #362) against current main.
4. Inventory open PR overlap, especially the Media Engine integration work.
5. Read and preserve the approved WBS v1.1 and current owner decisions.

## 8. Next five tasks

1. Finish current-main CI and inspect job-level results on exact SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`.
2. Complete Stage 2 real MLS P1 verification/fixes: malformed UTF-8, durable inbox/ACK ordering, Remove Commit and replay/recovery cases.
3. Complete Stage 3 Android/iOS native MLS, SQLCipher and protected key-store runtime integration/acceptance.
4. Complete Stage 4 user journeys and cross-platform E2E, including physical devices and negative authorization cases.
5. Complete Stage 5 staging, backup/restore, monitoring, release builds/signing and rollback rehearsal.

## 9. Audit limitations

This repository mandates GitHub App-only access and GitHub Actions-only execution. No local checkout was established or used, and no local build/test was run; a local clone attempt failed before checkout. All repository edits and verification were performed through GitHub App operations and GitHub Actions. Source inspection is therefore distinguished from executed verification. Initial search results were bounded; full GitHub REST pagination subsequently verified 317 branches, 65 open PRs and 277 closed PRs. Physical devices, production infrastructure and real user data were not accessed.

## 10. Stage 1 decision

**NOT ACCEPTED yet.** The branch/PR inventory is now complete (317 branches, 65 open PRs, 277 closed PRs), but current-main Actions and final-head PR checks remain pending. Do not start Stage 2 until this audit PR has complete checks and the owner-controlled PR lifecycle decision is recorded.


## 7. CI completion update — 2026-12-30

The three current-main push workflows have now completed successfully on exact main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`:

- Flutter mobile run 52466525286: PASS.
- Flutter iOS run 52466525273: PASS.
- OpenMLS Flutter Rust Bridge run 52466525266: PASS.

The audit PR head `553112ec4a4a9dc77091e7d1a08c516f587cb898` also passed repository integrity run 52469790774, exact-SHA acceptance gate run 52469790839, and P0 source validation run 52469790735. The P0 run's Backend Node, PostgreSQL integration, OpenMLS client, Rust bridge, RustSec, room-list regression, SBOM, Rust format and lockfile-generation jobs all passed.

These are CI/source test results, not physical-device or release-environment acceptance. The readiness audit is complete as an inventory; Beta 1.0 remains NO-GO until blockers B1–B9 and B12–B14 are closed or explicitly scoped out by the owner with evidence.


## 11. Reconciliation — 2026-12-31 after PR #381

Current main is `5f8c5d526077fa44005253b09ee79036e5f209fc`. PRs #377–#381 are merged and their five MLS P1 fixes are no longer implementation blockers to repeat. The current-main P0, OpenMLS and Native MLS workflows listed above passed on this exact SHA. Flutter mobile and iOS push runs 52902973488 and 52902973506 were still running at the time of this update; their results are not transferred from PR heads.

The live PR inventory is 65 open (60 to main, 5 stacked) and includes PR #382. PR #375 has merged since the 2026-12-29 inventory snapshot. The exact per-PR classification and current-main ancestry comparisons are in `development/BETA1-NEXT-IMPLEMENTATION-PLAN.md`.

Beta 1.0 remains **NO-GO**. The next P1 implementation is organization leave/purge: immediate post-leave barrier orchestration, independent-device integration acceptance, and explicit file/media/cache/push cleanup proof. Keep `_organizationPurgeReady=false`. Secure Calls remains blocked pending protocol approval and independent cryptographic review.


## 12. GitHub inventory refresh — 2026-12-31

A fresh paginated REST read after opening documentation PRs #382 and #383 returned **320 branch refs**, **66 open PRs** (61 target `main`, 5 stacked), and **283 closed PRs** (147 merged, 136 closed unmerged). Of 279 unique closed-PR head refs, 199 still exist and 80 are absent. **55** branch refs have no associated open/closed PR head and remain preserved for manual retention review. The 55 current names are listed above.

The current open-PR category count is 24 Dependabot, 33 documentation/architecture and 9 code/integration after manually classifying four mixed titles (#158, #156, #51 as documentation and #127 as code). No PR or branch was closed or deleted.
