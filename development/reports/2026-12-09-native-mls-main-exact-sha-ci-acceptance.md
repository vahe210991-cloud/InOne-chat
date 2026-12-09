# Native MLS main-branch exact-SHA CI acceptance report

**Date:** 2026-12-09  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Base / product commit:** `main` at `550b750d93631046684af7a84f14694b105009d9`  
**PR:** [#238](https://github.com/vahe210991-cloud/InOne-chat/pull/238), owner-authorized squash merge  
**Result:** Automated CI 7/7 PASS; physical/device and production acceptance remain NOT ACCEPTED.

## 1. Exact-SHA workflow results

All seven push-triggered workflows for merge SHA `550b750d93631046684af7a84f14694b105009d9` completed with conclusion `success`.

| Workflow | Run ID | Result |
|---|---:|---|
| Backend Docker Compose runtime acceptance | 48328521453 | PASS |
| Email delivery and PostgreSQL validation | 48328521384 | PASS |
| Dev Container Compose runtime validation | 48328521440 | PASS |
| Validate recovered InOne P0 source | 48328521324 | PASS |
| Flutter mobile validation | 48328521351 | PASS |
| Flutter iOS validation | 48328521551 | PASS |
| OpenMLS Flutter Rust Bridge generation | 48328521605 | PASS |

## 2. Significant job-level evidence

### Android / Flutter
- `flutter analyze lib test integration_test`: PASS.
- `flutter test`: PASS.
- Android preview APK build: PASS.
- Native MLS bridge verification for Android ABIs: PASS.
- Android Emulator runtime smoke for Keystore and SQLCipher lifecycle: PASS.

### iOS
- Flutter iOS analysis/validation: PASS.
- Unsigned iOS Simulator app build: PASS.
- Unsigned iOS device app build: PASS.

### Native Rust / OpenMLS
- Deterministic Flutter Rust Bridge generation and contract verification: PASS.
- Rust bridge checks/tests: PASS.
- OpenMLS client checks/tests: PASS.
- Unsigned iOS native-assets compile: PASS.

### Backend / regression / supply chain
- Backend Node suite: PASS.
- PostgreSQL integration suite: PASS.
- P0 room-list regression: PASS.
- POC PIN and recovery concurrency tests: PASS.
- Rust formatting: PASS.
- RustSec audit over committed Cargo lockfiles: PASS.
- SPDX source SBOM generation and provenance: PASS.
- Backend Docker Compose and Dev Container Compose acceptance: PASS.
- Email delivery and PostgreSQL validation: PASS.

All jobs in the four principal mobile/native/P0 runs completed successfully; no failed steps were reported.

## 3. Scope and limits

This report establishes automated CI and headless runtime/build evidence on the exact merge SHA. It does **not** establish:
- physical Android hardware / hardware-backed Keystore acceptance;
- physical iOS device / Keychain acceptance;
- a real MLS exchange between two independently provisioned devices;
- offline/restart/recovery and revocation acceptance across physical devices;
- cryptographic proof of remote secure erasure;
- production signing, live FCM/APNs provider delivery, backup/restore drills, monitoring, incident response, RPO/RTO or deploy/rollback acceptance.

Native MLS is enabled by default on `main` following owner authorization and PR #238 merge. The explicit disable override remains:
`--dart-define=INONE_MLS_NATIVE_ENABLED=false`.

Fail-closed behavior remains mandatory. Plaintext or legacy Megolm fallback is prohibited.

## 4. Release decision

- Exact-main automated CI: **PASS (7/7 workflows)**.
- Android Emulator smoke: **PASS**.
- iOS unsigned Simulator/device builds: **PASS**.
- Physical-device and two-device acceptance: **NOT RUN / NOT ACCEPTED**.
- Production operations acceptance: **NOT ACCEPTED**.
- Beta 1.0 release readiness: **NOT READY** until the outstanding independent gates are closed.

## 5. Repository record

The result is also recorded in:
- `mobile/README.md`
- `development/AI-AGENT-MANDATE.md`
- `docs/continuity/DECISIONS.md`
- `development/SESSION-LOG.md`

No product source code was changed in this documentation-only reconciliation.
