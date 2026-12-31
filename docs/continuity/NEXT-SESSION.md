# Next handoff — close incomplete UI acceptance

- Complete missing runtime-backed flows in blocker B9. Current-main interaction audit is INCOMPLETE: 34/41 screens fully covered, 2 blocked, 7 not accepted; 170/181 actions mapped, 3 blocked, 8 not wired/inactive.
- Keep the distinction between CI integrity PASS and product acceptance. The workflow deliberately allows CI gate success with incomplete coverage.
- Continue monitoring main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` runs 52466525286, 52466525273, 52466525266 and PR #376 final-head P0 tests.

---

# Next execution — phone config blocker and final audit CI

- P1 blocker B14: implement `INONE_REQUIRE_PHONE=false` production rejection on isolated branch `fix/beta1-phone-required-production`, add config regression test, run Backend Node/PostgreSQL CI, and keep SMS disabled. Do not merge without exact-SHA green CI and owner-controlled approval.
- PR #376 audit branch now includes B14; fetch its latest head and wait for final exact-SHA checks. Keep Draft until CI is green.
- Current main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` has Flutter mobile/iOS/FRB runs 52466525286, 52466525273 and 52466525266 still to reconcile.

---

# Next handoff — inventory is complete, PR #376 CI is pending

- Current GitHub inventory is complete: 317 branches, 65 open PRs, 277 closed PRs. See `docs/release/BETA1-READINESS-REPORT.md` for the 53 unassociated branch refs and high-risk PR ancestry. No branches were deleted.
- Keep #374, #346/#347, #299, #176 and #89 separate until selective integration/rebase is reviewed; do not merge diverged branches wholesale.
- Continue polling current-main runs 52466525286 (Flutter mobile), 52466525273 (Flutter iOS), 52466525266 (OpenMLS FRB), and PR #376 final-head runs after this documentation commit.

---

# Next handoff — PR #376 final-head CI and Stage 1 closure

1. Fetch the current head of PR #376; after the latest evidence additions it has moved beyond the intermediate SHA `8a927a01ef16ab63168f2a22e35073917814715a`. Verify Repository change integrity and exact-SHA gate on the latest head. Initial whitespace failure was fixed; do not count the intermediate green run as final.
2. Poll P0 source validation and current-main Flutter mobile/iOS/FRB runs; capture final job-level conclusions and exact SHA. Do not transfer results between heads.
3. Keep PR #376 Draft. Stage 1 is NOT ACCEPTED until all applicable final-head checks are green and the owner-controlled merge/review gate is satisfied.
4. Stage 2 must add/execute the real Remove Commit test proving group epoch advancement and removed-member exclusion, then execute invalid UTF-8 and durable inbox/ACK crash tests on the exact candidate SHA.
5. Do not change `_organizationPurgeReady` until the separate OR-01 physical Android/iOS acceptance passes.

---

# Current handoff — PR #376 readiness audit

- Continue by fetching PR #376's current head SHA and polling all applicable GitHub Actions. The initial head `e9a2592151bcb6b2dd274ce256225acc7602d0ab` is superseded if the branch moved; use the latest exact head.
- PR #376 is Draft and must remain unmerged until exact-SHA checks pass and owner-controlled merge authorization is satisfied.
- Reconcile current-main push runs 52466525273, 52466525286 and 52466525266. Do not transfer PR #375 results to main.
- Current readiness verdict remains NOT READY. See `docs/release/BETA1-READINESS-REPORT.md`, `BETA1-BLOCKERS.md` and `BETA1-ACCEPTANCE-MATRIX.md`.

---

# Next execution — Beta 1.0 readiness audit (2026-12-29)

