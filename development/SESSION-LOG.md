

## 2026-12-29 — PR #376 CI diagnosis and blocker refinement

- PR #376 initial exact-head Repository change integrity run `52467700402` failed only at `git diff --check`: trailing whitespace on seven Markdown metadata lines in the three new release documents. Exact-SHA gate run `52467700288` correctly propagated that failure; it was not an independent workflow defect.
- Removed trailing whitespace in the three release documents. Repository change integrity run `52467903710` passed on then-current SHA `8a927a01ef16ab63168f2a22e35073917814715a`. Further audit evidence commits followed; final-head checks are still required.
- The P0 source run `52467903634` was queued on SHA `8a927a01ef16ab63168f2a22e35073917814715a`; it is not transferable to later heads.
- Deepened MLS source audit: canonical inbox policy defines SQLCipher transaction/ACK semantics and 10,000 pending / 32 MiB / 30-day limits. `tests/outbox.rs` contains invalid-UTF-8-then-valid-message and SQLCipher process-crash boundaries. Current-main exact-SHA execution remains NOT RUN. The inspected membership-journal tests cover invitation Commit replay/failures, not Remove Commit/removed-member epoch exclusion; keep that acceptance NOT VERIFIED.
- Added B13: organization leave/purge remains BLOCKED by `_organizationPurgeReady=false`; OR-01 physical acceptance is NOT RUN. Do not flip the gate without scoped erasure and real Android/iOS Keychain/Keystore/filesystem proof.
- Identified stale/contradictory MLS atomicity ADR status text; preserve the historical ADR and reconcile in a separate documentation-only change, not mixed into MLS implementation.


## 2026-12-29 — PR #376 opened for current-main readiness audit

- Opened Draft PR #376: https://github.com/vahe210991-cloud/InOne-chat/pull/376 from `release/beta1-readiness-audit` to `main`.
- PR base SHA: `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`. Initial PR head SHA: `e9a2592151bcb6b2dd274ce256225acc7602d0ab`; subsequent continuity updates in this PR will create a new final head and require fresh exact-SHA checks.
- Initial compare: 8 commits ahead, 0 behind; six Markdown files changed, no product source/test/schema/workflow/config changes.
- PR #376 remains Draft/open/unmerged. No owner merge approval or production authorization was inferred.
- Current-main Actions remained in progress at the last query. PR #376 exact-head workflow runs were not yet visible; re-query after GitHub Actions dispatch.


## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.


## 2026-12-20 — iOS FRB artifact lockfile mismatch repair

- Inspected PR #303 exact-head iOS job failure in run `50495673496`, job `155827590306`.
- Confirmed failure at `Copy generated bridge files without committing`: generated artifact `pubspec.lock` differed from exact source SHA lockfile at line 950 (char 27797).
- Corrected `.github/workflows/openmls-frb-codegen.yml` to package `mobile/pubspec.lock` from the exact validated Git blob via `git show "$EXPECTED_SHA:mobile/pubspec.lock"`, rather than copying a mutable runner working-tree lockfile after Android build.
- Fix commit: `8eaddf9eb243cc65f69114a3425de93717ce07ea`; report: `development/reports/2026-12-20-ios-frb-lockfile-artifact-fix.md`.
- Branch `ci/fix-ios-frb-lockfile-artifact-2026-12-20` is based on live main `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`. Exact-SHA validation pending.
- This fixes the artifact lockfile mismatch only; it does not establish iOS compilation or full PR #303 acceptance. No WBS change and no merge.


## 2026-12-20 — Calls concurrency race test stage

- Created branch `calls/f01-concurrency-race-tests-2026-12-20` from main `f436510200c1936b2272938be19ae6f276ebd51d`.
- Added `calls-concurrency-race-db.test.js`: concurrent duplicate call creation must converge to one call ID and one incoming call; simultaneous answers from two callee devices must bind the call to exactly one device, with the losing device receiving `call_answered_elsewhere`.
- Registered the new suite in both backend Node and PostgreSQL test scripts.
- Exact-SHA CI is pending. No test result or security approval is claimed until Actions complete on the final head.
- PR #310 is 19/19 green on exact SHA `16be586795171335600845d43e67664c261a4c0c`, but after PR #308 merged, its branch is one commit behind and diverged. GitHub App does not expose a safe rebase/merge-branch action; no synthetic merge tree or stale-branch merge was attempted.


