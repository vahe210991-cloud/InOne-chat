# DirectConversation repository consumer audit — stage 1

- **Date:** 2026-12-03
- **Status:** PARTIAL SOURCE TRACE; DC-07 remains OPEN
- **Reviewed base:** `main` = `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Working branch:** `docs/calls-beta1-wbs-identity-control-2026-12-03`
- **Scope:** Engine B, Rust MLS client, Flutter adapter/models, message push, attachment/file boundaries.
- **Method:** GitHub source search and read-only file inspection. No tests, builds or runtime checks.

## 1. Repository/PR checkpoint

- `main` remains at `f3a14d6c0871dbd050b321bc7215c560ba64cab6`.
- PR #211 remains the separate Gate 0 audit line; its branch compares as 2 commits ahead and 0 behind main.
- PR #212 remains the DirectConversation design line; its branch compares as 37 commits ahead and 0 behind main.
- PR #212 body still records the owner-approved Option C direction and DC-04..DC-09 as pending. This audit does not authorize implementation or merge.
- No main changes or branch synchronization were required.

## 2. Confirmed Flutter and Rust identity coupling

### Flutter adapter and DTOs

Inspected:
- `mobile/lib/core/mls/mls_session_bridge.dart`
- `mobile/lib/core/mls/rust_mls_session_bridge.dart`
- `mobile/lib/core/data/inone_chat_preview_mapper.dart`
- `mobile/rust/src/api/session.rs` (method surface located by source search)

Confirmed:
- `MlsSessionBridge` exposes `createRoom(String roomId)`, `invite(roomId,userId)`, `sendText(roomId,...)`, `messagesForRoom(roomId)`, `localRoomIds()`, `localEpoch(roomId)`, `membersOf(roomId)`, and removal methods keyed by room ID.
- Incoming and pending-outbox DTOs require `room_id`; attachment methods and diagnostics are room-ID-scoped.
- `RustMlsSessionBridge` forwards those room IDs directly into generated Rust calls. There is no `conversation_id` parameter or explicit DirectConversation-to-MLS mapping in this bridge contract.
- `mapInOneRoomKind()` maps raw `direct`, `dm`, and `person` to the person presentation kind, but the mapper sets preview `id = room.roomId`. This is presentation compatibility only, not evidence of a personal backend aggregate.
- A direct UI cannot safely pass `conversation_id` into the current MLS bridge as if it were `room_id`. The API/service boundary must resolve the opaque conversation ID to the private MLS backing ID; that mapping must remain server-authorized and must not be exposed as a public authorization token.

### Rust MLS client

Inspected canonical Engine B source:
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`
- `mobile/rust/src/api/session.rs`

Confirmed from source search and client/adapter signatures:
- Client operations are room-keyed: create room, invite, sync, read history, local epoch, members, remove member, revoke device and remove revoked devices.
- `create_room(room_id)` is documented as creating a server room and an MLS group on the current device at epoch 0. It is not a two-party DirectConversation bootstrap operation.
- The invite path uses KeyPackages and OpenMLS `add_members`; the Rust client generates a Commit and Welcome for claimed target devices. The active server persistence path stores Commit/Welcome state and advances the MLS epoch.
- The existing client model is room-centric and does not accept a separate `conversation_id`. The proposed private mapping therefore requires a dedicated conversation-scoped client/service API or a carefully constrained server resolver; simply renaming a Flutter field is insufficient.
- The exact end-to-end first-device Welcome acceptance, epoch-1 activation, restart recovery and multi-device enrollment still require a line-by-line review of the Rust implementation and its matching integration tests. DC-04 is NOT CLOSED.

## 3. Sync and inbox boundary

Confirmed:
- Native incoming DTOs use `room_id` for text, attachments and unreadable events.
- The encrypted local SQLCipher inbox and attachment manifest index are keyed by room ID. The attachment manifest validation binds the expected room ID.
- The Flutter bridge converts Rust JSON containing `room_id` into room-centric models.
- The local room restoration API returns `localRoomIds()`, not conversation IDs.

Required design:
- Direct API responses and sync envelopes must carry a public `conversation_id` plus a separately scoped opaque internal MLS mapping available only to the authorized MLS client path.
- Do not serialize the backing room ID into ordinary chat-list DTOs, notifications, logs, analytics or navigation state.
- Define stable migration/recovery semantics for already persisted local room IDs before changing native DTOs. A client upgrade must not orphan SQLCipher message history, pending outbox items, attachments or Welcome receipts.
- Define how sync cursor, event identity and MLS group lookup bind to the authorized conversation without allowing a caller to substitute an arbitrary backing room ID.

## 4. Push and notification boundary

Inspected:
- `inone-development-archive-0.6.0/engine/src/push-delivery.js`
- Engine B route and message-flow source search.

