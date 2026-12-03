# InOne Calls Beta 1.0 — Rust↔Dart FFI v2 specification

Status: architecture specification for review; no implementation authorization implied.  
Date: 2026-12-03  
Scope: personal DirectConversation only, backed by the already approved private MLS room. Group/channel FFI compatibility is preserved and remains a separate API surface.

## 1. Security objective

Flutter and every generated Dart binding use the public `conversation_id` as the only DirectConversation selector. The private backing server `rooms.room_id` is resolved, stored, and consumed only inside Rust. In the current canonical MLS client, `GroupId::from_slice(room_id.as_bytes())` constructs the OpenMLS GroupID directly from the UTF-8 bytes of this server room identifier.

The following must never cross the Rust↔Dart boundary for a DirectConversation:

- private backing `room_id` / `mls_room_id` strings and their OpenMLS GroupID byte representation;
- raw backing identifiers in DTOs, JSON, errors, panic messages, diagnostics, generated FRB signatures, or logs;
- a fallback that treats an unresolved DirectConversation as an ordinary group.

The public `conversation_id` may appear in the DirectConversation DTO because it is the caller's public resource identifier. Logs should still omit it by default and use a non-reversible operation correlation token.

This specification does not change the MLS protocol, cipher suite, membership model, or server-side MLS persistence design. It defines the application/native boundary around the approved DirectConversation aggregate.

## 2. Current source findings

Reviewed on documentation branch head `9b3bddd7c3fcaa29da9033a027b3b8d52214e7f4`:

- Rust FFI surface: `mobile/rust/src/api/session.rs`, `MlsSession`.
- Dart interface and DTOs: `mobile/lib/core/mls/mls_session_bridge.dart`.
- Production adapter: `mobile/lib/core/mls/rust_mls_session_bridge.dart`.
- Canonical MLS implementation: `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`.
- FRB contract check/generator: `mobile/tool/frb_ci.mjs`.
- Codegen workflow: `.github/workflows/openmls-frb-codegen.yml`.

### Confirmed current exposure

1. `IncomingMessage::{Text, Attachment, Unreadable}` serializes `room_id`; `sync_json`, `pending_incoming_json` and `messages_for_room_json` return it to Dart.
2. Dart `MlsIncomingMessage`, `MlsUndecryptableEvent` and `MlsPendingOutboxItem` expose `roomId`; the JSON decoders require `room_id`.
3. FFI methods currently accept raw `room_id` for create/invite/approve/cancel, recovery, quarantine, send/enqueue, pending outbox, history, local epoch, member listing and member removal.
4. `local_room_ids()` returns all loaded MLS room IDs. The canonical client loads all `client_rooms` into its group map.
5. Generic `Client::sync()` loops all loaded groups and performs Welcome processing. Generic `remove_revoked_devices()` consumes server `roomId` values and groups removals by room.
6. The canonical SQLCipher store currently persists room-keyed inbox, outbox, epoch/desync, quarantine, Welcome receipt and membership-operation rows. The SQLCipher key is held through the Android Keystore / iOS Keychain-backed `PlatformKeyStore`.
7. FFI methods return `Result<T, String>`; underlying MLS errors may include the room identifier. The current `ffi_guard` only catches panics and does not sanitize returned error strings.
8. `undecryptable_json()` serializes tuples containing `room_id`; the Dart adapter maps that value into `roomId`.
9. The generated Dart FRB files are intentionally not committed. The checked-in `mobile/rust/src/frb_generated.rs` is a placeholder. The pinned workflow generates `mobile/lib/src/rust/api/session.dart` and runtime glue in an isolated workspace, verifies the interface/adapter/generated method sets, then uploads an artifact with source SHA and checksums.

These are source findings, not a claim that DirectConversation is currently enabled. The current FFI remains a group-oriented legacy surface and must not be reused for DirectConversation.

## 3. v2 API shape

