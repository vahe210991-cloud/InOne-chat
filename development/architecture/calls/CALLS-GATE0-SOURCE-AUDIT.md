# Gate 0 — технический аудит исходников InOne Calls

**Дата:** 2026-12-01  
**Статус:** SOURCE AUDIT COMPLETED (static review); Gate 0 NOT COMPLETE  
**Репозиторий:** `vahe210991-cloud/InOne-chat`  
**Base branch:** `main`  
**Base SHA:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`  
**Task branch:** `audit/calls-gate0-source-audit-2026-12-01`  
**Область:** только подготовка Beta 1.0 InOne Call, личные звонки 1:1  
**Код/зависимости/миграции:** не изменялись

## 1. Краткий вывод

Текущая база InOne подходит для построения Call Control поверх существующей авторизации устройств, но готового call runtime пока нет.

Подтверждено по каноническому Engine B и mobile source:

1. Backend — Node.js HTTP server на `node:http`; call REST routes и WebSocket signaling в проверенном production source не обнаружены.
2. Flutter-приложение использует Firebase Messaging для существующих уведомлений о сообщениях, но не имеет WebRTC, CallKit/PushKit call integration или Android native call lifecycle.
3. Backend push endpoint принимает только FCM FID. На iOS Firebase доставляет обычные уведомления через APNs; отдельный PushKit VoIP registration/sender отсутствует.
4. Сервер аутентифицирует устройства через access token, связанный с device record. Но отдельного общего call-signing identity key для каждого устройства и API регистрации такого ключа нет.
5. В Engine B есть MLS signing key, хранящийся в SQLCipher, и отдельный ECDSA P-256 key record для biometric step-up. Ни один из этих ключей нельзя автоматически переиспользовать как Call Identity.
6. Для Beta 1.0 рекомендуется прототипировать `flutter_webrtc 1.7.0` как первый SDK-кандидат. В официальной документации есть Android/iOS media support, FrameCryptor, ICE restart, stats и RTP sender parameters. Это не финальный выбор: пакет ещё не добавлен и не проверен на реальных устройствах.

**Рекомендация:** оставить архитектуру Beta 1.0 как P2P WebRTC + собственный signaling + собственный coturn. SFU не нужен для личных звонков 1:1. До реализации закрыть отдельную идентичность устройств для звонков, PushKit lifecycle, SDK spike и versioned WBS addendum.

## 2. Проверенный источник

- GitHub tree: 1,382 paths.
- Canonical backend: `inone-development-archive-0.6.0/engine`.
- Canonical mobile: `mobile/`.
- Canonical persistent MLS client: `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`.
- Engine A / `inone-engine-poc-0.6.0` не рассматривался как production implementation.
- Обзор выполнен чтением GitHub tree, конкретных исходников, package manifests, миграций и поиском символов/маршрутов. Это статический аудит, а не полный clone/build/runtime audit.

Ключевые source references закреплены на проверенном SHA:

- [Engine B package.json](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/inone-development-archive-0.6.0/engine/package.json)
- [Engine B server.js](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/inone-development-archive-0.6.0/engine/src/server.js)
- [Engine B schema.sql](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/inone-development-archive-0.6.0/engine/src/schema.sql)
- [Engine B store.js](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/inone-development-archive-0.6.0/engine/src/store.js)
- [Flutter pubspec.yaml](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/mobile/pubspec.yaml)
- [Flutter push lifecycle](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/mobile/lib/core/session/inone_push_lifecycle.dart)
- [Flutter push repository](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/mobile/lib/core/data/inone_push_repository.dart)
- [Rust secure store](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/mobile/rust/src/secure_store.rs)
- [Engine B MLS client](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs)
- [Room kind mapper](https://github.com/vahe210991-cloud/InOne-chat/blob/f3a14d6c0871dbd050b321bc7215c560ba64cab6/mobile/lib/core/data/inone_chat_preview_mapper.dart)

## 3. Backend findings

### 3.1 HTTP and signaling

**Confirmed:**
- Engine B creates the server with `http.createServer(...)` in `src/server.js`.
- `package.json` does not declare a WebSocket server dependency.
- The inspected server source has no `upgrade` handler or WebSocket signaling route.
- Search of the current canonical backend found no `RTCPeerConnection`, `call.invite`, `call_id` implementation, call API or conference domain. Matches were only in the new architecture documents.

**Impact:** signaling must be implemented. Recommended initial topology:
- existing Node HTTP server remains the API/control plane;
- add a dedicated authenticated WebSocket upgrade path, e.g. `/calls/signaling`, using a reviewed WebSocket implementation;
- signaling messages are strictly call-scoped, device-scoped, versioned and sequence/replay protected;
- SDP and ICE may pass only through authenticated signaling, never through APNs/FCM;
- call control owns canonical state; WebSocket is transport, not source of truth.

Do not add endpoints to Flutter until OpenAPI/AsyncAPI contracts are implemented and reviewed in Engine B.

### 3.2 Authentication and chat authorization

**Confirmed:**
- `authed(req)` resolves the bearer access token to a device key, loads the device record and rejects revoked devices.
- `GET /devices/mine` and `PUT/DELETE /devices/me/push` are real routes.
- Room listing and room-kind metadata already exist; the Flutter mapper distinguishes `direct`, `dm`, `person`, `support` and group fallback.

**Required call authorization:**
- call creation must reference an existing room;
- require authenticated caller to be a current room member;
- require room kind exactly `direct` (support rooms are not personal calls);
- require exactly two active account participants in the direct room;
- derive recipient account/devices server-side, never trust a client-supplied arbitrary recipient;
- reject group/channel/support room calls;
- re-check active device status on accept and during signaling;
- accept on one of multiple recipient devices must be an atomic state transition; other device invitations become answered-elsewhere.

No new call-specific authorization contract currently exists.

### 3.3 Device identity keys — P0 design gap

The app's `deviceId` is a random 32-byte base64url identifier persisted by `FlutterSecureStorage`. The backend uses the authenticated bearer token and device record to bind API access to that device. The identifier itself is not a cryptographic signing proof.

Two existing key mechanisms were found:

1. **MLS signer:** Engine B creates an OpenMLS `SignatureKeyPair` and stores it through the MLS provider in the device SQLCipher database. It is part of MLS group identity and native MLS remains opt-in/disabled by default. Do not make personal calls depend on MLS being enabled and do not reuse MLS group keys for Calls.
2. **Biometric signing key:** Engine B has a public JWK record and routes `POST /devices/signing-key`, `POST /stepup/biometric/challenge`, `POST /stepup/biometric/confirm`. The key is EC P-256 and is enrolled specifically for biometric step-up. It is optional and purpose-bound. Do not silently broaden its use to call identity.

**Required design:**
- create a dedicated call identity key per device, independent from MLS and biometric keys;
- private key must remain in native protected storage and never enter Dart logs/analytics/backend;
- publish only the public key to an authenticated device-bound backend registry;
- bind each call handshake to call ID, caller/callee account and device IDs, protocol version, ephemeral key and the exact DTLS certificate fingerprint;
- verify the peer signature before accepting remote media;
- rotate/revoke the key when device is revoked or re-enrolled;
- fail closed on missing key, mismatch, unsupported protocol or failed signature.

P-256 is a candidate because the existing backend already validates ECDSA P-256 JWK signatures for biometric step-up, but a separate call-key record and API are required. Native Keychain/Secure Enclave and Android Keystore non-exportable key support must be prototyped. This is not yet a final cryptographic protocol decision.

## 4. Push and native incoming-call lifecycle

### 4.1 Existing system

**Confirmed:**
- `InOnePushRepository` accepts only provider `fcm` and a 22-character Firebase Installation ID.
- Backend `PUT /devices/me/push` rejects provider values other than `fcm`; its comment explicitly says iOS is routed through Firebase to APNs.
- The current client waits for APNs readiness on iOS, then registers the Firebase Installation ID.
- Existing push payloads are for messages and contain an allowlisted event type, opaque event ID and safe route. The existing message pipeline and ADR-004 must remain unchanged.

### 4.2 Call wake-up is a separate transport

**iOS:**
- Add a distinct PushKit VoIP token lifecycle and APNs VoIP sender; do not treat the current FID as a PushKit token.
- Register the PushKit token against the current authenticated device in a separate call-wakeup registration.
- Push payload carries only a minimal opaque call reference/nonce and event type.
- The PushKit callback must report an incoming call to CallKit promptly. Display a neutral InOne call UI first; fetch caller/call metadata from authenticated InOne API after wake-up and update the system call presentation.
- APNs VoIP topic/headers, entitlements and provisioning profile must be configured and verified on physical iOS devices.

**Android:**
- Use FCM high-priority data-only wake-up for a real incoming call.
- After wake-up, validate the opaque call reference through authenticated Call Control.
- Integrate the native incoming-call UI/Telecom lifecycle and use full-screen intent only where the OS and permission policy allow it.
- Do not assume FCM can bypass user force-stop, OEM battery restrictions or OS background policy.

**Both platforms:**
- push is not a bearer credential and does not carry SDP, ICE, TURN credentials, media, keys or chat content;
- push delivery is at-least-once/best-effort; deduplicate by opaque call reference and nonce;
- if the call has expired/cancelled, the authenticated API returns terminal state and client dismisses the incoming UI;
- accepting on one device cancels other device invitations atomically.

## 5. Mobile RTC SDK candidate

### Candidate: flutter_webrtc 1.7.0

Why it is the first candidate for a controlled spike:
- supports Flutter Android and iOS native audio/video;
- current package page lists version 1.7.0, released 2026-11-27;
- API includes `RTCPeerConnection.getStats()`, `restartIce()`, sender `setParameters()` and transceiver codec preferences;
- docs list FrameCryptor / E2EE support for Android and iOS;
- RTP sender parameters expose max bitrate, max frame rate, resolution downscale and degradation preference.

References:
- [pub.dev version 1.7.0](https://pub.dev/packages/flutter_webrtc/versions/1.7.0)
- [Flutter WebRTC API docs](https://pub.dev/documentation/flutter_webrtc/latest/)
- [FrameCryptor E2EE guide](https://github.com/flutter-webrtc/flutter-webrtc/blob/main/Documentation/E2EE.md)
- [RTP encoding parameters](https://flutter-webrtc.org/docs/flutter-webrtc/api-docs/rtc-rtp-parameters/)
- [RTP sender](https://flutter-webrtc.org/docs/flutter-webrtc/api-docs/rtc-rtp-sender/)
- [RTCPeerConnection](https://flutter-webrtc.org/docs/flutter-webrtc/api-docs/rtc-peerconnection/)
- [Codec preferences](https://flutter-webrtc.org/docs/flutter-webrtc/api-docs/rtc-rtp-transceiver/)

**Important limitation:** official package documentation lists FrameCryptor E2EE on Android/iOS but does not list browser Insertable Streams support. Do not confuse native FrameCryptor with browser Insertable Streams or assume identical APIs. Beta 1.0 must verify the exact pinned package's native FrameCryptor implementation, key provider behavior, failure modes and codec interoperability on both platforms.

**Recommendation:** approve `flutter_webrtc 1.7.0` for a time-boxed compatibility prototype only. Do not add it to `pubspec.yaml` or lockfile until the owner-approved WBS addendum and spike acceptance matrix exist. Compare against the previous stable version if 1.7.0 introduces platform regressions.

### Native call UI

No CallKit, PushKit or Android Telecom/call UI dependency is currently declared in `mobile/pubspec.yaml`. Native platform integration is required. Flutter UI alone is insufficient for reliable incoming calls while the app is backgrounded or terminated.

## 6. Media quality plan for the spike

The previous media ADR remains the design baseline:
- Opus for audio;
- negotiate H.264 Constrained Baseline and VP8 for video;
- begin with 720p/30 only on capable devices and stable networks;
- adapt bitrate, frame rate and resolution from WebRTC stats;
- preserve audio first; pause video before audio becomes unusable;
- provide explicit audio-only mode;
- use ICE restart and bounded reconnect;
- restore video quality only after a stable interval (hysteresis).

The spike must prove:
1. Opus quality and continuity under 3–10% packet loss, jitter and RTT increase;
2. H.264/VP8 hardware codec selection on a representative Android/iOS device matrix;
3. dynamic sender bitrate/FPS/resolution caps;
4. remote video pause while audio continues;
5. Wi-Fi/mobile handover and ICE restart;
6. FrameCryptor key installation/rotation and fail-closed behavior;
7. audio route transitions: earpiece, speaker, wired/Bluetooth headset, interruptions and backgrounding.

No codec profile is accepted from source documentation alone.

## 7. Infrastructure findings

- No coturn configuration/deployment, TURN credentials service, mediasoup/SFU deployment or call media metrics were found in the inspected production source.
- Beta 1.0 requires a self-hosted coturn deployment and a server endpoint that mints short-lived, call/device-scoped TURN credentials.
- Direct P2P is attempted first; TURN relay is fallback. TURN relays DTLS-SRTP and must not terminate or decrypt media.
- Do not deploy or start infrastructure during this audit. No production host, secret, cloud resource or paid resource was touched.
- SFU is deferred to Beta 2.0 conferences.

## 8. Gate 0 blockers and decisions

| ID | Finding | Priority | Status |
|---|---|---:|---|
| G0-01 | No Call Control API/state machine/DB schema | P0 | BLOCKED |
| G0-02 | No authenticated WebSocket signaling implementation | P0 | BLOCKED |
| G0-03 | No dedicated call device identity key/proof contract | P0 | BLOCKED |
| G0-04 | No iOS PushKit VoIP registration/sender/CallKit lifecycle | P0 | BLOCKED |
| G0-05 | No Android native incoming-call lifecycle | P1 | BLOCKED |
| G0-06 | No Flutter WebRTC dependency or native media implementation | P1 | BLOCKED |
| G0-07 | No coturn deployment/config/short-lived credential service | P1 | BLOCKED |
| G0-08 | Calls not represented in approved WBS v1.1 | P0 planning gate | BLOCKED pending owner-approved versioned addendum |

No confirmed security vulnerability in existing unrelated chat/auth code was established by this Calls-focused static audit. The blockers above mean the Calls feature is not implemented and cannot yet pass acceptance.

## 9. Recommended implementation sequence after Gate 0

1. Owner approves a versioned Calls WBS addendum and acceptance matrix. Do not modify WBS v1.1 weights in place.
2. Implement dedicated call identity key enrollment, protected storage and public-key registry contract.
3. Implement Call Control REST operations, PostgreSQL schema/state machine and authorization against direct rooms.
4. Implement authenticated WebSocket signaling and replay/idempotency controls.
5. Implement PushKit/APNs VoIP and Android FCM call wake-up as separate adapters.
6. Run the `flutter_webrtc 1.7.0` prototype and choose the pinned version from Android/iOS evidence.
7. Implement self-hosted coturn, short-lived credentials and operations/abuse controls.
8. Integrate Flutter CallManager and native incoming/outgoing call UI.
9. Complete E2EE peer identity binding, media quality adaptation and network impairment acceptance.
10. Only then begin Beta 1.0 implementation acceptance.

## 10. Workstream ownership

The repository mandate states ChatGPT is the sole actual executor until the owner changes it. The specialist roles in `CALLS-AGENT-WORKSTREAMS.md` are workstreams, not assigned external agents. ChatGPT remains responsible for backend, Flutter/native RTC, media, crypto, QA, DevOps and integration. Independent cryptographic review remains a required external review gate, not an assumed delegated agent.

## 11. Verification and WBS status

- Static source audit: completed for the listed source paths and search terms.
- Full repository clone: NOT RUN in this GitHub-only audit session.
- Flutter package install/build: NOT RUN.
- Android/iOS native builds: NOT RUN.
- Physical-device call tests: NOT RUN.
- PushKit/CallKit/FCM device delivery: NOT RUN.
- WebRTC codec and FrameCryptor prototype: NOT RUN.
- Network impairment tests: NOT RUN.
- Security penetration/cryptographic review: NOT RUN.
- WBS v1.1: unchanged. Beta 1.0 remains at its previously approved baseline 42% implementation / 31% verification; this audit does not change those figures. Calls require a separate owner-approved WBS addendum.

## 12. Five previous and five next tasks

### Previous
1. Owner approved staged product scope: Beta 1.0 personal 1:1 calls, Beta 2.0 conferences, Beta 3.0 tariffs.
2. Owner confirmed organizer counts toward conference capacity.
3. Owner confirmed guest admission is prohibited.
4. Owner confirmed organizer may start conference recording after participant notification, subject to applicable law.
5. Owner approved APNs/FCM only for system wake-up.

### Next
1. Draft owner-approved Calls WBS addendum and acceptance matrix.
2. Specify dedicated Call Identity key enrollment/rotation/revocation and threat model.
3. Define Call Control REST and signaling WebSocket contracts from Engine B source.
4. Prototype `flutter_webrtc 1.7.0` FrameCryptor, Opus, H.264/VP8 and adaptive bitrate on physical Android/iOS devices.
5. Design self-hosted coturn and PushKit/FCM call wake-up infrastructure without changing the existing message push pipeline.