Confirmed:
- Existing FCM/FID push recipient selection joins `room_members` to devices and selects non-revoked devices. This is a room-membership lookup, not a DirectConversation authorization resolver.
- The existing message push pipeline is coupled to MLS group message delivery and its durable outbox. It is not a Calls wake-up path.
- Keep existing FCM message push behavior unchanged. Do not repurpose it as VoIP signaling or treat a room-members join as sufficient authorization for a new direct call.
- Any direct-message push work must be designed separately against the DirectConversation aggregate and exact participant/device policy. Calls wake-up remains a separate future PushKit/APNs and Android platform gate.

## 5. Files and media boundary

Confirmed from source search:
- Server file reservation and room authorization are room-ID-oriented; the current write-access helper is organization-bound.
- Native attachment encryption/manifest validation includes the room ID as associated/binding context.
- Existing room assets, stickers and appearance routes are group-oriented.
- The current design must keep DirectConversation attachments/media disabled until a dedicated per-conversation quota, authorization, retention and encrypted-object policy is specified. Do not route personal file operations through generic organization room authorization or assume NULL org handling is safe.
- The private backing room ID must remain a cryptographic/storage binding value, not a client-supplied file authorization token.

## 6. Revocation and device lifecycle finding

Confirmed:
- Engine B `revokeDevice()` currently performs device/key/package/Welcome/inbox/push cleanup in the store transaction.
- Server orchestration then calls `mlsRecordDeviceRemovals(userId, deviceId, nowMs)` as a separate store operation.
- That method inserts pending removals for every epoch-positive MLS group joined through `room_members`, with conflict-safe idempotency.
- The Rust client has a durable removal workflow: `remove_revoked_devices()` processes pending removals and submits MLS membership Commits; the Flutter bridge exposes it.

Security consequence:
- For direct backing rows, existing `room_members` membership can make the removal selector discover the device, provided the two participants are represented consistently in the backing room. This does not prove direct revocation correctness: the revoke + removal-scheduling boundary remains non-atomic.
- Required fix proposal: put device revocation, credential/package cleanup and durable MLS removal scheduling into one PostgreSQL transaction (or a transactional outbox consumed idempotently). Reuse `mls_device_removals`; do not create a duplicate removal table.
- Re-check races among revocation, KeyPackage claim, Commit submission, Welcome ACK and application message send. A revoked device must fail closed after the revoke transaction wins.

## 7. Consumer classification snapshot

| Surface | Current source contract | DirectConversation disposition |
|---|---|---|
| Flutter chat preview | `roomId` is preview ID; direct-like strings only affect presentation kind | Replace public identity with `conversation_id`; no inferred direct support |
| Flutter MLS bridge | All operations accept `roomId` | Add dedicated authorized conversation operations; never accept arbitrary backing ID from UI |
| Rust MLS client | Room-keyed group state and local SQLCipher tables | DC-specific bootstrap/mapping and recovery required |
| Native sync/inbox | `room_id` in DTOs and local indexes | Introduce conversation-aware envelope with backwards-safe local migration |
| Push delivery | `room_members` -> device FCM/FID | Keep message push unchanged; define direct policy separately |
| File attachments | room ID bound in authorization/manifest | Disabled until direct file policy exists |
| Room assets/stickers | generic group routes | Reject `direct_internal` |
| Device revocation | revoke transaction then separate MLS removal scheduling | Atomic schedule/outbox required |

## 8. Open work and gate status

DC-07 remains **PENDING**. This stage materially extends the initial inventory but does not claim a complete repository-wide proof. Remaining work:
1. Search all backend route/store/script/admin consumers, including every `room_id`, `room_members`, `roomsOfUser`, `roomOrg`, `mls_groups`, file reservation/download and cleanup query.
2. Inspect complete Flutter chat creation, repository, navigation, inbox/sync parsing and notification routing, including alternate/duplicate mobile source trees.
3. Read the full Rust bootstrap, Welcome processing/ACK, durable intent/recovery, device-enrollment and removal implementations with exact matching test source. Tests remain NOT RUN.
4. Build a route-by-route negative isolation matrix for all generic room, MLS, file, asset, invite, sync and admin endpoints.
5. Resolve DC-05 contact/block/first-contact and call eligibility; preserve delivery of the first inbound message independently from contact acceptance.
6. Resolve DC-06 close/archive/restore/account deletion/retention semantics.
7. Reconcile atomic revoke + removal scheduling and lock order.
8. Only after review, request explicit authorization for production implementation and migration rehearsal.

## 9. Validation and change control

- Static GitHub source inspection only.
- No tests, analyzers, builds, deployment or physical-device checks run.
- No production source, SQL, migration, Flutter, Rust, dependency, workflow, secret or infrastructure files changed.
- PR #211 untouched. PR #212 remains the documentation-only Draft line.
- WBS v1.1, global readiness percentages and Calls scope remain unchanged.
- E2EE remains NOT PROVEN; independent cryptographic review remains required.
