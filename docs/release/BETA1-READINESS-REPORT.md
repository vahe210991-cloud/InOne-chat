# InOne Beta 1.0 — Readiness Report

**Audit date:** 2026-12-29
**Repository:** `vahe210991-cloud/InOne-chat`
**Base:** `main` at `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`
**Branch:** `release/beta1-readiness-audit`
**Verdict:** **NOT READY — Stage 1 audit in progress; release blockers remain.**

## 1. Executive result

The live `main` SHA was independently read from GitHub commit search and matches the merge commit of PR #375. The repository is active and contains the Flutter mobile host, canonical Engine B backend, PostgreSQL migrations, Rust/OpenMLS client and Flutter Rust Bridge, plus platform and backend workflows.

This audit is an update, not a replacement of historical evidence. The prior release-readiness report in PR #362 is based on `c18d8bb4db2704aac419fe07da5561230f29655f`; its finding that native MLS defaults off is superseded by PR #363 / commit `414f242424bb2865b2bbddd4f67e24ff9db7bbe3`. The current source sets `INONE_MLS_NATIVE_ENABLED` default to `true`. That activation does **not** prove runtime/device acceptance.

## 2. Repository and GitHub state

| Check | Status | Evidence |
|---|---|---|
| Current main SHA | PASS | `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` |
| PR #375 merge | PASS | Merged to main; merge commit equals current main |
| PR #375 exact-head CI | PASS | Head `3cff231023c95ff3a034ccad9a2b2d9f522aaaca`; Repository change integrity, exact-SHA gate, recovered P0, Flutter mobile, FRB and Flutter iOS all succeeded |
| Current-main push CI | NOT RUN / IN PROGRESS | Runs 52466525273 (iOS), 52466525286 (Flutter mobile), 52466525266 (OpenMLS FRB) were queued/in progress when queried |
| Current-main combined status | NOT VERIFIED | Combined commit-status endpoint returned no legacy statuses; Actions are the relevant evidence |
| Open PR inventory | PASS (snapshot) | Search returned 40 open PRs; notable concurrent work: #374, #366, #362, #357, #352, #347, #346, #299, #249, #235, #176 and others |
| Closed PR inventory | NOT VERIFIED | Latest 100 closed PR results were retrieved; PR #357 records 264 closed PRs in its complete 2026-12-26 inventory, but the current 2026-12-29 closed-PR total was not fully paginated |
| Branch inventory | PASS | 317 branch refs returned across four pages; a fifth page query returned no additional branches |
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

#### P1 source and test inventory

- **Invalid UTF-8:** canonical `tests/outbox.rs` contains an Engine-backed regression that sends bytes `[0xff, 0xfe, 0xfd]` followed by a valid message in the same room. It asserts the first event is `Incoming::Unreadable`, the next event is readable, and the room does not enter `RecoveryRequired`. Source/test: PASS; execution on current main SHA: NOT RUN.
- **Durable inbox:** canonical `INBOX_POLICY.md` requires one SQLCipher transaction for OpenMLS ratchet/group state, inbox row, processed marker and fixed unreadable diagnostic. ACK is idempotent and follows durable acceptance. Limits are 10,000 pending rows, 32 MiB combined pending text and 30-day acknowledged-row retention. `tests/outbox.rs` contains process-kill/reopen failpoints, including after inbound transaction COMMIT. Source/test inventory: PASS; current-main exact-SHA execution: NOT RUN.
- **Remove Commit:** `Client::remove_member` and Rust FFI operation exist; the API contract describes server/MLS membership reconciliation and a durable membership journal. The inspected `tests/membership_journal.rs` exercises invitation Commit replay and journal failures, not a Remove Commit scenario. Repository code search did not locate a test asserting removed-member exclusion from the next epoch. Remove Commit runtime/negative acceptance: NOT VERIFIED and remains a Stage 2 blocker.
- **Documentation inconsistency:** `architecture/decisions/ADR-MLS-SQLCIPHER-ATOMICITY.md` contains conflicting status text: a later section records successful exact-SHA validation on `aabc64cc8bb74981fa0fe20c626f48761b556f7d`, while older checklist text still says post-COMMIT coverage awaits CI and the footer says native MLS is disabled by default. The latter is superseded by PR #363. Preserve this historical ADR and reconcile it in a separate documentation-only follow-up; do not mix it into MLS code changes.
- **Journal mode:** SQLite default journal mode is used. WAL-specific crash/recovery behavior is not claimed.

