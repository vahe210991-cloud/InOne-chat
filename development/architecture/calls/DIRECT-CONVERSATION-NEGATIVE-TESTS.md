# DirectConversation V2 — negative test matrix
**Дата:** 2026-12-09 · **Статус:** критерии будущих тестов; не запускались.

| # | Сценарий | Ожидаемый результат | Место проверки |
|---:|---|---|---|
| 1 | Group API получает direct backing room | Opaque 403/404, no DTO/side effects | Engine B: all rooms/MLS/files/member/settings routes, guard before lookup |
| 2 | Пользователь запрашивает чужой conversation | No binding/metadata; opaque unavailable | Binding resolver + every direct endpoint |
| 3 | Revoked device запрашивает binding | 401/403; binding absent | Device row lock in resolver |
| 4 | Private backing ID в Dart | Static/codegen/DTO test fails | Rust public API, FRB, Dart adapter |
| 5 | Private backing ID в logs/diagnostics | Sentinel absent; fixed codes only | Rust tracing, backend logger, crash/support export |
| 6 | Welcome в неправильный store | Reject before consume/state mutation | Direct + generic Welcome workers |
| 7 | Org purge удаляет Direct | Direct DB/key/mapping absent from purge inventory | Org purge planner/executor + catalog tests |
| 8 | Direct в списке групп | No backing ID in /rooms/mine, search, org inventory, local_room_ids | Engine enumeration + generic Rust |
| 9 | Restart нарушает изоляцию | Direct DB opens only after barriers; generic client never loads it | MlsSession open/resume + Direct restore |
| 10 | Resync раскрывает backing ID | Idempotent replay; only conversation_id in DTO/cursors | Generic sync/pending + direct sync |
| 11 | conversation_id/binding подмена | Stale/foreign generation rejected; client room_id not accepted | Resolver + all direct operations |
| 12 | Organization scope для Direct | Reject; no org grant/storage ID accepted | Rust direct facade + control catalog |
| 13 | Cross-store ACK | No group/direct ACK crossover | ACK dispatcher + both SQLCipher stores |
| 14 | Revoke-vs-binding/Commit race | Serialized result; no new operation after revoke linearization | PostgreSQL concurrent transaction tests |
| 15 | Generic removal feed содержит Direct ID | No direct removal rows/IDs in generic response | Backend removal query/DTO + Rust processor |
| 16 | Lost Commit/Welcome ACK response + retry | One logical result; no duplicate consume/commit | Idempotency journal + restart tests |
| 17 | Existing DB without protected key | Fail closed, no replacement key | Native secure store + Direct DB open |
| 18 | Interrupted account/local erase | Tombstone retained; startup/resume blocked | Cleanup state machine + account deletion |

Tests must run only on immutable SHA after explicit authorization. Include positive controls for ordinary group/channel compatibility. CI output must not print backing IDs.