## 2026-12-20 — Idempotency tests after concurrency merge

- PR #311 merged as `eeb316b6753831f7cf7a025b43eab86e7c4d3003` after 19/19 exact-SHA checks passed.
- Created `calls/f01-idempotency-after-concurrency-2026-12-20` from that new main and ported the HTTP idempotency test source from stale PR #310.
- Registered idempotency suite in backend Node and PostgreSQL scripts alongside the concurrency suite. Added report `development/reports/2026-12-20-f01-call-idempotency-after-concurrency.md`.
- Exact-SHA CI for this follow-up is pending; no pass or merge readiness is claimed.


## 2026-12-21 — Calls signaling reconnect cursor tests

- Started from main `6453d05a02203a05813e4c7f7b51ec1f6f920ec7` after PR #313 merged.
- Created `calls/signaling-reconnect-cursor-tests-2026-12-21`.
- Added PostgreSQL-backed HTTP regression coverage for monotonic signaling sequence, cursor resume after simulated disconnect, repeated polling without consuming events, caught-up cursor, device-bound signaling read, and malformed/unsafe cursor rejection.
- Registered the test in backend `test` and `test:db` scripts.
- Report: `development/reports/2026-12-21-calls-signaling-reconnect-cursor-tests.md`.
- Exact-SHA Actions must pass before this PR can be considered merge-ready. This test stage is not proof of native WebRTC reconnect or E2EE.

## 2026-12-19 — InOne Calls CALL-00 source audit

- Audited live main `da4b8b2bbd01cf00f6510cc61e03d94082385ba1` and recovery branch `recovery/beta1-six-flows-main-integration-2026-12-19` at `b7f849033a0311d244a6f0312f91881cd3d0cf76`. Canonical Engine B call routes and PostgreSQL persistence exist, but call authorization and signaling remain account-scoped rather than device-scoped.
- Confirmed the recovery branch adds blanket `CALLS_IDENTITY_BINDING_READY = false` 503 guards absent from live main. Flutter call setup/answer is gated by a hard-coded false constant; the current widget test expects Answer to be absent. This is a branch-only regression and is not an acceptable product solution.
- Existing biometric step-up and cleanup signing keys are distinct purposes; no approved call identity key or DTLS fingerprint binding protocol was found. Current signaling is REST polling, and call-specific native wake-up/platform acceptance is not established.
- CALL-00 report: `development/reports/2026-12-19-calls-call00-source-audit.md`. Source audit result PARTIAL; crypto protocol and platform acceptance BLOCKED/NOT RUN. WBS v1.1 and its 42% / 31% Beta 1.0 baseline remain unchanged.

- Опубликован source-backed снимок действующих REST call routes и PostgreSQL contract: `development/architecture/calls/CALLS-API-CONTRACTS-VERIFIED.md`. Он явно отделяет существующие маршруты от отсутствующих per-device, E2EE, WebSocket, video, wake-up и TURN частей.


## 2026-12-19 — Calls WBS and device identity design proposals

- Published `development/architecture/calls/CALLS-WBS-ADDENDUM-PROPOSAL-v1.md`: proposed internal Calls weights 18/14/20/10/18/10/10 across CALL-01..07. Owner approval is pending; WBS v1.1 and its 42% / 31% baseline were not modified and no Calls percentage was assigned.
- Published `development/architecture/calls/CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`: dedicated call-only key, per-call challenge, signed endpoint statement, mutual transcript confirmation, DTLS fingerprint matching, signed signaling envelopes, device-scoped multi-device/revocation semantics. P-256 and deterministic CBOR are candidates only; trust anchor, algorithm, canonical encoding, SDK support and timing limits remain P0 review decisions.
- No runtime code or production API changed. Independent cryptographic review, SDK compatibility tests, automated tests and physical-device calls are NOT RUN. Stage report: `development/reports/2026-12-19-calls-wbs-protocol-design-stage.md`.


