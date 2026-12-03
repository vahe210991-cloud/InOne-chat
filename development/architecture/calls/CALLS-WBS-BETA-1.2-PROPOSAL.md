# InOne Calls — WBS v1.2 proposal (Beta 1.0)

- **Версия:** 1.2 proposal
- **Дата:** 2026-12-03
- **Статус:** PROPOSAL — требует явного согласования владельцем
- **База:** main `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Не является:** изменением WBS v1.1, включением Calls в утверждённый Beta 1.0 scope или основанием пересчёта процентов.

## 1. Цель и границы

Добавить отдельный измеримый workstream для InOne Call: только голосовые и видеозвонки 1:1 внутри индивидуальных direct rooms. Звонки не включаются в Beta 1.0 утверждённый объём до принятия этого предложения владельцем.

Не входят: group calls, Conference, расписание, invite links, guest access, screen sharing, recording, SFU, тарифы/entitlements. Conference остаётся Beta 2.0; тарифы вместимости — Beta 3.0.

Продуктовая модель не меняется: собственная инфраструктура InOne; APNs/FCM только wake-up; существующий message push не ломать; голос имеет приоритет над видео.

## 2. Предлагаемая структура WBS

Предлагается выделить Calls как отдельный addendum с собственным весовым бюджетом 100% внутри Calls. Эти веса **не добавляются автоматически** к утверждённым весам Beta 1.0 и не меняют их знаменатель. После owner approval требуется отдельное решение, как учитывать Calls в общей WBS.

| ID | Workstream | Вес Calls | Scope / результат |
|---|---|---:|---|
| C-01 | Backend Call Control + PostgreSQL | 16% | REST, schema, state machine, authorization, idempotency, atomic multi-device accept |
| C-02 | Authenticated signaling | 10% | WSS auth, scoped ticket, typed events, replay/order/rate controls, reconnect |
| C-03 | Call Identity + E2EE security | 18% | per-device key lifecycle, signed handshake, DTLS fingerprint binding, fail-closed, independent review |
| C-04 | Flutter Call domain/UI | 10% | CallManager, repositories, call states, controls, history, lifecycle orchestration |
| C-05 | iOS native call lifecycle | 10% | PushKit, APNs VoIP, CallKit, Keychain/Secure Enclave integration |
| C-06 | Android native call lifecycle | 7% | FCM wake-up, Telecom/ConnectionService, notifications/full-screen policy, Keystore |
| C-07 | WebRTC/media compatibility and runtime | 12% | SDK spike, codecs, FrameCryptor/E2EE API, audio routing, adaptive quality, ICE recovery |
| C-08 | Push delivery | 4% | separate device registrations, minimal opaque payload, sender, revocation/cleanup |
| C-09 | TURN and operations | 5% | self-hosted coturn, ephemeral credentials, abuse controls, monitoring, redundancy |
| C-10 | QA, security, load and release acceptance | 8% | two-platform/two-device matrix, network impairment, abuse/security, operational acceptance |
| **Total** | | **100%** | Calls-only internal planning weights |

Weights are proposed planning values, not progress claims. No implementation/verification percentage is assigned in this proposal.

## 3. Detailed task register

### C-01 Backend Call Control + PostgreSQL (P0)
- Inspect and map existing Engine B auth middleware, room membership/kind, account/device/revocation tables and migration conventions.
- Define opaque call identifier, call and per-device invitation records, event/audit records, idempotency records and unique/partial indexes.
- Implement create/get/accept/decline/cancel/end/timeout/busy/answered-elsewhere transitions.
- Enforce exact `direct` room kind, exactly two active account participants, caller membership, server-derived callee and active devices.
- Atomic accept with row lock/CAS; one winning recipient device; all other invitations become answered-elsewhere.
- Recheck device revocation on every state-changing operation and signaling authorization.
- Add account/device/network rate limits, privacy-safe errors and retention policy.

### C-02 Authenticated signaling (P0)
- Define WebSocket protocol version, envelope, event schema, sequence/nonce, expiry, size limits and allowlist.
- Issue one-time, short-lived call/device-scoped signaling ticket; never put bearer tokens in URL.
- Authenticate upgrade and bind connection to account/device/call.
- Relay only offer/answer/ICE and explicitly approved call control events; reject unknown event types.
- Persist canonical call state outside WebSocket; WebSocket is transport, not source of truth.
- Implement backpressure, reconnect, replay rejection, per-call sequence checks and bounded ICE restart.

### C-03 Call Identity + security (P0)
- Separate per-device Call Identity key; never reuse MLS or biometric step-up key.
- Native protected key generation/storage, proof-of-possession registration, public-key registry, version/status/rotation/revocation.
- Signed transcript binding call/account/device identities, roles, protocol version, both ephemeral keys, both DTLS fingerprints, nonces and expiry.
- Verify peer signature and fingerprint before accepting remote media; fail closed.
- Define multi-device peer selection and key-change UX.
- Independent cryptographic review and explicit E2EE acceptance; do not claim E2EE before review.

### C-04 Flutter
- Call domain model, typed REST/WebSocket repositories and CallManager.
- Outgoing/incoming/ringing/connecting/active/reconnecting/terminal UI states.
- Permission prompts, audio/video toggle, camera switch, audio route selection and audio-only fallback.
- Coordinate with native incoming-call callbacks; handle process death, background and app restoration.
- No fake endpoints, mocked production behavior or conference navigation.

### C-05 iOS
- PushKit VoIP token registration/unregistration, APNs VoIP sender integration contract.
- CallKit report/answer/end lifecycle; promptly report incoming calls from PushKit callback.
- Fetch authenticated call metadata after wake-up; dismiss stale/cancelled call.
- Keychain/Secure Enclave Call Identity key adapter; handle key invalidation and device revoke.
- Audio session interruptions, route changes, Bluetooth and background execution.
- Validate entitlements, VoIP topic, provisioning and physical-device delivery.

### C-06 Android
- FCM high-priority data-only call wake-up, independent from ordinary message push.
- Native incoming-call lifecycle and Telecom/ConnectionService integration.
- Notification channel, lock-screen/heads-up behavior and Full-screen Intent only under current OS/store eligibility.
- Android Keystore Call Identity key adapter and invalidation/revoke path.
- Audio focus, Bluetooth, headset, process death, OEM battery/background restrictions.
- Verify API-level and OEM matrix; do not promise wake-up after force-stop.

### C-07 WebRTC/media
- Time-boxed candidate comparison, beginning with flutter_webrtc 1.7.0; no production dependency before spike pass.
- Verify PeerConnection lifecycle, Opus, H.264 Constrained Baseline, VP8, stats, ICE restart, sender bitrate/FPS/resolution, camera/audio routing and background behavior.
- Verify native FrameCryptor API, key-provider behavior, rotation and fail-closed; distinguish this from DTLS-SRTP.
- Target 720p/30 only where device/network support it; negotiate actual capability.
- Adaptive policy: reduce video bitrate, FPS and resolution; pause/disable video before audio degradation; restore with hysteresis.
- Wi-Fi/mobile handover, TURN relay, packet loss/jitter/RTT and reconnect.

### C-08 Push
- Separate call-wakeup registration schema/endpoints from existing FCM/FID message registration.
- iOS PushKit token + direct APNs VoIP sender.
- Android FCM high-priority data-only sender.
- Payload allowlist: opaque call reference, nonce, event type, protocol/payload version, expiry only.
- Deduplication, stale-call handling, invalid-token cleanup and device revoke.
- No SDP, ICE, TURN credentials, keys, media or conversation content.

### C-09 TURN / operations
- Own coturn deployment, TLS policy, realm, ports, network boundaries and regional placement.
- REST-style short-lived credentials; no permanent mobile credentials.
- Credential scope/TTL, bandwidth/allocation quotas, abuse protection and rotation.
- Metrics for allocations, relay bytes, auth failures, capacity and node health; no media capture.
- Redundancy, health checks, resource limits, incident/abuse response and secret rotation.
- Verify TURN cannot decrypt DTLS-SRTP or application-layer media encryption.

### C-10 QA / security / release
- Unit/contract/state transition tests and PostgreSQL concurrency/rollback tests.
- Two-device Android and iOS physical matrix; foreground/background/terminated states.
- Multi-device races, busy, timeout, revoke during ringing/active, reconnect and duplicate events.
- MITM, fingerprint substitution, replay, downgrade, BOLA/IDOR, rate limit and credential abuse.
- Network impairment, Wi-Fi/mobile handover, audio continuity and video-first degradation.
- Load/capacity tests for signaling, push fan-out and TURN allocations.
- Privacy/log review, independent crypto review, operations readiness and exact-SHA CI.
- Release gate requires owner approval; source review alone is not acceptance.

## 4. Dependencies and proposed sequence

| Order | Gate | Depends on | Exit criterion |
|---:|---|---|---|
| 0 | Owner planning approval | This proposal + acceptance matrix | Owner explicitly approves Calls scope and accounting treatment |
| 1 | Source/contract reconciliation | Live Engine B/mobile source | Exact auth/room/device schema and middleware map |
| 2 | Call Identity protocol | Gate 1 + crypto design | Protocol frozen for prototype; independent review plan |
| 3 | Call Control schema/API | Gates 1–2 | Reviewed migration and REST state machine contract |
| 4 | WebSocket signaling | Gate 3 | Authenticated typed signaling contract and abuse model |
| 5 | Native wake-up design | Gate 1 + call lifecycle contract | PushKit/CallKit and Android lifecycle acceptance design |
| 6 | WebRTC SDK spike | Identity/media requirements | iOS + Android evidence for candidate SDK |
| 7 | TURN prototype/operations | WebRTC topology + credential model | Relay, short TTL and abuse limits verified |
| 8 | Integrated implementation | Gates 2–7 | Two-device end-to-end calls |
| 9 | Security/QA/release | Integrated implementation | Full matrix, independent review and owner acceptance |

Parallel work is permitted only after its input contracts are stable. Do not start production API or media implementation before architecture and dependency gates close.

## 5. Blocking risks

- No existing Calls API/state machine/schema or authenticated WebSocket signaling in the audited snapshot.
- No dedicated call identity key; current MLS and biometric keys are purpose-bound.
- PushKit/CallKit and Android native lifecycle have not been implemented or tested.
- flutter_webrtc 1.7.0 is only a candidate; no physical-device compatibility evidence.
- FrameCryptor support, cross-platform key lifecycle and media fail-closed behavior are unverified.
- Existing backend schema/table names and room membership invariants must be re-read against the exact implementation branch before migration design is finalized.
- No production coturn deployment, capacity profile, regions or operator evidence is present.
- iOS provisioning/APNs VoIP capability and Android background/full-screen behavior are external platform gates.
- Independent cryptographic review and physical devices are required; unavailable evidence blocks acceptance.

## 6. Approval and status

Owner decision required:
1. Approve or reject this proposed Calls-only WBS 1.2.
2. Approve or reject inclusion of Calls in Beta 1.0 product scope (separate from this planning document).
3. Decide how Calls-only weights map into the global Beta 1.0 WBS without silently changing v1.1 weights or the 42% / 31% baseline.

Until all approvals are explicit: **PROPOSAL ONLY; WBS v1.1 unchanged; Calls not counted as approved Beta 1.0 scope.**


---

## Source reconciliation impact — 2026-12-03

The source audit adds a hard prerequisite ahead of Call Control implementation:

1. Trace and document the authoritative personal direct-chat domain end-to-end. The current Engine B room model supports only organization-bound `group` and `channel`; the create-room route rejects `direct`. Flutter's direct preview mapper is not server evidence.
2. If no existing direct-conversation backend domain exists, prepare an owner-review domain/schema decision. Do not turn a group with two participants into a direct chat and do not weaken organization room constraints by implication.
3. Only after this decision, freeze Calls API identifiers, account/device FK types, membership query, exactly-two-participant enforcement and transactional state machine.
4. Add Call Identity and Calls revocation to the existing device lifecycle as a separate trust domain. MLS and biometric key stores remain excluded.
5. Implement dedicated WS and VoIP wake-up paths; existing `/sync`, `sendToDevice` and FCM message push are not substitutes.

**WBS status:** these are planning prerequisites only. No global Beta 1.0 WBS v1.1 percentage or approved scope is changed by this addendum.


## Direct Conversation prerequisite — owner decision required

Add a prerequisite gate before Calls Call Control implementation: approve a canonical personal DirectConversation domain and its MLS mapping. The proposed ADR is `CALLS-DIRECT-CONVERSATION-FOUNDATION-ADR-PROPOSAL.md`. The recommendation is a distinct personal-conversation aggregate with explicit mapping to the current MLS room storage, subject to backend/MLS review. No direct-chat implementation is included or approved by this Calls WBS proposal; owner decision and scope accounting are required first.

## Owner approval update — 2026-12-03

The owner has approved Option C for the DirectConversation domain. The Calls WBS prerequisite is therefore **architecture direction approved; detailed design and implementation gates remain open**.

Work items added for planning only:
1. PostgreSQL DirectConversation aggregate and typed private MLS mapping.
2. Conversation-scoped REST API and fail-closed authorization resolver.
3. MLS KeyPackage/Commit/Welcome bootstrap, additional-device enrollment and revoke removal.
4. Complete legacy room-ID consumer audit and group-route negative matrix.
5. Migration 0036 rehearsal, feature flag, rollout and non-destructive rollback.
6. Independent security/cryptographic review and iOS/Android MLS interoperability.

This does not change WBS v1.1, global readiness percentages, or authorize production implementation. WBS v1.2 remains a proposal pending separate scope/weight approval.
