# Current-main interaction coverage — 2026-12-29

- Main Flutter mobile run 52466525286: Engine npm regression, Flutter analyze and Flutter tests passed; Android preview APK build still in progress.
- Interaction coverage is INCOMPLETE: 34/41 screens fully covered, 2 blocked, 7 not accepted; 170/181 actions mapped, 3 blocked, 8 not wired/inactive.
- Blocker B9 and acceptance A33 are BLOCKED. CI integrity can pass while interaction coverage remains incomplete; do not call this full Beta 1.0 acceptance.

---

# Additional P1 blocker — phone requirement enforcement (2026-12-29)

- Engine B defaults `requirePhone=true`, but `INONE_REQUIRE_PHONE=false` can disable it and production config does not reject the override. This violates the owner-approved registration rule if misconfigured.
- Blocker B14 / acceptance A20 are BLOCKED. Proposed branch: `fix/beta1-phone-required-production`; production config must fail closed and a config regression plus registration E2E must pass.
- SMS remains disabled and explicitly rejected in production until a real provider exists; this matches the owner decision.

---

# GitHub inventory complete — 2026-12-29

- Full REST pagination: 317 unique branch refs; 65 open PRs (60 to main, 5 stacked); 277 closed PRs (141 merged, 136 closed unmerged).
- 53 branch refs have no associated PR head. 199 branch refs are heads of closed PRs; 74 closed-PR head refs are absent. Do not delete branches automatically.
- PR #374: 91 ahead / 1 behind main, includes #366 head, integrates #364/#365 and overlaps the #375 iOS workflow change. #346/#347, #299, #176 and #89 are highly diverged and not safe for wholesale merge.
- Inventory blocker B11 is PASS. See current branch/PR classification in `docs/release/BETA1-READINESS-REPORT.md`.

---

# Audit refinement — CI and remaining P1 blockers (2026-12-29)

- PR #376 initial integrity failure was trailing whitespace in new Markdown metadata lines; exact gate propagated the integrity failure. The whitespace was removed. Integrity run 52467903710 passed on intermediate SHA `8a927a01ef16ab63168f2a22e35073917814715a`; later commits require a fresh final-head run.
- Canonical MLS inbox policy and tests exist: transactional SQLCipher inbox, idempotent ACK, 10,000 pending / 32 MiB / 30-day limits; invalid UTF-8 followed by valid message and crash/reopen failpoints are present. Current-main exact-SHA execution remains NOT RUN.
- Remove Commit source exists, but the inspected membership journal tests cover invite Commit retry/failures rather than removed-member epoch exclusion; acceptance NOT VERIFIED.
- Organization leave/purge is BLOCKED by `_organizationPurgeReady=false`; OR-01 physical acceptance is NOT RUN.
- Preserve the stale MLS atomicity ADR for history; reconcile its contradictory status in a separate documentation-only PR.

---

# PR #376 — current-main readiness audit (2026-12-29)

- Draft PR: https://github.com/vahe210991-cloud/InOne-chat/pull/376
- Branch: `release/beta1-readiness-audit`; base main SHA: `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`.
- Initial head: `e9a2592151bcb6b2dd274ce256225acc7602d0ab`; subsequent continuity updates require fresh checks on the final head.
- Deliverables: three `docs/release/BETA1-*.md` audit documents; session log and continuity updates. Documentation-only, no product code changes.
- Status: Draft/open, exact-head Actions not yet visible at last query. Stage 1 NOT ACCEPTED pending exact-SHA CI and review.

---

# Current state — 2026-12-29 Beta 1.0 readiness audit