## 2026-12-19 — Owner approval of Calls Beta 1.0 WBS addendum

- Owner explicitly approved all seven internal Calls work-package weights and acceptance criteria without changes: 18/14/20/10/18/10/10 (total 100%).
- Decision record: `development/architecture/calls/CALLS-WBS-OWNER-APPROVAL-2026-12-19.md`.
- Updated `development/architecture/calls/CALLS-WBS-ADDENDUM-PROPOSAL-v1.md` to approved status. It is now the internal Calls denominator only.
- WBS v1.1, its six top-level weights, and the 42% implementation / 31% verification baseline remain unchanged. No Calls implementation or verification percentage has been assigned.
- Next gate: independent cryptographic review of the still-unapproved/unimplemented device identity protocol. No algorithm, trust-anchor or serialization choice is approved by the WBS decision.


## 2026-12-19 — Calls SDK compatibility and SDP fingerprint-binding spike

- Inspected the PR #303 Flutter dependency graph and confirmed its candidate `flutter_webrtc 1.8.0` / `webrtc_interface 1.6.0`; main itself does not yet contain this dependency.
- Reviewed the public Dart/native peer-connection surface: local/remote SDP descriptions are exposed; a direct remote DTLS certificate accessor is not exposed by the current Flutter API. W3C DTLS behavior supports a pre-`setRemoteDescription` check: authenticate the peer statement, compare its fingerprint with the exact SDP fingerprint, then rely on libwebrtc to verify the presented certificate against SDP during DTLS.
- Inspected InOne native key storage. Existing MLS and cleanup key namespaces are separate; generic keyring credential storage is not proof of a hardware-backed, non-exportable call signing key. No existing key is reused.
- Added standalone strict SDP fingerprint parser and 15 positive/negative test cases under `mobile/lib/core/calls/` and `mobile/test/core/calls/`. Parser is not wired into the call screen and does not authenticate statements or enable media.
- Report: `development/reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`.
- At source checkpoint `2a722947d3826face957cfcbd4191554f640fe26`, Flutter mobile and iOS workflows were in progress; repository integrity passed. Any later docs commit changes the exact SHA and requires fresh checks. Native device tests and independent cryptographic review remain NOT RUN.


## 2026-12-19 — Calls native key-provider design and Android WebRTC smoke

- Published `development/architecture/calls/CALL-DEVICE-NATIVE-SIGNING-PROVIDER-DESIGN-v1.md`: algorithm-neutral opaque signing-provider contract, Android Keystore StrongBox/TEE detection and Apple Secure Enclave support. No algorithm, attestation policy or trust anchor selected; not implemented.
- Added `mobile/integration_test/calls_webrtc_fingerprint_test.dart` and wired it into the Android emulator runtime smoke. It checks native peer-connection local/remote SDP access and fingerprint parity using a data-channel offer. It does not complete DTLS or prove certificate-mismatch rejection.
- Expanded SDP parser unit coverage to 19 cases and corrected CRLF/control-character negative test inputs plus an invalid Dart test expression.
- Updated the SDK compatibility report and PR #303 body. Current source checkpoint: `074c44d3b0abe252d0bd1374efafcd9eee6c7fbb`; fresh Flutter mobile/iOS and repository checks were queued at the time of report update. No green result claimed.


## 2026-12-20 — PR #303 FRB artifact lockfile correction

- Exact-SHA Actions log for prior head `39eed0f9bf5a9f17bfdbe01205348d21d2c727aa` confirmed the iOS artifact comparison failed because Android dependency resolution rewrote the runner working-tree `mobile/pubspec.lock` before packaging.
- Backported the live-main workflow correction to `.github/workflows/openmls-frb-codegen.yml`: package the exact committed lockfile using `git show "$EXPECTED_SHA:mobile/pubspec.lock"`.
- Fix commit: `d683a9dcb49673786dfd97ab6fb4c2f44525669a`. Remote file read-back passed and its blob SHA matches live main.
- Exact-SHA Actions for the new head: NOT RUN; GitHub returned zero check-runs and zero workflow runs. No CI pass is claimed.
- PR #303 remains Draft/open/unmerged. No main change, merge, or product acceptance.
- Report: `development/reports/2026-12-20-pr303-frb-lockfile-correction.md`.


