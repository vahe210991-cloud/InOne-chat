# DirectConversation V2
**Дата:** 2026-12-09 · **База:** `114e047b400ccbf7b57dfea14cf1fbdd3d068428` · **Статус:** проект, не реализация.

## 1. Решение и идентификаторы
DirectConversation — отдельный серверный агрегат и native MLS security domain, не group/channel/organization room.
- Публичный ID: `conversation_id`. Только он доступен Dart, Flutter, FRB и UI.
- Приватный ID: `rooms.room_id`. Только backend и Rust.
- Текущий MLS client формирует GroupID из точных UTF-8 байтов backing ID: `GroupId::from_slice(room_id.as_bytes())`. Не нормализовать/хешировать/перекодировать значение.

Backing ID запрещён в Dart DTO/API, FRB сигнатурах и результатах, обычных REST DTO, логах, tracing, crash reports, diagnostics и support exports.

## 2. Серверный aggregate и backing
Целевая модель:
- `direct_conversations`: opaque public ID, lifecycle state (creating/active/closing/closed), binding generation/version, timestamps.
- `direct_conversation_members`: participant membership/status; именно эта таблица авторизует direct access.
- `direct_conversation_backings`: уникальная связь aggregate ↔ backing room, generation; backing row не является публичной комнатой.
- MLS persistence может оставаться room-keyed только после отдельного schema/FK review.

Текущая schema ограничивает `rooms.kind` значениями group/channel. Нельзя просто записать direct backing как обычную group. До реализации нужен явный domain marker/relationship, уникальность backing ID и generic-route guard. Generic enumeration должен исключать backing rows до сериализации. Это концепция, не миграция.

Все direct HTTP операции адресуются `conversation_id`; backend разрешает room ID внутри себя. Rust использует room ID только для локального OpenMLS GroupID и native storage. Не вызывать generic group routes с private ID.

## 3. MLS storage decision

| Вариант | Оценка |
|---|---|
| Personal SQLCipher store | Отклонён: global методы fan-out включают personal store; local_room_ids и DTO способны раскрыть direct backing ID; direct room классифицировался бы как Personal. |
| Organization store | Запрещён: DirectConversation не организация, не должен попадать в org catalog, grants, migration или purge. |
| Отдельный DirectConversation SQLCipher store + native client registry | **Рекомендуется**: независимые enumeration, inbox/outbox, diagnostics, ключи и cleanup. |

Отдельный store использует случайный opaque local storage identity и независимый SQLCipher key в Keychain/Keystore. Key alias/filename не выводится из conversation_id, backing ID, user/device/org ID. Существующая DB без protected key — hard failure, запрещено генерировать замену. Необходимо защищённое native catalog mapping для восстановления DB identity.

Direct client использует ту же подтверждённую account/device identity и Rust-owned token coordinator MlsSession. Это не отдельная account/MLS identity. Он не входит в `organization_clients` и generic fan-out.

## 4. Session ownership и маршрутизация
MlsSession остаётся владельцем account/device lifecycle, refresh-token coordinator и cross-process identity lock. Direct subsystem — отдельный native-only child subsystem под теми же lifecycle barriers, но со своим client/store/transport.

Внешние Rust методы принимают только conversation_id. Binding resolution/private state остаются внутри Rust. Generic `with_room_client(backing_room_id)` нельзя использовать: он понимает только Personal/Organization и не образует direct-domain boundary.

## 5. Глобальные операции
Текущий main агрегирует personal + все восстановленные organization clients в:
`sync`, `pending_incoming`, `local_room_ids`, `acknowledge_incoming`, `outbox_len`, `flush_outbox`, `remove_revoked_devices`, `undecryptable_json`.

Они остаются group/org-only. Direct получает отдельные native операции (условные названия): `sync_direct(conversation_id)`, `pending_direct`, `ack_direct(conversation_id,event_ids)`, `direct_outbox_len`, `flush_direct_outbox`, `direct_diagnostics`. Ни одна общая операция не сериализует direct room ID и не объединяет direct rows в generic DTO. Общий coordinator может запускать workers раздельно, но наружу отдаёт только scalar counts/status.

## 6. Backend security
Каждая direct операция:
1. Берёт user/device только из authenticated session.
2. Проверяет device ownership и `revoked=false`.
3. Проверяет aggregate lifecycle и membership.
4. Разрешает server-authoritative binding и generation.
5. Применяет conversation-scoped idempotency/event namespace.
6. Повторяет active-device/membership/generation checks на каждом действии.
7. Generic group/channel routes отвергают backing records до lookup/serialization.
8. Не раскрывает backing ID в error/log/metric/DTO.

Предлагаемый lock order: account/device → conversation aggregate → membership → backing mapping → MLS operation. Все revoke/delete writers должны использовать совместимый порядок.

## 7. Org purge, revoke и account deletion
Direct store не входит в org catalog/migration journal/purge snapshot; backing row не имеет organization ownership. Organization purge не должен его перечислять или удалять.

Account deletion и device erase различны. Account deletion закрывает/удаляет aggregate/membership по отдельной retention policy и отзывает binding. Device revoke немедленно запрещает новые binding/operations. Local DB, sidecars, key alias и transient buffers удаляются отдельно с tombstone-first semantics и проверкой. Server revoke не доказывает local erase. Удаление одного аккаунта не должно автоматически уничтожать доступ оставшегося участника к истории.

## 8. Открытые решения
- Bearer-only endpoint не доказывает, что caller — Rust. Нужна device-bound native capability, если native-only boundary должна защищать от произвольного bearer caller. Не переиспользовать cleanup или optional biometric key.
- Retention, block/delete/recovery semantics.
- Backing room schema marker/FK compatibility.
- Direct-specific removal queue.
- Recovery при потере устройства и неполном cleanup.

Реализация, routes, schema, migrations, Rust/Flutter/FRB API, MLS operations, UI, signaling и WebRTC не входят. Calls остаётся выключенным.