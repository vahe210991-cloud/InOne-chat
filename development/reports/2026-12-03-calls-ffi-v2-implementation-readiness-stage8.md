# InOne Calls Beta 1.0 — FFI v2 implementation readiness, stage 8

Date: 2026-12-03  
Reviewed PR #212 head before this document: `9aa229f736ad5d5b49fa4103ccaeaf7a22e9c44c`.  
Status: source/API inventory and implementation sequencing only. No production code, generated bindings, migrations, dependencies, workflows, secrets or infrastructure changed.

## 1. Current PR state

- PR #212: OPEN, Draft, unmerged.
- Branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`.
- Base SHA: `f3a14d6c0871dbd050b321bc7215c560ba64cab6`.
- Branch comparison at review start: 76 ahead / 0 behind.
- PR #211 was not modified.
- Review source SHA: `9aa229f736ad5d5b49fa4103ccaeaf7a22e9c44c`.

## 2. Confirmed legacy FFI surface

Source reviewed:

- `mobile/rust/src/api/session.rs` — Rust FRB-exported `MlsSession`.
- `mobile/lib/core/mls/mls_session_bridge.dart` — Dart interface and DTOs.
- `mobile/lib/core/mls/rust_mls_session_bridge.dart` — production adapter and JSON decoders.
- `mobile/tool/frb_ci.mjs` and `.github/workflows/openmls-frb-codegen.yml` — generated binding validation and artifact provenance.

### Raw room-ID selectors in Rust FFI

The current public Rust surface accepts a raw room identifier in:

- `create_room`
- `invite`
- `approve_join_request`
- `cancel_invite`
- `room_recovery_status`
- `quarantined_commit_reason`
- `send_text`
- `send_text_with_id`
- `pending_outbox_for_room_json`
- `send_attachment`
- `send_attachment_with_id`
- `enqueue_text`
- `messages_for_room_json`
- `local_epoch`
- `members_of`
- `remove_member`

### Room enumeration / implicit all-room operations

- `sync`, `sync_json`, `pending_incoming`, `pending_incoming_json` operate across the loaded client state.
- `local_room_ids` returns backing room identifiers.
- `remove_revoked_devices` is global and delegates to the room-keyed client operation.
- `undecryptable_json` returns room-keyed diagnostics.
- `outbox_len` and `flush_outbox` are global, not conversation-scoped.
- Welcome receipt status currently selects by a numeric Welcome ID, not by a public conversation identifier.

These methods are legacy group-oriented operations. None may be reused as the DirectConversation API by simply passing a public conversation ID.

### Dart exposure

The current Dart interface and adapter mirror the raw-ID selectors and decode `room_id` from JSON into `roomId`. This includes:

- `MlsIncomingMessage`
- `MlsUndecryptableEvent`
- `MlsPendingOutboxItem`

The adapter directly forwards room IDs to the generated Rust session. Therefore, a native-only internal resolver is not enough unless a separate Dart-facing DirectConversation API and DTO set are added and the legacy surface is prevented from enumerating or accepting direct backing IDs.

### FRB generation

- The checked-in `mobile/rust/src/frb_generated.rs` is a placeholder, not the actual generated bridge.
- The existing pinned workflow generates Dart/Rust bridge files in a controlled workspace, validates the source SHA and SHA256SUMS, and compares generated method sets against the Dart interface/adapter.
- No generated v2 API exists or was validated at this stage.

## 3. Backend DirectConversation evidence

Repository code search for `direct_conversation`, `DirectConversation`, `direct_internal`, `conversation_id` and `conversationId` returned no indexed matches at this review point.

This is not proof that no relevant backend implementation exists: code-search indexing may be incomplete and this stage did not perform a full recursive source review of every backend route, schema and migration. It does mean the FFI v2 design cannot yet rely on a verified existing server-side resolver/aggregate contract.

Before implementation, the backend owner must identify and verify:

1. The authoritative DirectConversation aggregate/table and lifecycle state.
2. The authenticated endpoint that maps public `conversation_id` to a private MLS backing room.
3. Membership/authorization checks and device binding.
4. Welcome, Commit, epoch, recovery, outbox and revoked-device removal routes.
5. Explicit rejection of `direct_internal` records in every generic room/group route and sync path.
6. Idempotency and consistency behavior during creation, deletion, device changes and recovery.

Do not invent a new endpoint or schema as an implementation shortcut. Resolve the canonical contract from the current backend source and approved design records first.

## 4. Required FFI v2 implementation units

| Unit | Required change | Security gate |
|---|---|---|
| Native mapping store | Persist public conversation ID → private GroupID in the protected native database | Account/device scope, integrity, unique mapping, encrypted at rest |
| Resolver | Resolve only inside Rust after authenticated authorization | Unknown/corrupt/stale/cross-account/conflicting mapping fails closed |
| Direct native transport | Dedicated conversation-scoped operations | Never call generic room endpoints for direct records |
| MLS client orchestration | Explicit group/direct scope for sync, Welcome and device removal | Generic all-room operations cannot enumerate direct rooms |
| Rust FFI | Dedicated methods accepting `conversation_id` only as conversation selector | No room/group ID in signature, DTO, error or diagnostic |
| Dart interface | Separate DirectConversation API and DTOs | No raw GroupID or roomId properties |
| Legacy group guard | Reject registered direct backing IDs and exclude them from group enumeration | Existing group/channel compatibility preserved |
| FRB generation | Generate and inspect exact-SHA artifacts | Source SHA, checksums, interface parity |
| Test suite | Positive, negative, isolation and restart/recovery tests | Sentinel ID leak tests across all boundaries |

## 5. Recommended implementation order

1. Complete the backend route/schema inventory and document the authoritative server contract. This is a prerequisite, not a speculative implementation.
2. Define native binding persistence and lifecycle invariants, including logout, account switch, device revoke, local database restore and key loss.
3. Add an inactive native resolver and mapping tests without exposing it to Dart or enabling production.
4. Split generic group sync/Welcome/device-removal processing from DirectConversation-scoped processing.
5. Add direct Rust DTOs, stable safe error codes and dedicated FRB methods.
6. Add Dart interface and adapter methods; keep all legacy methods group-only.
7. Run static sentinel leak checks, Rust/Dart tests and generated FRB validation on the exact source SHA.
8. Complete Android/iOS builds, restart/recovery tests and independent security review before any feature enablement.

## 6. Release blockers

- No verified backend DirectConversation route/schema contract in this stage.
- Existing generic MLS sync and device-removal operations are room-keyed/global and require explicit domain separation.
- Existing FFI errors are untyped strings and may carry internal client details.
- Existing DTOs and JSON expose `room_id`.
- Generated v2 bindings do not exist.
- DC-07 production infrastructure evidence remains outstanding.
- Independent cryptographic review has not been completed; E2EE is not proven.

## 7. Actions not taken

- No production code or tests changed/run.
- No builds, migrations, dependency updates or generated FRB artifacts were produced.
- No DirectConversation feature flag was enabled.
- No WBS v1.1 or global readiness percentage changed.
- PR #211 was not touched; PR #212 remains Draft and unmerged.

**Next authorized work unit:** backend DirectConversation contract inventory and generic-route isolation review. This must be completed before native FFI v2 implementation is considered safe.
