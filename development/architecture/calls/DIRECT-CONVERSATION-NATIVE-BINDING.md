# DirectConversation — Native Binding Transport
**Дата:** 2026-12-09 · **Статус:** целевой контракт, не реализован.

## Граница
Flutter передаёт Rust только публичный `conversation_id`. Rust разрешает private binding и хранит его только в native memory / dedicated encrypted store. Предлагаемый endpoint: `GET /native/direct-conversations/{conversation_id}/binding`.

## Request
- Rust-owned authenticated account session.
- User/device только из session claims, не из body.
- Path содержит только conversation_id.
- Запрещены room_id, org_id, storage scope и client-selected binding.
- No-store/cache disabled.
- Re-resolve после session change, restart/recovery, binding generation change и purge/revoke barrier.

## Native response
Минимум: private backing room ID (opaque string, exact UTF-8), binding generation, lifecycle state, только нужные native membership/epoch facts. Private Rust type без Debug/Serialize exposure; не возвращать из FRB method. Не помещать значение в error strings, tracing, panic payloads, telemetry, logs, crash breadcrumbs или support export.

Dart получает только conversation_id, публичный lifecycle state и безопасные сообщения/статусы.

## Authorization и гонки
Resolver в одной DB transaction:
1. Lock device row в том же порядке, что revoke; проверить owner и `revoked=false`.
2. Lock aggregate; проверить active lifecycle.
3. Lock membership; проверить active participant.
4. Прочитать единственный backing mapping + generation.
5. Возвратить binding только после всех проверок.

Revoke writer берёт конфликтующую блокировку device row. Если revoke завершился первым, resolver отказывает; если resolver первым, все последующие direct operations всё равно повторно проверяют device, membership и generation. Binding не является долговременной авторизацией. Возможна короткоживущая capability/lease, связанная с device key + conversation + generation, отзываемая вместе с устройством.

**Критическое замечание:** bearer-only HTTP endpoint не доказывает, что caller — Rust. Если нужна настоящая native-only граница против произвольного bearer caller, требуется device-bound proof / scoped native capability. Не использовать cleanup signing identity PR #232 или optional biometric key: у них иная цель/lifecycle.

## Transport после binding
Rust использует backing ID для OpenMLS GroupID и локального хранения. Все сетевые direct операции адресуются conversation_id через отдельные direct routes; backend разрешает binding внутри себя. Не использовать `/mls/groups/{room_id}`, `/rooms/{room_id}` или generic Welcome/removal endpoints.

## Errors
Только безопасные коды: `conversation_unavailable` (opaque 404), `device_revoked` (401/403), `binding_changed` (409), `native_capability_required` (403), `temporarily_unavailable` (503). Никогда не включать backing ID в текст/metadata/SQL error.

## Acceptance
FRB/Dart contract содержит только conversation_id; static/runtime scans не находят backing ID в DTO/logs/exports; race revoke-vs-resolve тестируется в обе стороны; stale generation, altered conversation_id и replay capability отклоняются.