Use a separate opaque native API, e.g. `DirectConversationSession` or a clearly isolated `MlsSession.direct_*` namespace. A DirectConversation method receives `conversation_id` as its only conversation selector. Other arguments are limited to the operation payload, event IDs, pagination cursor, or stable idempotency ID.

Illustrative surface:

| Operation | Public/native arguments | Returned data |
|---|---|---|
| Open/bootstrap | `conversation_id` | typed status; no backing ID |
| Send text | `conversation_id, plaintext, client_message_id` | event/operation result |
| Enqueue text | `conversation_id, plaintext, client_message_id` | local operation ID |
| Pending outbox | `conversation_id` | DirectConversation outbox DTOs |
| History | `conversation_id`, optional cursor/limit | DirectConversation message DTOs |
| Sync/pending incoming | `conversation_id` | DirectConversation message DTOs |
| Acknowledge incoming | `conversation_id, event_ids` | typed status |
| Recovery status | `conversation_id` | stable recovery enum/code |
| Local epoch | `conversation_id` | epoch or typed unavailable state |
| Welcome status/processing | `conversation_id`, optional opaque receipt token | safe status only |
| Process revoked-device removals | `conversation_id` | count/status only |
| List local DirectConversations | no selector | public `conversation_id` values only |

No DirectConversation method may accept `room_id`, `mls_room_id`, `GroupId`, raw group bytes, or an identifier that Dart can use to construct the MLS mapping.

DirectConversation attachments remain outside this contract while direct attachments are disabled. Existing group attachment methods remain group-only.

## 4. Native mapping and resolver

### Storage

Extend the existing app-private SQLCipher-backed native store, or a separately keyed native encrypted store, with an explicit binding table. Proposed logical fields:

- `conversation_id`: public stable identifier, primary key;
- `backing_room_id`: private server `rooms.room_id` text value, encrypted at rest by SQLCipher;
- `account_scope`: binding to the current authenticated account/device scope;
- `binding_version` and lifecycle state: integrity/recovery metadata;
- timestamps for safe local reconciliation.

Enforce a unique private backing-room binding and a unique public conversation binding. Preserve the exact opaque `rooms.room_id` string; do not normalize or reinterpret it. The current OpenMLS adapter constructs the protocol GroupID from `backing_room_id.as_bytes()`. Never put the backing identifier in filenames, Dart preferences, notification payloads, crash metadata or support exports.

The current SQLCipher database is already derived from the account/device identity and protected by a platform-held key. The mapping must share the same transactional durability boundary as the local MLS group state and the associated Welcome receipt, or use a durable native transaction/outbox that proves the equivalent atomicity.

### Resolver

Only Rust may execute:

`conversation_id → authenticated server resolution → private backing room_id → native Rust/OpenMLS operation`

The authenticated binding request must be made by a native Rust HTTP transport and its response parsed directly into private Rust types. A Dart HTTP client, Flutter interceptor or application DTO must not receive the response body. Before implementation, verify that the current session/token lifecycle can authenticate this native request without creating an unsafe long-lived token copy. If this cannot be proven, stop and return to architecture review; do not route the backing identifier through Dart as a workaround.

The proposed native route, request nonce, response validation, cache/logging controls and threat model are specified in `CALLS-DIRECT-CONVERSATION-NATIVE-BINDING-TRANSPORT-THREAT-MODEL.md`.

1. Validate the public ID and current session/account scope.
2. Load a locally persisted binding if present; verify binding version, account/device scope and integrity.
3. If absent, request the dedicated authenticated DirectConversation resolution/bootstrap route using `conversation_id`. The server authorizes the caller and returns the private backing room identifier only to the native Rust transport.
4. Persist the binding atomically with the native group/Welcome state before reporting bootstrap success.
5. Resolve the private ID in memory only for the duration required by the MLS operation; never serialize it into an FFI result.
6. A stale or conflicting server binding is a security failure, not an instruction to overwrite an existing binding silently.