- Live main: `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` (PR #375 merge commit).
- Audit branch: `release/beta1-readiness-audit`, created from that exact SHA. Audit documents: `docs/release/BETA1-READINESS-REPORT.md`, `BETA1-BLOCKERS.md`, `BETA1-ACCEPTANCE-MATRIX.md`.
- PR #375 exact-head CI passed on `3cff231023c95ff3a034ccad9a2b2d9f522aaaca`. Current-main push workflows 52466525273 (iOS), 52466525286 (Flutter mobile), and 52466525266 (FRB) were still in progress at audit inspection.
- Native MLS is enabled by default after PR #363, but two-device and physical-device acceptance, SQLCipher restart/recovery and protected Keychain/Keystore runtime proof remain NOT VERIFIED.
- Calls secure media remains blocked by `identityBindingVerified=false` pending independent cryptographic review and native DTLS identity binding.
- SMS remains intentionally disabled; phone is required as registration information; recovery must remain email-based and independent of phone.
- Feed upload remains default-closed until production decoder, isolated worker, encrypted storage, quota and retention acceptance.
- Branch inventory: 317 refs confirmed. Open PR search: 40. Current closed-PR total: NOT VERIFIED (latest 100 results; PR #357's previous full inventory recorded 264 as of 2026-12-26).
- Release verdict: NOT READY. No product merge, deployment or Beta 1.0 publication authorized.

---

# 2026-12-27 remediation status

- Base main SHA: `c18d8bb4db2704aac419fe07da5561230f29655f`.
- Active branch: `fix/release-readiness-remediation-2026-12-27`.
- Native MLS default has been changed to enabled for ordinary Android/iOS builds; explicit false is diagnostic-only. Fail-closed behavior and no plaintext fallback are preserved. Exact-SHA CI and physical-device acceptance are pending.
- SMS is excluded because no production SMS service exists. The production config rejects `INONE_SMS_ENABLED=true`; legacy verified-phone recovery now uses email when SMS is disabled. Regression tests have been added but not yet run.
- Calls media identity gate remains fail-closed; no safe cryptographic implementation can be inferred from a design-only ADR. Independent cryptographer review and platform-native call signer are still required.
- Feed upload/worker is not yet activated: production decoder image, codec/rendition policy, storage/retention values and deployment acceptance remain unresolved. Do not use the test decoder in production.
- No deployment, secrets, infrastructure or production data were touched. No PR merge was performed.

---


## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## iOS FRB artifact validation repair — 2026-12-20

- PR #303 exact-head run `50495673496`, job `155827590306` failed at artifact copy because generated `pubspec.lock` differed from the exact source Git blob at line 950.
- Main-based fix branch: `ci/fix-ios-frb-lockfile-artifact-2026-12-20`, base SHA `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`.
- Workflow now packages `mobile/pubspec.lock` from the validated exact SHA instead of a mutable runner working-tree file after Android build.
- Fix commit: `8eaddf9eb243cc65f69114a3425de93717ce07ea`; report: `development/reports/2026-12-20-ios-frb-lockfile-artifact-fix.md`.
- Exact-SHA CI pending; do not call the fix accepted until the iOS job and all applicable checks pass on its final SHA.
- This is isolated CI repair only. PR #303 remains Draft/open/unmerged. No WBS change and no merge.


## Calls concurrency race tests — 2026-12-20

- New PR branch `calls/f01-concurrency-race-tests-2026-12-20` adds executable HTTP/PostgreSQL race tests for simultaneous retries using one `clientCallId` and simultaneous answers from two callee devices.
- The intended invariants are one persisted call and one shared call ID for concurrent retries, plus exactly one winning answer device; the losing device must receive `call_answered_elsewhere` and observe `deviceStatus=answered_elsewhere`.
- Tests are included in backend Node and PostgreSQL test scripts. Exact-SHA Actions have not yet completed; no pass or security approval is claimed.
- PR #310 remains open and unmerged. Its exact head `16be586795171335600845d43e67664c261a4c0c` has 19/19 checks green but is one commit behind/diverged from current main after PR #308 merged. GitHub App exposes no safe branch rebase/merge operation here; do not merge the stale branch or synthesize a merge tree.


## Calls idempotency follow-up — 2026-12-20

- PR #311 was merged after all 19/19 exact-SHA checks passed. Current-main follow-up branch `calls/f01-idempotency-after-concurrency-2026-12-20` is based on merge commit `eeb316b6753831f7cf7a025b43eab86e7c4d3003`.
- Adds HTTP tests for exact call retry replay, cross-room idempotency-key conflict, and originating-device binding. Registers them in backend Node and PostgreSQL suites alongside the concurrency race tests already merged in #311.
- Fresh exact-SHA Actions are required for this follow-up; no pass is claimed yet.
- Report: `development/reports/2026-12-20-f01-call-idempotency-after-concurrency.md`.


- Follow-up PR #313 adds the idempotency suite on top of the merged concurrency tests; its own exact-SHA Actions remain pending until all checks finish.


## Calls signaling reconnect cursor test stage — 2026-12-21

- Current main at stage start: `6453d05a02203a05813e4c7f7b51ec1f6f920ec7` (after PR #313).
- New branch: `calls/signaling-reconnect-cursor-tests-2026-12-21`.
- Added PostgreSQL-backed HTTP tests for signaling cursor resume after a simulated disconnect, non-destructive repeated polling, caught-up cursor behavior, answered-device binding, and invalid cursor rejection.
- Registered suite in backend Node and PostgreSQL test scripts.
- Report: `development/reports/2026-12-21-calls-signaling-reconnect-cursor-tests.md`.
- Exact-SHA CI pending; no pass or merge readiness claimed.
- This validates the existing HTTP sequence-cursor contract only. It does not implement WebSocket reconnect, ICE restart, native WebRTC media recovery, push wake-up, or cryptographic peer identity.

## InOne Calls — CALL-00 audit (2026-12-19)

- Live main: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`. Recovery branch: `recovery/beta1-six-flows-main-integration-2026-12-19`, audited HEAD `b7f849033a0311d244a6f0312f91881cd3d0cf76`.
- Canonical Engine B has account-scoped call control, PostgreSQL persistence and REST-polled signaling. Per-device call identity/DTLS fingerprint binding, authenticated WebSocket, call-specific wake-up and complete audio/video platform acceptance remain unimplemented.
- The recovery branch's blanket `CALLS_IDENTITY_BINDING_READY = false` 503 guards and Flutter's hard-coded false identity gate are not accepted product behavior. They must be replaced by per-call/per-device validation while keeping all actions visible and callable. Do not remove the guards without the secure replacement.
- CALL-00 report: `development/reports/2026-12-19-calls-call00-source-audit.md`. No automated tests/builds were run in this audit. PR #303 remains Draft/open/unmerged; main is unchanged.

- Проверенный снимок текущего Engine B call API опубликован в `development/architecture/calls/CALLS-API-CONTRACTS-VERIFIED.md`; это source inventory, не acceptance. WBS v1.1 unchanged.


## Calls — WBS and identity design proposals (2026-12-19)

- WBS addendum proposal: `development/architecture/calls/CALLS-WBS-ADDENDUM-PROPOSAL-v1.md`; proposed weights 18/14/20/10/18/10/10. Awaiting explicit owner approval. WBS v1.1 remains unchanged; no Calls percentage assigned.
- Device identity protocol proposal: `development/architecture/calls/CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`; not cryptographically approved or implemented. Trust anchor, signature scheme, deterministic encoding and native SDK fingerprint support remain open P0 decisions.
- Stage report: `development/reports/2026-12-19-calls-wbs-protocol-design-stage.md`. No runtime code changed; independent review, tests and physical-device acceptance NOT RUN.


## Calls WBS owner decision — 2026-12-19

- Owner approved the Calls Beta 1.0 internal WBS addendum: seven packages weighted 18/14/20/10/18/10/10, with their acceptance criteria.
- Decision record: `development/architecture/calls/CALLS-WBS-OWNER-APPROVAL-2026-12-19.md`.
- The addendum does not modify WBS v1.1, its six top-level weights, or the 42% implementation / 31% verification baseline. No Calls progress percentage is claimed.
- Device identity protocol remains a design proposal, not cryptographically approved or implemented. Independent review and native SDK compatibility evidence are next gates.


## Calls SDK / DTLS compatibility spike — 2026-12-19

- PR #303 adds `flutter_webrtc 1.8.0` and lockfile `webrtc_interface 1.6.0`; main does not yet include that dependency. Flutter CI uses 3.47.9 and the app minimum is 3.44.0.
- Source inspection shows local/remote SDP accessors, but no direct `getRemoteCertificates()` method in the current Flutter API. Candidate safe sequence: verify signed peer statement, compare the signed fingerprint to the exact remote SDP fingerprint before `setRemoteDescription`, then rely on libwebrtc DTLS certificate verification. Native Android/iOS behavior remains unverified.
- Added standalone SDP fingerprint parser and tests; it is not yet integrated with call media or signature verification.
- Existing keyring credential storage does not prove non-exportable hardware signing. Dedicated native call-key signing remains required; no MLS/cleanup/biometric/session key is reused.
- Report: `development/reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`. PR #303 remains Draft/open/unmerged; main unchanged.


## Calls native key-provider and Android WebRTC smoke — 2026-12-19

- Native signing provider design published: `development/architecture/calls/CALL-DEVICE-NATIVE-SIGNING-PROVIDER-DESIGN-v1.md`. It separates call signing from MLS, cleanup, biometric and session keys and requires native opaque signing handles. It is a proposal, not implemented.
- Android emulator integration test added for native flutter_webrtc local/remote SDP retrieval and fingerprint parity. DTLS handshake/mismatch behavior and iOS runtime remain unverified.
- SDP parser has 19 unit-test cases; exact-SHA CI was queued at source checkpoint `074c44d3b0abe252d0bd1374efafcd9eee6c7fbb`. No test pass is claimed yet.
- Full report: `development/reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`.


## PR #303 FRB lockfile artifact correction — 2026-12-20

- Previous exact-SHA CI failed because the Android job could rewrite the working-tree Flutter lockfile before the iOS artifact was packaged.
- Corrected `.github/workflows/openmls-frb-codegen.yml` to package the exact `mobile/pubspec.lock` blob from the validated source SHA, matching the existing Cargo.lock provenance check.
- Fix commit: `d683a9dcb49673786dfd97ab6fb4c2f44525669a`; workflow file read-back blob matches live main.
- New-head Actions: NOT RUN (zero check-runs/workflow runs visible at report time). This is a source correction, not a passing validation.
- PR #303 remains Draft/open/unmerged. Report: `development/reports/2026-12-20-pr303-frb-lockfile-correction.md`.


## Feed comments and likes — 2026-12-23

- Complete API contract approved by owner. Canonical task FEED-INTERACTION-001 is P1 / Beta 1.0.
- Implementation branch `feat/feed-comments-likes-beta1-2026-12-23` was created from live main SHA `8de7802c400235534d80d7edc065ae3c5ce50d1f` (0 commits behind at the last compare).
- Implemented migration 0053, server-side comments/likes store and routes, current post ACL checks, parent-row locks against delete races, idempotent comments, precise signed cursors, unique likes, persisted counters, privacy-safe inbox notifications, and typed Flutter repository methods/tests.
- New Engine DB test and Flutter tests are included. They have not yet been run on an exact PR SHA.
- Feed upload/publishing remains disabled by default. No Chat/MLS changes. Report: `development/reports/2026-12-23-feed-comments-likes-implementation.md`.


## Owner-requested five-priority remediation — 2026-12-24

- Work branch: `work/inone-five-priority-remediation-2026-12-24`.
- Draft PR: [#353](https://github.com/vahe210991-cloud/InOne-chat/pull/353), base main SHA `5d5627db7e7cd7f827a2d4344ddbb0e486779ff4`.
- Current work snapshot before this continuity update: `1d239d3cf17f371e836450774209e2d68e0a7f44`.
- MLS: ordinary build default restored to false; 2026-12-09 approval remains validation-branch-only. See the new owner decision addendum in DECISIONS.md.
- CI: iOS, FRB, native MLS, backend and exact-SHA workflows are queued on the same PR head; no result is claimed until completed on the final SHA.
- Physical acceptance: not performed. Physical Android/iOS and two-device evidence is required for Keystore/Keychain, SQLCipher purge/recovery and MLS rotation/revocation.
- Provider auth: added non-production TEST_STUB endpoint with one-use nonce, server-minted process-scoped synthetic identities in `.test.invalid`, explicit API/startup warning, production rejection in config and createServer, plus backend/mobile tests. Typed Flutter TEST_STUB session flow and debug-only SC-01/SC-06 login UI are wired; debug buttons and registration screen display the explicit TEST STUB warning. Release builds still block provider sign-in. Real Google/Apple audiences remain env-based and unavailable; no native SDK callbacks, admin-managed secret store or PA-04/PA-05 physical screens yet. Stub identity resets on backend restart and is not real OAuth.
- First-contact: owner-approved scope is Block = direct personal messages + 1:1 calls only; first message remains delivered and shows Accept/Block for non-contacts; group chats/messages, Feed, discovery/search and all other behavior unchanged. Unblock semantics not inferred. Canonical social contact/block service and UI are still missing; do not confuse Contact Card `/contacts` with social contacts.
- Calls: Calls navigation now visible with precise blocked state and a widget test. Per-device cryptographic trust anchor and signed DTLS transcript remain unapproved; media remains fail-closed.
- Feed: feed read/comments/likes are connected; production upload/worker/decoder remain gated.
- 92-screen crosswalk report: `development/reports/2026-12-24-92-screen-integration-crosswalk.md` (92 classes; 34 matched interaction records; 181 action definitions; 27 API IDs; 23 direct host references). Static evidence only, not runtime acceptance.
- Full stage report: `development/reports/2026-12-24-five-priority-remediation.md`.
- No main merge, schema migration, production upload, MLS media activation, Calls media activation, PR closure or branch deletion.


## Provider administration PA-04 — 2026-12-24

- PR #353 branch work/inone-five-priority-remediation-2026-12-24 now contains a physical Flutter PA-04 provider-admin entry screen, linked from the authenticated platform-admin profile menu and guarded by the existing server-derived platform-role presentation check (server routes remain authoritative).
- Google and Apple provider cards are visible. Debug builds display the TEST STUB-only warning; release builds clearly state that real provider sign-in is not enabled. The screen explicitly says credentials are not yet accepted or saved.
- PA-05 and backend admin-managed provider configuration remain BLOCKED: no verified persistent provider configuration API/secret facility exists yet. Do not invent a Save endpoint or put provider secrets in mobile storage/source. Next: agree authorization/step-up + secret facility, implement encrypted server storage/audit/API, then wire PA-05.
- Widget tests added but NOT RUN yet. Exact-SHA Actions and physical-device acceptance remain separate gates. PR #353 is Draft and unmerged.


## PA-05 backend update — 2026-12-24

- Backend provider configuration API and AES-256-GCM encrypted storage are now implemented on PR #353 branch. Migration 0054 adds PostgreSQL config and append-only audit tables; memory and PostgreSQL store contracts are present.
- Infra keyring: INONE_PROVIDER_CONFIG_KEYRING_JSON + INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID. Keep keys out of Git/mobile. Re-save provider records under new active key before retiring old key IDs.
- Routes are owner/admin-only; mutations require manage-platform-providers step-up and rate limiting. Read responses are no-store, client IDs masked, secrets never returned. Audit UPDATE/DELETE/TRUNCATE is blocked in PostgreSQL.
- Validation only checks bounded OIDC discovery metadata and configuration shape; it does not prove OAuth secret exchange. Enable is blocked until native SDK callbacks. When persistent config service is active, /auth/provider/verify fails closed with 503.
- PA-05 Flutter form/repository still pending. Tests added but NOT RUN yet; exact-SHA CI is required. No production credentials/keyring configured. PR #353 remains Draft/unmerged.


## PA-05 Flutter integration — 2026-12-24

- PA-04 now reads provider statuses from the backend and navigates to PA-05 detail.
- PA-05 includes Google and Apple provider-specific write-only credential forms, step-up via password or email, encrypted Save, metadata-only Validate, Disable and redacted audit timeline.
- The UI does not offer Enable until native SDK callbacks and real token exchange are implemented. TEST STUB warning remains visible in debug mode. Encryption keyring is infrastructure-only and its readiness is displayed.
- Flutter widget tests added but NOT RUN. No production keyring/credentials configured. PR #353 remains Draft/unmerged.


### Provider verification adapter follow-up (2026-12-24)

The backend now exposes only enabled/validated public provider client IDs at `GET /auth/provider/config` and routes persistent-config provider verification through the admin-managed client-ID allowlist plus provider JWKS verification. The provider enable operation intentionally remains blocked until native SDK callbacks and end-to-end mobile acceptance exist; no provider is enabled and real sign-in remains fail-closed. CI failure fixes were committed, but no exact-SHA rerun evidence is available yet.

The mobile session contract now issues the provider nonce before native SDK authentication (`issueProviderNonce`) and requires the same value when verifying the returned ID token (`verifyProviderIdentity`). Backend OIDC verification also enforces the authorized-party (`azp`) claim for multi-audience tokens. Native SDK packages/callbacks and platform OAuth client mapping are still the next implementation gate.

A server-level integration test now exercises the full admin-configured provider path: PA-05 save and metadata validation, test-only fixture enable, public client ID exposure without secrets, and signed ID-token verification through `/auth/provider/verify`. This is test coverage only; the real Enable API remains blocked.


### Native provider platform config preparation (2026-12-24)

Migration 0055 adds `client_ids_by_platform` to provider auth config. PA-05 collects Android and iOS OAuth identifiers separately; the public config endpoint exposes those IDs only for enabled and metadata-validated providers. PostgreSQL/memory stores and service tests cover the platform map. Legacy configs remain readable by mapping their old allow-list to both platforms. Native SDK callback wiring and real-device acceptance are still pending; provider Enable remains blocked.
The mobile session now exposes `providerClientIds(provider)` to fetch the enabled provider's platform-specific public IDs without sending an access token. It validates the Android/iOS map shape and returns `null` for providers that are not enabled.
For Google, PA-05 also collects a shared Web server client ID. New Google configurations require Android app ID, iOS app ID and Web server ID; backend ID-token verification accepts only the Web server ID as Google audience. Legacy records remain compatible until re-saved.

### Native provider build config follow-up

The generated iOS scaffold now accepts Google iOS client ID, Web server client ID and reversed URL scheme only from protected build variables. It validates the mapping, preserves the InOne recovery URL scheme and leaves the app unconfigured when values are missing. Python tests are wired into iOS scaffold generation. This does not add native callbacks or enable sign-in.

Android Google Credential Manager callback is now wired in the generated Android host, with the server-issued nonce and PA-05 Web client ID passed into the request. Flutter returns the ID token to the backend with the same nonce; tests cover propagation and fail-closed behavior. iOS Google and Apple platform callbacks are still outstanding; provider Enable remains blocked. Latest exact-SHA CI has not yet verified this new implementation.

### Google iOS callback update

Generated iOS AppDelegate now integrates GoogleSignIn 10.1.x through a Flutter method channel. It validates the PA-05 iOS/Web client IDs against Info.plist and passes the backend's fresh nonce into Google's native SDK before obtaining an ID token. The Flutter adapter supports Android and iOS and verifies the token with the same nonce. A Flutter test covers iOS nonce and client-ID propagation. Exact-SHA CI is still pending; Apple callbacks and device acceptance remain outstanding, and PA-05 Enable stays blocked.


### Google iOS SwiftPM correction

Flutter 3.47.9 generates the iOS app with Swift Package Manager and no Podfile. The GoogleSignIn 10.1.0 SDK is now linked directly to the Runner target in the generated `project.pbxproj`; the AppDelegate callback is registered through Flutter's plugin registrar. The previous Podfile-based generator assumption was caught by CI and replaced. Fresh exact-SHA iOS/mobile checks are pending.


### Sign in with Apple iOS callback update

Generated iOS AppDelegate now implements AuthenticationServices with SHA-256(raw server nonce), bundle-ID audience check, transient ID-token return and Apple authorization cancellation handling. Runner entitlements declare the Apple sign-in capability; Apple Developer App ID and provisioning still need the matching capability. Flutter routes release Apple sign-in on iOS and tests nonce/client-ID propagation. Android Apple Services ID + HTTPS callback is now implemented; PA-05 Enable stays blocked pending exact-SHA CI, real credentials and device acceptance.


### GoogleSignIn 10.1.0 / iOS 15 alignment

The generated iOS Xcode project now links GoogleSignIn 10.1.0 through SwiftPM and sets every build configuration to iOS 15.0. This replaces 9.2.0 because the official 10.1.0 release adds AppCheckCore 12.x compatibility for Firebase 13 under SwiftPM, matching the app's Firebase iOS SDK 13.1.1 line. Fresh exact-SHA mobile generation now passes; Flutter tests and the Xcode build are pending.


### Apple Android Services ID OAuth callback implementation

Android Apple sign-in is implemented as a server-mediated HTTPS OAuth flow. The app supplies an S256 PKCE challenge; backend issues state+nonce and a URL for the configured Apple Services ID; Apple posts to the server callback; the backend exchanges the code using a server-generated ES256 client secret based on encrypted PA-05 key material, verifies the ID token and redirects with a short-lived one-use ticket; Android redeems using the in-memory PKCE verifier. Flutter routes the result into the existing provider proof/registration flow. Android generated Gradle templates without a dependencies block are now supported by the native generation script. Backend service/API and Flutter authenticator tests were added. Latest exact-SHA CI for this implementation is queued and must pass before merge. Real Apple Developer callback registration and real-device acceptance remain external prerequisites; PA-05 Enable stays blocked.


## 2026-12-26 — Independent behavioral coverage audit (181 actions)

- Audited `main` at exact SHA `4635398d0f2437edf52d99147b24006817344fd8` in isolated branch `audit/behavioral-coverage-181-actions-2026-12-26`.
- Reviewed 41 interaction registry screens and all 181 actions. All 181 test files/test declarations and source patterns exist; 10 mapped Flutter test files contain 116 test declarations and 317 `expect/expectLater` calls.
- Action status: 15 FULL (local UI semantics only), 164 PARTIAL (widget/callback/fake-session boundary), 2 REFERENCE_ONLY (PS-02 Back/Menu). No MISSING/BLOCKED/UNVERIFIED entries. 55/181 expectedBehavior fields are boilerplate rather than action-specific acceptance criteria.
- The mapped 10 test files contain no skip/todo/disabled tests. The registry gate itself uses substring matching and does not inspect action-specific assertions; details and all per-action evidence are in `development/reports/2026-12-26-behavioral-coverage-181-actions.md`.
- Exact-SHA backend CI: Node 683 tests / 667 pass / 16 skipped / 0 fail; PostgreSQL 282/282 pass / 0 skipped. OpenMLS, Rust bridge/format, P0 validation, Backend Compose and Dev Container workflows passed. Flutter analyze, `flutter test`, mandatory interaction gate, Android emulator smoke and iOS simulator/device/WebRTC smoke all PASS on the exact SHA.
- Findings: P0 0 confirmed, P1 5, P2 6, P3 3. Separate task plan: `development/roadmaps/2026-12-26-behavioral-coverage-remediation-plan.md`.
- No product logic, test code, workflow, branch protection, production flag or WBS v1.1 weight/progress was changed. PR remains documentation-only and must not be merged without owner review.


## Feed media profile owner approval — 2026-12-27

- Owner approved ingestion of JPEG/PNG/WebP/HEIC/HEIF images and MP4 video with H.264 or H.265/HEVC plus AAC.
- Limits: image 20 MB; video 100 MB, 60 seconds, 1080p, 30 FPS.
- Derivatives: WebP image preview/thumbnail; H.264 up to 720p + AAC for video playback. HEVC/HEIC are input-only and are normalized by the worker.
- This approval does not approve production decoder digest/library versions, worker resource limits, storage/retention/cleanup or deployment. Feed upload remains fail-closed until these are completed and accepted.
- Canonical owner decision and security constraints: docs/continuity/DECISIONS.md; remediation report: development/reports/2026-12-27-release-readiness-remediation.md.
# Stage 1 CI completed — 2026-12-30

- Main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`: Flutter mobile 52466525286, Flutter iOS 52466525273, OpenMLS FRB 52466525266 all PASS.
- Audit candidate `553112ec4a4a9dc77091e7d1a08c516f587cb898`: integrity 52469790774, exact-SHA gate 52469790839, P0 validation 52469790735 all PASS.
- B10 is PASS. Audit documents were updated to reconcile completed runs. New final PR head needs fresh exact-SHA checks.
- Stage 1 inventory is complete; Beta 1.0 remains NO-GO because B1–B9 and B12–B14 remain open (B10 is closed, B11 is PASS).

---

# Current state — 2026-12-31 after PR #381

- Live main: `5f8c5d526077fa44005253b09ee79036e5f209fc`, identical to PR #381 merge commit.
- PRs #377–#381 are merged. Their MLS P1 fixes (real Remove Commit, durable inbox/ACK, ACK restart persistence, excluded-member ciphertext rejection and invalid UTF-8 recovery) passed exact-head CI. Current-main P0 52902973613, OpenMLS 52902973507 and Native MLS 52902973515 also passed on the exact main SHA.
- Flutter mobile 52902973488 and Flutter iOS 52902973506 were still running at the latest check; do not claim their current-main acceptance until complete.
- Organization purge backend/native foundations exist, but the initiating leave handler does not run the lifecycle barrier immediately after creating the operation and retains organization-associated cover/workspace/activity/project state in memory. No two-independent-device + real server + persistent SQLCipher integration test was found. MLS attachment manifests/outbox are inside the organization SQLCipher database and are removed with it; applicant-owned organization-creation documents stay outside member-leave purge. External cache/push/OS-copy boundaries and physical Keychain/Keystore acceptance remain open. Keep `_organizationPurgeReady=false`.
- Calls remains fail-closed (`identityBindingVerified=false`). Existing protocol proposal is not approved. Obtain independent cryptographic review and owner approval before implementation.
- Current open PR inventory after PR #383: 66 (61 to main, 5 stacked); 320 branches and 283 closed PRs (147 merged, 136 unmerged). 55 branch refs have no PR-head association. PRs #382 and #383 are documentation-only Drafts; PR #299 remains diverged and non-mergeable.
- Beta 1.0 remains NO-GO. Next implementation work is organization leave/purge; do not repeat MLS fixes already merged.
