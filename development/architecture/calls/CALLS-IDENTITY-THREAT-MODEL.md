# InOne Calls — Call Identity threat model

- **Дата:** 2026-12-03
- **Статус:** Draft; requires independent cryptographic/security review
- **Scope:** per-device Call Identity and Beta 1.0 handshake

## Assets
- Call Identity private signing key and public-key registry.
- Per-call ephemeral ECDH private/public keys and derived secrets.
- Call ID, account/device identities, transcript, nonces and DTLS fingerprints.
- Active device/key status, call state, signaling tickets and TURN credentials.
- Audio/video media and local OS call state.

## Trust boundaries
1. iOS/Android secure hardware and native key APIs.
2. Flutter/Dart process and native bridge.
3. Existing InOne account/device authentication.
4. Call Identity registry and Call Control database.
5. Authenticated WebSocket signaling.
6. APNs/FCM wake-up providers.
7. STUN/TURN network and self-hosted coturn.
8. Remote peer device and its OS/media stack.

The server is trusted for account authorization and current device/key status but not for forging peer signatures or decrypting peer media. APNs/FCM, signaling transport and TURN are untrusted for call content. Endpoints are trusted only to the extent their OS/app/key store is uncompromised.

## Threat register

| ID | Threat | Attack path | Required control | Residual / acceptance |
|---|---|---|---|---|
| CI-T01 | Private key extraction | filesystem, backup, Dart bridge, crash/log | native non-exportable key; no export API; protected access control; log scrub | hardware assurance varies; prove per device |
| CI-T02 | Device impersonation | forged device ID or copied bearer | bind token to server device record; key proof-of-possession; signed transcript | stolen unlocked device/session remains risk |
| CI-T03 | Signaling MITM | server substitutes DTLS fingerprint/SDP | both peers sign same transcript with fingerprint and call/device context | negative MITM test required |
| CI-T04 | Replay | resend old invitation/transcript/signaling | fresh nonces, expiry, sequence, single-use tickets, terminal-state rejection | clock skew policy required |
| CI-T05 | Downgrade | force older protocol/codec/security mode | signed protocol version and minimum security profile; reject unknown/weak mode | compatibility floor must be defined |
| CI-T06 | Key substitution | server returns attacker public key | account+device key version, proof-of-possession, key-change signal, independently verifiable transparency or safety-number confirmation | authenticated registry alone does not protect first contact from a malicious directory; mandatory mechanism is open |
| CI-T07 | Revoked device continues | cached key or open WebSocket/TURN allocation | server revoke fan-out; per-event recheck; short credential TTL; close connection | revocation propagation SLA required |
| CI-T08 | Cross-call mix-up | replay signature from another call | domain separation + call ID + both account/device IDs + roles | transcript test vectors |
| CI-T09 | Multi-device race | two devices accept | DB atomic compare-and-set; one selected endpoint | concurrent DB test |
| CI-T10 | ECDH downgrade/weak key | invalid curve/low-order/malformed point | strict curve/key validation; fixed suite; HKDF with transcript context | independent crypto review |
| CI-T11 | Media before verification | UI unmutes track early | media gate before remote track render/play; fail closed | SDK API must prove gate |
| CI-T12 | Key rotation rollback | attacker replays previous key | monotonic key version and server lifecycle status | key continuity UX |
| CI-T13 | Push token abuse | stolen token or replayed push | push is non-authoritative; authenticated fetch and nonce dedup | platform delivery constraints |
| CI-T14 | TURN credential theft | credentials extracted from device | short TTL, call/device scope, quota, refresh auth | relay abuse monitoring |
| CI-T15 | Endpoint compromise | malware/root/jailbreak or malicious app | platform protections, risk signal, revoke, clear user warnings | cannot cryptographically cure compromised endpoint |

## Security boundaries and guarantees

- Call Identity signatures authenticate a device key only after secure enrollment and account/device binding.
- DTLS-SRTP encrypts WebRTC transport between the two DTLS endpoints. TURN relay must forward packets without terminating DTLS.
- Fingerprint signature binding prevents a signaling intermediary from silently substituting the DTLS endpoint when peer verification is correctly enforced.
- This does not prove that a compromised endpoint is safe, nor does it automatically prove a separate FrameCryptor layer.
- A malicious server controlling the initial public-key registry can substitute a key unless first-contact trust is independently anchored (e.g. transparency or user-verified safety number). This draft does not yet provide that guarantee.
- If SFU is introduced in Beta 2.0, this P2P trust model is insufficient by itself; frame-level E2EE and membership key epochs require a separate design.
- E2EE must not be claimed until transcript, cryptographic suite, implementation, rotation, recovery, revocation and independent review are complete.

## Required adversarial tests
- Substitute remote fingerprint and SDP while keeping call ID constant.
- Replay transcript across calls, accounts, devices and protocol versions.
- Replay expired invite and duplicate accept.
- Rotate/revoke key while ringing, connecting and active.
- Revoke device while WebSocket remains open and while TURN allocation exists.
- Corrupt signature, DER/P1363 encoding, ECDH point and transcript serialization.
- Attempt old protocol/codec/security downgrade.
- Force media track arrival before verification and assert no render/play.
- Attempt second-device acceptance after first winner.
- Inspect crash/analytics/backend/TURN logs for secrets and content.

All crypto and key-lifecycle tests require independent review and cross-platform vectors. Static documentation review is not a PASS.


---

## Source-grounded threat addendum — 2026-12-03

1. **Device auth/revocation foundation exists, Calls revocation does not.** Engine B `authed(req)` checks Bearer token/device binding and rejects revoked devices. The revoke transaction currently clears existing MLS and message-push material only. Threat coverage must add Call Identity keys, call invitations, signaling tickets, wake-up registration and active-session close fan-out.
2. **Existing key stores are out of scope for Calls.** `device_keys` is MLS; `device_signing_keys` is biometric step-up. Reuse would cross trust domains and is prohibited.
3. **Personal direct-chat authorization is not presently enforceable by current room schema.** The room-kind constraint permits only group/channel; the server rejects `direct`. A two-member group must not be treated as a direct chat. Calls must remain blocked until a server-authoritative personal conversation domain is identified or approved.
4. **Current to-device queue is organization-scoped.** It checks approved organization/active link for cross-account delivery. It must not be repurposed as unrestricted call signaling or used to infer personal-contact authorization.
5. **No WebSocket upgrade or Calls socket exists.** A new socket must authenticate a short-lived one-time call/device ticket and terminate on revoke/state change; initial HTTP authentication cannot be assumed to persist indefinitely.
6. **First-contact key substitution remains a P0 risk.** No key-transparency or safety-number system exists in the reviewed source. The threat model must keep malicious directory substitution in scope until a verifiable trust anchor is approved.

These are source findings, not exploit-test results. No security tests were run in this pass.