Unknown, malformed, corrupted, cross-account, revoked or ambiguous mappings fail closed. There is no fallback to raw IDs, group lookup, member-count heuristics, or automatic recreation of a lost group. Recovery must be explicit and server-authorized.

## 5. Transport and MLS lifecycle separation

The generic group transport and DirectConversation transport must be distinct:

- Generic `/rooms`, `/mls/groups`, generic sync, Welcome and removal routes remain group/channel-only.
- Dedicated DirectConversation native transport uses `conversation_id` at its public boundary. The backend resolves the private room only after checking the authenticated account's DirectConversation membership and lifecycle state.
- Generic server routes must reject `direct_internal` records before any room lookup, response serialization, file access, sync signal, Welcome or removal handling.
- DirectConversation bootstrap, KeyPackage claim/Commit, Welcome delivery/receipt/ACK, epoch reconciliation, recovery, outbox and device-removal work use the dedicated conversation-scoped transport.
- Native Rust uses the private backing room identifier for the existing MLS client/server operations; the canonical client derives the OpenMLS GroupID bytes from that string internally. Neither representation may pass to Dart or a generic public group endpoint.
- No participant-count or two-member heuristic may classify a room as a DirectConversation.

The current canonical MLS client's global `sync()` and `remove_revoked_devices()` are room-ID keyed. They must be split by explicit server/domain scope before DirectConversation is enabled: group operations skip `direct_internal`; direct operations are scoped by `conversation_id`. Do not simply run the generic all-room sync and serialize its existing `Incoming` objects to Dart.

A DirectConversation Welcome must be associated with the conversation by the dedicated server envelope/route before it is materialized locally. A Welcome with no valid mapping is quarantined or rejected natively; it must not be inserted into a generic room list.

## 6. DTO and error contracts

Create separate types, not a shared DTO with optional room/conversation fields:

- `DirectIncomingMessage`: `conversation_id`, `event_id`, message kind/body or attachment metadata if later enabled, sender direction.
- `DirectPendingOutboxItem`: `conversation_id`, local operation ID, kind, payload metadata and retry state.
- `DirectRecoveryStatus`: stable enum/code and optional safe epoch metadata.
- `DirectWelcomeStatus`: stable receipt state without room identifier or raw Welcome bytes.
- `DirectOperationResult`: public event/operation identifiers only.

Direct diagnostics must not contain raw group IDs. Do not expose `IncomingMessage`, `MlsUndecryptableEvent`, `MlsPendingOutboxItem`, or their `roomId` fields for direct operations.

Replace stringly typed direct errors with a stable error code enum, for example:

- `DIRECT_CONVERSATION_NOT_FOUND`
- `DIRECT_CONVERSATION_ACCESS_DENIED`
- `DIRECT_CONVERSATION_MAPPING_MISSING`
- `DIRECT_CONVERSATION_MAPPING_INVALID`
- `DIRECT_CONVERSATION_MAPPING_CONFLICT`
- `DIRECT_CONVERSATION_RECOVERY_REQUIRED`
- `DIRECT_CONVERSATION_TEMPORARY_FAILURE`

The Dart message is a fixed safe description. Preserve detailed internal causes only in restricted native diagnostics after redaction. Never forward `mls_client` error strings unchanged from a direct operation. Avoid Debug/Display implementations that print the mapping or GroupID.

## 7. Legacy group API compatibility

Keep existing `MlsSession` group methods and generated signatures for compatibility. Document and enforce that they are group/channel-only.

Required native guard:

- Before a legacy method accepts a raw group/room ID, reject it if it is registered as a DirectConversation backing ID.
- Generic local-room listing, history, pending outbox, sync, Welcome processing, epoch, membership and device-removal methods must not enumerate or serialize direct backing IDs.
- The legacy methods must never resolve a `conversation_id` through the DirectConversation mapping.
- Generic group APIs must reject server-side `direct_internal` records even if an internal ID is supplied by a compromised or stale client.
- DirectConversation APIs must not call legacy Dart methods or use legacy room DTOs.

