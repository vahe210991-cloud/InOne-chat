# InOne Calls — черновые API и signaling-контракты

- **Дата:** 2026-12-01
- **Статус:** Draft; endpoints are logical proposals, not verified existing routes
- **Назначение:** контрактная основа для Beta 1.0 personal calls и расширения Beta 2.0

## Важное правило

Ни один маршрут ниже не считается существующим. До реализации необходимо проверить текущие backend routes, OpenAPI и auth/device middleware. Если контракт отсутствует — сначала согласовать и добавить контракт; не подключать Flutter к выдуманному endpoint и не mock-ить production behavior.

## Beta 1.0 logical REST operations

| Operation | Logical route | Назначение |
|---|---|---|
| Create call | POST /calls | Создать личный вызов из разрешённого индивидуального чата |
| Get call | GET /calls/{callId} | Получить серверное состояние |
| Accept | POST /calls/{callId}/accept | Атомарно принять вызов с текущего device |
| Decline | POST /calls/{callId}/decline | Отклонить |
| Cancel | POST /calls/{callId}/cancel | Отменить исходящий вызов |
| End | POST /calls/{callId}/end | Завершить активный вызов |
| Register call wake-up | Platform-specific device registration | Зарегистрировать PushKit VoIP token / FCM call wake-up capability |

Каждая изменяющая операция требует authentication, active device binding, authorization against individual chat, idempotency key and server-side state transition.

## Call creation invariants

- Получатель не задаётся произвольным user ID без проверки существующего individual chat и его membership.
- callId opaque/random, не содержит user/chat IDs.
- Сервер определяет recipient devices из текущих активных устройств.
- Повторный запрос с тем же idempotency key не создаёт второй вызов.
- Ограничения частоты применяются на account, device и network level.

## Logical Call response

~~~json
{
  "call_id": "opaque-random-id",
  "state": "ringing",
  "media": ["audio", "video"],
  "created_at": "server timestamp",
  "expires_at": "server timestamp",
  "protocol_version": 1
}
~~~

Response не содержит secret key, long-lived token или push payload credential.

## Signaling events

| Event | Direction | Назначение |
|---|---|---|
| call.invite | server → recipient | Извещение в уже активном signaling connection |
| call.state | server → participants | Каноническое состояние |
| rtc.offer | caller → callee via server | SDP offer |
| rtc.answer | callee → caller via server | SDP answer |
| rtc.ice | either → other via server | ICE candidate |
| call.accept | client → server | Принятие с device binding |
| call.decline | client → server | Отказ |
| call.end | client → server | Завершение |
| call.reconnect | client → server | Запрос восстановления/ICE restart |

Каждое событие включает protocol version, callId, sender device, monotonically increasing sequence or nonce, expiry and authenticated envelope. Payload size limits and strict schema validation are mandatory.

## State machine

~~~text
created -> ringing
ringing -> accepted | declined | cancelled | missed
accepted -> connecting
connecting -> active | failed
active -> reconnecting | ended
reconnecting -> active | failed | ended
terminal: declined, cancelled, missed, failed, ended
~~~

Сервер — единственный владелец переходов. Повторные/запоздавшие события не должны воскресить terminal call.

## Multi-device acceptance

При нескольких устройствах recipient:
- push доставляется активным разрешённым устройствам;
- accept выполняется compare-and-set по call state;
- первый валидный accept выигрывает;
- все остальные устройства получают cancelled/answered-elsewhere state;
- повторное accept не создаёт вторую peer session.

## Beta 2.0 logical conference extensions

Conference API, invitation and participant routes создаются отдельным контрактом Beta 2.0. Они не должны попадать в Beta 1.0 runtime или навигацию. Guest admission отсутствует.

## Error model

Использовать стабильные machine-readable codes: CALL_NOT_FOUND, CALL_EXPIRED, CALL_ALREADY_TERMINAL, DEVICE_REVOKED, NOT_CHAT_MEMBER, CALL_BUSY, RATE_LIMITED, PROTOCOL_VERSION_UNSUPPORTED. Не раскрывать существование чужих аккаунтов/чатов в ответах.

## Contract acceptance

- OpenAPI для REST и AsyncAPI/typed schema для WebSocket.
- Auth/device/individual-chat authorization описаны в каждом operation.
- Idempotency and state transition rules covered.
- Push wake-up separated from signaling.
- No media payload is sent through REST, WebSocket or push; WebRTC media path is separate.
