# DirectConversation V2 — future implementation plan
**Дата:** 2026-12-09 · **Статус:** gates, не разрешение на разработку.

| Этап | Результат | Gate |
|---|---|---|
| 0. Owner architecture review | Aggregate, storage, identity, deletion semantics approved | Written owner decision |
| 1. Backend schema review | Domain marker/backing mapping, unique/FK policy | Independent schema/security review + separate migration approval |
| 2. Native capability | Device-bound proof for binding/operations | Threat model + platform key lifecycle approval |
| 3. Backend direct contract | Resolver, membership/device checks, direct queues/operations | PostgreSQL authorization/concurrency tests |
| 4. Rust storage/session | Dedicated Direct client/store, opaque key alias, shared coordinator | No private ID across FRB; restart/key-loss tests |
| 5. MLS lifecycle | Welcome/Commit/inbox/outbox/ACK/removal/recovery | Full lifecycle + crash/replay acceptance |
| 6. Generic isolation | Deny backing rows from generic routes/lists/sync/files/purge | Negative matrix PASS; group regression PASS |
| 7. Device cleanup | Challenge/fetch/ACK + native key + tombstone-first erase + verification | Android/iOS cleanup acceptance |
| 8. Independent security review | Schema/routes/native/crypto/privacy review | Critical findings closed + owner approval |
| 9. Feature integration | Flutter public conversation_id API, UI, Calls signaling | Separate product/WBS/release approval |

Hard stop: stages 1–9 require separate owner authorization. Do not change PR #211, global readiness/WBS, enable Calls, or make production/schema/dependency/infra/security changes. PR #232 enrollment is not local erase.