Global identity operations such as session open/resume, access-token snapshot, refresh and logout may remain shared because they do not select a room. Logout/purge must delete the native mapping together with the SQLCipher session according to the existing cleanup guarantees.

## 8. Required negative and positive verification

### Negative tests

1. No public Rust FRB DirectConversation signature contains `room_id`, `mls_room_id`, `GroupId`, backing-room strings or raw group bytes.
2. No generated Dart binding, Dart model, JSON DTO, thrown error, log fixture or diagnostic fixture contains a sentinel private backing room ID.
3. Missing, malformed, corrupt, stale, cross-account, revoked and conflicting mappings all fail closed.
4. Legacy group methods reject a known DirectConversation backing ID and cannot enumerate it.
5. Generic sync, Welcome processing, outbox, epoch and device-removal responses never contain direct backing IDs.
6. A DirectConversation DTO serializes only `conversation_id` and approved message metadata.
7. Error and panic injection cannot leak a sentinel backing ID through FFI.
8. Local database and backup/debug exports do not contain a plaintext mapping; mapping survives restart only when the protected key is available.
9. A lost key or mapping never silently creates a new MLS group or changes the binding.

### Positive tests

1. Bootstrap and first Welcome complete with only `conversation_id` visible to Dart.
2. Send, retry with stable operation ID, offline outbox, flush and restart recovery work.
3. Sync, pending incoming, acknowledgement and history return conversation-scoped DTOs.
4. RecoveryRequired, quarantined Commit, epoch reconciliation and Welcome receipt/ACK work through the conversation ID.
5. Revoked-device MLS removal completes through a conversation-scoped native operation.
6. Group create/invite/join/history/sync/outbox/epoch/removal tests remain green and retain their existing DTO compatibility.
7. Generated FRB method sets match the Dart interface and Rust exports with no orphan or accidental direct group export.

## 9. Generated bindings and CI acceptance

Generated Dart bindings are build artifacts, not checked-in source in the reviewed tree. Any FFI v2 implementation must run the existing pinned `openmls-frb-codegen.yml` workflow on the exact implementation SHA and inspect:

- generated `lib/src/rust/api/session.dart` and runtime glue;
- generated Rust bridge registration and `cargo expand` output;
- the FRB artifact's `source.sha` and SHA256SUMS;
- the existing `frb_ci.mjs` interface/adapter/generated method-set checks;
- Dart analyzer/tests, Rust bridge tests, Android targets and iOS native build.

The workflow currently validates Rust on Linux, Android arm64/armv7/x86_64 targets, Android x86_64 emulator, and a separate macOS iOS native build. No generated-binding validation is claimed for this specification revision. Do not infer current generated signatures from the placeholder `frb_generated.rs`.

## 10. Implementation order and release gates

1. Add the native mapping store/resolver and explicit direct/group scope classification behind an inactive feature flag.
2. Add dedicated server routes and native MLS transport keyed by `conversation_id`; retain the private backing room ID and OpenMLS GroupID conversion entirely in Rust.
3. Split generic group sync/Welcome/removal flows from DirectConversation flows before introducing direct DTOs.
4. Add typed direct DTOs/errors and the dedicated FRB/Dart interface.
5. Add static leak checks plus positive/negative Rust, Dart and backend route tests.
6. Generate and inspect exact-SHA FRB artifacts; validate Android/iOS target builds and restart/recovery tests.
7. Complete route isolation, migration rehearsal and independent security review before any production enablement.

DirectConversation remains disabled until all gates pass and the owner separately authorizes implementation and release. This document does not authorize production code changes, migrations, dependency changes, deployment, or feature activation. E2EE is not proven by this specification; independent cryptographic review remains required.
