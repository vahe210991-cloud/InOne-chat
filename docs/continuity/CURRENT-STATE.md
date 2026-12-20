

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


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
