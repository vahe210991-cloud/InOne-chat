# InOne Call Beta 1.0 — план полной реализации

- Дата: 2026-12-19
- Статус: план реализации; не является подтверждением готовности или приёмки.
- Область: личные аудио- и видеозвонки 1:1 в индивидуальных чатах.
- Основание: ADR-CALLS-01/02/03, CALLS-THREAT-MODEL.md, CALLS-ROADMAP.md, CALLS-API-CONTRACTS-DRAFT.md.
- WBS: Backend/API и данные; Frontend Flutter; API↔UI integration; mobile security; QA/CI. Веса WBS v1.1 не меняются этим документом.

## Продуктовое правило

Звонки и все утверждённые элементы интерфейса должны оставаться видимыми, достижимыми и тестируемыми в development/CI/QA. Не добавлять глобальный default-off flag и не оставлять постоянный `CALLS_IDENTITY_BINDING_READY = false` как замену реализации.

Незавершённая функция должна иметь реальный путь взаимодействия и показывать точную причину ошибки. Сервер и native-клиент при этом обязаны fail closed для конкретной операции, если не подтверждены авторизация, device binding или E2EE peer identity. Нельзя запускать неаутентифицированную медиасессию, обходить проверку или подменять результат. После реализации проверки обычный разрешённый звонок должен проходить без blanket 503.

## Порядок работ

### CALL-00 — Сверка текущего состояния и контрактов
1. Зафиксировать live `main` SHA и сравнить backend, migrations, Flutter repositories/screens, Rust device identity и push registration.
2. Проверить реальные маршруты/payloads в canonical Engine B runtime, auth/device middleware, OpenAPI и тестах. Logical routes из draft-документа не считать существующими без проверки.
3. Проверить модель индивидуального чата, membership, активных устройств, device revocation и ключей подписи. Не вводить параллельную identity-модель.
4. Проверить Flutter/native WebRTC SDK на Android/iOS: background lifecycle, audio routing, codec APIs и доступность DTLS fingerprint.
5. Опубликовать проверенный API/AsyncAPI contract, dependency matrix и список фактических пробелов.

**Выход:** source-backed contract, решение по SDK, точный gap register. Никаких фиктивных endpoint или mock production behavior.

### CALL-01 — Backend Call Control и persistence
1. Реализовать call entity, durable PostgreSQL persistence, миграции и индексы.
2. Реализовать state machine: created/ringing/accepted/connecting/active/reconnecting и terminal declined/cancelled/missed/failed/ended.
3. Разрешать создание только из существующего индивидуального чата при проверенном membership; запретить group-chat calls и произвольный recipient ID.
4. Получать recipient devices из серверной модели активных устройств.
5. Сделать idempotent create и атомарный compare-and-set accept: при нескольких устройствах побеждает только первое валидное принятие.
6. Реализовать decline/cancel/end, expiry, cleanup, busy state, safe audit events и rate limits по account/device/network.
7. Проверить privacy-preserving ответы, opaque IDs и отсутствие account/device enumeration.

**Тесты:** PostgreSQL integration, конкурентные accept, idempotency, replay после terminal state, revoke во время ringing/active, membership removal, BOLA/IDOR и rate-limit abuse.

### CALL-02 — Authenticated signaling
1. Реализовать отдельный authenticated WebSocket signaling channel на основе действующей session/device identity.
2. Разрешать signaling только участникам конкретного active call и конкретным разрешённым устройствам.
3. Передавать SDP offer/answer и ICE candidates с protocol version, call/device IDs, sequence/nonce и expiry.
4. Проверять state transition, schema, размер payload, sender role, replay, duplicate и stale events.
5. Реализовать reconnect и ICE restart без воскрешения terminal calls.
6. Не помещать SDP, ICE, credentials или media payload в APNs/FCM; push используется только для opaque wake-up.
7. Согласовать реальные REST routes с опубликованным контрактом, не создавать второй параллельный транспорт.

**Тесты:** чужой call/device, подмена IDs, replay, expired events, invalid SDP/ICE, oversized payload, duplicate/out-of-order, revoked device, reconnect.

### CALL-03 — E2EE и привязка DTLS к device identity
1. На основе существующей проверенной device identity выбрать подпись ephemeral call key и DTLS certificate fingerprint. Не переиспользовать MLS chat keys и не менять MLS chat protocol.
2. Связать криптографическим transcript: call ID, оба account/device IDs, ephemeral public key, DTLS fingerprint, protocol version, nonce/sequence и короткий expiry.
3. Подписывать transcript ключом устройства в защищённом native storage; проверять подпись и актуальный статус устройства.
4. Защитить handshake от MITM, fingerprint substitution, replay, downgrade, cross-call и cross-device reuse.
5. Привязать краткоживущие call/media credentials к конкретному call и device; отзывать при завершении, expiry и device revoke.
6. Не передавать секреты и приватные ключи в Dart, backend logs, analytics или crash reports.
7. Подготовить test vectors и protocol spec; провести независимую криптографическую проверку до media acceptance.

**Правило:** fingerprint не подтверждён — медиа не стартует. Это адресный security denial, а не глобальное выключение звонков.

