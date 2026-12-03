# DirectConversation repository consumer audit — stage 2

- **Date:** 2026-12-03
- **Status:** MLS client lifecycle traced; critical public-ID leak paths identified; DC-04 partially verified, DC-07 OPEN
- **Reviewed base:** `main` = `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Working branch:** `docs/calls-beta1-wbs-identity-control-2026-12-03`
- **Method:** Read-only GitHub source inspection, including Rust implementation and regression-test source. No test/build execution.

## 1. Canonical mobile MLS crate binding

Verified `mobile/rust/Cargo.toml`:
- The mobile FFI crate depends directly on `../../inone-development-archive-0.6.0/engine/mobile-mls/mls-client`.
- This is the canonical Engine B MLS client used by the Flutter Rust bridge. The older `inone-engine-poc-0.6.0` tree and older stage-4 progress report must not be used as the source of truth for current MLS behavior.
- This confirms the mobile adapter is wired to the advanced archive crate, not the earlier POC copy.

## 2. MLS Welcome bootstrap and restart behavior

Reviewed canonical `mls-client/src/lib.rs`:
- `create_room(room_id)` calls `POST /rooms`, creates an OpenMLS group with GroupID derived from the supplied room ID, and persists `client_rooms(room_id, join_epoch=0)`. This is a one-device group bootstrap, not a DirectConversation bootstrap contract.
- `invite_with_mode()` uses a durable `client_invite_intents` record. `resume_claim_pending_invite()` submits a stable claim ID plus room ID, validates the returned reservation identity, and builds a membership Commit/Welcome flow.
- Pending membership Commits are journaled in SQLCipher with operation ID, base epoch, request payload, claim IDs and fingerprint. Replay verifies the exact staged OpenMLS Commit before retrying the server request. This is the recovery primitive the DirectConversation flow should reuse, not replace.
- `join_welcomes()` processes device-scoped pending Welcomes. Durable `client_welcome_receipts` are committed before ACK for permanent/quarantined outcomes. Pending ACK receipts are retried on subsequent sync/reopen. Duplicate Welcome for a locally joined group is retained without ACK and marks that room `RecoveryRequired`; it does not block unrelated healthy Welcome processing.
- MLS client tests are present in the canonical archive: `welcome_recovery.rs`, `welcome_receipt_recovery.rs`, `membership_journal.rs`, `waiting_for_commit.rs`, `commit_quarantine.rs`, `removal.rs`. They were inspected as source only; not executed.

### DC-04 status

**PARTIALLY VERIFIED, NOT CLOSED.** The generic group client has durable claim, Commit journal, Welcome receipt and restart/retry primitives. The remaining gap is a DirectConversation-scoped adapter and bootstrap protocol that uses the opaque public `conversation_id` while confining the private backing MLS room ID to the authorized native MLS path. Exact two-account invariants, first-epoch activation and per-device Welcome mapping still need a direct-specific contract and regression matrix.

## 3. Critical backing-ID exposure paths

The current design says the MLS backing room ID is private and must not become a public chat identifier. The current generic Engine B surfaces do not yet enforce that boundary.

### 3.1 `GET /rooms/mine` leaks backing IDs

- Server route at `engine/src/server.js` calls `storage.roomsOfUser(userId)` and serializes every returned `roomId`.
- PostgreSQL `roomsOfUser()` joins `room_members` to `rooms` and has no `kind` filter.
- If a `direct_internal` row and participant memberships are introduced, this generic list will return the private MLS backing room ID as a normal room identifier.
- Required: group/channel-only filtering in the generic query and a separate DirectConversation list DTO returning only `conversation_id`.

### 3.2 Sync room-change signals leak backing IDs

- `markRoomChanged(roomId, userIds)` queues a `room` signal whose body contains `roomId`.
- `GET /sync` serializes these signals as `roomId` and also emits the legacy `rooms.changed` array.
- A DirectConversation backing room must not use this generic signal path. Add a separate conversation-change signal containing only the public `conversation_id`, with independent cursor/ACK semantics or a versioned signal DTO.

### 3.3 FCM message push leaks backing IDs

- `push-delivery.js` resolves recipients by `room_members` and creates an encrypted FCM/FID message payload whose deep link is `/rooms/{roomId}/events/{eventId}`.
- If a direct backing row is fed into this helper, the internal MLS room ID is embedded in the message notification route.
- Existing FCM message push must remain unchanged for group/channel. Direct message push requires a separate enqueue path, recipient resolver and public deep link based on `conversation_id`. Do not reuse the generic room push helper for direct rows.

### 3.4 Local restoration and MLS transport

- Rust `local_room_ids()` returns local SQLCipher MLS group IDs; `GET /mls/welcomes` and `GET /mls/removals` carry backing room IDs to the native MLS client.
- This is acceptable only inside the authorized native MLS boundary. Do not reuse local MLS room IDs as Flutter navigation/chat preview IDs, sync room IDs, push deep links, analytics identifiers or generic REST resources.
- Flutter preview mapping currently sets preview identity from `room.roomId`; a dedicated DirectConversation repository/model is required.

These are concrete integration blockers for the private mapping in Option C, not merely naming concerns.

## 4. Generic route isolation matrix

| Surface | Existing behavior | Required DirectConversation behavior |
|---|---|---|
| `POST /rooms` | Explicitly accepts only `group` and `channel` | Keep rejecting `direct_internal`; use dedicated create API |
| `GET /rooms/mine` | Lists all memberships with raw `roomId` | Filter to group/channel; separate conversation list |
| `/rooms/:id/*` name, members, roles, capabilities, settings, join, requests, invites, appearance, assets, stickers, events | Generic room authorization and/or room membership | Explicitly reject `direct_internal` at route boundary |
| `/mls/groups/:id/commits` | Generic membership Commit; supports account adds/removes and organization gate | Reject direct backing; dedicated conversation-scoped Commit with immutable account pair and device-only changes |
| `/mls/groups/:id/messages`, `epoch`, `commits?since` | Generic room-ID MLS endpoints | Reject direct backing from generic API; resolve conversation-scoped access in dedicated MLS adapter |
| `/mls/key-packages/:user/claims` | Room-scoped claim requires approved organization and org/link membership | Dedicated direct claim binds requester, conversation, peer and target device set without organization assumptions |
| `GET /sync` room signals | Returns raw `roomId` | Dedicated conversation signal with `conversation_id` only |
| FCM/FID message push | Recipient lookup by `room_members`; deep link contains `roomId` | Separate direct recipient resolver and conversation deep link |
| `POST /files`, complete, URL, object download | Room membership/capability and room-ID file binding | Explicitly reject direct backing until dedicated direct file policy/API exists |
| `/rooms/:id/assets`, stickers, appearance | Generic group capabilities | Reject direct backing |
| Admin/cleanup/report scripts | Several queries operate directly on rooms, memberships, files and MLS tables | Classify each as group-only, direct-aware internal maintenance, or forbidden; never expose backing IDs in reports/exports |

The route list above is a source-derived first-pass matrix, not a completed negative test matrix.

## 5. Files/media authorization finding

- `POST /files` accepts a caller-provided `roomId`, verifies membership and `send_messages`, then reserves a room-bound file.
- `POST /files/:id/complete` repeats membership/capability checks and calls `markFileReady()`.
- `markFileReady()` calls `lockRoomWriteAccess()`, which requires an approved organization and direct/linked organization membership. A room with `org_id = NULL` is rejected as `org_not_approved`.
- `GET /files/:id/url` and `GET /objects/:id` perform room-membership checks but do not establish a DirectConversation domain policy.
- Result: generic upload path is not compatible with a no-organization direct row, while read paths remain membership-based and must explicitly reject the internal kind to prevent future or pre-existing file exposure. Direct attachments stay disabled.

## 6. MLS claim and Commit constraints

- `mlsClaimKeyPackages(..., roomId)` locks the room, reads `org_id`, requires an approved organization, checks requester and target organization membership/link, and checks inviter capability.
- `mlsApplyCommit()` applies an organization approval gate when account-level adds are present. This conflicts with Option C's no-organization direct aggregate and immutable two-account membership.
- A dedicated direct claim/Commit path is mandatory. The generic group route must reject `direct_internal` even for valid room members. Direct Commit may add/remove device leaves only; account participant add/remove is prohibited.

## 7. Device revocation atomicity

- `store.revokeDevice()` already performs a PostgreSQL transaction: marks the device revoked and removes its KeyPackages, pending Welcome rows, device keys, one-time keys, inbox, push token and queued push deliveries.
- Server orchestration then separately calls `mlsRecordDeviceRemovals()`.
- That method inserts idempotent rows into existing `mls_device_removals` for every epoch-positive MLS group where the account is in `room_members`.
- Rust `remove_revoked_devices()` groups pending device removals by MLS room, stages OpenMLS leaf-removal Commits, persists them in the durable membership journal, retries/rebases, and submits the Commit. This is a usable client primitive.
- Gap remains: if the process fails after the revoke transaction but before scheduling rows, MLS cleanup is not durably queued. Move removal scheduling into the same revoke transaction or a transactional outbox; reuse `mls_device_removals`, do not add a duplicate table.
- For DirectConversation, account-level participants remain fixed while device leaf removal is allowed. The server must also verify the removal target device belongs to the correct participant and the staged Commit's device-removal metadata exactly matches the pending removal set.

## 8. Migration and schema gates

- Canonical Engine B `migrate.js` currently reports schema version `0035-push-registration-generations`; `schema.sql` includes `mls_device_removals`.
- Migration 0036 remains proposal-only. Before authoring it, route isolation and backing-ID non-disclosure must be designed into schema, resolver, sync, push and local migration.
- `roomsOfUser`, file reservation, organization quotas, room admin tools, retention and cleanup scripts all need explicit handling of `direct_internal` and nullable `org_id`.

## 9. Gate status and next work

- DC-04: **PARTIALLY VERIFIED**. Generic Rust MLS lifecycle has durable recovery primitives; DirectConversation bootstrap/mapping still unimplemented and unverified.
- DC-05: PENDING. Contact/block/first-contact and call eligibility still require owner decision; first inbound message delivery remains independent.
- DC-06: PENDING. Close/archive/restore/account deletion and retention semantics unresolved.
- DC-07: PENDING. Critical leak paths now identified; complete all source consumers and negative route matrix.
- DC-08: PENDING. No migration rehearsal.
- DC-09: PENDING. No independent cryptographic review.

Next:
1. Specify exact DirectConversation public-vs-private ID boundary for list, sync, push, MLS and local persistence.
2. Add route-by-route explicit group-only guard plan and negative tests for every route family above.
3. Trace admin, retention, deletion, exports, scripts and alternate mobile source trees.
4. Design atomic device revoke + removal scheduling with a lock-order and race table.
5. Resolve contact/block and close/archive/restore/delete policy before freezing API and migration.
6. Only after owner authorization, implement in a separate feature branch and keep feature disabled until gates pass.

## 10. Validation and change control

- Read-only GitHub inspection. Rust test source inspected, not run.
- No tests, builds, analyzers, device checks, deployment or cryptographic review run.
- No production source, schema, migration, Flutter, Rust, dependency, workflow, secret or infrastructure file changed.
- PR #211 untouched. PR #212 remains documentation-only Draft.
- WBS v1.1, global readiness and Beta 1.0 scope unchanged.
- E2EE remains NOT PROVEN.