1. Finish current-main Actions on exact SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`: Flutter mobile run 52466525286, Flutter iOS run 52466525273, OpenMLS FRB run 52466525266. Inspect job-level outcomes and any exact-SHA acceptance gate; do not transfer PR #375 results to main.
2. Finish the audit PR `release/beta1-readiness-audit`: require Repository change integrity and all applicable exact-SHA checks to pass on the final PR head; inspect the complete diff and keep the PR Draft until accepted.
3. Complete Stage 2 only after Stage 1 is accepted: canonical MLS P1 regressions for invalid UTF-8, durable inbox/ACK ordering, Remove Commit/epoch exclusion, Key Package replay, operation_id idempotency and crash/restart recovery. Run the real Rust/MLS suites, never mocks or plaintext fallback.
4. Complete Stage 3: Android/iOS native handlers, one authenticated Rust session and refresh-token owner, SQLCipher key in protected native storage only, durable inbox/outbox, restart/offline/reconnect and two-device MLS acceptance.
5. Complete Stage 4 E2E for auth/recovery, organizations/permissions/tenant isolation, chats/groups/MLS, Feed and device revocation; use physical Android and iOS devices for final acceptance.
6. Complete Stage 5 operations: staging, environment/secret separation, fresh and upgrade migrations, backup plus actual restore, monitoring/alerts, redacted logs, reproducible signed release builds and rollback rehearsal.
7. Stage 6: compile the final acceptance/security/operations/rollback/release-note documents and recommend GO/NO-GO. Do not publish or deploy without separate explicit owner authorization.

Current source-of-truth report: `docs/release/BETA1-READINESS-REPORT.md`. Blockers: `docs/release/BETA1-BLOCKERS.md`. Acceptance ledger: `docs/release/BETA1-ACCEPTANCE-MATRIX.md`. Approved WBS v1.1 remains unchanged at baseline 42% implementation / 31% verification; do not change it without owner approval.

---

# Next execution — release readiness remediation (2026-12-27)

1. Verify exact-SHA Actions on `fix/release-readiness-remediation-2026-12-27`: Backend Node, PostgreSQL/Compose, Flutter mobile, iOS, OpenMLS/FRB, repository integrity and the exact-SHA acceptance gate. Diagnose every failure from logs and rerun on the final SHA.
2. Finish MLS acceptance: review CI build/runtime results, obtain Android/iOS physical devices, execute two-device messaging, SQLCipher restart/recovery, Welcome/Commit, offline retry, ACK ordering, revocation and purge. Do not add plaintext fallback.
3. Calls: preserve the visible call UI and fail-closed media gate. Obtain the independent cryptographer review required by `F-01-AIRK-RAK-INDEPENDENT-CRYPTO-REVIEW-BRIEF-v1.md`; only then freeze algorithms/wire format and implement native signers, identity directory, signed transcript/DTLS binding and negative/race tests.
4. Feed: complete production decoder selection, pinned image digest, codec/rendition and finite resource policy; wire isolated production worker and storage, retention/cleanup and real-host acceptance. Only after this evidence should Feed upload default activation change.
5. SMS remains explicitly excluded until a production provider exists. Keep SMS disabled; verify email fallback for recovery and ensure no path writes to the memory SMS outbox.
6. Complete SMTP, Google/Apple provider, FCM/APNs, verified deep links, backup/restore, monitoring, rollback, RPO/RTO and adversarial authorization acceptance as separately scoped work.
7. Keep WBS v1.1 unchanged. No product merge or deployment without exact-SHA checks and owner authorization.

---
# Next execution — Feed comments and likes (2026-12-23)

1. Fetch the current head of `feat/feed-comments-likes-beta1-2026-12-23`, open/update its Draft PR against live main and verify the compare is 0 commits behind.
2. Run exact-head Engine Node, PostgreSQL migration/integration, Flutter tests and static analysis. Do not claim success until the corresponding exact-SHA GitHub Actions workflows report success.
3. Diagnose failures from exact job logs, fix the source branch and rerun checks on the new SHA. Do not weaken ACL, migration, native MLS or acceptance gates.
4. Verify the migration 0053 fresh-schema and legacy-upgrade paths; test comment cursor microsecond precision, viewer/post binding and absence of account IDs; test concurrent likes and parent-post deletion races.
5. Audit whether the approved Feed comments screen is actually reachable from the active Flutter host. Do not claim UI E2E until host navigation and screen callbacks use the typed repository.
6. Keep PR Draft until exact-SHA checks and review are complete. No merge without explicit owner authorization for this PR.
7. Keep Feed production upload/decoder disabled and do not modify Chat/MLS.

Report: `development/reports/2026-12-23-feed-comments-likes-implementation.md`.

---

## 2026-12-14 — Next actions after shared add shortcut integration

1. Fetch the final PR #293 branch SHA and live `main`; verify 0 commits behind and record ahead count.
2. Inspect every exact-SHA Actions workflow: repository integrity, Flutter mobile, Flutter iOS, OpenMLS FRB, recovered P0 and exact-SHA acceptance gate. Fix all failures before any new feature work.
3. Download and inspect the exact-SHA mobile interaction coverage artifact. Confirm the SC-00, OR-01 and PR-01 add shortcuts are counted as tested; list every remaining blocked/incomplete action.
4. Continue only with source/contract-backed blockers. Do not invent D06 notification-feed, SC-05 provider verification, SR-01 people-search or GR-01/02/04 group routes. SCREEN-195 remains protected by the multi-device purge gate.
5. Add a host-level test for the shared add action only if the existing authenticated app harness can initialize real session dependencies safely.
6. Keep all 39 registry entries required; PR #293 stays Draft/open/unmerged until all exact-SHA checks and product coverage are accepted. No merge without separate owner instruction.

Report: [2026-12-14 mobile add shortcut integration](../../development/reports/2026-12-14-mobile-add-shortcut-integration.md).

---

## 2026-12-14 — After synchronization-threshold publication

1. Re-fetch live `main` before work; latest SHA at this checkpoint is `047f328e50f84267ad5d42da7b29ac3674382a7f`. The GitHub App-only rule and 200/700 synchronization thresholds are effective.
2. Re-fetch PR #293 branch `qa/mobile-interaction-coverage-2026-12-13`; latest verified sync merge commit is `7553c06652a82ae92627686b649731a92cef04d7`, with 151 commits ahead / 0 behind at this checkpoint.
3. Poll and verify every applicable Actions workflow on the live PR head. Do not reuse results from previous SHAs.
4. Confirm the OR-01 member-removal/role-dropdown test repair and SC-09 recovery-form hit-testing repair with a complete Flutter test run and inspect the coverage artifact.
5. Keep all 39 registry entries required. Resolve the 9 blocked screens and 13 not-wired actions; do not mark coverage complete while any remain.
6. Continue ST-01 push-settings and ST-03 banners/states integration. Keep SCREEN-195 leave disabled until multi-device MLS and local-device purge/acknowledgement are proven end-to-end.
7. Do not invent a D06 notification-feed API contract. Ask the owner to confirm the screen scope and approved backend contract before wiring it.
8. Implement SC-05 native provider verification, SR-01 people search and GR-01/GR-02/GR-04 group flows only against verified API contracts and actual host routes.
9. Keep PR #293 Draft and NOT ACCEPTED until all 39 required screens have complete executable coverage and all applicable exact-SHA workflows are green.

# Next-session instructions — 2026-12-13

1. Continue from live `main` at `18105224b24d15d12fcc99f34eb5ac7c9e9752a5`.
2. Feed integration closeout is complete: PRs #294 and #295 merged with all 8 applicable exact-SHA Actions green on their respective final heads. Superseded PRs #251, #254, #259 and #272 are closed; #255 and #273 are merged.
3. Do not activate Feed worker/decoder or claim Feed Beta 1.0 acceptance.
4. Proceed with canonical plan Gate 1: PROFILE-CORE-001 (own-profile contract and negative tests), then PROFILE-PRIVACY-001 and FEED-SEC-001. Keep approved privacy variant В unchanged. Do not invent public-profile visibility, block or follow rules.
5. Before new implementation, inspect the current canonical server/store/Dart contracts and exact test coverage. Add server-side negative tests before any new Feed endpoints. Run relevant tests and exact-head Actions.

# Next-session addendum — unified backend source of truth (2026-12-13)

Before backend work, use only `inone-development-archive-0.6.0/engine/` for Node.js runtime, modules, migrations, package scripts and tests. The Flutter-connected Rust MLS client is Engine B at `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/`, as resolved by `mobile/rust/Cargo.toml`. Do not run or edit `inone-engine-poc-0.6.0/` as a backend. Its old Node.js server and Engine A Rust crates are retained historical snapshots; archived lockfiles are preserved unchanged and excluded from active RustSec, dependency graph, build, test and dependency-update workflows. Verify current PR #254 Feed work and PR #271 audit before touching Feed files or shared workflows. Do not alter their branches or migration work during backend-source cleanup.

---

# Next-session addendum — PR lifecycle policy (2026-12-10)

Before creating or updating any PR, read [development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md](../../development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md). When opening a continuation PR, inspect all predecessor PRs, compare complete diffs/ancestry against live main, preserve or explicitly disposition every unique change/artifact, comment with evidence and successor links, close only fully superseded predecessors, and verify/report final states. Keep partial/unrelated PRs open. Never merge or delete branches as part of cleanup.

Publication record: [2026-12-10 report](../../development/reports/2026-12-10-pr-lifecycle-policy.md).

---

# Next-session addendum — InOne Calls architecture (2026-12-01)

Start by fetching the live main ref. Calls architecture archive is published at [development/architecture/calls/README.md](../../development/architecture/calls/README.md).

## Required reading

1. Root AGENTS.md.
2. development/AI-AGENT-MANDATE.md.
3. development/WORKING-RULES.md and development/AI-AGENT-GIT-INTEGRATION-POLICY.md.
4. development/PROGRESS-BASELINE.md (WBS v1.1 remains unchanged).
5. development/architecture/calls/README.md and all linked ADR/roadmap/workstream/contracts.
6. This current-state addendum and latest session report.

## Immediate order

1. Re-fetch current main and confirm the architecture archive files.
2. Complete a focused source audit of device identity keys, existing chat membership authorization, WebSocket infrastructure, native mobile lifecycle, and push registration.
3. Select a native WebRTC SDK only after Android/iOS compatibility, codec, background-call and E2EE API review.
4. Design and review the authenticated DTLS fingerprint-to-device-identity binding. Do not implement media until the protocol is approved.
5. Prepare a versioned owner-approved WBS addendum for Calls. Do not alter WBS v1.1 weights/percentages without this versioned step.
6. Prepare exact REST/OpenAPI and WebSocket/AsyncAPI contracts from actual backend source. Draft routes in CALLS-API-CONTRACTS-DRAFT.md are not existing routes.
7. Validate PushKit/APNs VoIP requirements separately from the existing FCM/FID message push pipeline.
8. Prototype Opus + H.264 Constrained Baseline/VP8 and adaptive video-first degradation on real Android/iOS devices.
9. Only then begin Beta 1.0 implementation in a unique task branch from the exact live main SHA, following the main-first policy.

## Release boundaries

- Beta 1.0: personal 1:1 calls only; no conference, screen sharing, recording, or tariffs.
- Beta 2.0: InOne Conference, SFU, screen sharing, recording notice and recorder trust model.
- Beta 3.0: Basic 5 / Plus 10 / Smart 25 / Enterprise 50 total participants including organizer.
- Guest admission prohibited. APNs/FCM wake-up only. Do not change MLS chat protocol.

## Current acceptance status

Architecture docs: published.
Implementation: NOT STARTED by this archive.
Tests/builds/device verification: NOT RUN.
External agents: none assigned; current mandate names ChatGPT as sole executor.
No merge or product-code change authorized by this documentation task.

---

# Next execution addendum — FEED / PROFILE (2026-11-26)

This addendum supersedes the older historical starting-SHA instructions below for FEED/PROFILE work. **Always fetch the live `main` ref first**; the latest source baseline and exact publication commits are recorded in [CURRENT-STATE.md](CURRENT-STATE.md).

## Required reading

1. [FEED / PROFILE implementation plan](../../development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md).
2. [FEED / PROFILE audit report](../../development/reports/2026-11-26-feed-profile-beta1-audit.md).
3. [Approved WBS v1.1](../../development/PROGRESS-BASELINE.md).
4. [Owner decisions](DECISIONS.md), [source of truth](SOURCE-OF-TRUTH.md), and current repository working/Git integration rules.

## Immediate order

1. Resolve `SCOPE-001`: explicitly decide whether minimum publications/feed are part of Beta 1.0 or remain Beta 2.0. Do not modify WBS v1.1, weights or percentages without explicit approval.
2. Keep owner-approved privacy variant В: preserve the existing model unchanged. Do not introduce public-by-default profiles/posts, new visibility preferences, block/follow semantics or expanded access.
3. Complete `PROFILE-CORE-001` and `PROFILE-PRIVACY-001` with backend HTTP and Flutter regression tests for own-profile auth, locale, revoked device, search relationship gate, DTO field allowlist, owner/device-bound files and room membership.
4. Do not add a public-profile endpoint or public media delivery unless the owner separately approves the required access semantics.
5. If Feed is approved for Beta 1.0, update the WBS through a versioned owner-approved change, then implement security/authorization before post CRUD, feed listing/cursors, media and interactions.
6. Run tests only on a complete, immutable PR SHA. Record exact commands, results and limitations. Test source presence is not PASS.
7. Do not restore HTML/WebView screens; production UI remains Flutter/Dart.

## Current status

- Audit plan is published in `main`; report and development index are published.
- No application code, schema, migration, workflow, configuration or Flutter UI changed during the audit.
- No tests/builds/dynamic security/production/device acceptance were run.
- The audit did not change WBS v1.1 or close implementation tasks.

---

# Next execution — post-PR #131 Beta 1.0 acceptance (2026-11-23)

Start from repository `vahe210991-cloud/InOne-chat`, `main` SHA `2430b0365ab71c60b0926b27854d17a9090e1fba`. PR #131 is already merged. Do not repeat it, do not restart the project, and do not copy Engine A code.

Current work branch: `work/mls-production-acceptance-2026-11-23` (draft PR #132), created from the exact main SHA. Continue on this branch unless it is merged by owner approval. No main merge is authorized.

## Immediate execution order

1. **Finish exact-SHA CI verification.** The GitHub REST run list now exposes all nine push workflows for main SHA `2430b...`: eight completed PASS, including OpenMLS FRB generation and its iOS native-assets compile. Native MLS validation has four passing jobs plus an iOS Keychain target job whose first attempt was cancelled. A targeted rerun is queued. Recheck these two jobs, inspect logs if the rerun fails, and do not substitute PR #131 head results for merge-SHA results. The exact-SHA acceptance gate is PR-only and N/A for main push.
2. **Validate the current PR #132 code.** Run Rust formatting/checks and the canonical MLS client suite, especially `process_crash_at_welcome_transaction_boundaries_preserves_atomic_join`. Then run Native MLS, OpenMLS client, FRB generation, Flutter mobile/iOS and exact-SHA acceptance. Current audit branch commits have no confirmed test results yet.
3. **Complete P0 Issue #1.** Review Welcome transaction implementation and its child-process SQLCipher tests. Add remaining tests for outbound Commit server-accepted/response-lost reconciliation and Flutter/native ACK lifecycle. Document the default SQLite journal mode; do not claim WAL coverage unless WAL is explicitly enabled and tested. Keep issue open until every write boundary is proven.
4. **Complete P1 regressions.** For #5, run the new malformed-UTF-8 → valid-message same-room regression added on PR #132; confirm it passes and yields no desync. For #9, run the new real `sync()` TCP-proxy 401/403/404 regression added on PR #132 and assert no RecoveryRequired. For #6, verify Flutter/native ACK lifecycle on restart. For #114, prove current production FFI stays on canonical Engine B. Do not close any issue on source inspection alone.
5. **Prepare two-device physical acceptance.** Use a real Android device and a real iPhone, with distinct identities and fresh installs. Execute the full matrix in the post-PR131 audit report. Record OS/build/device identifiers, timestamps, exact SHA and PASS/FAIL. CI emulator/simulator runs are not physical acceptance.
6. **Push live smoke.** The production Firebase Admin sender and encrypted PostgreSQL outbox already exist. Provision project identity and independent push encryption key through the secret manager; run `npm run test:push:live`, then verify real FCM delivery and iOS FCM→APNs display on devices. Never commit provider secrets or log FIDs.
7. **Recovery links.** Keep `inone://recovery/confirm` as the Beta custom scheme. Test Android/iOS intent registration, explicit confirmation, expired/reused tokens and device recovery. Do not create Universal/App Links until the owner provides the production domain and signing identifiers.
8. **Infrastructure.** Execute backup/restore on a production-like PostgreSQL + object store environment; record that DB and files are separate snapshots. Validate migrations, HTTPS/proxy, SMTP/domain/SPF/DKIM/DMARC, monitoring, secrets and operational runbook. Docker Compose acceptance is not production readiness.
9. **Reconcile old PRs without merging or closing them.** Compare current main with #127/#87/#89/#90/#124/#116/#117/#125/#94/#129/#110/#97. Port only a demonstrably unique required change after reviewing its diff; never merge stale branches wholesale.
10. **Refresh docs and percentages** after tests finish. Keep WBS v1.1 unchanged and `INONE_MLS_NATIVE_ENABLED=false` by default until separate owner permission.

## Known verified facts at handoff

- PR #131 merged at main SHA `2430b0365ab71c60b0926b27854d17a9090e1fba`.
- PR #131 head `984d9e2afa6734ac14269fdee6ad787df84b123b`: 19/19 individual check jobs PASS. On main merge SHA `2430b...`, eight of nine push workflows are complete PASS, including OpenMLS FRB generation and iOS native-assets compile; the Native MLS iOS Keychain target rerun is QUEUED after a cancelled first attempt.
- Production mobile Rust dependency is canonical Engine B at `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`.
- FCM sender and server push worker are implemented; live provider/device delivery is not accepted.
- Recovery custom scheme is configured in generated Android/iOS projects; production association links are not configured.
- Physical two-device acceptance has not been performed.
- Issues #1, #114, #6, #5 and #9 remain open.
- Current engineering estimates: implementation 90%, verification 73%, release readiness 58%. Recommendation: NOT READY.

# Historical handoff — P2 Push and Profile (2026-11-20)

Continue on `audit/p2-push-profile-2026-11-20`. Read [the P2 audit report](../../development/reports/2026-11-20-P2-push-profile-audit.md) first. A2 is already merged; do not repeat it.

1. Obtain the owner's explicit list of editable Beta 1.0 profile fields. Do not invent a generic profile update route or add avatar/phone mutation without an approved contract.
2. Select and pin the Flutter/native FCM + APNs integration; record platform configuration requirements without committing credentials.
3. Implement typed push registration/unregistration and token-refresh lifecycle in Flutter, using the current authenticated device session.
4. Connect ST-01 to real permission/token/device state and remove gallery/test placeholders from the production path.
5. Wire a production push sender using protected configuration; preserve minimal payloads, device/room authorization, invalid-token cleanup and logout/revocation cleanup.
6. Add/update regressions and run Node, PostgreSQL, Flutter analyze/tests, Android and iOS checks on one exact final SHA.
7. Update the report/session log and only then prepare a PR for review. No merge until exact-SHA checks pass and owner authorization is explicit.

Current status: audit complete; implementation not accepted. Push mobile/provider integration BLOCKED; profile editing BLOCKED pending owner scope. No tests were run during the audit.

---

# Next execution — A2 FRB reconciliation (2026-11-19)

Continue on `feature/a2-frb-reconciliation-2026-11-19`, created from `main` at A1 merge SHA `c939634288db1e7105cfe8d6a7182d4469da1dc4`. Read [the A2 audit report](../../development/reports/2026-11-19-A2-frb-reconciliation-audit.md) first. Do not repeat A1 or modify `INONE_MLS_NATIVE_ENABLED` / release gate.

1. Re-fetch A1 post-merge runs #44519837539, #44519837547 and #44519837614. Require `conclusion: success` for each; on failure fetch the failing job logs and isolate the exact cause.
2. Reconcile PR #90 and stacked PR #94 with current main. Both are 30 commits behind and change Rust session API, Dart adapter/interface, lockfiles and FRB workflows. Do not overwrite their work; rebase/review the exact diffs before editing overlapping paths.
3. Obtain the generated artifact from a successful clean-checkout FRB run. Inspect generated `session.dart`, `frb_generated.dart`, Rust `frb_generated.rs`, hook and lockfiles. Replace expected-name assumptions in the report with verified generated symbols and types.
4. Normalize generation around an immutable source SHA, pinned toolchains and enforced lockfiles. Align integrate flags and produce a checksum manifest; run generation twice from clean workspaces and require no unexplained diff.
5. Add contract regression coverage for the Rust-to-generated-Dart-to-adapter contract, then run Rust host tests, Flutter analyze/tests, Android native build + Keystore smoke, and iOS device/simulator builds on one exact final SHA.

