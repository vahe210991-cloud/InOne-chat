# Calls Architecture V2 — compatibility and source verification
**Дата:** 2026-12-09 · **Audited main:** `114e047b400ccbf7b57dfea14cf1fbdd3d068428`  
**Branch:** `docs/calls-architecture-v2-2026-12-09` · Documentation only. No tests/builds, production/schema/dependency changes.

## 1. Проверенные файлы и blob SHA

| Файл | Blob SHA |
|---|---|
| `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs` | `3d951f557baffa47bb3ad2f6730cfa9a3678a755` |
| `mobile/rust/src/api/session.rs` | `a0d81aed9ba79eb87455d89f1f6b965cfad4cfe8` |
| `mobile/rust/src/secure_store.rs` | `c79ab17ca679aa7da339769e6204fe101861b122` |
| `mobile/rust/src/api/control.rs` | `89f37384b32d55929c3688b666453eb0bbe414cf` |
| `mobile/lib/core/mls/rust_mls_session_bridge.dart` | `e56f8baaa85d59565fbb4f6ff073d6798f1038c6` |
| `mobile/lib/core/session/inone_session.dart` | `fb4bd1c455835dbd637217d67b99640fb91b097a` |
| `inone-development-archive-0.6.0/engine/src/server.js` | `be3e517896712a5b63d9af2539688fae11593bf5` |
| `inone-development-archive-0.6.0/engine/src/store.js` | `b3a87be6d85062b116cbb533b525a921a593c3be` |

## 2. Фактическая MLS/session архитектура
- MlsSession owns one personal Client and an organization-client registry keyed by opaque organization storage IDs.
- Organization clients open only after authenticated scope grant, control catalog binding and ready-state checks.
- Organization DBs have separate SQLCipher keys/files; they share account/device token coordinator and device identity.
- Generic room routing resolves Personal vs Organization via `with_room_client`; there is no DirectConversation scope or registry.
- Current OpenMLS GroupID uses exact UTF-8 room ID bytes.
- These methods fan out personal + all restored organization clients: sync, pending_incoming, local_room_ids, acknowledge_incoming, outbox_len, flush_outbox, remove_revoked_devices, undecryptable_json.
- `GET /rooms/mine` serializes roomId; it must exclude direct backing rows.
- Stage9 backend audit and current server/store source inspection show no DirectConversation aggregate, binding or direct-specific transport.

Therefore personal storage is unsafe without structural changes to every global path; organization storage is semantically wrong. V2 recommends separate Direct SQLCipher store/client outside both registries.

## 3. PR #210 compatibility
Compatible primitives: shared account/device identity and Rust token coordinator; separate SQLCipher database/key; strict lifecycle locks and fail-closed key handling.
Not compatible without new work: Direct cannot use organization grants/catalog/storage IDs; cannot be Personal/Organization scope; must not enter `with_room_client` or generic fan-out; org migration/purge inventory must exclude it.
PR #210 supplies isolation primitives, not a DirectConversation domain boundary.

## 4. PR #232 compatibility
PR #232 adds backend enrollment/persistence for dedicated P-256 cleanup signing identity, separate from optional biometric signing. It does not implement challenge/fetch/ACK, native Android Keystore/iOS Keychain generation/signing, tombstone-first erase, DB+sidecar+key deletion verification, startup/resume barriers or proof of local erasure.
Server revoke is not local device erasure. Do not reuse cleanup key for Direct binding authentication.

## 5. Main risks
1. **P0 domain confusion:** all generic room routes must reject direct backing before lookup/serialization.
2. **P0 global aggregation:** generic fan-out must structurally exclude Direct.
3. **P0 native-only trust:** bearer-only endpoint is not cryptographically native-only; device-bound capability remains open.
4. **P1 storage/key lifecycle:** new direct DB needs opaque protected catalog and tombstone-first deletion.
5. **P1 revoke race:** resolver/revoke lock order + per-operation active-device/generation checks.
6. **P1 account deletion/retention:** remaining participant/history/recovery policy undecided.
7. **P1 removal feed:** current global room-keyed removal retrieval needs separate direct transport.

## 6. Caveats
- Supplied main SHA corroborated by fetched canonical source URLs and stage14 report.
- All eight source blob SHAs above were independently fetched from main.
- Stage14 audit report blob: `adb206c988dce6d8739357e3806010b69a5d5c27` on audit branch; read and compared with source.
- Stage9 report is historical context; V2 rechecked current server/store source.
- Existing Actions results mentioned by stage14 are historical only. No tests/workflows/builds/database validation were started here.

## 7. Result
V2 is ready for owner review as a design proposal, not implementation approval. Resolve native capability, backing-room schema marker, account-deletion semantics and direct removal transport before freezing production design.
No production files, migrations, dependencies, PR #211, WBS/global readiness or feature flags changed. No merge. Next: independent review of this Draft PR and explicit owner decisions.