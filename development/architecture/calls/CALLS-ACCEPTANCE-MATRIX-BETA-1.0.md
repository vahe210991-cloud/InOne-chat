# InOne Calls Beta 1.0 — acceptance matrix

- **Дата:** 2026-12-03
- **Статус:** Proposed criteria; owner approval and implementation evidence required
- **Связь:** Calls WBS v1.2 proposal
- **Scope:** personal 1:1 voice/video from direct rooms only

| ID | Area | Проверяемый критерий | Evidence / method | Gate |
|---|---|---|---|---|
| AC-01 | Scope | Call can be created only from a room whose kind is exactly `direct` | API negative tests for group/support/unknown room kinds | P0 |
| AC-02 | Membership | Caller is an active member; server derives the only other active account participant | DB fixtures + API authorization tests | P0 |
| AC-03 | Participants | Direct room has exactly two active account participants; otherwise reject | API tests against malformed/stale membership | P0 |
| AC-04 | Device auth | Caller and callee devices are active, account-bound and not revoked | auth/device integration tests | P0 |
| AC-05 | Identity | Each device has a distinct Call Identity public key; private key never leaves protected native storage | iOS Keychain/Secure Enclave + Android Keystore device evidence | P0 |
| AC-06 | Handshake | Signed transcript binds call ID, both accounts/devices, roles, protocol version, ephemeral keys, DTLS fingerprints, nonces and expiry | Cross-platform crypto vectors + independent review | P0 |
| AC-07 | Media gate | Remote media is not rendered/played until peer identity and fingerprint verification succeed | MITM/fingerprint substitution negative test | P0 |
| AC-08 | Fail closed | Missing, revoked, expired, mismatched or unsupported identity/protocol terminates setup without plaintext fallback | Fault injection + device tests | P0 |
| AC-09 | Replay | Replayed invitation, handshake and signaling sequence is rejected | Duplicate/reordered/expired envelope tests | P0 |
| AC-10 | Idempotency | Repeated REST request with same idempotency key returns same logical result, no duplicate call/state event | API/DB concurrency test | P0 |
| AC-11 | Multi-device | Simultaneous accept from two callee devices produces exactly one winner; others get answered-elsewhere | PostgreSQL concurrent transaction test + 3-device E2E | P0 |
| AC-12 | Busy/timeout | Busy, decline, cancel, timeout and late events produce canonical terminal states | State-machine table-driven tests | P0 |
| AC-13 | Revocation | Revoking a device during ringing/active call denies new signaling and terminates its authorization promptly | revoke race + live WS test | P0 |
| AC-14 | Signaling | WSS session is authenticated, call/device scoped, schema-validated, size-limited and rate-limited | protocol fuzz + auth tests | P0 |
| AC-15 | Push | Push wakes only; app fetches call state via authenticated API; stale/duplicate pushes are harmless | APNs/FCM physical-device delivery + replay tests | P0 |
| AC-16 | Push privacy | Push contains only opaque call ref, nonce, event type and version/expiry; no caller PII or media/signaling secrets | sender payload tests + captured provider payload | P0 |
| AC-17 | Existing push | Existing FCM/FID message notification path remains behaviorally unchanged | regression tests + diff/source review | P0 |
| AC-18 | iOS lifecycle | Incoming call is reported to CallKit promptly from PushKit; answer/end/missed/background transitions reconcile with server | physical iOS matrix incl. locked/background/terminated | P0 |
| AC-19 | Android lifecycle | FCM high-priority data-only wake-up, Telecom and notification/full-screen behavior comply with tested API/OEM policies | physical Android matrix incl. Doze/background/locked | P0 |
| AC-20 | WebRTC | PeerConnection create/close, Opus and negotiated H.264 CB/VP8 work on supported device matrix | native SDK spike on real devices | P0 |
| AC-21 | Frame encryption | Native FrameCryptor or approved equivalent installs keys, rotates, rejects invalid frames and fails closed | platform-specific crypto spike + review | P0 |
| AC-22 | Adaptive media | On impaired network, bitrate/FPS/resolution reduce and video pauses before audio becomes unusable | network shaping + getStats + two-device call | P0 |
| AC-23 | Recovery | ICE restart and bounded reconnect recover after transient loss; terminal timeout is deterministic | Wi-Fi/mobile handover and packet impairment | P0 |
| AC-24 | Audio routes | Earpiece, speaker, wired/Bluetooth headset, interruptions and route changes behave correctly | iOS/Android device matrix | P0 |
| AC-25 | TURN | Self-hosted coturn relay works with short-lived scoped credentials; expired/revoked credentials fail | relay-only tests + auth expiry/abuse tests | P0 |
| AC-26 | TURN privacy | TURN logs contain no media plaintext, SDP, keys or long-lived secrets | config review + log inspection | P0 |
| AC-27 | Load | Signaling, push fan-out and TURN sustain agreed peak concurrent calls with headroom and graceful overload | load test with explicit target profile | P1 |
| AC-28 | Observability | Operational metrics expose state, failures, aggregate QoS and capacity without content capture | telemetry review + dashboards/alerts | P1 |
| AC-29 | Security review | Independent reviewer signs off protocol, key lifecycle, implementation and attack tests | written independent review | P0 |
| AC-30 | Release | All required checks pass on one exact final SHA and owner approves release | GitHub Actions + signed-off evidence | P0 |
| AC-31 | Scope guard | No group calls, conference, screen share, recording or paid tiers appear in Beta 1.0 runtime | route/UI/API inventory + negative tests | P0 |

