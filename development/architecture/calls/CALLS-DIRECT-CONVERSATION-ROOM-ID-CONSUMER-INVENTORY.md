# DirectConversation room-ID consumer inventory

- **Date:** 2026-12-03
- **Status:** INITIAL SOURCE-GROUNDED INVENTORY; completion gate remains open
- **Source:** main `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Purpose:** prevent private `direct_internal` MLS backing rows from entering group/channel routes or organization lifecycle code.

## 1. Server route inventory

The following route patterns were read from Engine B `src/server.js`. Every route must be classified as group-only or replaced by a conversation-scoped route before direct rows are enabled.

| Source route | Required direct_internal behavior |
|---|---|
| `POST /rooms` | Keep group/channel-only; direct rows are created only by DirectConversation service |
| `PUT /rooms/{id}/name` | Reject |
| `GET /rooms/{id}/members` | Reject; personal DTO comes from direct aggregate |
| `POST /rooms/{id}/roles` | Reject |
| `POST /rooms/{id}/capabilities` | Reject |
| `POST /rooms/{id}/owner` | Reject |
| `POST/DELETE /rooms/{id}/members/{userId}` | Reject |
| `POST /rooms/{id}/settings` | Reject |
| `POST /rooms/{id}/read` | Reject; personal read state requires a separate per-user model |
| `GET /rooms/mine` | Exclude; list personal chats from `GET /direct-conversations` |
| `GET /rooms/search` | Exclude |
| `POST /rooms/{id}/join` | Reject |
| `GET /rooms/{id}/requests` | Reject |
| `POST /rooms/{id}/requests/{userId}/approve|reject` | Reject |
| `POST /rooms/{id}/invites` | Reject |
| `POST /rooms/{id}/invites/{inviteId}/revoke` | Reject |
| `POST /invites/join` | Reject any invite resolving to direct_internal |
| `POST /mls/groups/{id}/commits` | Group/channel only |
| `POST /mls/groups/{id}/messages` | Group/channel only |
| `GET /mls/groups/{id}/epoch` | Group/channel only |
| `GET /mls/groups/{id}/commits` | Group/channel only |
| `GET /mls/removals` | Return typed scope; never expose a direct backing row as a group |
| `GET /mls/welcomes` | Return typed scope with conversationId for direct |
| `POST /mls/welcomes/{id}/ack` | Device-scoped ACK remains; verify scope and ownership |
| `POST /mls/key-packages`, count, last-resort | Account/device upload remains independent of room kind |
| `POST /mls/key-packages/{userId}/claims` | Group-only; dedicated direct claim endpoint required |
| `DELETE /mls/key-packages/claims/{claimId}` | Verify claim scope; direct release must be participant/conversation bound |
| `POST /mls/key-packages/{userId}/claim` | Legacy org/link path; do not reuse for direct |
| `POST /rooms/{id}/appearance` | Reject |
| `POST/GET /rooms/{id}/assets` | Reject |
| `GET /rooms/{id}/assets/pending` | Reject |
| `GET/PUT /rooms/{id}/assets/{assetId}` | Reject |
| `GET /rooms/{id}/stickers` | Reject |
| `POST /rooms/{id}/events/{eventId}/redact|edit` | Reject; dedicated conversation route required |
| `POST/GET /rooms/{id}/events` | Reject; dedicated conversation route required |

This list is the route-pattern inventory from the reviewed section of `server.js`, not a completed proof that every indirect room-ID consumer across the repository has been audited.

## 2. Store and persistence consumers

| Source function/query | Current behavior | Required direct treatment |
|---|---|---|
| `lockRoomWriteAccess(client, roomId, userId)` | Loads org_id, checks org status, direct/linked org membership and room_members | Explicitly reject direct_internal; direct routes call new resolver |
| `createRoom()` | Requires approved organization and eligible org members | Keep group/channel-only |
| `getRoom()` | Returns owner, members, group settings/capabilities; current DTO does not include kind | Do not use as public direct DTO; include kind only for internal route guard if needed |
| `roomsOfUser()` | Lists all room_members joined to rooms | Filter group/channel; direct list is aggregate-based |
| `roomOrg()` / `roomKind()` | Read room org/kind | Direct resolver must validate kind and null org; callers must handle null explicitly |
| `appendRoomEvent()` | Calls org-bound lockRoomWriteAccess | Reject direct_internal; add direct-specific append transaction |
| `appendClientMessageEvent()` | Calls org-bound lockRoomWriteAccess | Reject direct_internal; add direct-specific idempotent append |
| `mlsClaimKeyPackages()` | Requires approved org and requester/target org eligibility when roomId supplied | Add direct conversation-scoped claim policy; no org shortcut |
| `mlsApplyCommit()` | Row-locks epoch, organization-gates account additions, updates room_members and persists Commit/Welcome | Dedicated direct Commit path; immutable account pair, device-only membership changes |
| `revokeDevice()` | Revokes device and removes keys/packages/Welcome/inbox/push | Extend to schedule MLS device removals for each DirectConversation |
| `removeOrgMember()` | Deletes memberships via rooms.org_id | NULL-org direct rows must not be affected |
| `countOwnedRoomsInOrg()`, `bytesForOrg()` | Filter/join by org_id | NULL-org direct rows naturally excluded; verify after migration |
| `reserveFile()` / room file authorization | Applies org quotas and room write access | Direct file attachments disabled until separate policy |

## 3. Organization lifecycle and nullable org_id impact

The current Engine B schema makes `rooms.org_id NOT NULL`. Migration 0036 proposes nullable org_id with a CHECK:
- group/channel => non-null org_id;
- direct_internal => null org_id.

Source review identified these important org-linked code paths:
- `lockRoomWriteAccess()`;
- `createRoom()`;
- `roomOrg()`;
- org room counts and file byte totals;
- `removeOrgMember()` and org-link revocation cleanup;
- KeyPackage claim authorization;
- MLS Commit account-add authorization;
- file room access and org quotas.

The group path must retain its current organization checks. Direct path must not call org lookup with null or silently substitute `org-default`.

## 4. Locking and revocation consumers

Existing device revocation is transactional for current device keys, MLS packages, pending Welcomes, inbox and message-push state. Direct conversation MLS removal scheduling is new work.

Before implementation, reconcile lock order among:
- direct conversation row;
- backing room row;
- device row(s);
- MLS epoch row;
- KeyPackage claim row;
- pending device-removal row;
- message event and durable push enqueue.

No stale revoked device may claim a KeyPackage, submit a Commit, acknowledge a Welcome or send an Application message after revocation wins.

## 5. Still required for inventory completion

- Search all repository code for `room_id`, `roomId`, `roomsOfUser`, `roomOrg`, `room_members`, `mls_groups` and file.room_id consumers.
- Inspect sync/inbox DTO construction and Flutter parsing/navigation; map direct scopes to conversationId.
- Inspect push enqueue recipient lookup and ensure direct rows use exact pair membership without org checks.
- Inspect any admin/report/export/cleanup scripts that assume every room has an org or group owner.
- Add a negative route test for every group-only endpoint and a direct resolver positive test for every direct endpoint.
- Review all org cleanup SQL for unintended NULL-org behavior.
- Verify file/media policy remains disabled for direct conversations until separately designed.

**Gate:** this inventory is initial and source-grounded, but DC-07 remains PENDING until the full repository consumer search, Flutter/sync/push trace and negative test matrix are complete.


## 6. Stage-1 repository trace addendum (2026-12-03)

See the detailed evidence report: [DirectConversation repository consumer audit — stage 1](../../reports/2026-12-03-calls-direct-conversation-consumer-audit-stage1.md).

Additional source-grounded findings:
- Flutter `MlsSessionBridge` and `RustMlsSessionBridge` expose room-ID-only methods for create, invite, send, sync, local history, epoch, membership and revocation. Native DTOs require `room_id`; pending outbox and attachment metadata are also room-bound.
- `mapInOneRoomKind()` maps `direct|dm|person` to a person presentation kind, but the preview identifier remains `room.roomId`. This is not backend DirectConversation support.
- Canonical Engine B Rust client `mls-client/src/lib.rs` is room-keyed. `create_room(room_id)` creates the server room and local MLS group at epoch 0; invite uses KeyPackages/OpenMLS `add_members` and emits Commit/Welcome. The exact Welcome acceptance and activation path remains under DC-04 review.
- Native SQLCipher inbox and attachment manifest bind messages/files to room ID; any migration to conversation IDs must preserve local history, outbox, attachment indexes and recovery state.
- `push-delivery.js` selects FCM/FID recipients by `room_members`. It remains message-only and must not become Calls wake-up or a substitute for DirectConversation authorization.
- File reservation and attachment encryption remain room-ID/organization-bound. Direct attachments remain disabled until a separate policy is approved.
- `revokeDevice()` transaction and `mlsRecordDeviceRemovals()` scheduling are separate store operations. Existing `mls_device_removals` is reusable; no duplicate table should be created. Atomic scheduling/outbox remains required.

This stage extends but does not complete DC-07. The complete route/store/script inventory, Flutter sync/navigation trace, negative route matrix and exact Rust Welcome/recovery review remain open. No tests or builds were run.
