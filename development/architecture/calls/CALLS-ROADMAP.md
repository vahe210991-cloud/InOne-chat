# InOne Calls — дорожная карта Beta 1.0 / Beta 2.0 / Beta 3.0

- **Дата:** 2026-12-01
- **Статус:** Owner-approved release sequence; engineering tasks are planned, not implemented
- **Исходный main:** 1f3dc57443967222b7c15b0a3a9e3eb38254c699

## Принцип

Не строить все три продукта одновременно. Beta 1.0 должна выпустить надёжный личный звонок 1:1. Beta 2.0 добавляет отдельный конференционный продукт. Beta 3.0 добавляет тарификацию. Каждая следующая версия переиспользует проверенные нижние слои, но не протаскивает свой scope в предыдущую.

## Gate 0 — архитектурная готовность

1. Сверить актуальные main, AGENTS, mandate, WBS, API и мобильный lifecycle.
2. Выбрать и зафиксировать конкретный Flutter/native WebRTC SDK после Android/iOS compatibility review.
3. Проверить существующий device identity/key material для аутентификации DTLS fingerprints.
4. Подготовить Call API, state machine, signaling events и threat model.
5. Подготовить Android/iOS codec capability prototype.
6. Создать owner-approved WBS addendum для Calls без самовольного изменения WBS v1.1.
7. Подготовить инфраструктурную модель coturn, секретов, мониторинга и регионов.
8. Утвердить exact acceptance matrix до реализации.

**Gate:** нет неразрешённых P0 архитектурных рисков по E2EE, lifecycle, background incoming calls и codec support.

## Beta 1.0 — InOne Call (1:1)

### Work packages

**B1-CALL-01 — Backend Call Control**
- call entities/state machine;
- create/invite/accept/decline/cancel/end;
- authorization against existing individual chat and active devices;
- idempotency and atomic accept across devices;
- safe audit events;
- no invented endpoints: contracts must be checked against backend source.

**B1-CALL-02 — Signaling**
- authenticated WebSocket channel;
- SDP offer/answer and ICE candidate relay;
- strict call/device scoping;
- replay/expiry validation;
- reconnect and ICE restart;
- no SDP/ICE in push payload.

**B1-CALL-03 — Mobile RTC**
- CallManager and typed repositories;
- native WebRTC integration;
- outgoing/incoming call UI;
- CallKit and Android native call integration;
- audio routing, interruptions, Bluetooth, background/foreground;
- call history states.

**B1-CALL-04 — Push wake-up**
- iOS PushKit/VoIP APNs adapter;
- Android FCM high-priority wake-up;
- device-bound registrations and cleanup;
- push payload minimal and opaque;
- authenticated fetch after wake-up.

**B1-CALL-05 — E2EE and identity**
- authenticate DTLS fingerprints against device identity;
- ephemeral key/fingerprint binding to call context;
- fail-closed handshake;
- no MLS chat key reuse;
- independent security review.

**B1-CALL-06 — Media quality**
- Opus audio;
- H.264 Constrained Baseline / VP8 negotiation;
- WebRTC congestion control;
- video-first degradation;
- manual audio-only mode;
- ICE restart and reconnect.

**B1-CALL-07 — TURN and operations**
- self-hosted coturn;
- short-lived credentials;
- abuse controls and capacity alerts;
- network and QoS metrics without media recording.

### Beta 1.0 acceptance

- Real two-device 1:1 audio and video on Android and iOS.
- Incoming calls in foreground/background/terminated cases within platform constraints.
- E2EE peer authentication verified; TURN cannot decrypt.
- Opus and video codec negotiation proven on device matrix.
- Under impaired network, video quality degrades or pauses before audio; audio-only mode remains usable.
- Wi-Fi/mobile handover and ICE restart verified.
- Device revoke, multi-device accept race, replay, BOLA/IDOR and abuse checks pass.
- No conference, screen sharing, recording or paid tariff feature in Beta 1.0.
- Exact-SHA CI and device acceptance pass before release; skipped/queued checks are not PASS.

## Beta 2.0 — InOne Conference

Dependencies: Beta 1.0 Call Core, authenticated device model, push wake-up and verified E2EE foundation.

### Work packages

**B2-CONF-01 — Conference domain**
- scheduling and timezone handling;
- conference lifecycle;
- invitations and secure links;
- registered-account-only admission;
- waiting room and participant roles;
- organizer/co-organizer controls.

**B2-CONF-02 — SFU**
- self-hosted mediasoup cluster;
- server-controlled room routing;
- no plaintext media at SFU;
- capacity and regional placement;
- health-aware admission and recovery.

**B2-CONF-03 — Conference E2EE**
- frame-level E2EE (SFrame or verified native equivalent);
- membership/key epochs;
- join/leave/revoke rotation;
- screen-share encryption;
- independent cryptographic assessment.

**B2-CONF-04 — Participant identity**
- InOne personal profile;
- verified organization representation with permission checks;
- self-entered profile clearly labeled as self-declared;
- no impersonation of verified organizations.

**B2-CONF-05 — Screen sharing**
- whole screen;
- window/application where OS supports;
- system audio where OS permits;
- organizer-controlled permissions;
- clear system indicators and stop controls.

**B2-CONF-06 — Recording**
- organizer start/stop;
- participant notice and indicator;
- legal/regional policy gate;
- explicit recorder cryptographic endpoint;
- encrypted storage, access controls, retention and deletion.

### Beta 2.0 acceptance

- Scheduled conference with authenticated registered participants only.
- Invite expiry/revocation, waiting room, role enforcement.
- Basic conference capacity of 5 total participants including organizer, if retained as the Beta 2.0 launch baseline; no paid expansion before Beta 3.0.
- SFU sees encrypted media only.
- E2EE key rotation on participant membership changes.
- Screen sharing tested on supported platform combinations.
- Recording can start only after notice gate and policy checks; every participant sees active recording state.
- Recorder access is cryptographically bounded and independently reviewed.
- Resilience/load/failover and privacy review pass.

## Beta 3.0 — Conference tariffs

### Work packages

**B3-BILL-01 — Entitlements**
- Basic 5, Plus 10, Smart 25, Enterprise 50 total participants including organizer;
- server-side authorization;
- atomic reservation under concurrent join requests;
- idempotent rejoin;
- downgrade/expiry behavior.

**B3-BILL-02 — Subscription and billing**
- product catalog and regional prices;
- payment-provider integration;
- subscription lifecycle;
- refunds, chargebacks, tax and reconciliation;
- audit and customer support tooling.

**B3-BILL-03 — Usage and operations**
- conference usage counters;
- cost attribution for SFU/TURN/recording;
- abuse controls;
- no use of private conversation content for commercial profiling.

### Beta 3.0 acceptance

- Entitlements cannot be bypassed by modifying client payloads.
- Capacity reservation is race-safe.
- Active conference is not silently terminated solely because subscription expires or downgrades.
- No paid tariff is required for personal 1:1 calls, E2EE or baseline security.
- Billing, refunds, regional tax and support flows are verified.

## Cross-release non-goals

- No group voice/video call buttons in group chats.
- No guest/anonymous conference admission.
- No MLS chat protocol changes.
- No third-party hosted commercial media service.
- No server-side call recording in Beta 1.0.
- No monetization of basic personal communications or E2EE.
