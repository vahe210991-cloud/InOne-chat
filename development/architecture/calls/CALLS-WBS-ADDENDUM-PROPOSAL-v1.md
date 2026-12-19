# InOne Calls Beta 1.0 — WBS addendum proposal v1

- Date: 2026-12-19
- Status: **PROPOSAL FOR OWNER APPROVAL — NOT APPROVED; NOT A PROGRESS BASELINE**
- Release scope: Beta 1.0 personal 1:1 calls only.
- Parent baseline: `development/PROGRESS-BASELINE.md`, owner-approved WBS v1.1.
- Product boundary: `ADR-CALLS-BETA-BOUNDARIES.md`.
- This addendum does not edit WBS v1.1, its six category weights, its 42% implementation baseline, its 31% verification baseline, or the historical overall figure.

## 1. Purpose and accounting boundary

Calls are a cross-cutting Beta 1.0 workstream spanning the existing WBS categories: Backend/API and data; Flutter frontend; API↔UI integration; MLS/mobile security/storage (call security only, without modifying MLS); QA/CI/E2E; and DevOps/release readiness.

The following proposed weights form an **internal Calls workstream denominator of 100% only**. They are not new top-level Beta 1.0 weights and must not be added to the existing WBS as a seventh category. The owner must approve this addendum before it is used for progress accounting.

No implementation or verification percentage is assigned in this proposal. Current Calls progress remains unscored until the owner approves the denominator and the relevant evidence is accepted.

## 2. Proposed work packages

| ID | Weight | WBS v1.1 mapping | Deliverables | Verification and exit criteria |
|---|---:|---|---|---|
| B1-CALL-01 Backend Call Control | 18% | Backend/API; API↔UI | Device-scoped call model, durable state machine, create/read/accept/decline/cancel/end, idempotency, individual-chat membership, atomic multi-device accept, per-device revoke behavior, safe audit events | PostgreSQL + memory-store parity; transaction/race tests; BOLA/IDOR, cross-account/device, replay, expiry and revocation tests; exact-SHA CI |
| B1-CALL-02 Authenticated Signaling | 14% | Backend/API; API↔UI; QA | Versioned signaling transport contract; authenticated device-bound session; SDP offer/answer and ICE relay; sequence/expiry; reconnect and ICE restart | Contract tests; malformed/oversized payload; replay, cross-call, wrong-device, stale sequence and terminal-call rejection; transport reconnect tests |
| B1-CALL-03 Mobile RTC and UI | 20% | Flutter frontend; API↔UI; mobile security | Native-backed CallManager; visible outgoing/incoming routes and Answer/Decline/End/mute/speaker/video/audio-only controls; permissions; audio routing; lifecycle and history states | Flutter tests prove every control is reachable and invokes the real path; Android/iOS builds; permission, interruption, Bluetooth, foreground/background and failure-state tests; two-device calls |
| B1-CALL-04 Call Wake-up | 10% | Backend/API; mobile security; DevOps | Device-bound PushKit/APNs VoIP and Android FCM call wake-up; opaque minimal payload; authenticated fetch after wake-up; registration cleanup | Token rotation/revocation, stale delivery, duplicate delivery and spoofed push tests; foreground/background/terminated acceptance on real devices |
| B1-CALL-05 E2EE and Device Identity | 18% | MLS/mobile security; Backend/API; QA | Dedicated call identity key lifecycle; signed call-context and DTLS-fingerprint binding; per-device authorization; signaling envelope authentication; no MLS/chat/biometric/cleanup key reuse | Independent cryptographic review; published test vectors; MITM, fingerprint substitution, replay, downgrade, cross-call/device, key rotation and revocation tests; media starts only after mutual verification |
| B1-CALL-06 Media Quality and Resilience | 10% | Flutter frontend; mobile security; QA | Opus; H.264 Constrained Baseline/VP8 negotiation; video-first degradation; manual audio-only mode; ICE restart; adaptive recovery | Device/codec matrix; bandwidth/latency/jitter/loss tests; Wi-Fi/mobile handover; audio remains usable when video degrades; battery/thermal checks |
| B1-CALL-07 TURN and Operations | 10% | DevOps; Backend/API; QA | Self-hosted coturn; short-lived call/device-scoped TURN credentials; abuse controls; capacity/health metrics; privacy-safe runbook | Credential scope/expiry/revocation tests; relay-only path; TURN cannot decrypt; no SDP/ICE/key/media leakage in logs; operational and load checks |

