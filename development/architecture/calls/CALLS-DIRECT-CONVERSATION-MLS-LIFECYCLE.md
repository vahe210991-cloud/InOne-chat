# DirectConversation MLS lifecycle and device protocol

- **Date:** 2026-12-03
- **Status:** PROTOCOL DESIGN; client compatibility not verified
- **Server baseline:** Engine B main `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **MLS persistence:** existing room-keyed Engine B tables and canonical Rust MLS client

## 1. Security boundary

DirectConversation is the personal account-level aggregate. MLS is the encrypted cryptographic group shared by devices belonging to the two immutable participants.

The server must not:
- decrypt message payloads;
- generate or hold MLS private keys;
- treat account membership as proof that every device has joined the MLS group;
- infer MLS membership from a Welcome row alone;
- accept client-selected room IDs or participant lists;
- use organization membership as a personal-conversation authorization substitute.

The server can enforce account participant membership, active device ownership, KeyPackage claim provenance, Commit epoch ordering, Welcome recipient ownership and revocation state. It cannot prove the client correctly applied MLS cryptography without protocol/client verification.

## 2. DirectConversation states

| State | Meaning | Permitted operations |
|---|---|---|
| `provisioning` | pair and private backing room created; no committed MLS epoch yet | read metadata, claim target KeyPackages, initial Commit/Welcome |
| `active` | epoch >= 1 and initial peer Welcome durably stored | MLS messages, commits, additional device onboarding, Calls eligibility only if separately approved |
| `closed` | terminal lifecycle | metadata/history only as approved; no new commits/messages/calls |

No auto-reopen. Pair recreation/restore semantics are pending.

## 3. Bootstrap sequence

1. Authenticated device A requests `POST /direct-conversations` for account B.
2. Server creates one DirectConversation pair and one `direct_internal` backing room, both room_members rows, no organization binding, state `provisioning`.
3. A requests a KeyPackage claim for target `peer`. Server derives B and reserves one current KeyPackage per active B device under a claim bound to the internal MLS room.
4. A's canonical Rust MLS client creates the initial MLS group locally, adds the returned B device KeyPackages, creates Commit and per-device Welcome messages.
5. A posts the Commit through the conversation-scoped endpoint. No account-level add/remove is allowed because the two account participants are already fixed in the DirectConversation aggregate.
6. Server locks DirectConversation, backing room and MLS epoch; validates the claim, sender device, Welcome target devices, pair membership, current base epoch 0 and idempotency fingerprint.
7. In one transaction, server stores epoch 1 Commit, Welcome rows, claim settlement and state transition to `active`.
8. B receives device-scoped Welcome through the existing durable delivery/sync path, opens it locally and acknowledges it.
9. B sends an encrypted MLS Application message. Server checks the wire GroupID and epoch against the internal mapping and stores ciphertext.

The server must not mark the conversation active if the peer has no active devices or no valid Welcome can be durably stored. The owner-approved first-message delivery behavior applies after this secure bootstrap; contact acceptance is a separate state.

## 4. Existing Engine B primitives and required direct-specific work

Existing:
- `mls_groups(room_id, epoch)`, epoch row lock and first epoch 0 insertion;
- `mls_commits(room_id, epoch)`;
- `mls_welcomes(room_id, epoch, user_id, device_id, welcome, acked_at)`;
- `mls_key_package_claims` with durable claim ID, room binding, result and state;
- `mls_commit_operations` for idempotent Commit replay;
- `mls_device_removals` for pending device removal;
- `mls_client_messages` for message idempotency.

Required:
- direct conversation resolver and conversation-scoped routes;
- direct KeyPackage claim policy that bypasses org/link only after exact pair authorization;
- direct Commit path that forbids account add/remove but allows Welcome/device changes for either participant;
- atomic activation on first valid Commit;
- typed Welcome/removal/sync DTOs so direct IDs are not exposed as group IDs;
- direct message append path that does not call org-bound `lockRoomWriteAccess()`;
- device-revocation cleanup and MLS client interoperability proof.

Do not call existing `mlsClaimKeyPackages(... roomId)` unchanged: it reads `rooms.org_id`, requires approved organization and checks organization membership/link. Do not call the generic `mlsApplyCommit()` unchanged for direct rows: it applies group/org semantics and account-level add/remove.

## 5. KeyPackage claim binding

The claim must be bound to:
- conversation ID and resolved internal MLS room ID;
- requester account and requester device;
- target participant account (peer or same-account additional device);
- claim ID and canonical request fingerprint;
- exact package/device set returned.

The client must not supply an arbitrary target account. For `target='peer'`, server derives the other participant. For `target='self_other_devices'`, server derives the authenticated account. Every returned device must be active at claim time.

A repeated claim ID with the same fingerprint returns the same still-valid package set, filtered against currently active target devices. A claim ID reused with another conversation, requester device, target or payload returns conflict. Package consumption and claim persistence follow existing transactional patterns.

## 6. Commit rules

For DirectConversation:
- `changes.adds` must be empty;
- `changes.removes` must be empty;
- no owner/admin/invite capability is consulted;
- Welcome recipients must belong to participant_a or participant_b and be active devices;
- each Welcome must match the exact device set of the associated durable KeyPackage claim;
- first Commit: base epoch 0, next epoch 1, includes at least one active device Welcome for the other participant;
- subsequent device-add commits can Welcome another active device of either participant without changing account membership;
- `removeDevices` is accepted only for a device already marked pending removal for this exact backing MLS room;
- no Commit can mutate the immutable participant pair;
- stale epoch, duplicate operation and operation-ID reuse preserve existing CAS/idempotency semantics.

The current generic `mlsApplyCommit()` accepts account-level `adds/removes` and uses organization gates when adding accounts. The direct-specific implementation must not simply pass a special room kind through the generic method without an explicit reviewed branch.

## 7. Device revocation

When an account device is revoked:
1. Existing auth revocation prevents new authenticated requests.
2. Existing device cleanup removes device KeyPackages, pending Welcomes, device keys, one-time keys, inbox and push registrations/deliveries.
3. For every active DirectConversation where the account is a participant, persist a pending MLS device-removal record for that exact `mls_room_id`.
4. Invalidate any future Calls Identity key, signaling ticket and active call endpoint for that device (Calls-specific work remains separate).
5. A remaining active participant device produces an MLS Commit removing the revoked device; the server accepts only the pending removal.
6. The other participant's account membership and conversation history remain intact.

The current `revokeDevice()` and `mlsRecordDeviceRemovals()` operations are not yet transactionally extended for DirectConversation. The implementation must close the current gap between device revocation and per-conversation removal scheduling. Lock order must be consistent with message/Commit paths.

## 8. Additional device enrollment

A new active device belonging to either participant must not automatically gain access to old ciphertext.

- The new device uploads its own KeyPackages through existing authenticated device enrollment.
- An already joined device of the same account requests a direct-scoped KeyPackage claim for `self_other_devices`.
- That device creates an MLS Commit/Welcome adding only the new device; account-level pair membership does not change.
- The server validates active device ownership and claim-to-Welcome matching, persists the Commit and Welcome atomically.
- New device obtains Welcome and joins locally; only then can it send/receive MLS content.

Exact Rust client API and storage semantics must be verified before implementation. Device addition must not silently re-encrypt history or grant old plaintext access.

## 9. Message path

Direct message API resolves `conversation_id` to `mls_room_id`, validates:
- state active;
- sender is one of two participants;
- sender device active and belongs to sender;
- room membership pair matches the aggregate;
- MLS GroupID equals mapped internal MLS room ID;
- message epoch equals current epoch;
- message type is supported MLS Application data;
- client message ID idempotency is bound to conversation/account/device.

Store only MLS ciphertext and safe delivery metadata. Direct file attachments are disabled until a dedicated file authorization/quota contract is approved. Existing message push remains message-only and should be reused only after the direct delivery path is authorized.

## 10. Welcome and sync

The existing Welcome queue is keyed by `user_id, device_id` and includes `room_id`. Direct Welcome, removal and sync delivery must be selected by `conversation_id`; the authenticated Rust transport privately resolves the backing `room_id` string from its protected mapping; the current MLS client uses its UTF-8 bytes as the OpenMLS GroupID. Group/channel delivery retains its existing `roomId` scope.

A native-only transport envelope may carry the private backing `room_id` string from the authenticated server to Rust, but it must not enter a Dart DTO, FRB signature, app-level JSON model, notification, log, diagnostic or support export. Dart receives only `conversationId` and safe status/message metadata.

A client must not navigate to a personal chat by opening a group route with an internal room ID. Acknowledge Welcome only for the authenticated user/device and exact pending Welcome row. No extra cross-account to-device route is introduced.

## 11. Cryptographic acceptance gates

Before production implementation is accepted:
- identify exact canonical Rust MLS client version and supported cipher suite;
- verify initial group creation, Commit, Welcome, epoch persistence and restart recovery on iOS/Android;
- verify per-device KeyPackage claim and Welcome matching for all active devices;
- verify additional-device onboarding and revoked-device removal;
- verify no device can access the group from account membership alone without MLS join;
- verify Commit replay, epoch races and malformed backing room ID / OpenMLS GroupID conversion rejection;
- independent cryptographic review of MLS transcript, identity binding and first-contact key-directory substitution;
- document user-verifiable safety confirmation/transparency before calling E2EE proven.

No cryptographic acceptance is claimed by this document.

## Source reconciliation correction — device revocation

A closer read of current `store.js` found that `mlsRecordDeviceRemovals(userId, deviceId, nowMs)` already inserts pending removals for every epoch-positive MLS group in which the account has a `room_members` row. Because DirectConversation backing rows carry both account memberships, this existing query can include direct backing groups without an organization filter.

Therefore, **the missing capability is not a new direct-only removal table/query**. The actual required work is:
- preserve this all-MLS-groups selection for direct backing rows;
- make device revocation and pending-removal scheduling atomic or use a durable, retryable cleanup outbox, because the current server sequence calls `revokeDevice()` and `mlsRecordDeviceRemovals()` as separate store operations;
- ensure direct Commit authorization accepts only the exact pending device removal for that backing MLS room;
- test revocation races against direct KeyPackage claim, Commit, Welcome acknowledgement and message submission.

Do not duplicate `mls_device_removals` or create a parallel direct-removal registry unless later source evidence proves the existing table cannot express the required state.
