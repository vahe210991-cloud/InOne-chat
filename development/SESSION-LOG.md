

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


## 2026-12-26 — GitHub branch/PR consolidation inventory

- Created maintenance branch `maintenance/branch-pr-consolidation-2026-12-26` from main SHA `22629af8746bb136421630038a3cb88bea955d6e`.
- Published initial inventory report: `development/reports/2026-12-26-github-branches-consolidation-audit.md` (PR #357, Draft/open).
- Inventory snapshot: 309 branch refs, 58 open PRs, 264 closed PRs. Every listed branch tip SHA and all open PR head SHAs are recorded in the report.
- Targeted exact-SHA review: #355 has 7 commits ahead / 1 behind and all three observed checks pass on its current SHA; #352 has 14 ahead / 371 behind with observed checks green; #347 has 10 ahead / 511 behind and is not mergeable; #346 has 35 ahead / 512 behind and exact-head acceptance/P0/Email-PostgreSQL/Native MLS checks fail; #299 has 252 ahead / 536 behind and historical checks pass but the branch is too stale to merge wholesale.
- Main SHA at snapshot: `22629af8746bb136421630038a3cb88bea955d6e`. Backend Compose, Dev Container, P0 and Email/PostgreSQL checks were green; Flutter iOS was queued and Flutter mobile/FRB were in progress at snapshot time.
- No old PR was closed, no existing branch deleted, and no feature merged. Do not infer redundancy from age or PR closure. Continue with full per-branch diff and SHA-specific CI review.


### 2026-12-26 — Clean integration PRs opened

- PR #358 `integration/behavioral-coverage-audit-2026-12-26` head `f1105dffc114480d8415eeda06554f8a0075e2a9`: Repository integrity PASS; exact-SHA acceptance PASS; P0 source validation still in progress (OpenMLS and PostgreSQL jobs running).
- PR #359 `integration/firebase-admin-14.7.0-2026-12-26` head `d9e80ad0216f579b301fda7ce9d041e631c19319`: Repository integrity PASS; Backend Compose PASS; Email/PostgreSQL, Native MLS, Flutter, Dev Container and OpenMLS still running; exact-SHA gate in progress.
- PR #360 `integration/flutter-action-2.24.0-2026-12-26` head `b57d360cc93404337b3b47bb48a901837aa334d0`: Repository integrity PASS; exact-SHA gate, Flutter mobile/iOS, FRB and Contact Card package checks running/queued.
- All three PRs are clean branches from main SHA `22629af8746bb136421630038a3cb88bea955d6e`; no merge until every applicable check passes on each exact HEAD.
- Source PRs #355, #323 and #320 remain open pending their replacements. No old PR was closed and no old branch deleted.


### 2026-12-26 23:31 +04 — first successful consolidation merge

- PR #358 merged successfully (squash). Merge commit/current main: `39b25b84333dea7a3d5c75fee2d2e134d5c3e1a0`.
- Exact PR head `f1105dffc114480d8415eeda06554f8a0075e2a9` passed repository integrity, exact-SHA acceptance and P0 source validation. Source PR #355 closed after merge confirmation; source branch retained.
- PR #359 remains open: Android Keystore/SQLCipher runtime smoke failed; iOS Keychain validation was cancelled; exact-SHA gate failed. Other recorded checks passed.
- PR #360 remains open: iOS WebRTC SDP fingerprint runtime smoke failed; exact-SHA gate failed. Flutter mobile, FRB generation, Contact Card, P0 and integrity passed. Same iOS smoke failed on previous main baseline, suggesting pre-existing issue but not yet proven.
- Live inventory refresh: 312 branches, 60 open PRs. No branch refs deleted. Full per-branch classification is still incomplete.
- No workflow runs found for post-squash main SHA; post-merge exact-main CI remains outstanding.


## 2026-12-27 — PR #359 closeout and targeted duplicate review

- Re-fetched PR metadata: #359 is merged (2026-12-27 03:42:37 UTC); live main is `7cae043ad278508c20c312b0ece30158a6b06a75`.
- Exact PR head `a8f4c4f46f5d648f337e27242b5159ac7522a2c2`: all 11 returned GitHub Actions workflows completed with conclusion `success`.
- PR #323 is closed, `merged=false`; changed files are only `inone-development-archive-0.6.0/engine/package.json` and `package-lock.json`. It is the confirmed dependency-update predecessor superseded by #359. Source branch retained.
- PR #360 remains open and separate. Exact head `e3f466692b063f56f0d18ede9e1ca73a60da1785` returned seven workflows, all completed successfully. Its Flutter Action v2.24.0 pin is not duplicated by #359. It is two commits behind current main; synchronize and revalidate before merge.
- PR #357 remains Draft/open. This commit only refreshes audit/continuity documentation. No other PR was closed, no branch was deleted, and no unrelated PR was modified.
- Targeted title/body searches found no additional direct firebase-admin 14.7.0 predecessor or same-purpose runtime-smoke PR. This does not substitute for the still-incomplete exhaustive branch/PR diff audit.
