# DirectConversation — MLS lifecycle routing
**Дата:** 2026-12-09 · **Статус:** проектная схема, не реализовано.

## Domain routing
Direct: conversation_id → Rust facade → native binding resolver → private binding → dedicated Direct client + SQLCipher store → direct-specific HTTP transport (conversation_id) → backend membership/device checks → internal backing mapping → MLS persistence.
Generic: room_id → MlsSession facade → personal/authorized organization client → generic group endpoints.
Не подключать Direct к personal rooms или organization_clients.

## Lifecycle

| Operation | Direct routing | Store / public result |
|---|---|---|
| Bootstrap / KeyPackage | direct API keyed by conversation_id; server chooses active target devices | Direct store; claim scoped by conversation/user/device; public state only |
| Welcome fetch | dedicated direct Welcome queue | only Direct client consumes; DTO conversation_id + safe event token |
| Welcome ACK | dedicated idempotent ACK bound to conversation + device + welcome | Direct receipt; status only |
| Commit | direct route; participant/device/epoch/idempotency checks | Direct client; exact GroupID constructed only in Rust |
| Inbox / sync | direct cursor and queue, no generic room signals | Direct inbox; DTO uses conversation_id |
| pending_incoming | direct pending inbox, non-destructive | Direct SQLCipher |
| ACK | conversation_id + event IDs | only matching Direct inbox rows |
| Outbox / flush | dedicated durable queue + direct transport | Direct store; count/status only |
| Device removal | conversation-scoped removal feed | Direct client; local cleanup remains separate |
| Diagnostics | fixed reason codes | conversation_id + safe codes only |

## Current global methods
main currently fans out personal + organization clients for `sync`, `pending_incoming`, `local_room_ids`, `acknowledge_incoming`, `outbox_len`, `flush_outbox`, `remove_revoked_devices`, `undecryptable_json`. They remain direct-blind and group/org-only. Dart filtering is too late. Direct workers own separate queue, store, DTO, ACK namespace and diagnostics. Combined coordinator may expose only scalar count/status.

Event ID alone is insufficient across stores. Direct ACK includes conversation_id and only addresses that Direct store. Generic ACK remains group/org-only.

## Welcome / Commit
Server domain determines Welcome queue; never caller-provided scope. Generic Welcome endpoint returns only group/org. Direct Welcome validation checks conversation, current generation, exact backing GroupID, target active device, supported ciphersuite and key package reference before consume. Direct Commit uses direct route, validates current epoch and membership, journals idempotency by conversation. Response-loss recovery queries by conversation-scoped operation ID.

## Inbox / outbox atomicity
Preserve transactional guarantees of current MLS client in Direct store:
- MLS ratchet update + inbox row + processed marker + unreadable marker atomic.
- On DB failure rollback/reload; server event remains unacked.
- pending read non-destructive; ACK only after durable app acceptance; ACK idempotent and conversation-scoped.
- Outbox durable before send; stable client operation ID; transient/offline failure retains item.
- Diagnostics use fixed categories, never plaintext/private room ID.

## Device removal / recovery
Current remove_revoked_devices fans out personal + org clients. Keep it limited to those stores. Direct has separate removal feed/worker. Revoke blocks future binding/operations immediately; MLS removal Commit and local DB erase are later independent steps.

PR #232 adds backend enrollment/persistence of a dedicated P-256 cleanup identity only. Challenge/fetch/ACK, native Android Keystore/iOS Keychain key generation/signing, tombstone-first erase and proof of erasure are not implemented. Server revoke is not local purge completion.

Startup/resume:
1. Acquire account/device lifecycle lock and read tombstone before opening Direct DB.
2. Verify account/device active; restore shared session coordinator.
3. Re-resolve needed conversation bindings; never trust caller/cached binding.
4. Verify store identity/key and binding generation; missing key for existing DB is fatal.
5. Restore Direct MLS state and replay unacked inbox/outbox idempotently.
6. Resume Welcome/Commit/removal only after device + membership barriers.
7. On logout/revoke/delete: block operations, persist tombstone first, close client, erase DB + sidecars, delete protected key, verify absence; clear tombstone only after verified completion.

Restart/resync must never use generic local_room_ids, /rooms/mine or organization catalog to rebuild Direct state. Binding mismatch, revoked device, absent membership or missing key fails closed.