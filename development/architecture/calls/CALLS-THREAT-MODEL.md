# InOne Calls — модель угроз и обязательные security gates

- **Дата:** 2026-12-01
- **Статус:** Initial threat model; must be expanded before implementation acceptance

## Активы

- Подтверждённая identity пользователя и устройства.
- Call invitation, session state и права участников.
- DTLS fingerprints, ephemeral secrets и call credentials.
- Аудио/видео медиапотоки.
- Push registrations и opaque delivery events.
- TURN credentials и network metadata.
- Для Beta 2.0: conference membership, screen streams, recording keys и encrypted recordings.

## Границы доверия

1. Flutter/native application и защищённое хранилище устройства.
2. Auth/device identity service.
3. Call Control REST API.
4. Signaling WebSocket.
5. Push providers (APNs/FCM).
6. TURN relay.
7. Для Beta 2.0: SFU, Conference Service, recorder и object storage.

APNs/FCM, signaling, TURN и SFU не считаются доверенными к plaintext медиа. Recorder является отдельным временно доверенным endpoint только при активной записи.

## Основные угрозы и меры

| Угроза | Обязательная мера |
|---|---|
| Подмена участника | Authenticated account + device binding |
| MITM через signaling | Криптографическая привязка DTLS fingerprint к device identity |
| Replay invitation/SDP/ICE | Nonce, expiry, call state, authenticated signaling |
| Повторное принятие на другом устройстве | Атомарный compare-and-set state transition |
| Push spoofing | Push не является credential; повторная проверка через API |
| Утечка TURN credentials | Краткий TTL, scoped credentials, rotation |
| Подключение к чужому call | Short-lived device-bound media authorization |
| Downgrade encryption | Fail closed, protocol version validation |
| Прослушивание через relay | DTLS-SRTP endpoint-to-endpoint; TURN только relay |
| Утечка через SFU | SFrame/verified frame E2EE для Beta 2.0 |
| Несанкционированная запись | Organizer RBAC, notification gate, indicator, legal policy, audit |
| Превышение conference capacity | Atomic server-side reservation; Beta 3 entitlements |
| Account/device enumeration | Rate limit, privacy-preserving lookup |
| Denial of service | Rate limits, quotas, admission controls, per-device limits |
| Утечка метаданных | Minimize logs, access control, retention and IP policy |

## Обязательные проверки

### Beta 1.0
- MITM и подмена fingerprint через signaling.
- Replay и повторная доставка call invite.
- Одновременное принятие на нескольких устройствах.
- Revoke устройства во время ringing и active call.
- Unauthorized call creation outside an existing individual chat.
- Подмена call_id/device_id в REST и WebSocket.
- ICE/TURN credential expiry and abuse.
- Проверка отсутствия media plaintext в backend/TURN logs.
- Проверка, что плохая сеть не отключает аудио раньше видео.
- iOS PushKit/CallKit и Android background incoming call lifecycle.
- Аудиомаршрутизация, Bluetooth, гарнитура, speaker, interruption и app lifecycle.

### Beta 2.0
- SFU не может расшифровать media frames.
- Key epoch rotation при join/leave/revoke.
- Нельзя присоединиться без зарегистрированного аккаунта.
- Invite token entropy, hashing, expiry, revocation and replay protection.
- Waiting room/organizer RBAC and BOLA/IDOR.
- Screen share E2EE.
- Recording notice, policy block, recorder authorization, key revocation, storage ACL and audit.

### Beta 3.0
- Atomic concurrent entitlement reservation.
- Client-side limit tampering.
- Subscription expiry/downgrade while conference is active.
- Refund/chargeback and entitlement reconciliation.
- No silent termination of an active session solely due to downgrade.

## Logging policy

Допустимы: opaque IDs, state transitions, error codes, timings, WebRTC aggregate stats, capacity counters.

Запрещены: plaintext media, keys, SDP/ICE secrets, raw push tokens, private chat content, recordings in ordinary logs. IP/device metadata имеет отдельную минимизацию, RBAC и retention policy.

Security acceptance требует независимого review. Source review без исполнения тестов — NOT RUN, а не PASS.