## 3. Dependency graph

1. CALL-00 source audit and verified current API inventory — completed as source documentation only.
2. CALL-05 protocol design and independent review — prerequisite to enabling media or treating identity as accepted.
3. CALL-01 device-scoped persistence and control — depends on approved identity/key lifecycle and API contract.
4. CALL-02 authenticated signaling — depends on CALL-01 and CALL-05.
5. CALL-03 native RTC integration — depends on CALL-01/02/05 and a separately verified Android/iOS SDK selection.
6. CALL-04 wake-up — integrates with device lifecycle and CALL-01.
7. CALL-06 quality and CALL-07 TURN — integrate with CALL-03; final acceptance depends on all prior gates.
8. Full exact-SHA CI, adversarial security tests and physical two-device Android/iOS acceptance — final Beta 1.0 Calls gate.

Parallel implementation is allowed only where contracts and security boundaries are already approved. It must not create competing call stores, device identities, or signaling transports.

## 4. Cross-cutting acceptance rules

- All approved call screens and controls remain visible, reachable and testable. A blocked operation returns an explicit, accurate error; no hidden controls, permanent global false gate, silent early return, fake success or blanket feature-off.
- Security is enforced by the authoritative backend/native layer per account, call, device and peer. Invalid operations fail closed; verified devices must be able to complete calls.
- No media starts until both endpoints authenticate the peer's call binding and the remote DTLS fingerprint matches the signed binding.
- Call IDs are opaque and contain no account/chat/device identifiers.
- Push is wake-up only. It carries no SDP, ICE, media, keys or reusable call credential.
- TURN is a relay, not a media decryption endpoint. Beta 1.0 does not use an SFU.
- Do not modify MLS chat protocol or reuse MLS group secrets, biometric step-up keys, or revoked-device cleanup keys for call authentication.
- No Beta 2.0 conference, SFU, screen sharing, recording or paid-capacity scope is included.
- A source audit, code commit, configured workflow, queued/skipped job or mocked UI is not acceptance.
- Acceptance requires all relevant checks green on the exact final SHA, independent cryptographic review, Android/iOS physical-device evidence and owner release acceptance.

## 5. Reporting and approval

If approved, each package is tracked as NOT STARTED / IN PROGRESS / BLOCKED / PASS with separate implementation and verification evidence. A package is PASS only after its own exit criteria are met. The workstream percentage is the sum of approved weights multiplied by accepted package completion; blocked or unverified work is not silently excluded.

**Owner decision requested:** approve, reject, or request changes to the seven package weights and acceptance criteria. Until explicit approval, this proposal is not used to alter WBS v1.1 or calculate a Calls percentage.

## 6. Current status

| Work package | Status |
|---|---|
| CALL-00 source audit | PASS as source inventory; no runtime implementation |
| CALL-01..07 | NOT STARTED / NOT ACCEPTED |
| Independent cryptographic review | NOT RUN |
| Physical Android/iOS calls | NOT RUN |
| WBS addendum | AWAITING OWNER APPROVAL |

## 7. Five preceding actions

1. Re-read the owner mandate, WBS v1.1, current continuity state and feature-visibility policy.
2. Re-verified canonical Engine B routes and PostgreSQL call persistence against live main.
3. Published CALL-00 source audit and corrected the route inventory.
4. Published the verified Engine B call API snapshot.
5. Confirmed the security architecture requires a dedicated call lifecycle and independent cryptographic assessment.

## 8. Five next actions

1. Obtain owner approval or requested changes to this WBS addendum.
2. Complete the call device-identity protocol review and independent cryptographic assessment.
3. Publish final versioned REST and signaling schemas, including device-scoped errors and state transitions.
4. Implement CALL-01 in canonical Engine B with PostgreSQL/memory parity and adversarial tests.
5. Restore and validate the visible Flutter call path against the approved contract, followed by native Android/iOS acceptance.
