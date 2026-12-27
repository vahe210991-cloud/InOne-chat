# InOne — Production Release Readiness Audit

**Audit date:** 2026-12-27  
**Repository:** vahe210991-cloud/InOne-chat  
**Base branch:** main  
**Base commit:** c18d8bb4db2704aac419fe07da5561230f29655f  
**Audit branch:** audit/release-readiness-2026-12-27  
**Scope:** read-only source, documentation, test inventory and GitHub Actions evidence review. No product code, schemas, workflows, configuration or production infrastructure were changed.

> **Verdict: NOT READY FOR PRODUCTION.** Several substantial components exist and have meaningful automated tests, but critical release capabilities remain disabled, incomplete, or not accepted on real infrastructure/devices. This is not a claim that the product is generally non-functional: it is a finding that the evidence and operational gates required for a production release are not complete.

## A. Executive Summary

### A1. Result

The current main snapshot contains a substantial Beta 1.0 implementation: a Flutter mobile host, canonical Node.js Engine B backend, PostgreSQL persistence and 55 migrations, a Rust/OpenMLS bridge, Firebase push integration, Contact Card package, organization workflows, Feed read/comments/likes paths, and extensive automated test suites.

The product is nevertheless **NOT READY** for a production release.

The principal blockers are:

1. Native MLS is explicitly disabled by default in ordinary mobile builds. Chat history, message sending/sync and encrypted attachments therefore remain unavailable in the ordinary build, despite the substantial Rust implementation.
2. Calls cannot start or be answered with media: the mobile call identity verification constant is hard-coded false. The source audit also records unresolved per-device authorization, call identity, DTLS transcript binding, signaling security and native wake-up requirements.
3. SMS verification has no production sender. Engine B defaults to an in-memory outbox sender; the canonical server bootstrap does not inject a real SMS provider. With SMS disabled, phone-verification endpoints return 503.
4. Feed upload remains disabled by default and production upload/worker/media acceptance is not established.
5. Production deployment, backup/restore, monitoring, alerting, rollback, SMTP/domain delivery and platform signing/association requirements have not been accepted operationally.
6. Current-main exact-SHA validation is still running for Flutter, iOS and FRB. Backend Node/PostgreSQL results cited in the latest behavioral audit belong to an earlier SHA, not this audit SHA.
7. A portion of the 181-action UI registry verifies local widget/callback behavior rather than end-to-end product behavior. The registry gate itself uses substring matching and does not validate action-specific assertions.

### A2. Section status counts

| Status | Count |
|---|---:|
| READY | 0 |
| READY WITH CONDITIONS | 5 |
| NOT READY | 14 |
| NOT IMPLEMENTED | 3 |
| NOT VERIFIED | 2 |
| **Total assessed areas** | **24** |

The 24 rows are release-relevant functional/technical areas. Historical archives and prototypes are separately classified in Architecture Inventory and are not counted as production modules.

### A3. Overall test readiness

Test assets are extensive: 154 backend test files, 51 mobile test files, 3 mobile integration-test files, and one package-level Contact Card test file are present in the recursive tree. Rust coverage includes inline and crate tests; prior project evidence records 64 inline Rust tests for the control-store crosswalk.

This inventory is not equivalent to a green current-SHA test run. On this audit SHA, three relevant workflows were still in progress at the time of inspection:

- Flutter mobile validation, run 52076016127.
- OpenMLS Flutter Rust Bridge generation, run 52076016133.
- Flutter iOS validation, run 52076016138.

The only completed run on this SHA in the retrieved list was a Dependabot dynamic workflow, which is not product acceptance. Backend Node/PostgreSQL test totals in the 2026-12-26 report were run on SHA 4635398d0f2437edf52d99147b24006817344fd8 and must not be represented as current-SHA results.

## B. Architecture Inventory

### B1. Current repository structure

The recursive Git tree for the audited commit contains **1,981 entries** and is not truncated.

| Area | Current role / evidence |
|---|---|
| mobile/ | Flutter Beta 1.0 mobile application, production entry point, native UI, repositories, session/network layers, Rust bridge, Android/iOS hosts and tests. |
| mobile/rust/ | Rust FFI crate for native MLS/session storage and protected key operations. |
| inone-development-archive-0.6.0/engine/ | Canonical Beta 1.0 Engine B Node.js backend. The directory name is historical; engine README explicitly says it is the active canonical backend. |
| inone-development-archive-0.6.0/engine/src/ | HTTP API, identity/authentication, PostgreSQL store, migration runner, email, push, Feed, Contact Card, provider auth and call control. |
| inone-development-archive-0.6.0/engine/migrations/ | 55 SQL migrations, numbered 0002 through 0055. |
| inone-development-archive-0.6.0/engine/test/ | 154 backend test files, including PostgreSQL and integration-oriented tests. |
| packages/inone_contact_card/ | Separate Flutter Contact Card package with domain, data, presentation and UI layers. |
| .github/workflows/ | CI, platform builds, backend compose acceptance, MLS/FRB, Contact Card, security and other validation workflows. |
| development/ | Plans, reports, architecture decisions, runbooks, acceptance records and continuity documentation. |
| docs/ | Product-functionality, security and continuity evidence. |
| architecture/ | Cross-cutting architectural decisions and mobile integration plans. |
| inone-development-0.7/ | Future-version development/reference material. Not automatically Beta 1.0 runtime. |
| inone-engine-poc-0.6.0/ | Historical engine proof-of-concept. Not the canonical Beta 1.0 backend. |
| inone-development-archive-0.6.0/ | Contains both canonical Engine B and historical/legacy materials. Inclusion is not by itself proof of runtime use; the engine README, package identity, mobile/rust Cargo path and source-of-truth documents establish the canonical Engine B paths. |
| мусорный ящик/ | Explicitly retained legacy/reference UI assets and legacy host code. Not to be treated as active production code without a runtime dependency. |
| root-level inone_*.dart files and ZIPs | Standalone design/demo/reference material. They are not evidence of the mobile production application being wired to those screens. |

