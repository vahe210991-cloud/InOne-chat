# InOne Beta 1.0 — Acceptance Matrix

**Baseline:** `main` at `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`
**Updated:** 2026-12-29

Status vocabulary: PASS, FAIL, NOT RUN, BLOCKED, NOT VERIFIED. PASS requires execution against the exact candidate SHA or the documented production-like environment. Source presence is not PASS.

| ID | Domain | Acceptance check | Status | Required evidence |
|---|---|---|---|---|
| A01 | Repository | Current main SHA confirmed | PASS | `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` |
| A02 | PR #375 | All six required workflow categories on PR head | PASS | Head `3cff231023c95ff3a034ccad9a2b2d9f522aaaca`; runs 52466516967, 52466516945, 52452302768, 52452302764, 52452302732, 52452302731, 52452302741, 52452302808 all success (retries/duplicate gate included) |
| A03 | Main CI | Flutter mobile validation | PASS | Run 52466525286 completed successfully on exact main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` |
| A04 | Main CI | Flutter iOS validation | PASS | Run 52466525273 completed successfully on exact main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` |
| A05 | Main CI | OpenMLS Flutter Rust Bridge generation | PASS | Run 52466525266 completed successfully on exact main SHA `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` |
| A06 | Main CI | Backend Node/PostgreSQL/Compose and full acceptance gate | PASS (P0 validation) | P0 source validation run 52469790735 passed Backend Node and PostgreSQL integration on exact audit PR head `553112ec4a4a9dc77091e7d1a08c516f587cb898`; this is not a claim of physical-device or full release acceptance |
| A07 | Architecture | Canonical Engine B backend path | PASS | Current mobile and MLS manifests/workflows reference archived Engine B path as canonical |
| A08 | Architecture | Canonical MLS client path | PASS | `mobile/rust/Cargo.toml` depends on `inone-development-archive-0.6.0/engine/mobile-mls/mls-client` |
| A09 | MLS | Native MLS enabled by default in Android/iOS source | PASS | `mobile/lib/app/inone_mobile_app.dart` default is true; explicit false is diagnostic override |
| A10 | MLS | Real OpenMLS client tests on audit candidate | PASS | OpenMLS client check and tests passed in P0 source validation run 52469790735 on exact audit PR head `553112ec4a4a9dc77091e7d1a08c516f587cb898` |
| A11 | MLS | Invalid UTF-8 becomes unreadable without group desync | NOT VERIFIED | Execute canonical inbound path regression and following valid message |
| A12 | MLS | Durable inbox transaction commits before ACK | NOT VERIFIED | Execute SQLCipher transaction/crash/restart and duplicate ACK tests |
| A13 | MLS | Remove Commit changes membership and epoch | NOT VERIFIED | Real multi-member OpenMLS scenario; removed member cannot decrypt new-epoch content |
| A14 | MLS | Key Package claim/replay and operation_id idempotency | NOT VERIFIED | Real server/client replay and race tests |
| A15 | Storage | SQLCipher used for local MLS database | PASS (source) | Locked Rust manifests include rusqlite with bundled SQLCipher |
| A16 | Storage | SQLCipher key held only in native protected store | NOT VERIFIED | Android Keystore and protected iOS Keychain physical-device tests; verify no key exposure to Dart/logs |
| A17 | Storage | Missing key / corrupt DB fails closed | NOT VERIFIED | Physical/device runtime negative tests; no plaintext fallback |
| A18 | Mobile | Android native bridge runtime and restart | NOT RUN | Physical Android device acceptance |
| A19 | Mobile | iOS native bridge runtime and restart | NOT RUN | Physical iOS device acceptance |
| A20 | Auth | Registration requires phone as additional account data | BLOCKED | `requirePhone` defaults true, but `INONE_REQUIRE_PHONE=false` can disable it and production config does not reject the override; fail-closed config guard and registration E2E required |
| A21 | Auth | SMS remains disabled and no SMS sender is called | PASS (policy/config) | `smsEnabled` defaults false; test no memory-outbox write |
| A22 | Auth | Recovery independent of phone through verified email | NOT VERIFIED | Real Engine/mobile E2E for legacy verified-phone and current accounts |
| A23 | Auth | Refresh-token rotation has one owner and device approval works | NOT VERIFIED | Multi-device E2E, token replay/rotation and waiting-period tests |
| A24 | Organizations | Organization creation, membership, invite and roles | NOT VERIFIED | Real backend/PostgreSQL/mobile E2E and tenant-isolation/IDOR tests |
| A25 | Organizations | Revocation, purge and local data erasure | BLOCKED | Active host sets `_organizationPurgeReady=false`; OR-01 physical acceptance is NOT RUN. Account-level database purge cannot safely substitute for organization-scoped deletion |
| A26 | Chats | Personal/group room create/join and message history | NOT VERIFIED | Real MLS two-device journey |
| A27 | Chats | Offline outbox, retry, reconnect and persistence | NOT VERIFIED | Network fault/restart E2E with stable operation IDs |
| A28 | Calls | Secure participant identity and signed DTLS binding | BLOCKED | `identityBindingVerified=false`; independent protocol review and native signing incomplete |
| A29 | Calls | Audio/video call on physical Android/iOS | BLOCKED | Cannot pass secure identity gate until A28 passes |
| A30 | Feed | Read timeline, comments and likes | NOT VERIFIED | Real authenticated mobile/backend E2E on current main |
| A31 | Feed | Production media upload/worker | BLOCKED | Upload default false; production decoder/storage/retention acceptance incomplete |
| A32 | Push | FCM/APNs delivery, deep links and device lifecycle | NOT VERIFIED | Real provider and physical-device tests |
| A33 | QA | Every critical action has runtime-backed E2E coverage | BLOCKED | Current-main interaction audit: 34/41 screens fully covered, 2 blocked, 7 not accepted; 170/181 actions mapped, 3 blocked, 8 not wired/inactive. CI gate can pass with incomplete coverage |
| A34 | Database | Fresh PostgreSQL install and all migrations | NOT VERIFIED | Exact-SHA PostgreSQL migration suite |
| A35 | Database | Upgrade path from supported prior schema | NOT VERIFIED | Restore a prior schema fixture and migrate forward |
| A36 | Operations | Staging configuration and secret separation | NOT VERIFIED | Staging evidence, environment policy and secret audit |
| A37 | Operations | Backup and actual restore rehearsal | NOT RUN | Executed backup + restore, integrity check, RPO/RTO |
| A38 | Operations | Monitoring, alerts and redacted logs | NOT VERIFIED | Alert delivery test and secret-redaction assertions |
| A39 | Release | Android/iOS reproducible signed release builds | NOT RUN | Build logs, signing/entitlement checks and artifact hashes |
| A40 | Release | Rollback rehearsal on staging | NOT RUN | Rehearsal log, DB compatibility and service recovery evidence |
| A41 | Security | No plaintext MLS fallback; no key passed through Dart | NOT VERIFIED | Static/runtime negative tests and bridge/storage audit |
| A42 | Security | No critical unresolved security findings | NOT VERIFIED | Current security scan and owner/AppSec review |
| A43 | Device | Physical Android and iOS acceptance | NOT RUN | Recorded device/OS/build/test matrix |
| A44 | Release | Final owner GO decision | BLOCKED | All required gates pass and owner gives explicit release authorization |