## 2026-12-23 — Feed comments and likes implementation

- Owner approved the complete comments/likes API contract on 2026-12-23. FEED-INTERACTION-001 is P1 / Beta 1.0.
- Created clean implementation branch `feat/feed-comments-likes-beta1-2026-12-23` from live main `8de7802c400235534d80d7edc065ae3c5ce50d1f`; compare initially showed 24 ahead / 0 behind.
- Added migration 0053, comments and likes persistence, authenticated API routes, parent-post locking, ACL checks, idempotent comment create, microsecond-precision viewer/post-bound cursor, unique likes, counters and privacy-safe generic owner notifications through the existing inbox.
- Added typed Flutter DTO/repository operations and authenticated idempotency-header transport; added Engine PostgreSQL/API tests, migration assertions and Flutter tests.
- Feed production publishing/upload gate remains disabled. No Chat/MLS changes and no WBS weight/progress changes.
- Implementation report: `development/reports/2026-12-23-feed-comments-likes-implementation.md`.
- Exact-SHA CI has not yet run at this log entry. Mobile host navigation/UI activation remains unclaimed; the typed repository is in place, but no new Feed tab is enabled.


## 2026-12-24 — PA-04 provider administration screen entry point

- Continued PR #353 on work/inone-five-priority-remediation-2026-12-24 after checking the provider-admin specification and current backend/mobile admin architecture.
- Added a real Flutter PA-04 screen reachable from the authenticated profile menu for platform roles that can view platform requests. It shows Google and Apple provider cards, TEST STUB warning in debug mode, and production sign-in blocked state otherwise.
- Added PA-04 widget tests for visibility and warning copy. Tests are authored but not yet executed.
- PA-05 credential editing and backend persistence remain BLOCKED pending a verified server-side provider configuration contract and approved secret store. The screen does not collect credentials or claim Save success. No secret is stored in mobile or source.
- Existing backend config remains environment-based; the admin-managed provider configuration service, validation lifecycle and audit history are not implemented.
- Current commit at report start: 5d823142fdb5854b1f01b0bfb8b097e6e18bab18. PR #353 remains Draft/open/unmerged. No main merge or deployment.


## 2026-12-24 — PA-05 provider configuration backend

- Added AES-256-GCM provider secret encryption, external infrastructure keyring config, PostgreSQL migration 0054, memory/PostgreSQL store operations and append-only audit protected against update/delete/truncate.
- Added owner/admin provider configuration APIs with dedicated step-up and rate limiting. Reads are no-store and mask client IDs; secrets are write-only and not present in audit.
- Added bounded OIDC metadata validation, honestly scoped as metadata/configuration validation only. Native provider token exchange is not claimed.
- Provider enable returns 409 until native Google/Apple callbacks exist; production provider verify is fail-closed when the persistent provider-config service is active.
- Added service/API/PostgreSQL/keyring/rotation tests and registered them in package scripts. Tests have not yet run; wait for exact-SHA CI.
- PA-05 Flutter UI is still not wired. No production keyring/credentials configured. PR #353 stays Draft/unmerged.


## 2026-12-24 — PA-04/PA-05 Flutter integration

- Added typed provider-admin repository and response models.
- PA-04 now fetches live status from protected provider admin API and opens provider-specific PA-05 screen.
- PA-05 now has Google/Apple provider fields, write-only secrets, password/email step-up, Save, metadata Validate, Disable and redacted audit. Provider Enable remains blocked pending native SDK callbacks.
- Secret controllers and step-up token are cleared after successful actions/disposal. No secrets persist in mobile storage.
- Widget tests added for PA-04 live overview and PA-05 form. Not yet run; await exact-SHA Flutter CI.


## 2026-12-26 — Independent behavioral coverage audit (181 actions)