### B2. Current product architecture

The current Beta 1.0 client is native Flutter. The backend is Node.js Engine B with PostgreSQL as the production persistence path. Mobile MLS uses Rust FFI, OpenMLS and SQLCipher, with protected platform key storage on Android/iOS. Firebase Messaging provides message push; SMTP plus a durable encrypted PostgreSQL queue is the email path. Feed media processing and storage are separate worker/object-store components. Contact Card is a package with a backend runtime and typed Flutter transport adapter.

The engine directory's historical name is a documentation/repository-layout hazard, not evidence that it is inactive: its README calls it the canonical Beta 1.0 backend, package identity is inone-backend, mobile/rust Cargo.toml depends on its Engine B MLS crate, and mobile/README directs local backend startup to this path.

### B3. Release scope boundary

The repository mandate and approved WBS identify Beta 1.0 as the current release stage. Beta 2.0 CRM, Tasks/Calendar and Sindy/AI concepts must not be counted as implemented Beta 1.0 features merely because UI models/screens or plans exist. They are future-scope or placeholder surfaces unless separately approved into the release scope.

## C. Release Readiness Matrix

Scoring: 0 Not implemented; 1 Stub; 2 Incomplete; 3 Implemented, insufficiently verified; 4 Release candidate; 5 Production ready. Scores are evidence-based source/release assessments, not percentages.

| Functional area | Code | Tests | Integration | Security | Production | Status | Evidence / reason |
|---|---:|---:|---:|---:|---:|---|---|
| Identity, authentication, registration and recovery | 4 | 3 | 3 | 3 | 2 | NOT READY | Engine routes and rules exist; real email/provider operations and production operational acceptance remain incomplete. |
| Profile and personal data | 3 | 2 | 3 | 3 | 2 | NOT READY | Authenticated profile/locale flows exist; UI action evidence is often callback/fake-session level; production data lifecycle not fully accepted. |
| Social contacts / contact graph / first-contact policy | 0 | 0 | 0 | 2 | 0 | NOT IMPLEMENTED | Contact Card is not a social-contact service. Prior current-state records distinguish Contact Card from the missing social contact/block service. |
| Chats, groups and MLS messaging | 4 | 3 | 2 | 3 | 1 | NOT READY | Engine B and Rust MLS implementation exist, but native MLS defaults false in ordinary builds. |
| Message delivery, sync, inbox/outbox and realtime | 3 | 3 | 2 | 3 | 1 | NOT READY | Durable queues and sync paths exist; product chat operations depend on the gated native MLS runtime and device acceptance. |
| 1:1 audio/video calls | 2 | 2 | 1 | 1 | 1 | NOT READY | Call control is account-scoped; mobile identity-binding gate is hard-coded false; video and secure media acceptance are incomplete. |
| Push notifications | 4 | 3 | 3 | 3 | 2 | NOT READY | FCM sender and mobile lifecycle exist; APNs/FCM physical-device delivery and provider acceptance remain external gates. |
| Contact Card | 4 | 3 | 3 | 4 | 2 | READY WITH CONDITIONS | Package, backend services and app transport exist; QR/NFC/Bluetooth/address-book/native share/Wallet adapters are explicitly not implemented. Licensing provenance also requires confirmation. |
| Files and encrypted attachments | 3 | 3 | 2 | 3 | 2 | NOT READY | Engine encrypted file paths and Rust attachment operations exist; MLS is disabled by default and device/two-device acceptance is pending. |
| User search | 3 | 3 | 3 | 3 | 2 | READY WITH CONDITIONS | Typed search and authenticated API path exist; full cross-user authorization and live-scale behavior are not established by current evidence. |
| Settings, localization and session preferences | 3 | 3 | 3 | 3 | 2 | READY WITH CONDITIONS | Locale and settings persistence are present; several settings are presentation or server-contract dependent and production acceptance is incomplete. |
| Flutter mobile UI and navigation | 3 | 2 | 2 | 3 | 2 | NOT READY | Native UI is present, but the behavioral audit rates 164/181 actions PARTIAL and 2 REFERENCE_ONLY. |
| Backend API and business logic | 4 | 3 | 3 | 3 | 2 | READY WITH CONDITIONS | Canonical Engine B, PostgreSQL store, server routes and test suite exist; production deployment and current-SHA backend evidence remain outstanding. |
| Database, schema and migrations | 4 | 3 | 3 | 4 | 2 | READY WITH CONDITIONS | PostgreSQL store and 55 migrations exist; clean deployment/upgrade/rollback and production restore acceptance are not demonstrated. |
| Cryptography, key management and MLS | 4 | 3 | 2 | 4 | 1 | NOT READY | Strong fail-closed design and SQLCipher/protected key code exist; ordinary build gate is off and physical-device/two-device/security acceptance is incomplete. |
| Organizations, roles, requests and data purge | 4 | 3 | 3 | 4 | 2 | NOT READY | Substantial backend authorization and purge code exists; multi-device/device-erasure and physical acceptance remain required. |
| Feed read, comments, likes and publishing | 3 | 3 | 2 | 3 | 1 | NOT READY | Read/comments/likes have backend and Flutter paths; production upload/worker/media intake remains gated. |
| Admin functions and provider administration | 3 | 3 | 2 | 3 | 2 | NOT READY | Admin request/provider configuration flows exist; provider activation and real provider credentials/native acceptance remain incomplete. |
| Analytics, metrics, monitoring and alerting | 2 | 1 | 1 | 2 | 1 | NOT VERIFIED | Logger and operational runbook exist, but no accepted production monitoring/alerting destination, on-call or metrics evidence was found. |
| CI/CD, supply chain and release build | 4 | 3 | 3 | 3 | 2 | NOT READY | Many workflows and pinned actions exist; current SHA workflows were still running and production signing/release/deployment acceptance is absent. |
| External integrations (SMTP, SMS, OAuth, Firebase, TURN) | 2 | 1 | 1 | 2 | 1 | NOT READY | SMTP adapter exists but live delivery is not accepted; SMS sender is a memory stub; provider activation and TURN operations are not accepted. |
| Backup, disaster recovery and rollback | 2 | 1 | 1 | 2 | 1 | NOT VERIFIED | Code/tests/runbook references exist, but external backup, PITR, cross-store reconciliation, restore rehearsal, measured RPO/RTO and operator evidence are missing. |
| Web client / browser runtime | 0 | 0 | 0 | 0 | 0 | NOT IMPLEMENTED | Current bridge/generator is Android/iOS only; no web target/browser bridge/storage design is evidenced. |
| Beta 2.0 CRM, Tasks/Calendar and Sindy | 0 | 0 | 0 | 0 | 0 | NOT IMPLEMENTED | Future-scope concepts and UI/reference files are not Beta 1.0 implementations. Not a Beta 1.0 blocker unless scope changes. |

