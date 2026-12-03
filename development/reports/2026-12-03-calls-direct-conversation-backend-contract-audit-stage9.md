# InOne Calls Beta 1.0 — DirectConversation backend contract audit, stage 9

Date: 2026-12-03  
Reviewed source: PR #212 documentation branch, source head `3517e28663f013101d9e8ecd7c8d6df2bde0e38b`.  
Status: backend contract inventory only. No code, schema, migrations, dependencies, workflows, secrets or infrastructure changed. No tests/builds run.

## 1. Executive result

The reviewed canonical Engine B backend currently exposes a generic room/group model, not a distinct DirectConversation aggregate.

Confirmed in the checked-in schema and route implementation:

- `rooms.kind` is constrained to `group` or `channel`.
- Generic room creation accepts only `group` and `channel`.
- MLS persistence tables (`mls_groups`, `mls_commits`, `mls_welcomes`, `mls_device_removals`, `mls_commit_operations`, KeyPackage claims) are keyed by `room_id`.
- MLS endpoints accept and return `roomId`.
- Sync emits room-change signals containing `roomId`.
- Welcome delivery returns `roomId`.
- Device-removal retrieval and native client processing are global/room-keyed.
- No dedicated `conversation_id` resolver or DirectConversation endpoint was found in the reviewed canonical backend source.

Therefore the current backend is not ready to safely serve DirectConversation through the existing generic room API. The approved private MLS backing room must not be exposed by simply creating a normal group and treating it as a personal chat.

## 2. Schema inventory

Reviewed `engine/src/schema.sql` and migrations 0009, 0012, 0025–0028.

| Schema area | Current model | DirectConversation implication |
|---|---|---|
| `rooms` | `room_id` primary key; `kind` only group/channel | No separate aggregate or public conversation ID |
| `room_members` | Membership keyed by room/user | Generic membership model |
| `mls_groups` | `room_id` primary key/FK to rooms | MLS backing identity is the public room key in the current schema |
| `mls_commits` | `room_id + epoch` | Commit history is room-keyed |
| `mls_welcomes` | Stores `room_id`, user/device, Welcome bytes | Welcome retrieval returns backing room ID |
| `mls_device_removals` | `room_id + user + device` | Removal work is room-scoped internally but globally fetched by user |
| `mls_commit_operations` | Idempotency key includes `room_id` | Replay contract is room-keyed |
| `mls_key_package_claims` | Optional `room_id` reservation association | KeyPackage claim requires a room ID |

No DirectConversation aggregate, conversation-to-room binding table, lifecycle table, or dedicated conversation-scoped MLS transport appears in the reviewed schema.

## 3. Route inventory and confirmed exposure

Reviewed canonical `engine/src/server.js` and `engine/src/store.js`.

| Route/operation | Current behavior | Required future isolation |
|---|---|---|
| `POST /rooms` | Creates group/channel only; returns `roomId` | Must not create DirectConversation |
| `GET /sync` | Returns generic room-change signals with `roomId`; legacy `rooms.changed` also contains IDs | Add a conversation-scoped signal contract; do not expose private backing IDs |
| `POST /mls/groups/:id/commits` | Resolves `:id` as room ID; checks room membership and group capabilities | Reject direct backing rooms on generic route |
| `POST /mls/groups/:id/messages` | Uses room ID, checks membership/capabilities, verifies MLS header GroupID matches room ID | Reject direct backing rooms; use dedicated conversation route |
| `GET /mls/groups/:id/epoch` | Returns epoch for room ID | Group-only |
| `GET /mls/groups/:id/commits` | Returns commits for room ID | Group-only |
| `GET /mls/welcomes` | Returns pending Welcome objects including `roomId` | Split group/direct Welcome queues; direct response must carry conversation ID only |
| `POST /mls/welcomes/:id/ack` | Acknowledges Welcome by ID and authenticated user/device | Require domain-bound receipt and conversation scope |
| `GET /mls/removals` | Returns pending removals for user; store rows include room identity | Split by explicit domain; no direct backing IDs in generic response |
| `POST /mls/key-packages/:user/claims` | Request body requires `roomId`; checks room membership/capabilities | Dedicated conversation-scoped claim contract |
| `GET /rooms/:id/events` | Returns events for room ID after member join sequence | Generic group-only |
| `POST /rooms/:id/events` | Legacy route rejects sending and directs client to MLS group route | Generic group-only |
| Generic room/member/settings/assets routes | Resolve room ID and apply group/channel semantics | Must reject DirectConversation backing rooms before data lookup/serialization |