### 4.2 Calls

**Status: BLOCKED.**

Current source `mobile/lib/ui_dart_source/screens/main/inone_audio_call_screen.dart` declares `identityBindingVerified = false`. This is a deliberate fail-closed gate, not a reason to remove security checks. The approved AIRK/RAK/DIK design requires independent cryptographic review, native signing and signed DTLS transcript/fingerprint binding before media can be enabled. Existing call-control/signaling tests do not establish secure media identity or physical audio/video acceptance.

### 4.3 Registration, phone and recovery

**Status: NOT VERIFIED for full E2E; product policy is settled.**

Engine B config defaults `requirePhone` to true and `smsEnabled` to false. Owner decision explicitly excludes SMS for Beta 1.0 because no production SMS provider exists. Phone is required as additional registration information, but must not be a recovery factor. Recovery must use verified email independently of the phone number. The code/config and decision records are present; end-to-end acceptance on current main is still required.

### 4.4 Organization leave and data purge

**Status: BLOCKED.**

Current `mobile/lib/app/inone_mobile_app.dart` sets `_organizationPurgeReady = false`; the active host returns an explicit unavailable notice instead of invoking leave/purge. The purge contract says native cleanup-key enrollment, signed cleanup transport, local purge orchestration and lifecycle barriers are integrated, but physical Android/iOS acceptance and residual erasure boundaries remain open. The dedicated OR-01 / SCREEN-195 physical acceptance record is NOT RUN / BLOCKED. Do not flip the gate until real-device Keychain/Keystore and scoped-erasure acceptance passes.

### 4.5 Feed publishing and media

**Status: BLOCKED for production upload activation.**

Engine B config defaults `feedUploadEnabled` to false. The server requires a PostgreSQL job store and a dedicated encrypted quarantine object store when enabled. Production acceptance still requires a pinned decoder image, approved codec/rendition policy, finite resource limits, storage/quota/retention settings, isolated worker lifecycle and real-host operational tests. Feed publishing is in Beta 1.0 scope; the correct response is to complete the production path, not to treat the test decoder as production.

### 4.6 UI/action verification

**Status: NOT VERIFIED.**

The prior behavioral-coverage audit identified a gap between visible UI callbacks and end-to-end backend/native behavior, and a registry gate based on substring checks. Existing widget/source-contract coverage cannot replace runtime proof for auth, organization, chat, calls, Feed and device security. Preserve visible controls and explicit fail-closed errors; do not hide incomplete functionality.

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
| Invalid UTF-8 / durable inbox / Remove Commit | NOT VERIFIED | Existing issue history and tests require fresh exact-SHA execution and source-level scenario verification |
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

This repository mandates GitHub App-only access and GitHub Actions-only execution. No local clone, local Git, local builds or tests were used. Source inspection is therefore distinguished from executed verification. GitHub search returned only bounded result pages for branch/closed-PR inventories. The complete branch inventory is verified at 317 refs. The current closed-PR total remains NOT VERIFIED. Physical devices, production infrastructure and real user data were not accessed.

## 10. Stage 1 decision

**NOT ACCEPTED yet.** The current-main Actions runs were still in progress at report creation, the complete branch/closed-PR inventory is not verified, and the PR created from this report must pass exact-SHA repository integrity and applicable CI. Do not start Stage 2 until this audit PR has complete checks and the owner-controlled PR lifecycle decision is recorded.