A2 is NOT ACCEPTED until every criterion in the owner request is satisfied. No merge without separate owner approval. Keep Beta 1.0 WBS v1.1 unchanged (42% implementation / 31% verification) and native MLS disabled.

---

# Next execution — continue screen/API integration (2026-11-12)

Read first:
1. `development/reports/2026-11-12-historical-test-evidence-baseline.md`
2. `development/reports/2026-11-12-screen-api-integration-and-bridge-ownership.md`
3. `development/reports/2026-11-12-A1-engine-tree-drift-audit.md`
4. Stage 3 API/backend audit and Stage 4 single-executor report.

Continue from branch `feature/beta1-screen-api-integration-2026-11-12`; do not restart A1 or broad source inventory.

Immediate steps:
1. On an authorized Node runner, execute `node scripts/audit-screen-api-contracts.mjs`, `node scripts/check-mobile-bridge-ownership.mjs`, and focused backend tests. Record exact SHA and output.
2. Run Flutter analyze/tests, especially registration ticket and screen-scoped bridge tests.
3. Run focused CH-01 tests and Flutter analyze/tests; the typed repository, response validation, ready-gated bridge dispatch and safe HTML data binding are already implemented.
4. Build Flutter-to-live-Node integration test so a bridge-triggered request is observable at backend receipt. Do not claim all 31 screens are connected until each screen's API path is dispatched and tested.
5. Continue route-by-route for organization requests, recovery/provider auth, search, push and MLS chat with explicit DTO and authorization checks.

No merge without owner approval. Keep `INONE_MLS_NATIVE_ENABLED=false`; Stage 4 blocked; WBS v1.1 unchanged.

---

# Immediate next steps — 2026-11-09 12:11 Europe/Tallinn

1. Run Flutter CI independently on post-import PR #36 head `cb09a4058719576df6d589f1f8b59be517b592b5`; verify the exact candidate SHA.
2. Review PR #36 and keep it draft/open until the owner explicitly authorizes merge. Do not merge automatically.
3. Integrate the imported UI package with the native Flutter WebView/runtime loader and prove an approved screen renders on Android and iOS.
4. Verify navigation and typed bridge events against actual Flutter handlers; map each screen action to a documented API contract and existing backend handler.
5. Resolve missing/uncertain API contracts (including CH-02 room events), then perform visual parity, security and physical-device E2E acceptance.

