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


## 7. Stage-2 lifecycle and ID-boundary findings (2026-12-03)

Detailed evidence: [DirectConversation repository consumer audit — stage 2](../../reports/2026-12-03-calls-direct-conversation-consumer-audit-stage2.md).

### Canonical mobile MLS crate

- `mobile/rust/Cargo.toml` binds directly to `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`. This is the current mobile MLS source of truth; do not confuse it with the older `inone-engine-poc-0.6.0` duplicate or the earlier stage-4 report.
- The canonical client has durable `client_invite_intents`, `client_membership_commits`, exact staged-Commit fingerprints, `client_welcome_receipts`, ACK retry and sticky duplicate-Welcome recovery.
- Source tests exist for Welcome recovery/receipt persistence, membership journal, waiting-for-commit, commit quarantine and device removal. They were not run.
- DC-04 is partially verified only: direct-scoped bootstrap, two-account invariants, public/private ID boundary and peer-device activation remain unimplemented/unverified.

### Critical non-disclosure paths

- `GET /rooms/mine` serializes every `roomsOfUser()` room ID; the SQL query has no kind filter. A backing `direct_internal` room would leak its MLS ID into the generic chat list.
- `markRoomChanged()` and `GET /sync` emit raw `roomId` in room-change signals and legacy `rooms.changed`.
- `push-delivery.js` builds FCM/FID deep links as `/rooms/{roomId}/events/{eventId}`; never feed direct backing rooms into the group push helper.
- Dedicated DirectConversation list, sync and push contracts must carry only `conversation_id`. Native MLS transport may receive the backing ID only through its authorized internal boundary.
- Generic `/rooms/:id/*`, `/mls/groups/:id/*`, KeyPackage claim, files, assets and admin routes need explicit group-only guards, not merely reliance on org membership.

### Files and MLS authorization

- Generic `POST /files` accepts room IDs and member/capability checks. Completion then calls `lockRoomWriteAccess()`, which rejects a NULL-org room as `org_not_approved`.
- File URL/object read paths are membership-based and need explicit rejection of `direct_internal`; Direct attachments remain disabled.
- Generic room-scoped KeyPackage claim requires approved organization membership. Generic MLS Commit applies organization checks to account adds. Direct requires dedicated claim/Commit routes; account pair immutable, device changes only.

### Revocation

- `revokeDevice()` transaction already removes packages, pending welcomes, device keys, one-time keys, inbox and push deliveries.
- `mlsRecordDeviceRemovals()` remains a separate store call. Move scheduling into the same transaction or a transactional outbox, reusing `mls_device_removals`.
- Rust `remove_revoked_devices()` uses the durable membership journal to stage and retry MLS leaf-removal Commits. Direct account participants remain immutable; only device leaves can be removed.

DC-07 remains PENDING until all remaining backend/admin/cleanup/retention/export and alternate Flutter consumers are enumerated and the negative route matrix is complete.


## 8. Stage-3 admin, retention and offline restoration findings (2026-12-03)

Evidence: [DirectConversation repository consumer audit — stage 3](../../reports/2026-12-03-calls-direct-conversation-consumer-audit-stage3.md).

- **Additional P0 ID leak:** Flutter offline fallback calls `localMlsRoomIds()`, synthesizes `InOneRoom(roomId: roomId, name: roomId, kind: 'group')`, then uses that ID for chat preview identity and navigation. This must be replaced by encrypted local DirectConversation metadata keyed by `conversation_id`; native MLS alone resolves the backing group ID. Never synthesize a visible chat from an unclassified local MLS ID.
- `myRooms()` currently calls only `GET /rooms/mine`; no DirectConversation list repository exists in reviewed main.
- Engine B expiry cleanup covers expired queue/token/code data, approvals/invites (30 days after expiry), rejected organization request documents (90 days after decision) and stale upload objects. It does not define personal conversation or room-event retention.
- No complete account deletion route/store lifecycle was found in the reviewed canonical Engine B server/store source. Device revoke/logout/org removal are not account deletion.
- Organization admin and cross-org cleanup queries scope rooms through `org_id`; this excludes NULL-org rows but does not replace explicit direct_internal guards. Admin logs, exports and support tools must never carry the private MLS ID.
- HTTP request logging normalizes route paths and suppresses request bodies. Broader telemetry/Rust diagnostics still need separate verification.
- DC-06 remains open; DC-07 remains open. Required negative route matrix and adversarial cases are enumerated in the stage-3 report.


## 9. Stage-4 exact legacy route inventory (2026-12-03)

Evidence: [DirectConversation legacy route inventory — stage 4](../../reports/2026-12-03-calls-direct-conversation-route-inventory-stage4.md).