- Audited `main` at exact SHA `4635398d0f2437edf52d99147b24006817344fd8` in isolated branch `audit/behavioral-coverage-181-actions-2026-12-26`.
- Reviewed 41 interaction registry screens and all 181 actions. All 181 test files/test declarations and source patterns exist; 10 mapped Flutter test files contain 116 test declarations and 317 `expect/expectLater` calls.
- Action status: 15 FULL (local UI semantics only), 164 PARTIAL (widget/callback/fake-session boundary), 2 REFERENCE_ONLY (PS-02 Back/Menu). No MISSING/BLOCKED/UNVERIFIED entries.
- The mapped 10 test files contain no skip/todo/disabled tests. 55/181 expectedBehavior descriptions are generic boilerplate and need action-specific acceptance text. The registry gate itself uses substring matching and does not inspect action-specific assertions; details and all per-action evidence are in `development/reports/2026-12-26-behavioral-coverage-181-actions.md`.
- Exact-SHA backend CI: Node 683 tests / 667 pass / 16 skipped / 0 fail; PostgreSQL 282/282 pass / 0 skipped. OpenMLS, Rust bridge/format, P0 validation, Backend Compose and Dev Container workflows passed. Flutter `flutter analyze`, `flutter test` and mandatory interaction coverage gate have since passed on the exact SHA; Android emulator smoke and iOS simulator build/WebRTC smoke remain pending.
- Findings: P0 0 confirmed, P1 5, P2 6, P3 3. Separate task plan: `development/roadmaps/2026-12-26-behavioral-coverage-remediation-plan.md`.
- No product logic, test code, workflow, branch protection, production flag or WBS v1.1 weight/progress was changed. PR remains documentation-only and must not be merged without owner review.

## 2026-12-27 — Release readiness remediation tranche 1

- Base: `main` SHA `c18d8bb4db2704aac419fe07da5561230f29655f`.
- Branch: `fix/release-readiness-remediation-2026-12-27`.
- Native MLS defaults to enabled in ordinary Android/iOS builds by the owner's direct instruction. Explicit false remains diagnostic-only; SQLCipher, protected key storage, durable ACK ordering and no-plaintext fallback are unchanged.
- Production config now rejects `INONE_SMS_ENABLED=true` because no real provider is injected. With SMS disabled, recovery for legacy verified-phone accounts uses email; a regression test asserts the memory SMS outbox remains empty.
- Added/updated source contract tests and owner decision/continuity docs. Full details: `development/reports/2026-12-27-release-readiness-remediation.md`.
- Not yet accepted: no exact-SHA Actions result yet. Physical MLS device/two-device acceptance remains pending.
- Calls media remains blocked pending independent cryptographic review and native identity-to-DTLS binding. Current main already includes PR #305's device-scoped signaling/control; do not reintroduce account-only call behavior.
- Feed production activation remains blocked on pinned production decoder, approved codec/rendition/resource policy, storage/retention and real-host acceptance. Test decoder is not production.
- SMS is explicitly out of scope until a production provider exists. No SMS service, credentials or production infrastructure was created.
- No deployment, production-data access or merge performed.
### Exact-SHA regression-test corrections

- First PR head `7a2f8eafc64ca1027d92147d508753f0f98e799f`: Node suite failed only the new SMS-disabled recovery test because the test queried the mailbox by user ID rather than the verified profile email.
- Second head `8073bd78dca59d30555159d659a88c47b28d1812`: the same test still failed because the six-digit matcher was over-escaped in its JavaScript regex.
- Corrected the test to query `alice@example.test` and use `/\b\d{6}\b/` / `/\b(\d{6})\b/` on head `fae5b21dbd6b9e940771666346c566b8dd40f08e`.
- Final exact-SHA rerun is pending on the current PR head; do not claim the regression test passes until the Node and PostgreSQL jobs finish successfully.

## 2026-12-27 — Owner approval of Feed HEVC/HEIC profile