No row is scored 5 because no area has both complete implementation and current-SHA, production-equivalent acceptance evidence sufficient to justify Production ready.

## D. Stub and Placeholder Inventory

This section distinguishes production-impacting stubs/gates from intentionally isolated test doubles and out-of-scope UI.

### D1. Production-impacting or release-blocking

| ID | Area | Exact location | Current behavior | Production requirement / why blocked | Priority |
|---|---|---|---|---|---|
| STUB-001 | SMS delivery | inone-development-archive-0.6.0/engine/src/sms.js:6-14; server.js:196-200, 470-473; main.js:108-148 | createMemorySms stores phone/message pairs in a process-local array. createServer defaults to this sender. main.js does not inject a production SMS provider. | A successful send must reach an actual provider, with provider errors, delivery status, retries, abuse controls and secrets handled outside source. With smsEnabled false, verification endpoints return 503 at server.js:2135 and 2159. If enabled without an injected provider, codes are only placed in memory. | P1 |
| STUB-002 | Native MLS activation | mobile/lib/app/inone_mobile_app.dart:98-103, 250 | INONE_MLS_NATIVE_ENABLED defaults false; bridge is only injected when explicitly enabled. | Normal builds do not activate message history, send/sync or encrypted attachments. Keep fail-closed behavior, but complete device/security acceptance and owner release approval before enabling. | P0 |
| STUB-003 | Calls media identity gate | mobile/lib/ui_dart_source/screens/main/inone_audio_call_screen.dart:10-11, 57-69, 93-100, 124-127; mobile/lib/app/inone_mobile_app.dart:1310-1355 | identityBindingVerified is a compile-time false constant. Outgoing call start and incoming answer return without starting media. | Implement the approved device identity and signed DTLS transcript binding, per-device authorization, replay protection, native platform key handling and independent review. | P0 |
| STUB-004 | Feed upload | engine/src/config.js:37; engine/src/main.js:73-108 | INONE_FEED_UPLOAD_ENABLED defaults false; worker/storage setup only runs when enabled. | Complete production media intake/worker/decoder/storage, quota, retention, abuse scanning and real object-store acceptance. Do not count read/comments/likes as publication acceptance. | P1 |
| STUB-005 | Production SMS verification | engine/src/config.js:79; server.js:2135-2160 | SMS is disabled by default and routes explicitly return 503 when disabled. There is no real provider adapter passed by canonical main bootstrap. | Implement and verify provider integration or remove phone verification from release scope with an explicit product decision. | P1 |
| STUB-006 | Production deep links | mobile/README.md, sections “Recovery deep links and remaining acceptance blockers” | Beta uses custom inone:// scheme. | Configure verified Android App Links/iOS Universal Links on the production domain, with association files, signing and platform acceptance. | P1 |

### D2. Explicitly isolated test-only stubs / not production defects by themselves