- Enumerated the generic Engine B room handlers by exact method and route: room creation/list/search; name/member/role/capability/owner/settings/read; join/request/invite; appearance/assets/stickers; event read/write/edit/redact.
- Enumerated generic MLS handlers: group Commit/messages/epoch/commit history, removals, Welcomes/ACK, KeyPackage upload/count/last-resort/claims/release.
- Enumerated file/object handlers: reservation, completion, URL, object PUT and GET.
- Every generic room/MLS/file handler requires an explicit `kind IN ('group','channel')` guard before any side effect or serialization. Valid membership/owner/capability does not authorize generic access to a direct_internal row.
- MLS Welcome/removal responses currently carry room IDs and therefore must remain native-only private transport; no Dart/Flutter DTO may expose them.
- DC-07 remains open because maintenance scripts, backups/restores, all telemetry sinks and alternate source trees still need review. No tests were created or run.


## 10. Stage-5 operational and native-boundary findings (2026-12-03)

Evidence: [Operational, backup and native-boundary audit — stage 5](../../reports/2026-12-03-calls-direct-conversation-operational-boundary-audit-stage5.md).

- **P0 FFI boundary:** canonical Rust FFI returns raw MLS `room_id` to Dart in incoming message DTOs, sync/history JSON, `local_room_ids()` and diagnostic APIs. Current Flutter push/offline/navigation code consumes these IDs. A native-only resolver requires replacing DirectConversation Dart-facing methods with `conversation_id`-scoped FFI APIs and native-only mapping; merely adding a Dart repository is insufficient.
- **Backup/privacy:** canonical backup script creates full PostgreSQL dump and optional FILES_DIR tar separately, SHA-256 sidecars, default last-14 retention. Documentation says archives are unencrypted unless operator separately configures encryption; DB and file archives are not an atomic snapshot. Existing runbook lists encryption, off-host storage, WAL/PITR and automated restore drills as blockers.
- Restore verification checks table names, row counts and migration versions only; add DirectConversation semantic invariants and mapping checks before claiming recoverability.
- Expiry sweep runs every 10 minutes and its timer catches/swallow errors. A DirectConversation deletion worker needs durable per-item status, retry and alert/outbox, not timer-only best effort.
- Generic logger spreads arbitrary fields without allowlist. HTTP request logger currently uses normalized safe path; no current production room-ID logger call confirmed in this pass. Direct diagnostics must use strict allowlisted fields.
- Push receiver still parses `/rooms/{roomId}/events/{eventId}` into Dart and opens generic room history. Direct push must use `conversation_id` and native resolver.
- DC-07 remains open; external operator/cloud backup, PITR, support/export and platform diagnostics remain unverified.


## 11. Stage-6 CI, operational and FFI v2 findings (2026-12-03)

Evidence: [DirectConversation operational and CI/privacy audit — stage 6](../../reports/2026-12-03-calls-direct-conversation-operational-boundary-audit-stage6.md).

- Live GitHub Actions artifact inventory returned 16,792 retained artifact records. Workflows upload test/audit logs, SBOM, generated FRB output and compiled mobile apps; explicit 14-day retention exists in several workflows, while one generated FRB artifact observed had an approximately 90-day expiry. Organization-wide log-retention settings remain unverified.
- iOS validation uses `RUST_BACKTRACE=full`, `RUST_LOG=debug` and verbose Flutter build output. No present backing-ID leak was confirmed in logs, but strict diagnostic allowlisting and synthetic-only CI data are mandatory.
- No production cloud backup/PITR/IaC configuration, support-export implementation or dedicated crash/analytics SDK was found in the checked canonical repository tree/manifests. External operator/provider configuration remains unverified.
- Backup runbook confirms off-host storage, encryption, WAL/PITR, monitoring and cross-store snapshot consistency remain production blockers.
- Automatic exact-SHA PR run #47152941784 passed Rust format, OpenMLS, Rust bridge, SBOM, PostgreSQL and P0 room-list jobs; Node dependency audit and RustSec audit failed. Node tests were skipped after npm audit failure.
- RustSec reported `RUSTSEC-2026-0620` for `curve25519-dalek 5.0.0` in all five Cargo lockfiles (patched version listed as `>=5.1.0`), plus unmaintained/yanked crate warnings. npm audit reported `websocket-driver 0.7.5` with multiple DoS advisories via `faye-websocket` / `@firebase/database`. No dependencies changed.
- FFI v2 must keep the direct path conversation_id-only and native-resolved; DTOs, diagnostics, logs, exceptions, navigation, push and artifacts must not expose backing MLS IDs. Group legacy APIs remain explicitly separated.
- DC-07 remains OPEN; external cloud, support/export, platform crash and CI retention settings require operator evidence.