- Owner approved JPEG/PNG/WebP/HEIC/HEIF image ingestion and MP4/H.264 or MP4/H.265(HEVC) + AAC video ingestion.
- Limits: images 20 MB; videos 100 MB, 60 seconds, 1080p, 30 FPS. Image derivatives are WebP preview/thumbnail; video playback derivative is H.264 up to 720p + AAC.
- HEVC and HEIC/HEIF are ingestion formats, not required client playback formats. Worker must validate actual media, preserve orientation/color/HDR behavior and run in isolation.
- This freezes the product media profile only. Production decoder image digest/library versions, CPU/memory/time bounds, storage/retention/cleanup, worker deployment and real-host acceptance remain unresolved. Do not enable Feed upload yet.
- Canonical decision: docs/continuity/DECISIONS.md; report: development/reports/2026-12-27-release-readiness-remediation.md.


## 2026-12-29 — Beta 1.0 readiness audit started

- Verified live main SHA: `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`, the merge commit of PR #375.
- Created isolated branch `release/beta1-readiness-audit` from that exact SHA. No changes were made to main.
- Confirmed PR #375 exact head `3cff231023c95ff3a034ccad9a2b2d9f522aaaca`; all six required workflow categories succeeded (run IDs 52466516967, 52466516945, 52452302768, 52452302764, 52452302732, 52452302731, 52452302741, 52452302808).
- Current-main push runs 52466525273 (Flutter iOS), 52466525286 (Flutter mobile), and 52466525266 (OpenMLS FRB) were in progress at the latest inspection; no current-main green result is claimed.
- Updated stale 2026-12-27 readiness findings: native MLS now defaults true after PR #363 / commit 414f242; Calls media identity gate remains false; SMS remains disabled by owner decision; Feed upload remains default-closed pending production decoder/storage/retention acceptance.
- Paginated branch search returned 317 refs; open PR search returned 40. Latest closed-PR search returned 100; prior PR #357 inventory recorded 264 closed PRs as of 2026-12-26. Current closed-PR total remains NOT VERIFIED.
- Added `docs/release/BETA1-READINESS-REPORT.md`, `BETA1-BLOCKERS.md`, and `BETA1-ACCEPTANCE-MATRIX.md` on the audit branch. No product source, tests, schema, workflow or production configuration changed.
- Audit branch CI and current-main run completion remain pending. Stage 1 is not accepted; do not begin Stage 2 until exact-SHA checks and owner-controlled PR lifecycle requirements are satisfied.


## 2026-12-29 — Complete GitHub branch and PR inventory

- Full GitHub REST pagination completed: 317 unique branch refs; 65 open PRs (60 target main, 5 target non-main); 277 closed PRs (141 merged, 136 closed unmerged).
- All 65 open PR head refs exist. 199 branch refs are heads of closed PRs; 74 closed-PR head refs are absent. 53 branch refs have no associated open/closed PR head and are retained for manual review; no branch was deleted.
- Five stacked open PRs target non-main branches: #226 -> branch from merged #207; #89 -> branch from closed-unmerged #87; #62 -> branch from #61/#79; #51 -> open #50; #29 -> merged #28.
- PR #374 is 91 ahead / 1 behind main and contains #366's head as ancestor; it integrates #364/#365 and overlaps the #375 iOS workflow change. PR #346/#347, #299, #176 and #89 are heavily diverged from main and must not be merged wholesale.
- Updated release report and blocker ledger with full pagination and ancestry findings. Inventory blocker B11 is now PASS; branch cleanup remains prohibited without per-ref review.


## 2026-12-29 — Required-phone production config blocker

- Current Engine B `config.js` defaults `requirePhone=true`, but allows `INONE_REQUIRE_PHONE=false`; the production validation block does not reject this override. This can violate the owner-approved required-phone registration policy.
- Added P1 blocker B14 and changed acceptance A20 to BLOCKED. Proposed isolated fix branch: `fix/beta1-phone-required-production`; expected test: production config rejects false, development override behavior remains explicitly tested, registration E2E collects phone without using it for recovery.
- SMS remains disabled and explicitly rejected in production until a real provider exists; this is aligned with owner decision.


## 2026-12-29 — Current-main interaction coverage evidence