| ID | Area | Exact location | Classification |
|---|---|---|---|
| TEST-001 | Provider test identities | engine/src/server.js:242-280; config.js:67-96; mobile/lib/app/inone_mobile_app.dart:759-775 | TEST_STUB mode is explicitly non-production and rejected by production configuration/server checks. Debug UI intentionally uses this path. It is not a real Google/Apple identity proof. Preserve the production guard. |
| TEST-002 | In-memory backend store | engine/src/main.js:21-27 and engine README | The normal server entry point creates PostgreSQL pool/store; null-pool memory mode is described as tests/development. Do not treat it as the production persistence path. |
| TEST-003 | Test fake repositories | mobile/test/** | UnimplementedError and fake callback implementations found in test files are test doubles. They are not production stubs unless imported into runtime; no such runtime import was established by this scan. |
| TEST-004 | Generated FRB artifacts | mobile/README.md, “Native Rust / Flutter bridge generation”; .github/workflows/openmls-frb-codegen.yml | Generated bridge files are created in CI artifacts and not committed automatically. This is a build reproducibility/clean-checkout gate, not a fake runtime implementation. |
| SCOPE-001 | Contact Card exchange transports | packages/inone_contact_card/README.md, “Not implemented by this package” | QR rendering/scanning, NFC, Bluetooth, native address book, system share sheet and Wallet integrations are explicitly out of package scope. Exchange selector is presentation only. Do not advertise those transports as operational. |
| SCOPE-002 | Beta 2.0 screens | mobile approved UI CRM/tasks/calendar/Sindy screens and development/PROGRESS-BASELINE.md | Future-scope/placeholder screens. They are not Beta 1.0 product behavior and must not be wired as if complete. |

### D3. Documentation inconsistencies

- Root README.md describes a reusable UI package and states that analyze/tests were not run. The actual application is under mobile/; use mobile/README.md and the current architecture/source-of-truth docs for runtime facts.
- mobile/README.md contains older statements that provider callbacks are not connected, while the current app source includes Google Android/iOS and Apple iOS native authenticator branches. The app source does not route Apple sign-in on Android in the inspected _providerLogin branch. Reconcile docs with exact platform behavior.
- Historical Engine B README sections describe a previous temporary engine and in-memory server; the same README explicitly says those sections are historical and not authoritative for current Beta 1.0. Do not use that legacy prose as a current architecture description.
- Prior audit PR #352 is explicitly PARTIAL and based on a different main SHA. It is not current-main release acceptance.

## E. Test Coverage Assessment

### E1. Inventory

| Layer | Files / evidence | Assessment |
|---|---|---|
| Backend Node | 154 test files under canonical engine/test/ | Broad unit, API, authorization, migration, PostgreSQL, worker and integration-oriented test inventory. |
| PostgreSQL | DB-specific suites included in engine package scripts and prior reports | Strong prior evidence, but current audit SHA run not retrieved as completed. |
| Flutter unit/widget | 51 files under mobile/test/ | Broad API client, repositories, session, UI and interaction tests. Many are callback/fake-session tests. |
| Flutter integration | 3 files under mobile/integration_test/ | Real Engine auth host E2E, WebRTC native fingerprint probe, SQLCipher/protected-store runtime smoke. Requires configured services/platform runners. |
| Contact Card package | 1 package-level test file | Domain/package coverage exists; app adapter tests are additional mobile tests. |
| Rust/OpenMLS | Rust crate tests and CI validation workflows | Prior source crosswalk records 64 inline control-store tests; native runtime must still be accepted on devices. |
| CI | backend compose, Flutter, iOS, FRB, MLS, Contact Card, security and other workflows | Current-SHA status must be read from exact runs; existence of a workflow is not PASS. |
| Performance/load | bench directories and selected worker tests exist | No current production-scale load/soak result or accepted capacity target was established in this audit. |
| Real external integrations | SMTP, FCM/APNs, OAuth, SMS, TURN | Live provider/device acceptance remains outstanding. |

### E2. Current-SHA execution

At inspection time, the following runs referenced exactly c18d8bb4db2704aac419fe07da5561230f29655f:

| Workflow | Run | Result at audit time |
|---|---:|---|
| Flutter mobile validation | 52076016127 | IN_PROGRESS; job flutter |
| OpenMLS Flutter Rust Bridge generation | 52076016133 | IN_PROGRESS; job generate-and-validate |
| Flutter iOS validation | 52076016138 | IN_PROGRESS; job ios |
| Dependabot dynamic workflow | 52076148829 | SUCCESS; not a product acceptance workflow |

No current-SHA backend Node/PostgreSQL test result was present in the retrieved run list. Do not transfer a result from another SHA to this baseline.

### E3. Previous exact evidence, not current-SHA acceptance

The 2026-12-26 behavioral coverage report records the following on SHA 4635398d0f2437edf52d99147b24006817344fd8:

- Node: 683 tests, 667 pass, 16 skipped, 0 fail.
- PostgreSQL: 282/282 pass, 0 skipped.
- Flutter analyze, flutter test, mandatory interaction gate, Android emulator smoke and iOS simulator/device/WebRTC smoke were reported PASS on that earlier SHA.
- OpenMLS, Rust bridge/format, P0 validation, Backend Compose and Dev Container workflows were reported PASS on that earlier SHA.

These are useful recent baseline evidence but not a substitute for re-running the backend suites on c18d8bb4db2704aac419fe07da5561230f29655f.

### E4. Test credibility findings

The 2026-12-26 behavioral report reviewed 181 registered actions:

- 15 FULL, explicitly limited to local UI semantics.
- 164 PARTIAL, commonly widget/callback/fake-session boundary coverage.
- 2 REFERENCE_ONLY (PS-02 Back/Menu).
- 55/181 expectedBehavior entries are boilerplate rather than action-specific acceptance criteria.
- The registry gate uses substring matching and does not inspect action-specific assertions.
- 10 mapped Flutter test files contain 116 test declarations and 317 expect/expectLater calls; the existence of assertions does not prove every action-specific backend contract.
- The report found no skip/todo/disabled tests in the 10 mapped files, but backend Node suite had 16 skipped tests on its older SHA.

### E5. Missing or insufficient critical scenarios

1. Two-device real-user registration/login/recovery/logout with live SMTP and mailbox provider.
2. Real SMS delivery and verification, including retries, rate limits, delivery failures and duplicate-number races.
3. MLS join/invite/Welcome, epoch transitions, send/receive, restart, offline retry, ACK-after-durable-persistence and revocation on physical Android and iOS devices.
4. Two-device message and attachment interoperability across Android/iOS, including network interruption and app restart.
5. Calls with real authenticated devices, verified call identity, DTLS fingerprint binding, ICE restart, renegotiation, TURN and media gating.
6. FCM-to-APNs physical notification delivery, app terminated/background/foreground lifecycle and post-revocation behavior.
7. Feed production upload, worker crash/retry, quarantine, decode, object-store failure, cleanup and retention with real isolated storage.
8. Production PostgreSQL migration/upgrade/rollback rehearsal and object-file/database backup reconciliation.
9. Load/soak tests for concurrent auth, messaging, inbox delivery, calls and Feed workers against declared capacity targets.
10. Security tests for IDOR/BOLA across all resource families and organization membership/revocation state, on current SHA.

## F. Security Assessment

### F1. Identity and user identifier privacy

The backend generates account identifiers using 12 cryptographically random bytes, prefixed with u (engine/src/account-rules.js:7). This is a random 96-bit identifier, not a sequential CUID. It is materially harder to guess than a sequential identifier, but it must never be treated as an authorization mechanism.

Authorization must continue to be derived from the authenticated session and resource ownership/membership checks. The inspected backend routes repeatedly call authed(req); the PostgreSQL store includes explicit user/resource/membership predicates and transaction locks in sensitive paths. The security acceptance criterion remains: possession or guessing of a user ID must not grant access to profile, rooms, files, organization data, messages or device state.

This audit did not execute a live adversarial IDOR/BOLA test suite against a deployed environment. Therefore no claim is made that all resource families are exploit-free.

### F2. Positive source controls observed

- Password hashes use per-password random salt and scrypt; comparison uses timingSafeEqual (account-rules.js:9-18).
- Production config rejects short/test-marked PIN pepper and object signing secret; requires HTTPS public URL, SMTP with TLS, file directory, Firebase project, push encryption key, docs secret and disables test UI (config.js:186-200).
- Provider TEST_STUB is rejected in production configuration and createServer (config.js:67-96; server.js:242-245).
- Native MLS code is designed fail-closed, with SQLCipher and platform protected key stores; missing organization key for an existing DB is not silently regenerated (mobile/rust/src/secure_store.rs).
- Mobile MLS remains disabled by default until physical-device, recovery, two-device and security acceptance (inone_mobile_app.dart:98-103).
- Call media remains gated pending cryptographic device identity binding.

### F3. Security gaps / unresolved risks

1. Calls: live-main contract is account-scoped, not device-bound; no signed call identity/DTLS transcript fields are in the current schema. The verified Calls contract states that WebSocket signaling is planned, not implemented, and call-specific PushKit/VoIP wake-up is absent. Independent review leaves key lifecycle, signature/wire format, DTLS access, TURN and rate-limit issues open.
2. MLS: native runtime disabled in ordinary builds; physical Android/iOS and two-device tests remain required before activation. CI compilation is not equivalent to platform key protection/recovery acceptance.
3. SMS: production verification cannot be relied on until a real provider is injected and delivery is verified. A memory outbox is not delivery.
4. Provider OAuth: debug path is explicitly TEST_STUB; release path depends on real native SDK configuration, credentials and device E2E. The inspected app branch supports Google on Android/iOS and Apple on iOS; Apple Android is not routed in this branch.
5. Backup/restore: separate DB and file stores are not one atomic snapshot. No accepted PITR, production restore rehearsal or measured RPO/RTO is evidenced.
6. Observability: runbook has empty monitoring/alerting/on-call inputs. Avoid logging tokens, phone/email verification codes, FCM/APNs identifiers, SDP/ICE or cryptographic material.
7. Dependencies/supply chain: workflows and Dependabot are present, but current-SHA advisory triage, SBOM verification and production image provenance must be checked on the release candidate. Historical supply-chain audit lists these as outstanding acceptance actions.
8. Rate limits: backend has device/IP controls in some call paths and rate-limit tests, but complete endpoint-family and distributed multi-instance behavior needs current PostgreSQL-backed verification.

### F4. Security verdict

No confirmed P0 remote exploit was established by this read-only review. This is not a clean security certification. Calls and native MLS have explicit release gates; production identity/privacy and resource authorization still require current-SHA adversarial testing and device/infrastructure acceptance.

## G. End-to-End User Journeys

| Journey | Observed chain | Result / stopping point |
|---|---|---|
| Email registration | Flutter SC-02/SC-03/SC-04 → InOneSession → Engine B registration/email-code routes → PostgreSQL → SMTP queue/provider → UI | Source path exists. Live SMTP/domain delivery and current-SHA backend/mobile E2E are not accepted. |
| Password login | Flutter SC-01 → InOneSession/ApiClient → Engine B /login → account/device/session store → authenticated UI | Source path exists. Full production session/refresh acceptance on current SHA and real devices remains incomplete. |
| Google/Apple sign-in | Login UI → debug TEST_STUB or release native authenticator → nonce/ID token → backend provider verification/config → session | TEST_STUB is not real auth. Release native path depends on platform credentials and external device acceptance; Apple Android is not routed by inspected app branch. |
| Recovery | UI/deep link → session recovery API → Engine B recovery window/codes → email delivery → password update/session/device revocation → UI | Source and integration test exist. Production domain links and real email delivery remain gates. |
| Profile | UI → authenticated GET/PATCH → backend profile store → UI | Main profile/locale path exists. Some displayed counters remain placeholders because API does not supply those values; broader profile editing is not fully evidenced. |
| Chat list | Flutter → authenticated GET /rooms/mine → backend membership filtering → UI | Available while MLS is disabled. It does not prove room history or message send. |
| Chat history/send/attachments | Flutter → InOneSession → Rust/OpenMLS bridge → SQLCipher durable store/outbox → Engine B MLS API → recipient device → durable local persistence → ACK → UI | Native bridge source exists, but ordinary build defaults MLS off. This journey is blocked until explicit activation and physical/two-device acceptance. No plaintext fallback is allowed. |
| Group join/invite | Flutter/API → Engine B membership/MLS commit and Welcome → device key-package claim → Rust MLS → durable epoch/state | Source and test assets exist. Device-level acceptance and end-to-end join/Welcome/epoch/revocation matrix remain required. |
| Push notification | FCM/APNs → generic opaque event → mobile receive lifecycle → authenticated session → server membership check → Rust MLS decrypt → UI | Code exists; physical APNs/FCM and device acceptance remain outstanding. Without native MLS, app safely returns to Chats rather than exposing plaintext/ciphertext. |
| Audio call | Call UI → account-scoped call API → REST signal polling → flutter_webrtc → DTLS | Stops before media: identityBindingVerified is false and start/answer handlers fail closed. No accepted call identity protocol/DTLS binding. |
| Contact Card share | Flutter package → typed AppContactCardTransport → backend Contact Card routes/store → resolve/share UI | Core profile/share path exists. QR/NFC/Bluetooth/native address-book/system share/Wallet adapters are explicitly absent. |
| Feed publication | UI → API upload intake → quota/reservation → encrypted quarantine/object store → worker/decode/cleanup → post visibility | Upload is disabled by default. Read/comments/likes source is present but does not establish production publishing. |
| Organization document / purge | Flutter → authenticated API → PostgreSQL authorization/purge ledger → Rust/device cleanup → encrypted local data removal | Substantial implementation exists; revoked-device and physical-device multi-store purge acceptance remains required. |

## H. Production Infrastructure Assessment

| Control | Finding | Status |
|---|---|---|
| Production config validation | Strict required secrets, SMTP/TLS, Firebase, files path, HTTPS URL and test-mode rejection exist in config.js. | IMPLEMENTED, NOT OPERATIONALLY VERIFIED |
| Production deployment manifest | No accepted production deployment manifest/platform configuration was found in the reviewed runbook/continuity evidence. | NOT VERIFIED |
| Database migrations | 55 migrations and migration runner exist. | IMPLEMENTED; clean production migration rehearsal NOT VERIFIED |
| Health/readiness | /healthz and /readyz routes are referenced in mobile integration docs. | SOURCE PRESENT; production probe/alert acceptance NOT VERIFIED |
| Monitoring/alerting | Runbook has empty destination/on-call fields. | NOT VERIFIED |
| Database backup | Code/tests/runbook references exist. External backup, encryption, retention and restore drill are not accepted. | NOT VERIFIED |
| Object/file backup | Separate from database backup; no atomic cross-store snapshot/reconciliation accepted. | NOT VERIFIED |
| PITR and RPO/RTO | No configured/verified production PITR or measured RPO/RTO evidence. | NOT VERIFIED |
| SMTP | SMTP adapter and encrypted durable queue exist; real domain/provider, SPF/DKIM/DMARC and controlled mailbox delivery remain operational gates. | NOT ACCEPTED |
| SMS | No production SMS sender injection. | NOT IMPLEMENTED |
| Firebase/APNs | Firebase sender/client lifecycle exists; real provider and physical-device acceptance remain pending. | NOT ACCEPTED |
| TURN / call infrastructure | TURN provisioning and operational readiness not claimed; call media remains blocked. | NOT IMPLEMENTED / NOT ACCEPTED |
| App signing | Current CI uses unsigned builds/read-only secrets boundary. Production signing certificates/profiles and store publication workflow are not accepted. | NOT VERIFIED |
| Deep links | Custom inone:// Beta scheme exists; verified App Links/Universal Links on production domain remain required. | NOT READY |
| Rollback | Runbook describes rollback principles, but approved deployment/rollback mechanism and operator evidence are blank. | NOT VERIFIED |
| Scaling | No current load/soak/capacity acceptance found for production scale. | NOT VERIFIED |

## I. Release Blockers

### P0 — must close before any production release

| ID | Area | Description / evidence | Consequence | Required action and acceptance |
|---|---|---|---|---|
| P0-01 | MLS/chat security | Native MLS defaults false (mobile/lib/app/inone_mobile_app.dart:98-103). Chat history/send/attachments are gated. | Core secure messaging is unavailable in ordinary builds; enabling without device acceptance risks data loss or cryptographic failure. | Complete exact-SHA Rust/FRB/Flutter validation, Android Keystore and iOS Keychain physical tests, two-device interoperability, restart/offline/ACK/recovery/revocation and security review. Keep fail-closed until all pass and owner explicitly approves. |
| P0-02 | Calls security | identityBindingVerified is false; outgoing/answer paths return before media. Current API is account-scoped, without device identity/DTLS transcript fields. | Calls cannot be safely offered as operational encrypted calls. | Approve and implement call identity key lifecycle, device binding, signed transcript/DTLS fingerprint verification, replay/race controls, native platform providers, per-device API authorization and independent cryptographic review. Verify real Android/iOS calls including ICE restart/TURN. |

### P1 — mandatory release blockers

| ID | Area | Description / evidence | Consequence | Required action and acceptance |
|---|---|---|---|---|
| P1-01 | SMS | Memory sender at engine/src/sms.js:6-14; server.js:200; no provider passed from main.js; disabled endpoints return 503 at server.js:2135/2159. | Phone verification cannot be relied on. | Implement a real provider adapter, secure config, delivery/retry/idempotency/rate-limit tests and controlled live delivery. |
| P1-02 | Email delivery | SMTP transport is required by production config but real provider/domain delivery is not accepted. | Registration/recovery/step-up email can fail in production. | Configure provider/domain, SPF/DKIM/DMARC/TLS; run controlled registration/recovery/step-up mailbox smoke with safe redacted logs and durable queue failure/retry tests. |
| P1-03 | Feed publishing | INONE_FEED_UPLOAD_ENABLED defaults false (config.js:37); upload setup is conditional in main.js:73 onward. | Publish/media feature not operational in normal configuration. | Complete upload intake, worker, decoder, quarantine/output object stores, quota/retention/cleanup and real isolated-storage acceptance, or explicitly remove publishing from release scope. |
| P1-04 | Provider auth | Debug uses TEST_STUB; release path depends on native SDK, client IDs and external credentials. App branch routes Apple only on iOS. | Social login cannot be represented as fully supported across all promised platforms. | Decide supported platform/provider matrix; complete native callback/config/nonce/token verification E2E on real devices, or explicitly scope out unsupported provider/platform paths. |
| P1-05 | Production operations | No accepted production manifest/platform, monitoring/on-call, backup/restore, PITR, RPO/RTO or rollback evidence. | No demonstrated deployability or recoverability. | Supply production target/config, secret/IAM model, immutable image, health/alerts, DB+object backup reconciliation, restore drill, rollback rehearsal and operator sign-off. |
| P1-06 | Deep links | Beta custom scheme only; verified App/Universal Links are outstanding. | Recovery links are not production-domain verified. | Configure domain association and signed platform builds; test verified links, fallback, token secrecy and no-store/referrer behavior. |
| P1-07 | Push | FCM/APNs physical-device delivery remains unaccepted. | Incoming message notifications may not reliably reach devices. | Live FCM and physical Android/iOS/APNs tests for foreground/background/terminated, revoked devices and generic payload privacy. |
| P1-08 | File/MLS attachments | Attachment operations depend on native MLS and SQLCipher; ordinary MLS gate is off. | Encrypted file send/download is not available in normal release configuration. | Close P0-01 and run large-file, retry, resume, integrity, revocation and cross-device tests. |
| P1-09 | Authorization/privacy | No live adversarial current-SHA IDOR/BOLA suite across all resource families was run in this audit. | A guessed/obtained user or resource ID could expose data if any route lacks ownership checks. | Add/run a comprehensive authenticated cross-account denial matrix for profile, rooms, files, organizations, devices, contact cards, Feed and calls on current SHA; verify same error privacy and audit behavior. |
| P1-10 | Current-SHA acceptance | Flutter/iOS/FRB workflows were in progress; backend Node/Postgres results cited in prior report belong to older SHA. | Release candidate lacks a complete same-SHA evidence set. | Re-run all required backend, PostgreSQL, Rust, FRB, Flutter, Android, iOS, integration and security workflows on one immutable release SHA; all required jobs must be PASS, no skipped/queued/cancelled checks. |

### P2 — important before broad rollout

| ID | Area | Description | Acceptance |
|---|---|---|---|
| P2-01 | UI behavioral coverage | 164/181 actions PARTIAL, 2 REFERENCE_ONLY; 55 boilerplate expectedBehavior fields. | Replace generic expectations with action-specific acceptance and backend contract assertions; ensure registry gate validates assertions, not just names. |
| P2-02 | Contact Card | QR/NFC/Bluetooth/address-book/system share/Wallet adapters absent; archive lacked LICENSE. | Either scope these out in product claims or implement platform adapters; confirm licensing/distribution rights. |
| P2-03 | Calls transport | REST polling, no accepted WebSocket contract; call wake-up adapters absent. | Approve signaling and wake-up architecture and verify multi-device/reconnect behavior. |
| P2-04 | Capacity | No accepted load/soak results for production targets. | Publish capacity targets and execute load/soak tests with resource, latency and failure budgets. |
| P2-05 | Documentation | Root README and mobile README have stale/conflicting runtime statements. | Reconcile authoritative README, current-state, provider platform matrix and operational documentation. |
| P2-06 | Migration/recovery | Production upgrade and restore evidence incomplete. | Rehearse clean deploy, upgrade, interrupted migration recovery and restore with real backup artifacts. |

### P3 — can follow after first release if not in release scope

| ID | Area | Description |
|---|---|---|
| P3-01 | Web | Browser runtime is not implemented. Keep out of Beta 1.0 claims. |
| P3-02 | Beta 2.0 modules | CRM, Tasks/Calendar and Sindy remain future scope/placeholders. |
| P3-03 | Contact Card extended transports | NFC/Bluetooth/Wallet and other optional adapters may be deferred if product messaging is explicit. |
| P3-04 | Extended analytics | Advanced product analytics beyond operational monitoring may be deferred; operational logs/alerts cannot. |

## J. Recommended Implementation Roadmap

### Stage 1 — P0 security gates

1. Freeze MLS and Calls production activation in fail-closed state.
2. Complete native MLS exact-SHA generation/build/test matrix and physical Android/iOS secure-store acceptance.
3. Complete two-device MLS lifecycle: create/join, Welcome, epoch update, send/receive, durable ACK, restart/offline retry, device revoke and organization purge.
4. Approve Calls identity architecture and independent cryptographic review.
5. Implement call per-device authorization, non-exportable native signing providers, signed DTLS transcript binding and replay/race protection.
6. Complete physical-device call tests, including ICE restart, TURN, background lifecycle and remote-track gate.

Dependencies: MLS activation depends on all MLS device/security evidence; Calls media depends on approved call identity and native signing before media is enabled.

### Stage 2 — P1 external delivery and product integrations

1. Implement and live-test SMS provider or remove phone verification from release scope.
2. Configure and live-test SMTP/domain delivery, including registration, recovery and step-up.
3. Complete Google/Apple platform/provider matrix and native real-device E2E.
4. Complete FCM/APNs physical-device notification acceptance.
5. Complete Feed upload/worker/object-store acceptance or remove publishing from Beta 1.0.
6. Complete verified Android App Links/iOS Universal Links.

Dependencies: registration/recovery acceptance depends on email delivery; phone verification depends on SMS provider; Feed publication depends on worker/storage; push content navigation depends on authenticated session and MLS.

### Stage 3 — P1 operations and privacy

1. Select production platform/region and publish immutable deployment configuration.
2. Define secret manager, cloud IAM, read-only filesystem, capabilities, resource limits and image provenance.
3. Configure monitoring, alerting, on-call and safe telemetry.
4. Configure DB and object-store backup, encryption, retention, reconciliation and PITR.
5. Execute restore and rollback rehearsals; publish measured RPO/RTO.
6. Run current-SHA adversarial authorization/IDOR/BOLA matrix across all data domains.
7. Run production-scale load/soak tests.

### Stage 4 — P1 same-SHA acceptance

1. Select immutable release candidate SHA.
2. Run backend Node and PostgreSQL suites, Rust/OpenMLS, FRB generation, Flutter analyze/test, Android emulator/build, iOS simulator/device build and integration tests.
3. Run external SMTP/SMS/FCM/APNs/provider smoke tests in controlled environments.
4. Verify every required workflow on the exact candidate SHA; no skipped, queued, cancelled or stale-SHA checks.
5. Review SBOM, dependency advisories, image digests and signing artifacts.
6. Obtain owner/operator release approval.

### Stage 5 — P2 quality and scope cleanup

1. Strengthen 181-action behavioral coverage with action-specific expectations and true end-to-end assertions.
2. Reconcile documentation and API contract inventory.
3. Confirm Contact Card license and explicitly document unsupported transports.
4. Keep Beta 2.0 features visibly scoped as future work; do not imply operational readiness.

## K. Final Release Verdict

### Can InOne be released to production now?

**No. NOT READY.**

### Conditions that must be met

- MLS must be fully accepted on Android/iOS physical devices and two-device scenarios before enabling the normal-build gate.
- Calls must have approved and implemented device identity/DTLS binding, per-device authorization and real media acceptance; the current call gate intentionally blocks media.
- SMS and email delivery must be real, configured and live-tested wherever required by the registration/recovery flows.
- Feed upload must either be completed and accepted or excluded from the release contract.
- Push delivery, provider sign-in and production deep links must pass real platform/device tests.
- Production deployment, secrets/IAM, monitoring, backups/restore, rollback and RPO/RTO must be evidenced by operators.
- All required tests and security checks must pass on one exact release candidate SHA.
- Owner must approve the release after evidence review.

### Which areas are closest to release candidate?

The canonical backend/API, PostgreSQL migrations, Contact Card core, user search and locale/settings have substantial implementations and test assets. They remain conditional because current-SHA backend validation and/or production operations are not complete.

### Which areas are incomplete or unavailable?

- Native MLS messaging and encrypted attachments in ordinary builds: gated off.
- Calls media: blocked by hard-coded identity-binding gate.
- SMS verification: no production sender.
- Feed media upload/publishing: disabled by default.
- Social contact graph/first-contact block service: not established as implemented.
- Web client: not implemented.
- Beta 2.0 CRM, Tasks/Calendar and Sindy: future scope, not Beta 1.0.

### What could not be verified in this audit?

- Final results of Flutter mobile, FRB and iOS workflows because they were still running when inspected.
- Backend Node/PostgreSQL tests on the exact audit SHA.
- Live SMTP/SMS/Google/Apple/FCM/APNs/TURN provider behavior.
- Physical-device MLS, SQLCipher/Keystore/Keychain, recovery and two-device interoperability.
- Real calls/media identity binding and native lifecycle.
- Production infrastructure, backup/restore, monitoring, alerting, rollback and measured RPO/RTO.
- Production load/soak capacity and live adversarial penetration tests.

### Final statement

The project has a meaningful and increasingly mature source implementation, but production readiness is not established. The blockers are not merely missing test counts: they include disabled core functionality, a non-delivering SMS stub, a deliberately blocked Calls media path, gated Feed publishing, and absent production operational evidence. A production launch before these conditions are closed would be premature.

---

## Audit evidence index

Primary source files and documents inspected on main SHA c18d8bb4db2704aac419fe07da5561230f29655f:

- AGENTS.md
- development/AI-AGENT-MANDATE.md
- development/PROGRESS-BASELINE.md
- development/WORKING-RULES.md
- development/FEATURE-INTEGRATION-DEFAULTS.md
- README.md
- mobile/README.md
- mobile/pubspec.yaml
- mobile/lib/app/inone_mobile_app.dart
- mobile/lib/core/session/inone_session.dart
- mobile/lib/core/network/api_environment.dart
- mobile/lib/core/mls/mls_session_bridge.dart
- mobile/lib/core/mls/rust_mls_session_bridge.dart
- mobile/rust/Cargo.toml
- mobile/rust/src/secure_store.rs
- mobile/integration_test/auth_host_backend_e2e_test.dart
- mobile/integration_test/calls_webrtc_fingerprint_test.dart
- mobile/integration_test/mls_secure_store_test.dart
- mobile/lib/ui_dart_source/screens/main/inone_audio_call_screen.dart
- mobile/lib/approved_ui/inone/screens/calls/inone_active_call_screen.dart
- packages/inone_contact_card/README.md
- packages/inone_contact_card/pubspec.yaml
- inone-development-archive-0.6.0/engine/README.md
- inone-development-archive-0.6.0/engine/package.json
- inone-development-archive-0.6.0/engine/src/account-rules.js
- inone-development-archive-0.6.0/engine/src/config.js
- inone-development-archive-0.6.0/engine/src/main.js
- inone-development-archive-0.6.0/engine/src/server.js
- inone-development-archive-0.6.0/engine/src/sms.js
- inone-development-archive-0.6.0/engine/src/store.js
- development/architecture/ADR-004-CANONICAL-BACKEND-IDENTITY.md
- development/architecture/calls/CALLS-API-CONTRACTS-VERIFIED.md
- development/architecture/calls/CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md
- development/runbooks/beta1-production-operations-runbook.md
- development/reports/2026-12-26-behavioral-coverage-181-actions.md
- docs/continuity/CURRENT-STATE.md
- docs/continuity/SOURCE-OF-TRUTH.md
- docs/product-functionality/07-coverage-gaps-evidence.md

**Method limitation:** repository source was read through the installed GitHub App interface. In accordance with repository rules, no local clone, local Git CLI, local build or local test execution was used. Builds/tests were observed only through GitHub Actions. No production service, user data, real credentials, destructive test or deployment was accessed.


## Continuity checklist

### Five preceding workstreams reviewed as evidence inputs

1. 2026-12-26 behavioral coverage audit of 181 registered user actions.
2. 2026-12-24 five-priority Beta 1.0 remediation, including provider administration, Feed and Calls boundaries.
3. 2026-12-19 Calls CALL-00 source audit and the verified Calls API contract.
4. 2026-11-25 Beta 1.0 supply-chain audit and production operations runbook.
5. 2026-12-23 Feed comments/likes implementation report and current Feed architecture.

These are evidence inputs, not blanket acceptance of their historical branches or SHAs.

### Five next tasks

1. Close P0-01 native MLS physical-device, two-device and security acceptance.
2. Close P0-02 Calls identity/DTLS design, implementation, independent review and device acceptance.
3. Implement and live-verify SMS delivery; complete SMTP/domain delivery acceptance.
4. Close Feed upload/worker/storage and push/provider/deep-link production integration gates.
5. Complete production infrastructure, backup/restore, monitoring/rollback and exact-release-SHA test/security matrix.

Each next task must remain separately scoped, preserve the fail-closed security gates and be accepted only on its exact final SHA.
