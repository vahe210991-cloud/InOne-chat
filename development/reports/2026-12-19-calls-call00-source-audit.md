# InOne Calls Beta 1.0 — CALL-00 source audit

- Date: 2026-12-19
- Repository: `vahe210991-cloud/InOne-chat`
- Live `main` SHA: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Audit branch: `recovery/beta1-six-flows-main-integration-2026-12-19`
- Branch HEAD before this report commit: `b7f849033a0311d244a6f0312f91881cd3d0cf76`
- Scope: CALL-00 from `development/architecture/calls/IMPLEMENTATION-PLAN-BETA1.md`
- Result: **SOURCE AUDIT PARTIAL; implementation acceptance NOT ACCEPTED**

## Executive result

The canonical backend for this workstream is Engine B at `inone-development-archive-0.6.0/engine`. Its existing call control and persistence are present on live `main`, but the implementation is incomplete and not device-bound. The current recovery branch adds a global `CALLS_IDENTITY_BINDING_READY = false` switch that returns blanket HTTP 503 for call creation, answer and signaling. It also adds a Flutter constant that prevents outgoing setup and incoming answer, with tests asserting that Answer is absent. This is not an acceptable product solution and must not be merged in this form.

The correct target is to retain all call screens and actions, wire them to the canonical flow, and enforce authorization against the specific account, active device and authenticated peer. No media may start for an unverified peer. The current source does not yet contain the call-specific device identity and DTLS-fingerprint protocol needed to make that possible safely.

## Source-backed findings

### 1. Canonical backend and current main