### CALL-04 — Flutter и native WebRTC
1. Выбрать проверенный SDK и зафиксировать версии Android/iOS; добавить thin native bridge и typed Dart CallManager/repository.
2. Подключить outgoing/incoming screens к Call Control и signaling contracts.
3. Сохранить доступными start audio/video, accept, decline, cancel, end, mute, camera, switch camera, speaker/Bluetooth и audio-only.
4. Реализовать permissions, audio focus, interruptions, headset/Bluetooth routing, foreground/background lifecycle, cleanup и process-death recovery.
5. Реализовать Android Telecom и iOS CallKit lifecycle с корректными platform permissions.
6. Показывать все состояния: ringing, connecting, active, reconnecting, ended, denied, failed, permission denied, network unavailable. Не скрывать экран или действие при неполной реализации.

**Тесты:** Flutter widget/host integration, native unit tests, permission denial, interruptions, route changes, background/foreground, app termination, duplicate callbacks and cleanup.

### CALL-05 — Push wake-up
1. Для iOS реализовать отдельный PushKit/VoIP APNs adapter и CallKit handoff.
2. Для Android использовать FCM high-priority wake-up с минимальным opaque payload.
3. Привязать регистрацию к account/device; удаление и revoke очищают регистрацию.
4. Push не является доказательством авторизации: после wake-up приложение повторно запрашивает call state через authenticated API.
5. Не использовать message push pipeline как signaling.

**Тесты:** foreground/background/terminated, stale/revoked token, duplicate/forged push, authenticated fetch, notification privacy.

### CALL-06 — Media quality и устойчивость сети
1. Opus для аудио; H.264 Constrained Baseline и VP8 negotiation по фактической совместимости.
2. Использовать WebRTC congestion control и stats API; не создавать самодельный congestion controller.
3. При ухудшении сети снижать video bitrate, FPS, resolution и приостанавливать video до деградации audio.
4. Реализовать ручной audio-only mode без разрыва call/signaling и с возможностью вернуть video.
5. Реализовать ICE restart, bounded reconnect и hysteresis для возврата качества.
6. Проверить Wi-Fi/mobile handover, latency, jitter, packet loss, bandwidth restriction, thermal/CPU constraints.

**Тесты:** network impairment matrix и измерения на реальных Android/iOS устройствах; аудио должно сохраняться при потере video bandwidth.

### CALL-07 — TURN и эксплуатация
1. Подготовить собственный coturn, TURN/TLS и scoped short-lived credentials.
2. Проверить, что TURN только ретранслирует DTLS-SRTP и не завершает E2EE.
3. Ввести abuse controls, capacity limits, monitoring/alerts и credential rotation.
4. Собирать минимальные технические метрики и агрегированные WebRTC stats; не писать media, SDP/ICE secrets, ключи или raw push tokens в логи.
5. Подготовить runbook, rotation и incident procedures. Не запускать production infrastructure без отдельного разрешения владельца.

### CALL-08 — Сквозная приёмка
1. Два реальных зарегистрированных аккаунта и два устройства: Android↔Android, iOS↔iOS, Android↔iOS.
2. Исходящий/входящий аудио- и видеозвонок, decline/cancel/end, busy, missed, multi-device race.
3. Foreground/background/terminated wake-up в рамках платформенных ограничений.
4. E2EE peer authentication, MITM/fingerprint substitution, replay, downgrade, device revoke.
5. Network impairment, audio continuity, audio-only, ICE restart и Wi-Fi/mobile handover.
6. BOLA/IDOR, call enumeration, abuse/rate limits, secret/log scanning.
7. Exact-SHA GitHub Actions, Android/iOS builds, Flutter/native tests, PostgreSQL integration, security checks и physical-device runs.
8. Все обязательные проверки PASS на одном и том же final SHA. Skipped/queued/cancelled/NOT RUN не считаются PASS.

## Зависимости и последовательность

- CALL-00 обязателен первым.
- CALL-01 и CALL-02 выполняются после утверждения contracts и используют одну call state machine.
- CALL-03 должен быть реализован до разрешения реального media setup; independent review обязателен.
- CALL-04 SDK prototype можно вести параллельно с CALL-01/02, но production media path подключается после CALL-03.
- CALL-05 зависит от device registration и Call Control.
- CALL-06 зависит от native RTC и signaling.
- CALL-07 зависит от выбранной RTC/TURN модели.
- CALL-08 закрывает весь Beta 1.0 Call scope.

## Definition of Done

Функция принята только когда UI path видим и работает, backend contract и native bridge подключены, позитивные и негативные сценарии исполнены, E2EE прошёл независимую проверку, Android/iOS physical-device matrix подтверждена, а все обязательные exact-SHA checks зелёные. До этого статус — NOT ACCEPTED с конкретными оставшимися задачами, а не скрытая функция или фиктивный PASS.

## Границы релиза

Beta 1.0: только personal 1:1 audio/video. Group calls, conferences, SFU, screen sharing, recording и paid capacity остаются Beta 2.0/3.0 согласно ADR-CALLS-01. WBS v1.1 и её веса не меняются без versioned owner-approved addendum.