The generic route authorization checks are meaningful for groups, but they do not provide the required DirectConversation domain isolation. A caller with a private backing ID could still reach a generic route if the ID is recognized as a room and their generic room membership passes. The route must explicitly reject a DirectConversation backing record before generic behavior.

## 4. Critical flow findings

### Sync

`GET /sync` currently emits room-change signals containing `roomId`, and also retains the legacy `rooms.changed` field. DirectConversation requires a separate signal carrying only `conversation_id`. Generic sync cannot be allowed to enumerate private backing IDs.

### Welcome

`GET /mls/welcomes` returns `id`, `roomId`, epoch and Welcome bytes. A DirectConversation Welcome must be bound to its authorized conversation before delivery to native Rust. A generic Welcome response cannot be reused for DirectConversation.

### Device removal

`GET /mls/removals` fetches pending removals for the authenticated user. The store tracks removal records with room IDs, and the native MLS client currently processes removals by room. This must be split into group-only removal retrieval/processing and conversation-scoped direct removal retrieval/processing using `conversation_id`. No direct removal route or domain discriminator was identified in the reviewed backend.

### KeyPackage and Commit lifecycle

The current claim route accepts a room ID and checks generic room membership, owner/capability and organization eligibility. Commit processing also resolves a generic room and uses generic room membership/permissions. The DirectConversation flow needs its own authorization policy and stable idempotency scope keyed to the conversation aggregate, while Rust privately maps it to the MLS GroupID.

## 5. Required backend contract before implementation

The following are design requirements, not existing implementation claims:

1. A separate DirectConversation aggregate with public opaque `conversation_id`; do not overload `rooms.room_id` as the public ID.
2. A server-side private binding from DirectConversation aggregate to its MLS backing room, inaccessible to generic room endpoints.
3. A single authenticated resolver/authorization boundary that returns the private backing identity only to the trusted native Rust transport, never to Dart or generic REST DTOs.
4. Dedicated bootstrap, KeyPackage claim, Commit, Welcome delivery/receipt, message send, sync, history, epoch/recovery, outbox and revoked-device removal operations.
5. All direct operations check the authenticated user/device against the DirectConversation aggregate and lifecycle state, not only generic room membership.
6. Generic routes reject DirectConversation backing records before reads, writes, sync signaling, file access, Welcome delivery, or device-removal processing.
7. Direct idempotency keys are scoped to the conversation aggregate and authenticated sender/device; retries cannot cross conversation boundaries.
8. Domain transitions (create, close, delete, restore, device revoke) preserve the conversation↔MLS binding atomically and fail closed if it is missing or inconsistent.
9. Generic group/channel route behavior and API compatibility remain unchanged for ordinary group/channel records.
10. No participant-count heuristic is used to classify personal conversations.

## 6. Required tests before any DirectConversation enablement

- Generic room creation cannot set an unsupported direct kind.
- Generic room/member/MLS/file/sync/Welcome/removal routes reject a known DirectConversation backing room.
- A group API cannot retrieve or mutate a direct aggregate using either public conversation ID or private backing ID.
- A direct endpoint cannot access a group/channel aggregate.
- Cross-user and cross-device resolution fails closed.
- Sync, Welcome, epoch, recovery, KeyPackage, Commit, message, outbox and device-removal responses contain only the public conversation ID and approved fields.
- Generic group tests remain unchanged and pass.
- Race/replay tests cover creation, membership changes, duplicate Commit, Welcome receipt, device revoke, account switch and restore.
- Static sentinel scans verify private backing IDs never enter REST responses, Dart DTOs, logs, crash data or support exports.

## 7. Decision

**Backend DirectConversation contract is not present in the reviewed canonical Engine B schema/routes.** This is a confirmed blocker for FFI v2 implementation against the current backend. The existing generic MLS room routes must not be repurposed as a direct-chat API.

No schema or migration proposal was applied. No production code was changed. No tests/builds were run. PR #211 was not touched. PR #212 remains Draft/unmerged. WBS v1.1 and global readiness were not changed. E2EE is not proven.

**Next step:** owner review of the DirectConversation backend contract and explicit authorization for a separate design/schema implementation plan. Until that decision, keep the feature disabled.
