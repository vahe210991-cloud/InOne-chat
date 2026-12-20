

## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.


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