- Live `main` is `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- Canonical Engine B server: `inone-development-archive-0.6.0/engine/src/server.js`.
- Canonical PostgreSQL adapter: `inone-development-archive-0.6.0/engine/src/store.js`.
- In-memory adapter: `inone-development-archive-0.6.0/engine/src/store-memory.js`.
- Migration `0046-beta1-six-mobile-flows.sql` creates `calls`, `active_call_participants` and `call_signals`.
- The live-main server already exposes `GET /calls/incoming`, `POST /calls`, `POST /calls/:id/answer`, `POST /calls/:id/decline`, `POST /calls/:id/end`, and POST/GET `/calls/:id/signals`. Live `main` does not contain the global identity-ready 503 guard found on this recovery branch.
- Call creation is currently audio-only. It validates a two-member room and membership, persists call state and uses an idempotency key. PostgreSQL operations provide locking for call transitions and signal sequencing.
- The present data model stores caller/callee account IDs, not the caller and callee device identities. Incoming lookup and transitions are account-scoped. The signal records are account-scoped. This is insufficient for per-device identity authorization and device-specific revocation.
- The current state machine and API are narrower than the approved contract: `GET /calls/:id` exists, but no cancel route was found in the route dispatcher; persisted states are limited to ringing/connecting and terminal ended/declined/expired. The approved Beta 1.0 product scope includes both audio and video.
- Signaling is implemented as authenticated REST append/read operations. The Flutter client polls for signals. The canonical Engine package does not declare a WebSocket runtime dependency. The draft WebSocket contract is therefore not implemented.

### 2. Existing device identity building blocks

- The authenticated session resolves to an account and device ID, and access/refresh tokens are bound to the device record.
- The backend has a P-256 public signing-key registration flow for biometric step-up, plus a separate cleanup signing key for revoked-device cleanup.
- The biometric key is tied to step-up actions; the cleanup key is scoped to cleanup. Neither is currently a documented, approved general-purpose call identity key. They must not be silently repurposed.
- The Flutter session persists the device ID in secure storage and invokes the native cleanup-key bridge. The Rust protected key store does have a dedicated `com.inone.mls.device-signing-identity.v1` namespace for OpenMLS device signing material, separate from the cleanup signing identity. This is an MLS identity, not a call identity, and ADR-CALLS-03 prohibits reusing MLS chat keys for calls. The inspected Rust/Dart bridge does not expose a call-specific identity/signature API; a separate call-key namespace and lifecycle would be required.
- No call-specific device-key enrollment, call challenge, signed call transcript, DTLS fingerprint binding, or per-device media credential contract was found.

### 3. Flutter and platform path

- The recovery branch contains `flutter_webrtc` and an audio-call screen.
- `InOneAudioCallScreen.identityBindingVerified` is hard-coded to `false`. Its initialization returns before starting an outgoing call; outgoing and answer handlers return early; signal polling is also gated.
- The incoming-call widget source has Answer and Decline buttons, but the call screen does not expose Answer under the current constant. The current widget test explicitly expects no Answer control. This conflicts with the owner instruction that every approved function remain visible and testable.
- The inspected mobile package does not show a call-specific native CallKit/PushKit bridge or a completed Android Telecom path. Platform/background compatibility has not been accepted.
- The current call implementation is audio-only; the approved Beta 1.0 boundary includes 1:1 audio and video.

### 4. Branch-only regression

On this audit branch, `server.js` declares `CALLS_IDENTITY_BINDING_READY = false` and returns `503 call_security_not_ready` for call creation, answer, POST signaling and GET signaling. These guards are absent from the current live-main server. The branch therefore changes the existing API from callable to globally unavailable rather than implementing per-device identity validation. The UI/test changes similarly hide Answer and suppress the real start/answer path.

This is a branch regression, not a change that has been merged into `main`. PR #303 remains Draft/open/unmerged.

## CALL-00 acceptance matrix

| Criterion | Result | Evidence / remaining gap |
|---|---|---|
| Exact live main and canonical Engine B identified | PASS | Main SHA and Engine B source paths recorded above |
| Existing REST routes, persistence and migration inventoried | PASS | Server, PostgreSQL/in-memory adapters and migration 0046 inspected |
| Individual-chat membership and account authorization inspected | PASS | Call creation and storage membership checks exist |
| Per-device call authorization and device revocation | FAIL | Call model/transitions/signals are account-scoped, not device-bound |
| Existing device signing-key lifecycle reconciled | PARTIAL | Biometric step-up and cleanup keys exist; no approved call identity key |
| DTLS fingerprint binding protocol | BLOCKED | ADR requires a concrete scheme aligned with device identity and independent cryptographic assessment |
| WebSocket signaling contract | NOT IMPLEMENTED | Current client uses REST polling; no implemented WebSocket path found |
| Flutter/native RTC and platform compatibility | PARTIAL | Flutter WebRTC package and Dart screen exist; native/background acceptance absent |
| PushKit/VoIP and Android call wake-up | NOT IMPLEMENTED | No call-specific platform wake-up path accepted |
| Exact-SHA tests / Android+iOS physical acceptance | NOT RUN | This stage was a source audit; no tests or builds were executed |

## Required corrections before call implementation can be accepted

1. Remove the branch-only blanket `CALLS_IDENTITY_BINDING_READY = false` gate and the hard-coded Flutter `identityBindingVerified = false` behavior. Replace them with real, per-call/per-device verification. Do not simply remove the guards and expose unauthenticated media.
2. Keep outgoing and incoming call routes, Answer, Decline, End, mute, speaker and video controls visible. Each must invoke its real path and surface a precise server/native error when a specific prerequisite fails.
3. Define a dedicated call identity key lifecycle. Do not reuse MLS chat keys, biometric step-up keys or cleanup keys without an explicit architecture/security decision.
4. Design a signed call transcript binding call ID, both account/device IDs, ephemeral call key, DTLS fingerprint, protocol version, nonce/sequence and expiry. Add replay, substitution, downgrade, cross-call and revocation tests.
5. Complete the per-device call data model, device-scoped authorization, multi-device acceptance and revoke behavior.
6. Reconcile the REST contract and decide whether to extend existing REST signaling or implement the approved authenticated WebSocket channel. Do not invent routes.
7. Complete audio/video SDK, native lifecycle, CallKit/Android Telecom, PushKit/FCM wake-up, TURN and physical-device compatibility.
8. Publish the exact API/AsyncAPI contract, test vectors and independent security review evidence before enabling media.

## WBS and verification

Calls do not yet have a versioned owner-approved WBS addendum. The approved WBS v1.1 is unchanged; no Calls progress percentage is added and no Beta 1.0 percentage is recalculated. The current baseline remains 42% implementation / 31% verification, strictly as previously approved.

- Source audit: completed for the inspected canonical backend, call data model, Flutter call screen, session/device-key paths and current branch guard.
- Automated tests/builds: NOT RUN in this stage.
- Physical Android/iOS calls: NOT RUN.
- Security protocol acceptance: NOT ACCEPTED.

## Five completed preceding actions

1. Read the repository mandate, working rules, approved baseline and current continuity instructions.
2. Re-fetched live `main` and confirmed exact SHA `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
3. Verified PR #303 remains Draft/open/unmerged and pinned the audit to branch HEAD `b7f849033a0311d244a6f0312f91881cd3d0cf76`.
4. Cross-checked the canonical Engine B server, PostgreSQL and in-memory stores, migration and Flutter call sources.
5. Compared the current-main call routes with the recovery-branch guards and inspected the existing device signing-key paths.

## Five next actions

1. Prepare a versioned Calls WBS addendum with weights, deliverables and acceptance evidence, without editing WBS v1.1; obtain owner approval before changing project progress accounting.
2. Produce the call identity protocol design and threat analysis, aligned with the existing device lifecycle; obtain independent cryptographic review before implementation acceptance.
3. Publish exact REST/OpenAPI and signaling/AsyncAPI contracts from the canonical runtime, including device-scoped authorization, multi-device behavior, video and wake-up.
4. Implement the call-specific device identity and per-call/per-device backend checks; remove the blanket branch guard only as part of this secure replacement.
5. Restore visible, live Flutter call actions and complete Android/iOS native RTC, wake-up and physical-device test matrices.

## Repository references

- Audit branch: `recovery/beta1-six-flows-main-integration-2026-12-19`
- Branch HEAD before report commit: `b7f849033a0311d244a6f0312f91881cd3d0cf76`
- Live main: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Plan: `development/architecture/calls/IMPLEMENTATION-PLAN-BETA1.md`
- Canonical backend: `inone-development-archive-0.6.0/engine/src/server.js`
- Flutter call screen: `mobile/lib/ui_dart_source/screens/main/inone_audio_call_screen.dart`
- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/303