Latest evidence: [CI run #42586579987](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42586579987), input SHA `478cad39bc39e8002e55293e3015e72b68e26c8c`; post-import branch head `cb09a4058719576df6d589f1f8b59be517b592b5`. Full report: [2026-11-09-1211-ui-archive-import-ci.md](../../development/reports/2026-11-09-1211-ui-archive-import-ci.md).

---

## Immediate next step — open and verify the Codespaces workspace (2026-11-08)

The owner selected GitHub Codespaces. A draft devcontainer is on branch `feat/beta1-full-screen-api-harness` (PR #28). Before further source edits:

1. Open the repository in GitHub and create a Codespace on branch `feat/beta1-full-screen-api-harness`.
2. In the terminal, run:
   ```sh
   git status --short --branch
   git log -1 --oneline
   git remote -v
   git branch -a
   git submodule status
   git rev-parse HEAD
   ```
3. Confirm the checked-out HEAD equals the latest PR head and that the full repository, required refs, submodules and LFS objects are available. If any are missing, stop and document the exact gap.
4. Validate `.devcontainer/devcontainer.json` and `.devcontainer/docker-compose.yml`; build the app/db services and inspect container logs. The configuration has not yet been run.
5. Verify PostgreSQL readiness, backend migrations, `/healthz` and `/readyz`; record exact outputs and test commands.
6. Inspect the latest Flutter Actions failure at `flutter analyze` and fix it only from the complete Codespaces clone. Latest run at handoff: [#42509620990](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42509620990), then in progress.
7. Audit the 34 route declarations against actual backend handlers and response schemas. Do not count a route declaration as a connected screen. The requirement remains at least 10 live, authenticated, response-verified screens.
8. Keep PR #28 draft/open; do not merge until full CI and the required integration evidence pass.

Current branch at handoff: `bf6806cb669220addf3771ad458ebfa5a30357fa`. Codespaces guide: [CODESPACES_TEST_ENVIRONMENT.md](../../docs/CODESPACES_TEST_ENVIRONMENT.md). Session evidence/blocker: [SESSION-LOG.md](../../development/SESSION-LOG.md).

# InOne — инструкция следующему чату / исполнителю


> **НОВАЯ ТОЧКА ПРОДОЛЖЕНИЯ — 08.11.2026:** P0 уже закрыт и объединён в `main` через PR #25; merge commit `97024ab03ce9583e298ee946f3679565007405ca`. Не повторяй восстановление P0 и не проси владельца повторно присылать бандл. Все 6 CI jobs прошли на PR head в [run #124](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42496739362) и повторно на merged `main` в [post-merge run #134](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42503694744). Сначала прочитай [P0 closure report](../../development/recovered-source/P0-CLOSURE-2026-11-08.md) и [ARTIFACT-RETENTION](../../development/ARTIFACT-RETENTION.md). Следующий отдельный продуктовый этап — восстановление/проверка Flutter Beta 1.0 source, native Android/iOS MLS integration, secure key storage, durable on-device message storage и device E2E. Старые инструкции ниже — исторические и не должны переоткрывать P0.



> **НОВАЯ ТОЧКА ПРОДОЛЖЕНИЯ — 08.11.2026:** P0 уже закрыт и объединён в `main` через PR #25; merge commit `97024ab03ce9583e298ee946f3679565007405ca`. Не повторяй восстановление P0 и не проси владельца повторно присылать бандл. Все 6 CI jobs прошли на PR head в [run #124](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42496739362). Сначала прочитай [P0 closure report](../../development/recovered-source/P0-CLOSURE-2026-11-08.md) и [ARTIFACT-RETENTION](../../development/ARTIFACT-RETENTION.md). Следующий отдельный продуктовый этап — восстановление/проверка Flutter Beta 1.0 source, native Android/iOS MLS integration, secure key storage, durable on-device message storage и device E2E. Старые инструкции ниже — исторические и не должны переоткрывать P0.


**Точка продолжения:** 2026-11-08 08:25 (UTC+3)

Прочитай сначала [README](README.md), затем [CURRENT-STATE](CURRENT-STATE.md), [DECISIONS](DECISIONS.md), [SOURCE-OF-TRUTH](SOURCE-OF-TRUTH.md). Не проси владельца пересказывать историю или присылать артефакты, пока не проверил общую Library.

## Приоритет 0 — восстановить точный исходный код

1. Проверить Library `/InOne` на текущие bundle/zip/patch артефакты; искать более новые версии, чем перечисленные в SOURCE-OF-TRUTH.
2. Найти способ получить реальные байты этих файлов в рабочее окружение. Предыдущая ошибка materialize должна быть диагностирована, а не обходиться просьбой к владельцу.
3. Для каждого Git bundle выполнить `git bundle verify`, `git bundle list-heads`, сохранить SHA-256.
4. Импортировать bundles в изолированный git repository/worktree. Не делать force-push, не заменять refs, не сбрасывать main.
5. Сравнить все P0 bundle heads, исходные ветки, ancestry, merge-base и diffs; отдельно сравнить UI zip r2 и предыдущую версию.
6. Определить canonical P0 branch и UI branch на основании commit graph + содержимого + patch sequence, а не по одному только времени файла.
7. Сверить патчи 016–020 и session patch: какие уже применены, какие нет, нет ли дублирования/конфликтов.
8. Создать точный manifest: source SHA-256, refs, commit SHA, список patch IDs и diff summary.

## Приоритет 1 — опубликовать код и запустить CI

1. Использовать обычный Git transport из локального клона с сохранением истории. Не создавать искусственный snapshot commit поверх main.
2. Опубликовать точную canonical branch под новым уникальным remote ref, если такого ref нет. Сначала проверить remote refs и ancestry.
3. Создать PR в согласованную target branch. Не merge до прохождения checks.
4. Добавить GitHub Actions workflows для Node 22, PostgreSQL 16, Rust 1.91 и Flutter stable. Pin versions; сохранять logs/artifacts.
5. Запустить полный Node suite; PostgreSQL migration clean-install + upgrade + test:db; Rust fmt/check/test; Flutter pub get/analyze/test.
6. Если connector не умеет передавать bundle bytes или запускать нужный транспорт, явно зафиксировать блокер и найти доступный поддерживаемый механизм. Не изображать GitHub API file writes как импорт Git history.

## Приоритет 2 — закрыть интеграционные блокеры

- Android и iOS native handlers для `mobile-mls/mls-client`.
- Rust FFI/library packaging для обеих платформ.
- Keychain/Keystore-backed secure DB key provider.
- Durable local message store.
- ACK только после локальной persistence transaction; idempotent eventId.
- Send/receive/offline/restart/outbox/revoked-device/epoch-outdated tests на реальных Android/iOS устройствах.
- Пока перечисленное не готово, MLS send/decrypt остаются fail-closed. Не включать plaintext fallback.

## Приоритет 3 — Beta 1.0 release gate

- Auth: registration, email confirmation, login, approval/waiting, recovery, refresh rotation.
- Organization isolation/permissions.
- Rooms/messages and durable MLS send/receive.
- Device restart and offline recovery.
- Flutter widget tests + Android/iOS device tests.
- Security, regression, load checks; release build and rollback/backup plan.

Tasks, Calendar, Cindy не добавлять в Beta 1.0 без нового решения владельца.

## Ежедневный формат отчёта владельцу

Коротко, 2–3 абзаца:
1. Что фактически сделано (commit/PR/run URLs).
2. Что проверено и что заблокировано (PASS/FAIL/BLOCKED/NOT RUN; не путать authored tests с executed tests).
3. CTO-рекомендация и следующий шаг.

Проценты:
- Сохранять baseline из CURRENT-STATE.
- Изменять процент только после сравнения объёма работ и объяснять изменение.
- Всегда показывать implementation % и verification % отдельно.
- Не считать старый архивный CI как проверку текущего кода.

## Завершение каждой сессии — обязательный чек-лист

- [ ] Код сохранён в Git commit, branch и SHA записаны.
- [ ] Тесты перечислены с точными командами и результатами.
- [ ] Непройденные проверки обозначены BLOCKED/NOT RUN.
- [ ] CURRENT-STATE.md обновлён.
- [ ] SOURCE-OF-TRUTH.md обновлён при добавлении/замене артефактов.
- [ ] NEXT-SESSION.md содержит конкретную следующую задачу.
- [ ] README.md и журнал обновлены.
- [ ] Ссылки PR/Actions/commit добавлены, если они существуют.

Никогда не заканчивать сессию так, чтобы следующий чат должен был восстанавливать контекст только из памяти предыдущей модели.

## Update after the 2026-11-08 recovery attempt

- The Library inventory confirms that the P0 bundles, backend MLS session ZIP, Beta 1.0 UI/API ZIP r2, and curated design-system HTML exist. Raw-byte materialization/read is currently denied by the Project Files layer; see [RECOVERY-ATTEMPT-2026-11-08](RECOVERY-ATTEMPT-2026-11-08.md). Do not repeat the same materialize call blindly or ask the owner to upload existing artifacts.
- Re-check available file/source connectors and authorized export routes; if none can provide the existing bytes, explicitly identify the missing capability before considering a controlled source reconstruction.
- Re-check GitHub refs before further writes. The audit branch head observed this session was `a07815227ecf004628f5b3b94154a4f16de8d1bd`; it is not the current P0/UI source.
- Beta 1.0 database decision is now explicit: independent InOne DB/backend; shared InOne+Propo DB deferred to the next beta. Follow [ADR-011](ADR-011-BETA1-INDEPENDENT-DATABASE.md).
- Immediate user-visible objective remains a runnable Beta 1.0 build, not additional planning documents. Once source bytes are available, prioritize importing and running the Flutter app and backend locally, then produce an installable test build as soon as the native MLS/security gates permit.
## Latest recovery progress — 2026-11-08

- Draft PR [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) preserves readable Library patches 016–020 and the P0/MLS/Beta 1.0 reference documents on branch `recovery/source-artifacts-2026-11-08`. It is not product code and is not merged.
- Read-only compatibility audit proves patches 016–019 do not match the archived GitHub 0.6.0 source; Patch 020 targets a missing Rust test file. Do not apply this patch stack to that archive.
- Library contains no standalone `.dart`, `pubspec.yaml`, or `.arb` files. The Flutter Beta 1.0 app source is only in the inaccessible UI/API ZIP r2.
- Continue searching for an authorized way to export the existing Library bundle/ZIP bytes. If not possible, do not pretend the 0.6.0 archive is a substitute. Keep main unchanged until exact source import is possible.

## Mandatory development workspace handover — 2026-11-08

- Before any work, read `development/README.md`, `WORKING-RULES.md`, `BASELINE-2026-11-08.md`, `HANDOVER-CHECKLIST.md`, and `SESSION-LOG.md`.
- Follow the full-repository copy/work/return protocol in `development/WORKING-RULES.md`. All meaningful deliverables must be committed to GitHub; no model-memory/local-only dependency.
- The owner-provided P0 Wave 3 bundle is verified: SHA-256 `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`, ref `engine/p0-wave3`, HEAD `a7f60b6fdc969941e4354a117e17d32bfc951fb9`, complete five-commit history. It has no shared commit with GitHub main.
- PR [#18](https://github.com/vahe210991-cloud/InOne-chat/pull/18) is a patch-based validation/import path. Fetch live workflow status; do not claim checks passed until verified. It does not import the original Git ancestry.
- Preserve the full original bundle and `ARCHITECTURE-MAP.md` in GitHub using a supported binary/Git transport or approved artifact storage; verify hashes. Do not treat the compressed patch as a complete archive.
- Then verify whether the applied-source branch was created by CI. Open a separate source-code PR only from that verified branch.
- Next product priority: locate/recover the actual Flutter Beta 1.0 source (not present in the P0 bundle), restore it into GitHub, connect the native MLS bridge securely, and produce a testable Android build as soon as the release gates allow.
- Keep Beta 1.0 independent from Propo's operational database. Shared DB remains deferred.


## PR #18 CI correction — 2026-11-08

- Initial workflow run [42453233555](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42453233555) failed: Node suite 364/365, missing `client-reference/biometric-client.mjs`; PostgreSQL and Rust stages skipped.
- Exact file restored from bundle base commit `ea3b49ae9cdf1670a1b7499d4b5e608ee22fe1e9`, blob `b03e72fe33c79e6b261d980bc86459babf03b388`, to PR #18 in commit `04a490e9a01cf7523fb45205a8077f5f357c2658`.
- Workflow path filter update committed as `762e3eca8ccb2e34965441114cc29b63083aa0f9`. Verify a new Actions run for this exact head; it was not visible at the last check.
- Re-evaluate full source-tree completeness: matching only the eight modified files did not prove the archived base was a complete match. Do not publish or merge the source branch until all validation steps pass.
- Full original bundle bytes are still not stored in GitHub. The connector does not expose a binary Git/LFS upload route; use approved durable artifact storage or authenticated Git transport when available. Do not claim the patch file is a full bundle.


## Current live check status

- PR #18 corrected head `762e3eca8ccb2e34965441114cc29b63083aa0f9`.
- Duplicate validation trigger PR [#19](https://github.com/vahe210991-cloud/InOne-chat/pull/19) created from the same head. Keep #18 as the primary PR; close #19 after verification.
- Runs [42454943853](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42454943853) and [42455077322](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42455077322) were in progress at last check. Node suite running; PostgreSQL/Rust not yet run.


## Next CI checkpoint

- The 368/369 failure in runs #42454943853/#42455077322 was due to missing original biometric vector fixture. A labelled replacement fixture is committed in PR #18; local crypto verification passed.
- Current run [42457009510](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42457009510) must be inspected through every stage: Node, room-list, PostgreSQL, OpenMLS, Rust.
- PR #19 closed as superseded. PR #18 remains unmerged.
- If tests reveal more absent unchanged files, compare against exact bundle base and restore with provenance; do not silently manufacture artifacts or claim the full source tree matches.


## Exact-source correction

- The original biometric vector fixture was found in the root archived client-reference directory and copied to the engine-relative test path. Exact blob SHA: `5a00755946219df2527591f00058a19d167c7811`.
- Latest PR #18 head is `c9eaf6e198d1b65549220d3742b5190d7bbc1a39`; run [42457116231](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42457116231) queued.
- The generated replacement fixture was superseded before acceptance; use the exact restored source file only.


## Mobile source boundary — confirmed by full tree audit

- Main recursive tree SHA `89ba83a4cbd06b648cba8ea5a7c529bfd91285e7`, 602 entries, confirms no full Flutter app. Only a Dart organization API reference package exists and its README says unverified/no Flutter screen.
- Checked other active branches: no Flutter app found.
- Do not claim Beta 1.0 is buildable from current GitHub tree. Obtain/import original Flutter UI/API ZIP and design system; then validate on real Dart/Flutter toolchain.
- See `development/REPO-AUDIT-2026-11-08.md`.


## P0 publish branch correction

- Workflow now copies the exact restored biometric client and vector fixture from the PR head into the clean main-based recovery branch before patch application. Commit `e0a8c08ddf68864963c3f8a65ba16a0612381e39`.
- Check run [42457297299](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42457297299) through every step. The older run #42457116231 does not validate the publish correction.


## Original P0 bundle status correction

- The uploaded ZIP is present in the active runtime and its inner bundle was verified complete with `git bundle verify`: 5 commits, P0 HEAD `a7f60b6fdc969941e4354a117e17d32bfc951fb9`, base `ea3b49ae9cdf1670a1b7499d4b5e608ee22fe1e9`, 240 base blobs.
- Preserve checksums from `development/recovered-source/README.md`. Binary still not in GitHub; base64 blob API exists but current tool bridge cannot transfer mounted bytes to it. Do not claim it was uploaded.


## P0 validation current blocker

- Latest completed validation run #42457297299: Node 369/369 and room regression 2/2 passed; PostgreSQL 42/43 passed. The only DB failure was pg_dump/pg_restore client version mismatch against PostgreSQL 16 service (`transaction_timeout`).
- Workflow pinned to Ubuntu 24.04 + PostgreSQL client 16 at commit `0e13b9726c5fcbecfdb8a9a45b05d4bb6eb02863`.
- Inspect fresh run [42457594088](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42457594088) and require PostgreSQL, OpenMLS, Rust, and publish job to pass.
- No merge yet.


## Latest continuation instruction — P0 only (2026-11-08)

Do not follow the older instruction above to wait for a published applied-source branch: it now exists. Start from [P0-GITHUB-RECOVERY-STATUS-2026-11-08.md](../../development/recovered-source/P0-GITHUB-RECOVERY-STATUS-2026-11-08.md).

1. Fetch current refs and verify `recovery/p0-wave3-applied` HEAD before editing. Last checked SHA: `7ebdeac8b322d7a1fe0b26add039f48b5f9f776f`.
2. Continue only on P0. Do not start Flutter UI wiring, auth feature work or other Beta features.
3. Complete the 240-file original bundle blob-hash audit; path-count parity is not blob-hash parity.
4. Verify the six substantive changed engine files and five added P0 tests against the exact bundle/patch provenance.
5. Preserve a pre-format source hash manifest, then apply rustfmt in a separate formatting-only commit. Re-run all CI checks on the exact resulting SHA.
6. Require Node, room regression, PostgreSQL, OpenMLS, Rust bridge and formatting checks all green before P0 acceptance.
7. Keep PR #22 draft/open and do not merge until the source-integrity and CI gates are accepted. Do not modify `main`.
8. Keep the original bundle archive limitation visible: its checksum/provenance are known, but the binary itself is not yet retrievable from GitHub as a committed archive.

Latest exact-head evidence: [push run 42465804591](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42465804591) and [PR run 42465808297](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42465808297). Overall status is FAIL due to rustfmt only; the functional suites listed in the status report passed.


## Mandatory approved WBS and current UI stage — 2026-11-09

Before any work, read [AGENTS.md](../../AGENTS.md), the full [AI agent mandate](../../development/AI-AGENT-MANDATE.md), and the full [owner-approved progress baseline](../../development/PROGRESS-BASELINE.md). The WBS is approved and immutable without a new owner decision. Current UI stage is Beta 1.0 UI-01 through UI-06; continue from [UI integration report](../../development/reports/2026-11-09-1015-ui-integration-start.md) and branch `feat/beta1-ui-source-integration`. The owner-provided Ui.zip has been checksum-verified locally; its full binary/source package is not yet confirmed uploaded to GitHub. Do not claim import complete until remote files/checksums are verified.


## Current next-session instructions — Beta 1.0 Stage 4 (2026-11-11)

**Execution ownership:** ChatGPT is the sole developer/executor. Do not prepare or delegate tasks to an external agent unless the owner explicitly instructs otherwise.

**Scope:** Beta 1.0 only. Keep the approved WBS v1.1 weights and baseline unchanged.

1. Start from the latest PR #45 head; read `development/WORKING-RULES.md`, `development/PROGRESS-BASELINE.md`, `docs/continuity/CURRENT-STATE.md`, `docs/continuity/DECISIONS.md`, and `development/reports/2026-11-11-stage-4-single-executor-progress.md`.
2. Resolve GitHub Actions runner allocation. The latest OpenMLS and FRB jobs failed before their first step with runner_id 0 and empty step arrays. Do not infer a billing, policy or source-code cause without evidence.
3. Design and implement an atomic or recoverable persistence boundary between OpenMLS ratchet-state mutation and durable inbox persistence. Add crash injection, app restart and duplicate-delivery regressions.
4. Execute Rust/OpenMLS tests, FRB generation, Flutter analyze/tests, Android APK + Keystore runtime test, iOS device/simulator builds and signed iOS Protected Keychain runtime test.
5. Keep `INONE_MLS_NATIVE_ENABLED` false until all platform and security gates pass. No plaintext or Megolm fallback.
6. Run the complete required matrix on one exact final SHA. Record commands, results, logs and artifacts. A skipped or unexecuted test is not a pass.
7. Do not merge PR #45 or claim Stage 4 accepted until all required checks are green. Owner approval is required.
8. Do not recalculate Beta 1.0 progress or alter WBS weights without verified evidence and owner-approved scope.

Report: `development/reports/2026-11-11-stage-4-single-executor-progress.md`.


## Additional Stage 4 verification tasks — 2026-11-11

- Verify the one-connection transaction-backed OpenMLS provider compiles and passes its rollback/commit regression.
- Add/run process-kill crash/restart coverage around `process_and_persist_incoming`; prove ratchet state and inbox remain consistent.
- Add/run restart coverage for a server-accepted invite/revocation commit when the process terminates before local merge.
- Verify `clear_pending_commit` behavior on OpenMLS 0.8 with the rejected-commit regression.
- Verify that invite/revocation server errors clear pending commits without advancing local epoch.
- Execute full Rust/OpenMLS, FRB, Flutter, Android Keystore and signed iOS Protected Keychain matrix on one exact final SHA. Current GitHub Actions jobs still fail before runner allocation; no tests have executed.


## Additional recovery checks — 2026-11-11

- Test Welcome ACK retry after local group commit and process restart; verify the same Welcome is not processed twice.
- Test SQLCipher resume with an absent platform key; assert that no replacement key is generated.
- Test new-session initialization failure after key creation; verify both database artifacts and the newly created key are cleaned.
- Test DB/key mismatch through every session-creation entrypoint (`connect`, `connect_with_session`, `connect_with_approval`).


## Current execution instructions — Beta 1.0 / Stage 4 — 2026-11-11

- Work as the sole ChatGPT executor. Do not assume or assign an external agent; owner will notify if one becomes available.
- Current product stage is Beta 1.0. Use approved WBS v1.1 only; do not include Beta 2.0/future scope in current acceptance.
- Current PR #45 head: `84248642e05e03c976a6f8d0eae0a9ab03a64765`.
- Review and verify the latest source changes: undeclared Rust identifier correction, duplicate pubspec dependency removal, retryable Android/iOS secure-store initialization, retryable Android JNI context, HTTPS/local-debug origin validation, disabled redirects, and associated regression tests.
- Current CI #42981617948 (OpenMLS) and #42981617913 (FRB) failed before any retrievable step summary; logs returned BlobNotFound. iOS dependent job skipped. Flutter mobile #42981617907 skipped by branch condition. Do not infer the root cause.
- Local environment currently has no Rust/Cargo/Flutter/Dart/Xcode. Do not claim local tests. Obtain an executable GitHub Actions runner or another owner-authorized build environment before declaring any test result.
- Continue code review and implement tests for: transaction-backed OpenMLS storage rollback/commit; incoming ratchet+inbox atomicity under process crash; duplicate delivery after restart; Welcome ACK retry after local durable join; server-accepted invite/revocation commit recovery after crash before local merge; missing SQLCipher key fail-closed; key/database mismatch; logout cleanup.
- Verify Android Keystore and iOS Protected Keychain runtime behavior, signed iOS build and Android runtime smoke tests.
- Keep `INONE_MLS_NATIVE_ENABLED=false` until all required platform and security checks pass.
- No merge of PR #45 without complete green required matrix on one exact final SHA and owner approval. Do not update Beta 1.0 progress percentages until WBS criteria have accepted evidence.

Report: `development/reports/2026-11-11-stage-4-single-executor-progress.md`.


## Additional next-session tasks — credential handling

- Verify Rust login/approval response zeroization tests and ensure all response branches zeroize.
- Verify Flutter login callers only receive sanitized maps and no screen/log exposes tokens, one-time codes or poll secrets.
- Verify request body buffer cleanup and bearer-header removal do not break IOClient/MockClient or retries.
- Run full Rust/OpenMLS and Flutter test suites on the exact current PR head `6e56671b632c993ebd15735caf5001ad2662012a`; current workflows have no step summaries or log URLs.


## Historical P0 parity implementation checklist — ported, verification pending

The following invariants have been ported into the active `inone-engine-poc-0.6.0/mobile-mls/mls-client` while preserving SQLCipher/platform-key architecture. The next task is verification, not re-porting:

1. F1: durable Welcome receipts, duplicate handling, quarantine and ACK retry after restart.
2. F4: membership journal, exact staged-Commit fingerprint, idempotent replay and safe rebase.
3. F5: event identity/epoch validation before processing/marking.
4. P0.3: room-scoped WaitingForCommit, Commit quarantine and sticky RecoveryRequired.
5. KeyPackage claim/replay: durable claim intent, claim IDs, server reservation replay.
6. Adapted regression sources are present in the active mobile client; test execution remains unverified.
7. Preserve secure storage, token zeroization, HTTPS and no-redirect hardening.
8. Execute the complete CI and Android/iOS runtime matrix on one final SHA. No acceptance until green.

Reference files:
- `inone-development-archive-0.6.0/engine/mobile-mls/P0-ACCEPTANCE-MAP.md`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/tests/welcome_receipt_recovery.rs`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/tests/membership_journal.rs`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/tests/waiting_for_commit.rs`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/tests/commit_quarantine.rs`


## Next session — Beta 1.0 Stage 4 verification gate (2026-11-11)

1. Start from PR #45 branch `feature/stage-4-native-mls-runtime-2026-11-11`, latest recorded HEAD `df53ff48a42d9b9ca1dc7b19f049f8f3b05585a6`. Re-fetch PR head before any work.
2. Read `development/reports/2026-11-11-stage-4-native-mls-hardening-progress.md` and this continuity file set.
3. Do not assume any test passed. Latest OpenMLS #42986269774 and FRB #42986269879 failed without step summaries/logs; Flutter job #42986269746 was skipped. Obtain usable logs or restore CI observability before diagnosing.
4. Do not start an external agent; owner has specified that ChatGPT is the sole developer until further notice.
5. Do not weaken tests or remove checks. Fix only causes confirmed by actual logs.
6. Run full mls-client integration suite against P0 engine; run FRB codegen, Rust bridge tests, Flutter analyze/tests, Android build/emulator runtime, iOS build and signed protected-Keychain runtime when signing secrets are available.
7. Record exact final SHA, test counts and run links. A skipped platform test is not PASS.
8. Keep refresh-token rotation and SQLCipher key in Rust/native secure storage; preserve fail-closed behavior and no plaintext fallback.
9. Keep Beta 1.0 WBS v1.1 baseline unchanged until evidence-based acceptance; do not work on Beta 2.0.
10. Do not merge PR #45 or #46 without owner approval.


## Current next-session instructions — Beta 1.0 Stage 4 — 2026-11-11 (supersedes earlier heads)

1. Work as ChatGPT sole executor. Do not create or assume an external-agent workstream.
2. Active stage is Beta 1.0. Preserve approved WBS v1.1; do not include Beta 2.0 scope or change percentages.
3. Re-fetch PR #45 before editing. Latest verified branch head at this entry: `56102098427b8853b746b94d8c073c5aa97d0c2c`. PR remains OPEN/Draft.
4. P0 parity porting is complete at source level; do not re-port F1/F4/F5/P0.3 or claim their tests passed. Six active regression files are blob-identical to accepted archive files; execute them on the final SHA.
5. Review the new local-purge fallback in `mobile/rust/src/api/session.rs` (commit `4670646558723ae5b33eeffdaa105f3a6df209ed`) and execute its regression when a runner is available.
6. The FRB workflow now defaults to read-only; generated outputs are committed by a separate allowlisted write job; a final-SHA job reruns Rust/OpenMLS, Flutter and Android checks; iOS is downstream and requires signing assets.
7. Latest OpenMLS #42987007179 and FRB #42987007308 failed with no step summaries/log URLs; FRB generated commit/final-SHA/iOS jobs skipped. Flutter #42987007363 skipped by branch condition. Exact cause is UNKNOWN; do not infer billing, permissions or runner policy.
8. Generated FRB bindings, hook/build.dart and mobile/rust/Cargo.lock remain absent because codegen did not execute. Do not claim the mobile app is buildable from a clean checkout until these outputs are generated and committed.
9. Obtain a working GitHub Actions execution path or an owner-authorized build environment. Current local environment has no Rust/Cargo/Flutter/Dart/Xcode and no outbound network.
10. Run the full matrix on one exact final SHA: Rust format/tests, active mls-client integration against P0 engine, FRB codegen, Flutter analyze/tests, Android APK/emulator Keystore, iOS build and signed Protected Keychain runtime. A skipped test is not PASS.
11. Keep `INONE_MLS_NATIVE_ENABLED=false`. Do not merge PR #45 or claim Stage 4 accepted until all required checks are green on the exact same final SHA and owner approval is given.

Report: `development/reports/2026-11-11-stage-4-single-executor-progress.md`, sections 25–26.


## Latest continuation instruction — Beta 1.0 Stage 4 — 2026-11-11

- Re-fetch PR #45 and the current branch head before any edits. Latest source/workflow head checked: `5e3a9dc7644bb9e2eb462a41de345b4ff9f7df3c`; subsequent commits are documentation/continuity updates. PR remains OPEN/Draft.
- Do not assign an external agent. ChatGPT is the sole executor until the owner says otherwise.
- P0 parity implementation is present in active source; six checked regression files are blob-identical to the accepted archive. Do not re-port; run tests on the final SHA.
- Local-purge fallback regression was added in `4670646558723ae5b33eeffdaa105f3a6df209ed`; execute it when a runner is available.
- FRB workflow is read-only by default; generated output is committed by an isolated allowlisted write job; final-SHA job runs Rust/OpenMLS, Flutter and Android tests. iOS job is behind the protected GitHub Environment `ios-signing`.
- Owner must configure `ios-signing` with required reviewers and environment secrets: `IOS_SIGNING_CERTIFICATE_P12` (base64 P12), `IOS_SIGNING_CERTIFICATE_PASSWORD`, `IOS_PROVISIONING_PROFILE` (base64 profile), `IOS_TEAM_ID`. Do not send secret values in chat.
- Latest full CI on 5e3a9dc: OpenMLS #42987334965 FAILED with no steps/logs; FRB #42987334938 FAILED with no steps/logs and downstream jobs skipped; Flutter #42987335071 SKIPPED. Exact failure cause UNKNOWN.
- Generated FRB bindings, build hook and Rust lockfile remain absent until codegen executes. No local Rust/Cargo/Flutter/Dart/Xcode or network is available.
- Obtain an executing GitHub Actions runner or owner-authorized build environment. Do not diagnose from guesswork.
- Run full matrix on one exact final SHA. A failed job with no steps/logs is not a test result; skipped platform jobs are not PASS.
- Keep `INONE_MLS_NATIVE_ENABLED=false`; no merge; no WBS percentage changes until all Beta 1.0 criteria have green evidence and owner approval.

Report: `development/reports/2026-11-11-stage-4-single-executor-progress.md`, sections 25–27.


## Exact next action — unblock CI on current Stage 4 head

- Re-fetch PR #45 head before work. At the last check it was e8f50e566d1095ed7ad6ed9427abb5d666b5097b; report/continuity commits may have advanced it since.
- Latest exact-head runs: OpenMLS #42987463963 and FRB #42987464006 FAILED with no steps/log URLs; Flutter #42987463998 SKIPPED. FRB downstream jobs skipped. The combined status API returned no entries.
- Obtain the exact job-level failure message from the GitHub Actions UI for run #42987464006 or #42987463963. Do not infer runner/billing/permissions causes from BlobNotFound.
- Once the reason is known, restore execution, then run the full matrix on one exact final SHA. Generated FRB artifacts remain absent; do not accept Stage 4 until codegen, Rust/OpenMLS, Flutter, Android and signed iOS checks all pass.
- Keep Beta 1.0 WBS unchanged and INONE_MLS_NATIVE_ENABLED=false. No merge.

Report: development/reports/2026-11-11-stage-4-single-executor-progress.md, section 28.


## Latest next actions — logout safety and crash consistency — 2026-11-11

- Review Rust `Client.logout` and execute `logout_clears_local_session_tokens_when_server_is_unavailable`.
- Review Flutter `InOneSession.logout` and execute both new tests in `mobile/test/core/session/inone_session_logout_test.dart`.
- Execute Rust tests `existing_database_with_wrong_protected_key_is_rejected_without_replacement`, `failed_new_session_initialization_removes_partial_database_and_key`, and `process_crash_rolls_back_openmls_storage_and_inbox_atomically`.
- Latest test-source head: `54711b873349a8adb575f27d9c1fcccebbc49081`. FRB #42988592622 and OpenMLS #42988592592 failed with no step/log data; Flutter #42988592656 skipped. Do not infer cause.
- Obtain the exact job-level failure message from GitHub Actions UI or an authorized working runner. Then run the complete Beta 1.0 matrix on one final SHA.
- Do not mark any new regression PASS until executed. Keep native MLS disabled and do not merge.
- Report section 29.


## Governance prerequisite — current owner instruction

Read `development/AI-AGENT-MANDATE.md` at the start of every session. ChatGPT remains sole executor; do not delegate to an external agent unless the owner explicitly authorizes it. Active product stage is Beta 1.0. Acceptance remains based on all criteria and green tests on one exact SHA.


## Latest CI retry evidence — 2026-11-11

- Code/test head: `5ca865573e7ed8949698ce7eda7d0adbf5f5915a`.
- FRB run #42988901680 and OpenMLS run #42988901678 failed with no steps/log URLs; logs returned BlobNotFound. Flutter run #42988901824 skipped.
- Do not infer root cause. Obtain the exact job-level failure message from GitHub Actions UI or restore an authorized runner.
- New Rust/Dart regressions remain NOT RUN. No PASS claims. See report section 31.


## Latest exact-head state — 2026-11-11

- PR #45 head: `28aa6f488472688ae5d728e18da8ef24910d540d`.
- OpenMLS #42989119932 and FRB #42989119937 failed before steps/logs; Flutter #42989120066 skipped. No test command evidenced as executed.
- Crash regression `process_crash_rolls_back_openmls_storage_and_inbox_atomically` tests OpenMLS storage plus inbox/processed transaction rollback on process exit; do not describe it as live ratchet mutation.
- Exact CI failure reason UNKNOWN; obtain job-level message from GitHub Actions UI or restore an authorized runner. Report section 32.


## Current-head CI unblock — 2026-11-11

- Latest PR #45 head checked: `d81e05a794f10aa47e414dcc8d8920ffcd35755e`.
- OpenMLS #42989207053 and FRB #42989207170 failed before steps/logs; logs returned BlobNotFound. Flutter #42989207122 skipped.
- No tests are evidenced as executed. Obtain the exact job-level failure message from GitHub Actions UI for run #42989207170 or #42989207053. Do not infer cause.
- Once execution is restored, run all Beta 1.0 acceptance checks on one exact final SHA. Keep native MLS disabled; no merge. Report section 33.


## Latest current-head CI retry — 2026-11-11

- PR #45 head checked: `e7e19ce9de18e6042b36e5bd5f2ae9700796afd1`.
- FRB #42989322261 and OpenMLS #42989322167 failed before steps/logs; logs returned BlobNotFound. Flutter #42989322186 skipped.
- No test command evidenced as executed. Obtain the exact job-level failure message from GitHub Actions UI or restore an authorized runner. Do not infer cause.
- Report section 34. Keep Beta 1.0 scope, native MLS disabled and no merge.


## Latest CI gate — 2026-11-11

- Native matrix path filter: workflow file + `mobile/**`; documentation-only edits do not trigger the matrix.
- Latest PR #45 head: `bfb87598068239c1107233d930ee79f25ff62d77`.
- FRB #42989491362 and OpenMLS #42989491373 failed before steps/logs; logs returned BlobNotFound. Flutter #42989491354 skipped.
- No test command evidenced as executed. Obtain the exact job-level failure message from GitHub Actions UI or restore an authorized runner. Report section 35.


## Stage 4 — next action after failed-job rerun — 2026-11-11

- PR #45 latest recorded head: `f6384a0bd68460849cbc9b9ce0fa6d7e9fcb9a6a`; latest code-triggered run SHA: `bfb87598068239c1107233d930ee79f25ff62d77`.
- Failed-job reruns #42989491362 and #42989491373 were accepted by the API but again failed with no step summaries/log URLs; logs return `BlobNotFound`. Latest job IDs: `130426024038` and `130426036241`.
- No test/codegen/build command is evidenced as executed. Do not modify runner labels, permissions or acceptance checks speculatively.
- Obtain the exact job-start failure detail visible in the Actions UI or use an owner-authorized working runner; then execute the full Beta 1.0 matrix on one exact final SHA.
- Keep native MLS disabled, WBS v1.1 unchanged, Stage 4 NOT ACCEPTED / BLOCKED; no merge. Report section 36.


## Stage 4 — next after trigger-filter correction — 2026-11-11

- Workflow changes are committed in the Stage 4 branch: FRB trigger now uses explicit push paths for workflow file + `mobile/**`; OpenMLS uses its existing push path allowlist; aggregate PR path triggers removed; manual dispatch retained.
- Rationale: docs-only commits were still triggering due aggregate PR diff matching `pull_request.paths`, and FRB `push` had no path allowlist.
- Verify workflow syntax and confirm push-triggered jobs start on the new workflow commits. If they still fail before steps/logs, obtain the exact Actions startup failure from GitHub UI or an authorized working runner; do not infer a code/test failure.
- Run the complete Beta 1.0 matrix on one exact final SHA once a runner executes steps. iOS protected-Keychain smoke test also requires the configured `ios-signing` environment/secrets.
- Keep Stage 4 NOT ACCEPTED / BLOCKED, WBS v1.1 unchanged, `INONE_MLS_NATIVE_ENABLED=false`; no merge. Report section 37.


## Stage 4 — current hand-back — 2026-11-11

- Continue on `feature/stage-4-native-mls-runtime-2026-11-11`; last verified commit before this note: `16a522a358a5b3d0d1f9b82f70785a0f599478ea`.
- Workflow trigger correction is committed: FRB push allowlist covers its workflow file + `mobile/**`; OpenMLS push allowlist covers its workflow file + MLS client/engine paths; both retain manual dispatch and no longer use aggregate PR path triggers.
- Next, verify Actions on the latest workflow commits via the GitHub UI. If jobs still fail before steps/logs, obtain the exact startup failure detail or restore an authorized runner. Do not change source/tests based on missing logs.
- Once a runner executes steps, run all Rust/OpenMLS, FRB codegen, Flutter, Android Keystore, iOS build and signed iOS Keychain checks on one exact final SHA. iOS environment secrets remain required for signed runtime acceptance.
- Keep Stage 4 NOT ACCEPTED / BLOCKED, WBS v1.1 unchanged, `INONE_MLS_NATIVE_ENABLED=false`; no merge. Report section 38.

## New owner-approved product direction — 2026-11-13

Before expanding screen implementation, perform a product-boundary impact review based on the owner's decision to create two separate apps:

1. **InOne:** personal/social application — feed, publications, personal chats, groups, Threads, and related social functions.
2. **InOne Business:** professional application — Kanban, CRM, Leads, Deals, Wallet, Flags, other business tools, integrated with Propo Seller Account.

Required next work:
- Inventory current screens, routes, API contracts, repositories, and navigation.
- Classify every capability as InOne, InOne Business, shared platform capability, or unresolved.
- Identify which of the 11 approved InOne UI screens belong to the personal/social app and whether any current business-oriented concepts should be reserved for InOne Business.
- Produce a proposed product boundary / migration map and list technical decisions still needed (identity, backend/API boundaries, data ownership, app packaging, shared components).
- Do not move code, split services/databases, alter approved UI, or merge PRs until the owner reviews the impact map and authorizes implementation.
- Preserve existing Beta 1.0, identity, database, MLS, and security decisions unless explicitly superseded by a separate owner decision.

Canonical decision: [DECISIONS.md, section 7](DECISIONS.md#7-product-split-inone-and-inone-business--2026-11-13).

## 2026-11-23 — isolated screen/backend work

- Continue from branch `feature/beta1-screen-backend-wiring-2026-11-23`; fetch its current head before editing. Base is PR #130 head `dff0786bd8f920b902495e94fec46c297b110899`.
- Owner instruction: do not run tests, analyzers, builds, workflow dispatches or CI reruns until PR #128 and PR #130 are fully green. Do not open a PR before that instruction changes, because pull_request workflows would consume the occupied queue.
- Implemented in this branch: GET /rooms/mine; public group search/join; room metadata/member/capability reads; capability-gated name/visibility/join-policy settings; native MLS invite when Engine B is active; read markers after durable SQLCipher history; organization roster and owner/admin member add/remove/role changes; organization settings, settings audit log, admin-action log and organization links; profile locale and remote device inventory/revocation. Workspace actions without backend routes, unsupported avatar/publication actions and Feed/Calls navigation are hidden; see the latest sections in development/reports/2026-11-23-beta1-screen-backend-wiring.md.
- Read `development/reports/2026-11-23-beta1-screen-backend-wiring.md` and `mobile/API-CONTRACTS-BETA-1.md` before further changes.
- Keep PR #128 and #130 untouched, preserve Engine B, Firebase Push, existing session/navigation, stable IDs, SQLCipher and native MLS default-off. Continue only against verified existing Beta 1.0 backend routes; do not invent endpoints or wire Beta 2.0 placeholder screens.

## Current CTO execution plan — 2026-11-24

Follow [the CTO Beta 1.0 security remediation roadmap](../../development/roadmaps/2026-11-24-beta1-cto-security-remediation-roadmap.md) as the authoritative sequence. Do not restart Stage 0 or duplicate accepted source changes.

1. Re-fetch PR #135 and its current head on `security/beta1-backend-remediation-2026-11-24`.
2. Close Gate 0 first. Inspect the exact job-level cause for gate run #45432827863 and complete iOS run #45432827935; re-run the aggregate exact-SHA gate after required jobs are terminal. No Stage 1 acceptance based on queued/cancelled or prior-SHA jobs.
3. After Gate 0 passes, execute Stage 2 B-04/B-13: streaming object writes with incremental SHA-256/backpressure; atomic owner/org/pending reservations; current authorization revalidation; retryable object deletion/reconciliation; tests for concurrency, aborts, checksum and crash boundaries.
4. Do not set a ready-file retention period. Keep pending-upload expiry separate; ask owner only when a retention decision is required.
5. Then Stage 3 B-06/B-08/B-09/B-10/B-11/B-15; Stage 4 B-07/B-12/B-14; Stage 5 supply-chain, CI and operations. Each stage has its own exit gate in the roadmap.
6. Before each implementation slice, inspect current source, migration order, existing tests and overlapping PRs. Preserve existing API/client contracts and add negative + PostgreSQL concurrency/fault-injection tests.
7. Keep PR #135 Draft. No main change, merge, issue closure, secrets/settings mutation, SMS scope, or native MLS enablement. WBS v1.1 unchanged.

Latest documented checkpoint: code SHA `4824dfc3b3f4e3aab5d39b16c1adf934a108d660`; exact-SHA gate failure; iOS queued at last poll. Re-fetch before acting because the branch/Actions state may have advanced.

## Next session — CTO backend security remediation (2026-11-24)

1. Start from `main` SHA `02880940c1e4d8261405fbeaa01f40879eb44f3a` and task branch `security/beta1-backend-remediation-2026-11-24`; first verify both refs have not moved.
2. Read `development/reports/2026-11-24-cto-backend-security-remediation-stage0.md` and inspect the complete patches/ancestry for open PRs #42, #63, #65, #66, #86 and #89 before porting any overlapping work.
3. Obtain an authorized complete clone/Codespace and runner. Do not use piecemeal repository API edits for broad backend changes.
4. Stage 1: fix B-01..B-03 with legacy endpoint/client compatibility, negative tests, PostgreSQL concurrency and fault-injection tests.
5. Stage 2: fix B-04/B-13 with streaming, quotas, atomic reservations, cleanup and file lifecycle regression tests.
6. Continue runtime, database and supply-chain stages only after prior stage acceptance.
7. Keep PR Draft; no merge, no issue closure, no main-protection mutation, no secret changes, no SMS work and no native MLS enablement without owner approval.


### Updated next actions after expanded Stage 0 review

- Treat B-12 last-owner protection as a security invariant: serialize owner-count check and mutation under a stable organization-row lock/transaction; audit event must be in the same transaction.
- For B-13, implement atomic quota reservations for owner and organization (including pending uploads), then stream uploads to temporary object storage with incremental hash and deterministic rollback/cleanup. Preserve existing file API and client upload URL contract.
- Do not reimplement B-14 FCM invalid-registration cleanup without evidence; add/execute PostgreSQL regression for re-registration racing with old failed delivery.
- B-15: define exact dependency contract for readiness; keep liveness independent of PostgreSQL and avoid exposing dependency/configuration details.
- Before deprecating legacy MLS endpoint, finish mobile transport/API call-site audit (Flutter, Rust bridge, generated bindings, integration tests); code-search hits did not show direct Flutter call sites but are not a complete proof.


## Next actions — Stage 5 supply-chain hardening (2026-11-25)

Active work is [Draft PR #159](https://github.com/vahe210991-cloud/InOne-chat/pull/159), branch `security/beta1-stage5-supply-chain-main-2026-11-25`, based directly on `main` SHA `74169a449de182ea734049e21d8424dfc4091c88`. Re-fetch its live head before any action. PR #157 is a superseded stacked Draft; do not use it. PR #154 Stage 4 remains separate and unmerged.

1. Poll Actions runs for the exact live PR #159 head. Inspect every job, including the new `RustSec advisory audit (all committed Cargo lockfiles)` and `Source SBOM (SPDX JSON)` jobs. Any prior-SHA success is stale for acceptance.
2. If RustSec reports vulnerabilities, classify advisory ID, affected version, dependency path, target platform and reachability. Fix only after compatibility review; never run `cargo audit fix` automatically or upgrade MLS/crypto dependencies blindly.
3. Download/inspect the SPDX SBOM artifact and provenance sidecar. Confirm source SHA equals the checked-out PR head and recompute the SBOM checksum. Treat it as PR CI evidence only, not a release attestation.
4. Review any action/container digest failures against the pinned refs. Preserve exact 40-character SHA pins and OCI index digests; do not revert to mutable tags.
5. Review Dependabot YAML/PR behavior. It proposes weekly updates only; no auto-merge is configured.
6. Verify the production config regression tests and the full backend/PostgreSQL, Dev Container, Flutter, iOS, MLS and exact-SHA workflow results on one final SHA.
7. Production Compose/manifest is absent; current Compose is explicitly development-only. Do not claim production deployment acceptance. Obtain actual deployment configuration and operator evidence for read-only root FS, dropped capabilities, resource limits, cloud IAM, secrets, backups/restore, monitoring, HTTPS/proxy and SMTP/domain.
8. Keep PR #159 Draft. No merge, deployment, main mutation, repository settings/secrets changes, dependency auto-upgrades, issue closure or native MLS enablement without owner approval. WBS v1.1 remains unchanged.

Source documents: `development/reports/2026-11-25-beta1-stage5-supply-chain-audit.md` and `development/runbooks/beta1-production-operations-runbook.md`.

## Feed PostgreSQL adapter — next actions after migration reconciliation

1. Verify PR #246 branch has migration 0040 only; confirm no duplicate 0038/0039 identifiers remain in Feed migration references.
2. Confirm `migrate.js` markers and `SCHEMA_VERSION` match the sorted migration files, and `schema.sql` contains both the main 0038/0039 schema and Feed 0040 baseline.
3. Confirm the main `package.json` test:db list is preserved and includes `feed-postgres-lease-store.test.js`.
4. Poll all applicable workflows on the reconciled exact PR #246 HEAD, including PostgreSQL integration and exact-SHA acceptance. Fix only evidenced failures.
5. Merge PR #246 into main only after GitHub reports mergeable and all exact-head checks pass.
6. Keep production Feed routes, queue activation, heartbeat orchestration, decoder and Flutter work behind the approved scope/WBS and authorization/privacy implementation.
7. Perform real Docker/cgroup, daemon-loss, hard-kill, host tmpfs and worker-image acceptance after release, before production worker activation.

PR #241 and #242 are merged. PR #244 and #245 remain separate open Draft documentation PRs; do not represent their records as merged.


## Desktop Beta 1.0 — current OS compatibility decision (2026-12-13)

1. Windows targets are Windows 10 and Windows 11.
2. macOS target rule is dynamic: support every macOS major version actively receiving Apple security updates when Beta 1.0 is released. Snapshot 2026-12-13: macOS Sequoia 15, Tahoe 26 and Golden Gate 27; current minimum major line is 15.
3. Re-check Apple's Security Releases page at release freeze. Include any macOS major still receiving security updates then; do not freeze today's list as a permanent policy.
4. Linux is excluded. Web is post-Beta 1.0.
5. Audit pinned Flutter 3.47.9, Xcode deployment target, Rust/FRB targets and every plugin against the then-current macOS support set. Do not claim compatibility until exact builds and runtime tests exist.
6. Keep the distinction between macOS OS support and Apple hardware compatibility; Apple's supported Mac models determine whether a device can install a given OS.

Reference: https://support.apple.com/en-us/100100. Detailed evidence: `docs/product-functionality/27-desktop-beta1-source-evidence-and-acceptance-gap.md`.


## Next session — OpenMLS CI fixture repair

1. Inspect PR #292 and poll runs #49125356101, #49125356114 and #49125356139 for exact head SHA.
2. If fixture generation fails, inspect Cargo output and compare with the working invocation in mls-native-validation.yml; do not create a fake fixture.
3. If the four legacy migration tests pass, inspect the remainder of the full Rust client suite and all required recovered-P0/exact-SHA jobs.
4. If further code changes are required, keep them minimal on fix/openmls-client-fixture-2026-12-13, update the report/log/continuity files, and rerun applicable Actions on the final exact SHA.
5. Keep PR #292 Draft and unmerged until every required check is green and the owner explicitly authorizes any merge. Feed.zip remains a separate blocked task.

## 2026-12-13 — Feed integration follow-up

- Continue from `integration/feed-main-2026-12-13`; base was exact live main `ac3e0aed12199fba6eb3e38747fcb29a658c373c`.
- Inspect the PR's final head SHA and every applicable Actions job. Do not reuse checks from PR #273 or the older #272 head.
- If all required checks pass, merge under the owner's standing 201–700 integration authorization, then close only fully superseded related PRs with evidence-based comments. Do not delete source branches without separate authorization.
- Feed Beta 1.0 remains NOT ACCEPTED until its product/API/Flutter/security acceptance gates are complete.


## Next session — PR #293 interaction coverage continuation (2026-12-14)

1. Fetch latest PR #293 head and live `main`; verify compare is still 0 commits behind before any further update.
2. Inspect all Actions runs on latest exact head, including Flutter mobile, iOS, OpenMLS FRB, P0 validation, repository integrity and exact-SHA acceptance.
3. Download latest mobile interaction coverage artifact. Verify the two PR-01 Contact Card actions are counted as tested and inspect every remaining blocked/excluded/incomplete record.
4. Add a host-level Contact Card navigation test if the authenticated InOneMobileApp test harness can initialize with valid test dependencies; do not replace production repositories with fake success paths.
5. Continue resolving required screen blockers against approved API contracts only. D06 requires owner-approved notification contract; SCREEN-195 requires real multi-device purge readiness; ST-01/ST-03 need active-shell routes; SC-05/SR-01/GR-01/02/04 require documented contract/source integration.
6. Keep PR #293 Draft and unmerged. Do not alter WBS v1.1 or mark product coverage accepted until every required screen/action is verified on one exact SHA.


## Next session — ST-03 and push settings integration (2026-12-14)

1. Verify exact-SHA Actions and coverage artifact for the ST-03 host-routing commit.
2. Confirm ST-03 is no longer BLOCKED and inspect resulting coverage totals.
3. Implement ST-01 only with durable opt-out preference, current-device registration status from the existing typed `GET /devices/mine` contract, and lifecycle behavior that does not re-register after explicit disable.
4. Add host navigation and push lifecycle tests; retain logout cleanup and APNs permission gating.
5. Continue D06/SCREEN-195/SC-05/SR-01/GR-01/02/04 blockers against approved contracts. Keep PR #293 Draft and unmerged.


## Next step — ST-01 verification and remaining coverage (2026-12-14)

1. Verify the ST-01 lifecycle tests, full Flutter suite and static analysis on the exact new PR #293 head SHA.
2. Inspect the generated coverage artifact; confirm ST-01 no longer reports a blocked route and that all action counts remain accurate.
3. Fix any compile/test/audit failures before proceeding. Keep PR #293 Draft and unmerged.
4. Repair the Android Gradle dependency resolution failure only from verified runner diagnostics; do not weaken native build checks.
5. Continue with the next genuinely resolvable required screen blocker; D06, SCREEN-195, SC-05, SR-01 and GR-02 remain contract/implementation blockers until verified.

6. Confirm persisted opt-out cleanup retries are covered by the lifecycle tests and no automatic PUT occurs while disabled.


## 2026-12-14 — Next actions after SR-01 integration and repository repair

1. Fetch the live PR #293 head and compare to live `main`; current repair checkpoint is `0b5f11be1458679d8b48078a7721edb8f2213549`, 170 ahead / 0 behind.
2. Finish and inspect exact-SHA workflows: Flutter mobile (analyze, tests, coverage artifact, Android build/runtime), iOS, OpenMLS FRB, recovered P0 and exact-SHA acceptance gate. Repair failures directly and rerun on the resulting SHA.
3. Download and inspect the regenerated 39-screen interaction artifact; keep every registry entry required and distinguish audit-gate success from product acceptance.
4. Continue with the next actionable source/contract-backed blocker. Do not invent D06 notification-feed API, SC-05 native provider verification, GR-01/GR-02/GR-04 group screen sources/routes. Keep SCREEN-195 leave disabled until the multi-device purge gate is proven.
5. Keep PR #293 Draft/open/unmerged until all 39 required entries have complete executable behavior coverage and all applicable exact-SHA workflows pass. No merge without separate explicit owner instruction.

Report: [SR-01 People Search and repository repair](../../development/reports/2026-12-14-sr01-people-search-and-repository-repair.md).


## 2026-12-14 — SR-01 approved UI alignment follow-up

1. Re-fetch current PR #293 head and live `main`; current code checkpoint is `d6ca310cf3478e9d3b0d4d907b49c7c3ee081673` before this documentation update.
2. Verify exact-SHA Flutter analyze/tests, coverage artifact, Android build/runtime, iOS, FRB, P0 and acceptance gate after the latest code changes.
3. Inspect the regenerated 39-screen coverage artifact and continue with the next actionable contract-backed blocker.
4. Keep all 39 entries required and PR #293 Draft/open/unmerged; do not merge without explicit owner instruction.




## 2026-12-14 — PR #293 exact-head verification after SR-01 test/registry repair

1. Fetch current PR #293 head and confirm it remains `84211b3752b36cefe0b4af9337f0754041852627` or record the newer exact SHA.
2. Poll mobile run `49287495205`, iOS `49287495261`, and FRB `49287495338`; discover and inspect recovered P0, repository integrity, and exact-SHA acceptance runs for that same head.
3. Confirm all three SR-01 widget tests pass and the audit no longer reports the two stale callback patterns. Download and inspect the coverage artifact; retain all 39 required records and distinguish blocked/incomplete product coverage from CI audit success.
4. If any check fails, inspect full job logs, fix only verified causes, and rerun applicable workflows on the resulting exact SHA.
5. Continue contract-backed screen work only. Do not invent D06 notification, SC-05 provider, or GR-01/02/04 group routes; keep SCREEN-195 leave disabled until the full multi-device purge flow is proven.
6. Keep PR #293 Draft/open/unmerged. No merge, release-gate change, or WBS v1.1 adjustment without explicit owner authorization.

Report: [PR #293 SR-01 interaction test and registry repair](../../development/reports/2026-12-14-pr293-sr01-interaction-test-registry-repair.md).


---

# Owner decision addendum — always-visible and testable screens/functions (2026-12-18)

This instruction supersedes earlier items in this file that say to keep an entire screen, route or function disabled/hidden (including older "keep SCREEN-195 leave disabled" wording).

1. All approved screens must be reachable from the active app navigation in development, CI and physical-device builds. All approved user-facing functions must expose their real interaction path even when incomplete, broken or blocked.
2. Do not hide or omit screens, routes, menu entries or controls and do not use default-off feature flags to conceal failures. Future-scope screens remain discoverable with a clear scope label and honest unavailable state.
3. Missing APIs/contracts/dependencies must be visible as precise errors/blocked states. Never fake success or use invented endpoints/data. Keep every screen/action in the full coverage inventory, including failures and blockers.
4. Security and data-integrity barriers remain fail-closed. For SCREEN-195, the leave screen and action path must be visible and testable; the canonical operation must still reject/hold the leave until target-device purge and acknowledgement are proven. The UI must display that exact blocker, not hide the screen and not bypass the purge barrier.
5. Apply this rule to PRs #293 and #299, all existing approved screens, and future implementation. Review feature flags, navigation, conditional rendering and action handlers for accidental hiding.
6. Do not mark a screen/function accepted merely because it is visible. Acceptance still requires complete functional tests, exact-SHA CI and required physical-device evidence.

Canonical policy: [FEATURE-INTEGRATION-DEFAULTS.md](../../development/FEATURE-INTEGRATION-DEFAULTS.md).


## Next actions — PR #293 / #299 after main synchronization (2026-12-18)

1. Re-fetch both live PR heads and verify they remain 0 commits behind main.
2. Inspect all exact-head Actions for the latest SHA of each PR. Do not reuse pre-migration-correction checks.
3. Confirm migration integrity passes with `0046-beta1-six-mobile-flows` followed by `0047-notifications-inbox`, and verify PostgreSQL fresh-install plus upgrade paths.
4. Investigate any remaining CI failure from its exact job log; do not change release/security gates to obtain green checks.
5. Keep both PRs Draft and unmerged until their own acceptance requirements and explicit owner merge authorization are satisfied.


## Next actions — owner-requested five-priority remediation (2026-12-24)

1. Refresh PR #353 head SHA after this continuity update and wait for exact-head iOS simulator/device build, OpenMLS FRB, Native MLS iOS target, Flutter mobile, backend PostgreSQL and exact-SHA acceptance. Report failed/cancelled/in-progress separately.
2. Do not merge MLS default-enabled. Ordinary builds must remain `INONE_MLS_NATIVE_ENABLED=false`; validation-only opt-in is explicit and does not constitute acceptance.
3. Schedule real Android and iOS devices (at least two distinct devices) and execute the MLS/Keystore/Keychain/SQLCipher purge/recovery/revocation acceptance matrix. CI cannot replace this.
4. Obtain Google OAuth Web/iOS client IDs and Apple Services ID / bundle audience from the owner/provider console; configure both providers, wire native credential SDK callbacks, and test nonce, ID-token verification, linked login and new-account registration on physical devices.
5. Obtain owner decision on first-contact block scope and direct-conversation backing (direct-only vs calls/groups/discovery, unblock semantics). Then implement one canonical relationship/block service, migration, server ACLs, recipient-side Accept/Block controls, delivery-preserving first message, and cross-account negative/race tests.
6. Calls: keep the visible blocked state; do not remove `identityBindingVerified=false` until AIRK/RAK/DIK trust-anchor and signed DTLS transcript receive independent cryptographic approval, native call signing and physical Android/iOS verification.
7. Feed: preserve comments/likes integration; do not enable upload, worker or decoder until separate production storage/retention/decoder approval.
8. Complete all 92 screen route/API/backend crosswalk rows and update the interaction registry from its stale base SHA. Add host navigation and runtime tests for every in-scope screen.
9. Keep PR #353 Draft/open until all applicable exact-SHA checks and owner-specific acceptance gates pass; no merge without explicit owner approval.

## Owner clarifications — 2026-12-24
- Block scope approved: block direct personal messages and 1:1 calls only. First incoming message remains delivered and exposes Accept/Block for non-contacts. Shared groups, group messages, Feed, discovery/search and all other behavior stay unchanged. Do not invent unblock semantics.
- Provider setup must move from source/env editing to physical InOne platform-admin screens. Temporary provider stubs must be visibly marked as TEST STUB and explicitly instruct admins to replace them with real Google/Apple credentials in the InOne Admin Panel before production.
- Decision details: docs/continuity/DECISIONS.md.
- Provider physical screen/backend specification: development/architecture/PROVIDER-AUTH-ADMIN-SCREENS.md (PA-04 overview, PA-05 provider detail).
- Completed in this follow-up: non-production TEST_STUB endpoint with one-use nonce, server-minted process-scoped `.test.invalid` identities, explicit response/startup warning, config + createServer production rejection, typed Flutter session helper and backend/mobile tests. Identity resets on backend restart; this is not real OAuth and not an admin-managed provider configuration.
- Next: implement persistent admin-managed provider configuration/secret storage and physical PA-04/PA-05 screens; then implement the approved contact/block domain and first-contact UI with server-side message and 1:1 call enforcement. Native Google/Apple SDK callbacks and real provider credentials remain a separate production gate. Preserve current fail-closed MLS/Calls gates.


## 2026-12-24 — Next step: PA-05 provider configuration backend

1. Continue on work/inone-five-priority-remediation-2026-12-24 / PR #353; first re-fetch live main, PR head, and all Actions for the exact latest SHA. Do not merge.
2. Read development/architecture/PROVIDER-AUTH-ADMIN-SCREENS.md and inspect current provider auth, platform admin role/step-up, PostgreSQL migration/store and audit patterns.
3. Define the approved server-side secret facility and encryption/key-rotation model before accepting any real OAuth secret. Do not persist secrets in Flutter, logs, Git, audit payloads or read responses.
4. Implement provider config persistence, redacted append-only audit, role-gated status/save/validate/enable/disable routes and production-readiness guards only after contract and secret facility are established.
5. Add PostgreSQL + memory tests for unauthorized access, secret write-only behavior, redaction, audit immutability, provider lifecycle, stub fail-closed and validation failure.
6. Implement PA-05 physical screen with typed repository; distinguish saved, validated and enabled states. Keep real sign-in hidden until native Google/Apple SDK callback work is complete.
7. Run all applicable exact-SHA Actions and physical device acceptance separately; keep PR Draft and unmerged until owner acceptance.


## 2026-12-24 — Next step after PA-05 backend

1. Re-fetch PR #353 head SHA and check exact-SHA workflow runs/jobs. Fix all backend, migration, Flutter and integrity failures before proceeding.
2. Run PostgreSQL test suite including provider-config-db.test.js and migration 0054 against a real CI database.
3. Implement PA-05 Flutter typed repository and provider-specific forms: Google client IDs/client secret; Apple service IDs, Team ID, Key ID and private key. Secret input must be write-only and cleared from controllers after save.
4. Wire PA-04 provider status, masked client-ID summary, last validation outcome and redacted immutable audit. Show metadata-only validation label and permanently visible TEST_STUB notice where applicable.
5. Keep Enable disabled in UI until native Google/Apple SDK callbacks and token exchange proof are implemented. Do not enable provider login from metadata validation alone.
6. Add native SDK integration and end-to-end provider login tests; only after successful real provider exchange can enable be opened. Keep PR #353 Draft and unmerged pending owner acceptance.


## 2026-12-24 — Next: verify PA-05 end-to-end

1. Fetch current PR head and exact-SHA Actions. Fix backend, PostgreSQL migration, API and Flutter test failures.
2. Confirm PA-05 step-up behavior for password-active and provider-linked accounts, including one-use email token consumption.
3. Test Google and Apple save flows against a PostgreSQL-backed deployment with a non-production infrastructure keyring. Confirm no secret appears in responses, logs, audit, crash output or app persistence.
4. Test key rotation: keep old key ID, set new active ID, re-save both providers, verify new key IDs, then retire old key only after no records reference it.
5. Verify metadata validation labels are honest and no client-secret exchange is claimed. Provider Enable remains blocked.
6. Complete native Google/Apple SDK callbacks and token-exchange verification in a separate reviewed step; only then revisit enablement.
7. Keep PR #353 Draft and unmerged until all checks and owner acceptance pass.


### Immediate next actions

1. Obtain fresh exact-SHA Actions evidence for the provider TEST_STUB assertion fixes, Flutter analyzer fix and SQL EOF normalization. Do not infer PASS from commits alone.
2. Complete native Google/Apple callback integration using per-attempt nonce binding. Do not enable provider sign-in until mobile SDK results are verified end-to-end against the admin-managed config.
3. Keep PA-05 Enable blocked and `/auth/provider/config` empty until the native callback and platform-specific client configuration gates pass.

4. Native SDK implementation must obtain the backend nonce before authentication, bind it into the provider request, and submit the same nonce with the returned ID token. Do not use a post-token nonce. The generated platform bootstrap already uses `com.inone.app` and the `inone` URL scheme; extend it only with verified provider redirect/capability configuration.

5. Complete Google/Apple native SDK callback wiring against `clientIdsByPlatform.android` and `clientIdsByPlatform.ios`. Validate provider-specific redirect URIs and platform capabilities before enabling sign-in. Keep Enable blocked until nonce-bound token verification passes on physical Android and iOS devices.

5. Continue native SDK callbacks. The iOS scaffold consumes `INONE_GOOGLE_IOS_CLIENT_ID`, `INONE_GOOGLE_SERVER_CLIENT_ID` and `INONE_GOOGLE_REVERSED_CLIENT_ID` from protected build variables; populate them from PA-05 for a release build, never from committed files. Missing/partial/mismatched values must remain fail-closed. Implement Android Credential Manager and iOS Google Sign-In 9.x nonce-aware callbacks next; Apple iOS entitlement and Android HTTPS Services ID return remain separate tasks. Do not enable providers until end-to-end device tests pass.

6. Validate the generated Android Credential Manager host (Kotlin + Gradle) in exact-SHA CI. Then implement nonce-aware Google Sign-In 9.x callback for iOS using the protected `GIDClientID` / `GIDServerClientID` / reversed scheme build config. After that implement Apple AuthenticationServices iOS and Apple Services ID HTTPS return for Android. Keep PA-05 Enable blocked until both providers/platforms are covered and device acceptance succeeds.

7. Validate Google Android/iOS and Apple iOS/Android callback paths on the latest exact SHA. Inspect generated AppDelegate/MainActivity and the iOS SwiftPM graph, run Android/iOS builds, and complete real credential/device acceptance. Keep provider Enable blocked until these checks pass.

8. Apple Android callback implementation is present: validate the exact HTTPS redirect host, Services ID, server-side client-secret signing/token exchange, state/nonce and PKCE return. Fix all exact-SHA CI failures before considering PR merge.


## 2026-12-26 — Next after independent behavioral coverage audit

1. Open/review the Draft documentation PR for `audit/behavioral-coverage-181-actions-2026-12-26`; verify exact head SHA, repository-change-integrity and every applicable PR check. Do not merge.
2. Re-check exact-SHA runs [Flutter mobile #4555](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776174) and [Flutter iOS #3192](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776142). On the audited SHA, Flutter analyze/test and interaction coverage gate, Android APK/emulator Keystore+SQLCipher smoke, and iOS simulator/device builds plus native WebRTC smoke all PASS.
3. Review `development/reports/2026-12-26-behavioral-coverage-181-actions.md` and the ordered task list in `development/roadmaps/2026-12-26-behavioral-coverage-remediation-plan.md`.
4. First small repair: add action-specific PS-02 Back/Menu widget tests. Separately improve the semantic coverage gate so it parses test declarations, body boundaries, action invocations, assertions and non-generic expectedBehavior descriptions (55/181 are boilerplate on the audited baseline), instead of substring matching.
5. Then implement separate host/backend E2E workstreams for Auth, Chat/MLS, organization purge, Calls and Feed. Keep mocks as a separate unit-test layer; do not replace backend/device evidence with mocks.
6. Require physical Android/iOS and two-device acceptance for MLS, Calls, Keychain/Keystore, FCM/APNs and organization purge where listed in the plan.
7. Keep all remediation tasks in separate branches/PRs, use exact live main SHA, and preserve WBS v1.1. No merge or production activation without owner approval.
# Next actions — Stage 1 final PR gate

- Fetch PR #376 latest head. Its docs-only changes update the completed main CI and P0 run evidence. Wait for repository integrity, exact-SHA gate and applicable required checks on that exact final head.
- If all required checks are green, compare against current main, confirm no conflicts/overlap, mark PR ready and merge with squash only after the owner-approved PR lifecycle gate. Verify post-merge main CI.
- Stage 2 is next only after Stage 1 PR is accepted and merged: `fix/mls-p1-release-blockers`. Start by running and extending real OpenMLS/SQLCipher tests for invalid UTF-8, durable inbox/ACK and Remove Commit. Do not substitute mocks or source-contract checks.
- Keep Beta 1.0 NO-GO until the remaining release blockers are closed with runtime/device/staging evidence.

---

# Next execution — Beta 1.0 after PR #381 (2026-12-31)

1. Recheck live main SHA and finish/poll current-main Flutter mobile run 52902973488 and Flutter iOS run 52902973506. Record results only for their exact head SHA.
2. Start organization leave/purge work from fresh main. Wire the user-initiated leave path to execute the lifecycle barrier immediately after the server operation is created. Preserve the fail-closed deny barrier on every error.
3. Add a real integration acceptance harness with two independent device identities/stores, real Engine server and PostgreSQL, persistent SQLCipher databases. Device A leaves; device B can remain offline and later reconnect. Cover restart/fault injection, duplicate leave, stale cache/queue prevention, no resurrection and per-device ACK. Do not replace this with mocked server responses or store-only ACK calls.
4. Trace and test attachments/media, previews/caches, queued uploads/downloads and push subscriptions. Keep applicant-owned organization-creation documents outside member-leave purge; account-wide purge handles those. Distinguish app-private deletions from OS/external copies; do not claim physical erasure without proof.
5. Keep `_organizationPurgeReady=false` until real two-device/native acceptance and physical Android/iOS Keychain/Keystore/filesystem acceptance pass.
6. Then proceed to Calls identity protocol: reconcile the existing proposal and review material, obtain independent cryptographer review and owner approval for any trust-anchor/wire-format decision before implementation.
7. Continue with async bounded scrypt/auth abuse controls, PostgreSQL RLS, account export/deletion, OpenMLS provenance, release signing, DirectConversation and Feed publishing. Keep each independent task in its own branch/PR.
8. Do not re-run or reimplement the five MLS fixes from PRs #377–#381 unless a new regression is found. Current-main P0/OpenMLS/Native MLS exact-SHA workflows passed on `5f8c5d526077fa44005253b09ee79036e5f209fc`.