- Flutter mobile run 52466525286 completed Engine npm regression, Flutter analyze and Flutter tests successfully before the Android preview APK step.
- Its interaction coverage audit reports INCOMPLETE: 34/41 screens fully covered, 2 blocked, 7 not accepted; 170/181 actions mapped to named behavior tests, 3 blocked, 8 not wired/inactive.
- The workflow explicitly documents that the CI integrity gate can pass while coverage remains INCOMPLETE. Updated blocker B9 and acceptance A33 to BLOCKED; do not infer Beta 1.0 UI acceptance from green test suites alone.
- Android preview APK, iOS simulator build and FRB native Android build remain in progress on main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`.


## 2026-12-30 — Stage 1 CI completion and evidence reconciliation

- Current main remains `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`. Main Flutter mobile 52466525286, Flutter iOS 52466525273 and OpenMLS FRB 52466525266 all completed successfully.
- Audit candidate `553112ec4a4a9dc77091e7d1a08c516f587cb898`: repository integrity 52469790774, exact-SHA acceptance gate 52469790839 and P0 source validation 52469790735 all passed. P0 validation includes Backend Node, PostgreSQL integration, OpenMLS client, Rust bridge, RustSec, room-list regression, SBOM, Rust format and patched lockfile generation.
- Reconciled stale audit statuses in readiness report, blocker ledger and acceptance matrix. B10 current-main CI blocker is PASS; A03/A04/A05 and A10 are updated with completed evidence.
- Stage 1 audit inventory is complete, but Beta 1.0 is NO-GO. Open blockers include MLS runtime/device acceptance, Remove Commit scenario, secure Calls, organization-scoped purge, auth policy enforcement, incomplete UI/E2E coverage, Feed production upload, staging/backup/restore, signing and rollback.
- Final documentation updates create a new PR head; do not reuse CI results from SHA `553112ec4a4a9dc77091e7d1a08c516f587cb898` as proof for the new head. Wait for fresh exact-SHA integrity and acceptance checks before PR lifecycle decision.

## 2026-12-31 — Beta 1.0 continuation after PR #381

- Verified current `main` SHA: `5f8c5d526077fa44005253b09ee79036e5f209fc`; compare against PR #381 merge SHA is identical.
- PRs #377–#381 are merged. Their exact-head workflows passed: real OpenMLS Remove Commit, durable inbox/ACK recovery, ACK across restart, excluded-member ciphertext rejection and invalid UTF-8 recovery. Do not reimplement these fixes.
- Current-main exact-SHA workflows: P0 validation 52902973613 PASS; OpenMLS client 52902973507 PASS; Native MLS client 52902973515 PASS; Backend Compose 52902973460 PASS; Dev Container 52902973512 PASS; Email/PostgreSQL 52902973518 PASS. Flutter mobile 52902973488 and Flutter iOS 52902973506 were in progress at inspection.
- Current open PR inventory after PR #383: 66 (61 target main, 5 stacked); 320 branches and 283 closed PRs (147 merged, 136 unmerged). 55 branches have no PR-head association. PRs #382 and #383 are new documentation-only Drafts; PR #375 merged since the 2026-12-29 inventory. Full classification and ancestry evidence are in `development/BETA1-NEXT-IMPLEMENTATION-PLAN.md`.
- Organization purge source trace: server leave/purge state machine, initiated/delegated MLS coordinator, target-device tombstone ledger and native SQLCipher/key deletion executor exist. Confirmed wiring gap: `_leaveOrganization()` does not immediately invoke `_runOrganizationLifecycleBarrier()` after initiating leave. Existing server tests simulate sibling-device ACK at store level, not two independent native clients with real persistent stores. MLS attachment manifests and pending encrypted uploads are inside the isolated organization SQLCipher DB and are removed with it; applicant-owned organization-creation documents remain outside member-leave purge. External cache/push/OS-copy boundaries and physical Android/iOS acceptance remain unproven. Keep `_organizationPurgeReady=false`.
- PR #299 is diverged 252 ahead / 547 behind and non-mergeable; keep open and port only current-main-confirmed missing behavior.
- No product code, schema, security gate or production config was changed in this documentation reconciliation.
