# DirectConversation V2 — threat model
**Дата:** 2026-12-09 · **Статус:** проектная оценка; требуется independent security review.

| Угроза | Меры защиты | Остаточный риск |
|---|---|---|
| Backing ID в DTO/FRB | Public contract only conversation_id; private Rust type; static + serialized DTO tests | Third-party crash/log SDK |
| Утечка через global sync/list | Direct store structurally excluded from generic registry/fan-out; server enumeration excludes backing rows | Новая общая orchestration функция |
| Чужой conversation_id | Server membership + lifecycle check в transaction; opaque 404 | Timing side-channel |
| Revoked device получает binding | Device row lock + revoked check; повторный check на каждой операции | Ошибка lock order / replica lag |
| Binding/conversation подмена | Server-authoritative mapping + generation; room_id не принимается от клиента | Server DB compromise |
| Wrong-store Welcome | Раздельные queues/workers; verify conversation/generation/GroupID/KeyPackage | Ошибка domain tagging |
| Direct через group route | Positive domain guard/deny до room lookup/serialization во всех generic routes | Пропущенный legacy route |
| Org purge удаляет Direct | Separate direct catalog; backing row без org ownership; purge inventory type-safe | Account-wide purge bug |
| Cross-store ACK collision | ACK includes conversation_id; separate event namespaces | Misrouting bug |
| Restart isolation loss | Tombstone-first barrier; separate DB/key; binding re-resolution | OS backup/restore |
| Logs/support leak | Redacted types, allowlisted structured fields, no raw SQL/debug payloads | Crash SDK |
| Bearer caller имитирует Rust | Device-bound native capability; не использовать cleanup/biometric key | Attestation/key scheme undecided |
| Revoke vs Commit race | Common DB lock order, per-operation auth, generation, idempotency journal | Commit accepted before revoke linearization |
| Local key lost | Existing DB + missing key = fail closed; no key regeneration | Local history unavailable |
| Participant account deletion | Separate retention/recovery policy; no automatic destruction for remaining member | Product/legal policy open |

## Critical findings
1. Dart/UI filtering не является security boundary.
2. Отдельная DB нужна, но не защищает от утечки через generic server transport/global coordinator.
3. Bearer-only endpoint не является cryptographically native-only.
4. Server revoke, MLS removal Commit и local erasure — разные события.
5. Полная изоляция требует route inventory, а не одного endpoint deny.