## Test execution ledger

| Candidate SHA | Workflow / test | Run ID | Result | Notes |
|---|---|---:|---|---|
| `3cff231023c95ff3a034ccad9a2b2d9f522aaaca` | Repository change integrity | 52466516967 | PASS | PR #375 exact head |
| `3cff231023c95ff3a034ccad9a2b2d9f522aaaca` | InOne exact-SHA acceptance gate | 52466516945 | PASS | PR #375 exact head |
| `3cff231023c95ff3a034ccad9a2b2d9f522aaaca` | Validate recovered InOne P0 source | 52452302768 | PASS | PR #375 exact head |
| `3cff231023c95ff3a034ccad9a2b2d9f522aaaca` | Flutter mobile validation | 52452302732 | PASS | PR #375 exact head |
| `3cff231023c95ff3a034ccad9a2b2d9f522aaaca` | OpenMLS Flutter Rust Bridge generation | 52452302731 | PASS | PR #375 exact head |
| `3cff231023c95ff3a034ccad9a2b2d9f522aaaca` | Flutter iOS validation | 52452302741 | PASS | PR #375 exact head |
| `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` | Flutter mobile validation | 52466525286 | PASS | Completed successfully |
| `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` | OpenMLS Flutter Rust Bridge generation | 52466525266 | PASS | Completed successfully |
| `4dc5597fd9f833a40a94022bea4f79aef18fc0e1` | Flutter iOS validation | 52466525273 | PASS | Completed successfully |

## Acceptance rules

1. Do not transfer a PASS between different SHAs.
2. A source/dependency/workflow check is not runtime acceptance.
3. A source-contract/widget test is not a substitute for backend/native/device execution.
4. Do not treat SMS absence as a defect while the owner-approved Beta 1.0 policy excludes SMS.
5. Keep MLS, storage and authorization fail-closed. Never add plaintext fallback.
6. Do not mark physical-device, backup/restore, signing or rollback acceptance PASS without recorded execution.
7. No production deployment or Beta 1.0 publication without separate owner authorization.


## CI completion update — 2026-12-30

| Candidate SHA | Workflow / test | Run ID | Result |
|---|---|---:|---|
| `553112ec4a4a9dc77091e7d1a08c516f587cb898` | Repository change integrity | 52469790774 | PASS |
| `553112ec4a4a9dc77091e7d1a08c516f587cb898` | Exact-SHA acceptance gate | 52469790839 | PASS |
| `553112ec4a4a9dc77091e7d1a08c516f587cb898` | P0 source validation: Backend Node, PostgreSQL, OpenMLS, Rust bridge, RustSec and supporting jobs | 52469790735 | PASS |
