# DirectConversation implementation ADR — Option C

- **Date:** 2026-12-03
- **Status:** OWNER APPROVED DIRECTION; IMPLEMENTATION DESIGN ONLY
- **Owner decision:** Option C approved in conversation on 2026-12-03
- **Canonical source baseline:** `main` SHA `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Scope:** personal 1:1 conversation foundation required before Calls Beta 1.0
- **Production implementation:** not started / not authorized by this design document

## 1. Decision record

The owner approved Option C: a first-class personal `DirectConversation` aggregate with an explicit, unique mapping to a private internal MLS backing record.

Rejected alternatives remain:
- Option A: representing a personal chat as an ordinary two-member group.
- Option B: making the existing organization-owned room aggregate itself the public personal-chat domain.

This ADR now defines the implementation target. It does not approve unrelated product policies (block semantics, contact acceptance transitions, call eligibility before contact acceptance, archive/restore/account deletion) or claim security/cryptographic acceptance.

## 2. Source baseline facts

Verified on main:
- `accounts.user_id`, `devices.device_key`, `devices.device_id`, `rooms.room_id`, and room membership account IDs are `TEXT`.
- `rooms.room_id` is the primary key; `rooms.owner` is a non-null account FK.
- Migration `0010-channels.sql` constrains `rooms.kind` to `group` and `channel`.
- Migration `0020-organizations.sql` adds non-null `rooms.org_id` with default `org-default`.
- `lockRoomWriteAccess()` locks room, organization and organization/link membership before room membership. It is correct for current org rooms but cannot authorize a personal direct conversation.
- MLS commits, Welcomes, group epoch, device removals, client-message reservations, KeyPackage claims and commit-operation receipts are keyed by the backing `room_id`.
- `mlsApplyCommit()` creates epoch 0 on first use, row-locks the epoch, applies account membership changes, stores the Commit and per-device Welcomes in one transaction, and stores idempotency receipts.
- Existing direct user lookup/search and contact/block APIs do not provide a complete personal relationship policy. No block/follow graph was found in the reviewed production Engine B source.

## 3. Domain model

### 3.1 DirectConversation aggregate

One canonical conversation per unordered pair of distinct accounts. The pair is immutable and server-normalized using bytewise UTF-8 ordering. The unique constraint, not an application pre-check, is the final duplicate-prevention boundary.

Proposed fields:

| Field | Type | Contract |
|---|---|---|
| `conversation_id` | TEXT PK | server-generated 256-bit opaque base64url ID |
| `participant_a` | TEXT FK accounts | lexicographically lower UTF-8 byte sequence |
| `participant_b` | TEXT FK accounts | lexicographically higher UTF-8 byte sequence |
| `created_by` | TEXT FK accounts | one of the two participants |
| `mls_room_id` | TEXT UNIQUE FK rooms | private internal MLS backing room |
| `status` | TEXT | `provisioning`, `active`, `closed` |
| `created_at`, `updated_at` | BIGINT | server-owned Unix milliseconds |
| `closed_at` | BIGINT nullable | populated only for `closed` |

Initial pair uniqueness is lifetime uniqueness, including a closed row. This prevents silent creation of a second thread and avoids guessing restore semantics. If product requires recreation after close, that must be decided before migration; do not replace the unique constraint with a partial index by assumption.

`archived`, `muted`, unread/read markers and per-user visibility are user-specific state and must not be stored as a global conversation status. They are outside this foundation migration.

### 3.2 Private MLS backing room

The existing room/MLS tables remain the persistence layer for encrypted MLS data. The backing row:
- has `rooms.kind = 'direct_internal'`;
- has `rooms.org_id IS NULL`;
- is private and not publicly joinable;
- is never a user-visible group/channel;
- is created only by the DirectConversation domain service;
- has exactly the same two account participants in `room_members`;
- uses empty group capabilities and no admin semantics;
- is not subject to organization quotas, membership, links, public discovery, invites or group ownership actions.

`rooms.owner` is populated with `created_by` only because the legacy schema requires it. It is not a personal-chat owner role. Every generic owner/admin/capability route must reject `direct_internal`.

The two IDs are intentionally distinct:
- `conversation_id` is the public domain identifier used by app APIs, chat navigation and Calls.
- `mls_room_id` is the private `rooms.room_id` string used by the MLS client and existing room-keyed MLS storage. The current canonical client constructs the OpenMLS GroupID directly from `mls_room_id.as_bytes()`; these are the same identifier at two API/type layers, not independently generated IDs. It is never returned in an application DTO, Dart model, FFI result, notification, diagnostic or user-visible response. The authenticated native Rust transport may receive the private binding in a transport-only envelope and persist it in the protected native mapping store; that envelope must never be decoded or forwarded through Dart. It is never accepted as a public room/group authorization identifier.

### 3.3 MLS readiness lifecycle

The DirectConversation aggregate contains exactly two participants from creation. The backing `room_members` rows also contain both participants so both can receive a Welcome and read the authorized MLS control stream. This does **not** imply that either device has completed MLS join: MLS device membership is established cryptographically by the MLS Commit/Welcome protocol.

Lifecycle:
1. `provisioning`: aggregate and backing room exist; no MLS epoch has been committed yet.
2. `active`: the first valid MLS Commit is persisted at epoch 1 and at least one active device of the other participant receives a validated Welcome tied to a durable KeyPackage claim.
3. `closed`: terminal, no new MLS messages/commits/calls; encrypted history is retained under a separately approved retention/deletion policy.

No direct message may be sent while `provisioning`. The existing first-inbound-message product behavior is preserved: a first message is not blocked merely because the recipient has not accepted a contact request. It can be delivered after the secure MLS setup is ready. The UI's Accept/Block state is separate from DirectConversation existence. The server block policy and whether a call is permitted while contact acceptance is pending remain unresolved product/security gates.

## 4. Transactional create-or-get

`POST /direct-conversations` accepts only a peer account identifier and an idempotency key. It does not accept any room ID, MLS room ID, participant array, org ID, owner, status or device list.

Within one PostgreSQL transaction:
1. Authenticate the account/device before entering the service.
2. Validate peer ID format, account existence, peer != caller and the currently approved account eligibility policy.
3. Normalize pair in bytewise order.
4. Acquire `pg_advisory_xact_lock(hashtextextended(pair_key, 0))` where `pair_key` is a canonical unambiguous encoding of the ordered pair. The unique pair constraint remains the hard correctness boundary.
5. Read existing pair `FOR UPDATE`. If found, return its canonical DTO; do not create a second record.
6. Generate independent cryptographically random `conversation_id` and `mls_room_id` on the server.
7. Insert `rooms` with `kind='direct_internal'`, `org_id=NULL`, private visibility, approval join policy, null name and creator in legacy owner column.
8. Insert exactly two `room_members` rows with `is_admin=FALSE`, `capabilities='{}'`, and the current event sequence as `joined_seq`.
9. Insert `direct_conversations` in `provisioning` state with the immutable pair and backing room mapping.
10. Commit and return the same canonical result to both concurrent callers.

Any failure rolls back both records. Never create an orphan backing room on a pair conflict. A unique-constraint conflict is resolved by re-reading the canonical pair row inside a fresh transaction.

The service must use the repository's existing transaction helper and a documented lock order. No network push, email or external call is made while the SQL transaction is open.

## 5. Authorization resolver

Implement one authoritative `resolveDirectConversationAccess(client, conversationId, actorUserId, actorDeviceId, purpose)` service. It must:
- lock/read the aggregate and backing room in a consistent order;
- verify the aggregate exists and is not closed;
- verify the caller is exactly participant_a or participant_b;
- verify the backing row exists, is `direct_internal`, has null org_id and matches the stored mapping;
- verify exactly the canonical two account memberships exist and no third account is present;
- verify actor device belongs to actor account and is not revoked;
- for message/active MLS operations, require `status='active'` and the expected MLS epoch;
- for provisioning-only KeyPackage/initial Commit operations, allow only the explicitly documented setup transition;
- return internal `mls_room_id` only to trusted server service code.

Fail closed on any mismatch. Unauthorized/nonexistent conversation responses should be normalized to avoid account-pair enumeration. The resolver does not implement block/first-contact policy by inventing defaults; it calls a separately approved policy service when one exists.

## 6. MLS transaction and protocol adaptation

Existing `mlsApplyCommit()` is group/org aware. It must not be reused unchanged for a direct backing room.

A dedicated direct commit path must:
- resolve the conversation under transaction locks;
- require `changes.adds=[]` and `changes.removes=[]` because the two account participants are immutable;
- allow only validated per-device Welcomes for active devices belonging to either participant;
- validate the KeyPackage claim is bound to this conversation's internal MLS room, requester device, target participant and exact Welcome device set;
- preserve current epoch row lock, base-epoch compare-and-set, commit storage, Welcome storage and client-operation idempotency in one transaction;
- allow `removeDevices` only for devices with a durable pending removal record and never remove an account participant;
- transition `provisioning -> active` only in the same transaction as the first valid epoch-1 Commit and its required peer Welcome;
- leave `active` unchanged for later device-add/removal commits.

Direct KeyPackage claims use a dedicated conversation-scoped endpoint. The target account is derived by the server or constrained to one of the two participants; arbitrary account IDs are not accepted. The existing org/link-based legacy claim route is not reused. The generic group routes must reject `direct_internal`.

The client-side MLS group bootstrap, supported MLS library version, transcript validation, Welcome handling and local persistence must be confirmed against the canonical Rust MLS client before implementation. This ADR does not claim cryptographic correctness merely from server persistence.

## 7. Generic room and organization isolation

All existing `/rooms` routes are group/channel-only. The server must reject `direct_internal` before any group behavior:
- creation, list and public search;
- room name, members, roles, capabilities, owner transfer, settings and read markers;
- join, join requests, invite creation/use/revoke;
- appearance, assets and stickers;
- legacy room events, edit/redact and room file attachment paths.

Organization operations must not include personal conversations:
- `removeOrgMember` and org-link revocation must not delete direct membership rows;
- group quotas and org file quotas must ignore `org_id IS NULL`;
- channel/group settings must never apply to direct rows;
- no synthetic `org-default` association is allowed.

The generic `lockRoomWriteAccess()` must explicitly reject `direct_internal`. Direct services use the direct resolver. This prevents accidental fallback through old room-based APIs.

## 8. Migration target

Proposed migration: `0036-direct-conversations-foundation.sql`.

It is additive except for making `rooms.org_id` nullable and extending the room-kind check. It must:
- drop NOT NULL on `rooms.org_id`;
- replace the auto-generated `rooms_kind_check` with a constraint allowing group/channel/direct_internal;
- enforce `org_id IS NULL` for direct_internal and non-null for group/channel;
- add a composite unique key on `rooms(room_id, kind)`;
- create `direct_conversations` with text account/room IDs, immutable ordered pair, unique mapping and lifecycle checks;
- add an appropriate index for each participant/status list query;
- include a deferred or service-enforced integrity guard that prevents an internal direct room from being exposed without its aggregate;
- update `schema.sql`, `SCHEMA_VERSION` and migration markers together.

No historical two-member groups are backfilled. No existing group/channel row is rewritten. The migration must be rehearsed on a copy of a current database before merge.

## 9. Rollout and rollback

1. Migration + backend resolver behind a disabled feature flag.
2. Route guards deployed before any direct row can be created.
3. Create/read API enabled for internal test accounts only.
4. MLS KeyPackage/Commit/Welcome integration enabled after client compatibility and protocol review.
5. Encrypted message path enabled after MLS acceptance.
6. Calls API remains separately disabled until Call Identity, signaling, TURN and platform gates pass.

Rollback means disabling creation and new direct activity, retaining all rows and ciphertext, and shipping forward corrective migrations. Never cascade-delete a participant's encrypted history or convert private backing rows into groups. No destructive down migration after user data exists.

## 10. Remaining decisions and gates

| Gate | State | Required evidence |
|---|---|---|
| Owner selection of Option C | **APPROVED 2026-12-03** | Owner instruction in project conversation |
| First-class personal aggregate | **APPROVED IN PRINCIPLE** | This ADR |
| Private MLS backing mapping | **APPROVED IN PRINCIPLE** | Exact implementation details remain subject to backend/MLS review |
| Exact contact acceptance/block policy | PENDING | Product policy and abuse/security review |
| Call eligibility before contact acceptance | PENDING | Explicit owner decision |
| Close/archive/restore/account deletion semantics | PENDING | Product and retention decision |
| Full room-ID consumer audit and negative route matrix | PENDING | Source inventory + tests |
| MLS client bootstrap / Welcome / additional-device flow | PENDING | Rust client protocol review and interoperability tests |
| Migration rehearsal and rollback | PENDING | PostgreSQL integration evidence |
| Independent security review | PENDING | Authorization, pair uniqueness, enumeration, revocation and MLS review |

## 11. Non-goals

No implementation, migration, dependency, Flutter or production infrastructure change is made by this document. No Calls conference, group calls, screen share, recording, SFU, tariffs, external calling provider or message-push redesign is included. WBS v1.1 and global Beta 1.0 readiness remain unchanged.
