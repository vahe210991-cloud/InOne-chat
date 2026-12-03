# InOne Calls — Direct Conversation owner decision pack

- **Date:** 2026-12-03
- **Status:** OWNER / BACKEND / MLS DECISION REQUIRED; DESIGN ONLY
- **Related ADR:** `CALLS-DIRECT-CONVERSATION-FOUNDATION-ADR-PROPOSAL.md`
- **Source baseline:** `main` at `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Canonical backend:** `inone-development-archive-0.6.0/engine`
- **Production changes:** none

## 1. Decision requested

Approve or reject the personal direct-conversation domain as a separate first-class aggregate before Calls Beta 1.0 can be implemented.

The recommendation remains **Option C: a dedicated DirectConversation aggregate with a private, explicit mapping to the existing MLS room persistence**, subject to the hard constraints and route audit below. This is not approval to implement it.

Option A (two-member group as a DM) remains rejected. Option B (make the existing organization room itself a direct chat) is not recommended because it mixes personal conversation semantics with organization/group ownership and authorization.

## 2. Source facts verified against current main

The following are source facts, not assumptions:

1. `engine/src/schema.sql` defines `rooms.room_id TEXT PRIMARY KEY`; `rooms.org_id` is non-null and references organizations.
2. `engine/migrations/0010-channels.sql` constrains `rooms.kind` to `group` and `channel`.
3. `engine/migrations/0020-organizations.sql` adds `org_id TEXT NOT NULL DEFAULT 'org-default'` and enrolls existing accounts in the default organization.
4. `engine/src/store.js` `createRoom()` resolves an organization, checks organization membership/link eligibility for members, inserts the room with an organization ID and creates `room_members`.
5. `lockRoomWriteAccess()` checks room organization, approved organization state, direct/linked organization membership and room membership before allowing a write.
6. Group lifecycle helpers include public join, add/remove member, admin/capability mutation, owner transfer and organization quota logic. These are not suitable for a personal DM without explicit isolation.
7. MLS persistence is room-ID coupled. The reviewed schema has room foreign keys in `room_events`, `mls_groups`, `mls_commits`, `mls_welcomes`, `mls_device_removals`, `mls_client_messages`, `mls_key_package_claims` and `mls_commit_operations`. Files can also carry an optional room reference.
8. The migration runner currently reports schema baseline `0035-push-registration-generations`; new schema work must follow the existing numbered migration and schema snapshot conventions.

Consequently, adding a `direct_conversations` table alone is insufficient. If its MLS mapping points to a normal room, existing organization authorization and group routes can still misclassify or block the conversation. The authorization boundary and every legacy room operation must be explicitly adapted.

## 3. Concrete Option C shape for review

### 3.1 Public domain aggregate

Proposed logical fields (not final SQL):

| Field | Rule |
|---|---|
| `conversation_id` | Server-generated opaque ID; no account IDs or timestamps encoded |
| `participant_a`, `participant_b` | Exactly two distinct immutable account IDs in documented bytewise order |
| `status` | Explicit lifecycle; closed/revoked state cannot be silently resurrected |
| `mls_room_id` | Unique immutable FK to the private MLS backing record |
| timestamps | Server-owned creation/update/closure timestamps |

Pair uniqueness must be enforced in PostgreSQL, not only in application code. The initial product assumption is one canonical conversation per unordered account pair. If the product requires multiple independent threads per pair, that is a separate owner decision and changes the uniqueness model.

No organization ownership, shared-org membership or org-link prerequisite is permitted for a personal conversation.

### 3.2 Private MLS backing record

To avoid a plaintext side channel or an immediate wholesale MLS storage rewrite, the least disruptive candidate is a private backing row in the existing room/MLS persistence, mapped 1:1 to the DirectConversation aggregate.

This backing row is **not** a user-visible group and must never be returned as one. It must have a dedicated internal kind (provisional name `direct_internal`), no organization ownership, and exactly the two canonical participants. The current non-null `rooms.org_id` constraint therefore needs a reviewed nullable/ownership change for this internal kind; assigning a fake/default organization is not an acceptable substitute.

The MLS room ID remains internal. Public APIs, Flutter presentation and Calls use `conversation_id`; server services resolve the mapping after authorization. The MLS client adapter may continue using an opaque room handle only if the backend contract guarantees that it cannot be used to invoke group semantics.

### 3.3 Required transaction

Create-or-get must execute as one PostgreSQL transaction:

1. Validate authenticated account, target account existence/eligibility, self-chat prohibition, and authoritative block/deny policy.
2. Normalize the account pair using one documented bytewise ordering.
3. Lock/resolve the pair under a database uniqueness constraint; concurrent create requests must converge on one result.
4. Create the DirectConversation aggregate and private MLS backing row.
5. Create exactly two backing membership records; no client-supplied participant list.
6. Create the unique aggregate-to-MLS mapping.
7. Commit only when all invariants hold; otherwise roll back every row.

The MLS group bootstrap / first epoch / KeyPackage and Welcome lifecycle is a separate mandatory design item. The transaction above must not claim MLS readiness merely because the SQL mapping exists.

### 3.4 Authorization adapter

A single server-side resolver must authorize a conversation ID and return the canonical participants plus internal MLS handle. Every relevant operation must use that resolver or an equivalent audited service.

For the private backing kind:
- bypass organization membership/link checks only after the DirectConversation aggregate, exact participant pair, active state and caller membership have been verified;
- never bypass account/device authentication, device revocation, block policy, conversation lifecycle or MLS membership checks;
- reject all group-only semantics.

The resolver must fail closed if the aggregate is absent, mapping is missing/duplicated, backing kind is wrong, participants do not match, or any invariant is violated.

## 4. Mandatory legacy-route isolation

Before enabling this model, backend owners must enumerate and test every route/service that accepts a room ID. At minimum:

| Surface | Required behavior for private direct backing |
|---|---|
| `POST /rooms` | Continue accepting only user-visible group/channel kinds; never create private direct backing |
| Room list / preview | Return a typed personal conversation view from its aggregate; never expose backing row as a group |
| Group settings / appearance / assets | Reject private direct backing |
| Group invite / join / public discovery / join requests | Reject private direct backing |
| Add/remove member, admin, capabilities, owner transfer | Reject generic mutation; only the dedicated pair/lifecycle service may change membership |
| Organization member removal / org leave / org quota | Must not include personal conversations or backing rows |
| MLS commit / message / welcome / device-removal paths | Authorize via the canonical conversation resolver for direct backing; retain current org/group rules for groups |
| Files and room attachments | No implicit group/org inheritance; direct attachment semantics require separate approval |
| Calls Control | Accept `conversation_id` only; derive peer and devices server-side |
| Device revoke / account recovery | Invalidate device-scoped MLS access and active call credentials without deleting the other participant's conversation |

This is a minimum list, not evidence that every route has already been traced. Route-by-route source inventory and negative tests are a gate before SQL freeze.

## 5. Option comparison

| Criterion | Option A: two-member group | Option B: direct kind in existing room domain | Option C: aggregate + private MLS mapping |
|---|---|---|---|
| Preserves personal/group distinction | No | Partial; same aggregate | Yes |
| Avoids org ownership semantics | No | Requires extensive exceptions | Yes at public domain; backing needs strict adapter |
| Reuses current MLS room-FK schema | Yes, unsafely | Yes | Yes, through explicit mapping |
| Prevents generic group mutation | No | Large route guard burden | Explicit boundary + route guards |
| Pair uniqueness as domain invariant | No | Can be added | First-class |
| Change size | Small but unacceptable | Medium/large, high semantic coupling | Large, but cleanest domain boundary |
| Recommendation | Reject | Fallback only after complete guard proof | Preferred for design review |

Option C is not automatically safer merely because it has a separate table. Its safety depends on the private backing row never escaping into generic group APIs and all MLS operations sharing one authoritative authorization resolver.

## 6. Migration and rollout proposal

No migration is authorized yet. If Option C is approved, the proposed sequence is:

1. **Preflight:** freeze the route inventory, schema dependency graph, account/device ID types, MLS bootstrap lifecycle and mobile adapter contract.
2. **Additive schema:** add DirectConversation aggregate and unique mapping; add the dedicated internal backing kind; revise organization ownership nullability only with an audited constraint and all call sites reviewed. Do not backfill fictional direct conversations from two-member groups.
3. **Backend domain service:** implement transactional create-or-get, read/list, pair resolution, block/lifecycle checks and fail-closed mapping validation behind a disabled feature flag.
4. **MLS adapter:** route message/commit/welcome/device-removal authorization through the resolver while retaining existing encrypted MLS payloads and persistence. No plaintext message path.
5. **Read path:** introduce typed personal-conversation DTOs; do not expose the private backing row as a room/group.
6. **Mobile:** bind the personal chat UI to `conversation_id`; preserve message delivery semantics already approved for first contact. Do not decide call eligibility while first-contact state is pending by inference.
7. **Security gate:** negative route matrix, pair-creation race tests, mapping corruption tests, organization isolation tests, device revoke/recovery tests, MLS interoperability and independent security review.
8. **Enablement:** only after all gates pass, enable create/read for a controlled rollout; Calls remains separately disabled until its own identity/signaling/media gates pass.

### Rollback

- Use a server feature flag to stop new direct-conversation creation and Calls entry.
- Keep committed direct conversation and MLS records intact; do not cascade-delete encrypted history or the other participant's data as a rollback mechanism.
- Existing group/channel behavior must remain unchanged.
- If the backing adapter is unsafe, disable the feature and retain rows for forward repair. Do not downgrade by converting direct backing rows into groups.
- Destructive down-migrations are not permitted after user data exists. Use forward-only corrective migrations.

## 7. Decisions that remain owner-controlled

| ID | Decision | Current state |
|---|---|---|
| DC-01 | Approve a first-class personal DirectConversation domain as a prerequisite | PENDING |
| DC-02 | Select Option C over Option B | PENDING |
| DC-03 | Approve private MLS backing strategy and internal room kind | PENDING |
| DC-04 | Approve exact MLS bootstrap, Welcome, recovery and membership lifecycle | PENDING |
| DC-05 | Define block/first-contact policy and whether Calls are allowed before contact acceptance | PENDING |
| DC-06 | Approve archive, close, restore, account deletion and device-revocation semantics | PENDING |
| DC-07 | Complete route-by-route room-ID consumer inventory and guard matrix | PENDING |
| DC-08 | Approve schema migration, feature flag, rollout and rollback plan | PENDING |
| DC-09 | Independent security review of pair uniqueness, authorization, mapping and enumeration | PENDING |

## 8. Explicit non-goals

This decision pack does not authorize:
- production schema, API, Flutter or MLS code changes;
- Calls REST or WebSocket implementation;
- changing message delivery for first-contact conversations;
- changing FCM message push;
- reusing MLS or biometric signing keys as Call Identity;
- group calls, conferences, screen sharing, recording, SFU or tariffs;
- changes to WBS v1.1 or global Beta 1.0 readiness.

**Requested outcome:** owner and backend/MLS reviewers select Option B or C and close DC-01 through DC-06. Only then should the implementation-level ADR and exact SQL/API contracts be prepared.

## 9. Owner decision update — 2026-12-03

The owner has approved **Option C**: first-class personal DirectConversation aggregate with a private explicit MLS backing mapping. This supersedes the request for a new B/C selection in Section 7.

| ID | Decision | Current state |
|---|---|---|
| DC-01 | First-class personal DirectConversation domain | **APPROVED** |
| DC-02 | Select Option C over Option B | **APPROVED** |
| DC-03 | Private MLS backing strategy | **APPROVED IN PRINCIPLE**; exact schema/resolver/client details pending technical review |
| DC-04 | MLS bootstrap, Welcome, recovery and membership lifecycle | PENDING |
| DC-05 | Block/first-contact policy and call eligibility before contact acceptance | PENDING |
| DC-06 | Archive, close, restore, account deletion and device-revocation semantics | PENDING |
| DC-07 | Complete route-by-route room-ID consumer inventory and guard matrix | PENDING |
| DC-08 | Migration rehearsal, feature flag, rollout and rollback approval | PENDING |
| DC-09 | Independent security review | PENDING |

The detailed implementation target is now documented in `CALLS-DIRECT-CONVERSATION-IMPLEMENTATION-ADR.md` and its PostgreSQL, REST, MLS lifecycle, migration and room-ID consumer inventory companion specifications.

This owner decision authorizes detailed architecture design. It does **not** by itself authorize production code, schema migration, deployment or merge.