## Required device matrix

At minimum, representative current and minimum-supported iOS and Android versions, low/mid/high performance Android devices, at least two iOS devices, Wi-Fi and cellular, Bluetooth headset and earpiece/speaker. Record exact model, OS build, app SHA, SDK version, codec negotiated, network profile and outcome. Simulator/emulator results do not replace physical-device acceptance.

## Evidence rules

- `NOT RUN` is not PASS. Documentation/API shape does not prove runtime behavior.
- Each criterion must link to exact commit SHA, test/device report and artifact.
- Crypto criteria require independent review; author self-review is insufficient.
- A failed or unavailable P0 criterion blocks release.
- No global WBS percentage changes are implied by this matrix.


---

## Source reconciliation checkpoint — 2026-12-03

| Gate | Source status | Acceptance consequence |
|---|---|---|
| Personal direct conversation model | **BLOCKED / P0** | Current Engine B `rooms.kind` permits group/channel only; `POST /rooms` rejects direct. No call creation until canonical personal-chat domain is identified or approved |
| Exactly two account participants | **NOT IMPLEMENTED** | Existing room membership alone is not proof of direct-chat semantics; group of two must be rejected |
| Bearer/device authorization | **EXISTS, source reviewed** | `authed(req)` binds access token to active device; no Calls-specific endpoint yet |
| Device revocation | **PARTIAL FOUNDATION** | Existing revoke transaction clears MLS/message push, not Calls keys/tickets/sockets/media |
| Call Identity registry | **ABSENT** | Separate key table/enrollment/rotation/revoke required; no reuse of MLS or biometric keys |
| WebSocket signaling | **ABSENT** | `/sync` and `sendToDevice` are not a WebSocket and are not general personal-call signaling |
| Message push | **EXISTS, separate purpose** | FCM FID sender is message-only; must remain unchanged |
| PushKit/CallKit / Android Telecom | **ABSENT** | New native implementation and physical-device validation required |
| WebRTC / FrameCryptor | **ABSENT** | SDK candidate spike only; no production dependency or E2EE claim |
| TURN / coturn | **ABSENT** | Own deployment and short-lived credential service required |
| First-contact key-directory trust | **OPEN / P0** | Transparency or user-verifiable safety mechanism plus independent review required |

This checkpoint is source inspection only. It does not count tests, builds, device checks, provider delivery, cryptographic review or acceptance criteria as passed.

## Owner decision update — 2026-12-03

The personal DirectConversation architecture direction is no longer awaiting a B/C selection. The owner approved Option C.

| Gate | Current status | Acceptance consequence |
|---|---|---|
| DirectConversation domain direction | **OWNER APPROVED** | Option C is the implementation target |
| PostgreSQL/mapping contract | DESIGN IN PROGRESS | No migration until exact DDL and route audit are reviewed |
| Direct MLS bootstrap and device lifecycle | NOT VERIFIED | No encrypted direct-message acceptance yet |
| Generic room-route isolation | NOT IMPLEMENTED | Direct backing rows must remain disabled |
| Contact/block and call eligibility policy | PENDING | Do not infer calls are allowed before contact acceptance |
| Independent security/cryptographic review | NOT RUN | E2EE remains NOT PROVEN |

The earlier checkpoint row "Personal direct conversation model — BLOCKED / P0" is superseded as an architecture-decision status. The implementation prerequisite remains open until PostgreSQL, MLS, route isolation and acceptance evidence are complete.
