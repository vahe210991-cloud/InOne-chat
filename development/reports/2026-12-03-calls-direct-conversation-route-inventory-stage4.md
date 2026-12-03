# DirectConversation legacy route inventory — stage 4

- **Date:** 2026-12-03
- **Status:** Canonical Engine B route handlers enumerated by source declaration; route-level direct_internal guards are not implemented; DC-07 remains OPEN
- **Reviewed main:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Working branch:** `docs/calls-beta1-wbs-identity-control-2026-12-03`
- **Method:** Static inspection of canonical Engine B `server.js` route declarations/handler methods and related store contracts. No tests/builds executed.

## 1. Scope and interpretation

This report turns the generic room/MLS/file route families into an endpoint-level implementation and negative-test inventory. It does not claim that a DirectConversation implementation exists. Current `rooms.kind` is restricted to group/channel; the future `direct_internal` kind is only a proposal. Because existing handlers currently rely on room existence, membership, owner, or capability checks, each relevant route must gain an explicit domain-kind guard before it is possible to introduce internal rows safely.

**Guard invariant:** generic group APIs must resolve the room and require `kind IN ('group','channel')` before any mutation, object access, event/MLS processing, push enqueue, or serialization. Do not use “two members”, owner status, valid bearer token, or membership alone as a substitute.

## 2. Exact generic room route inventory

| Method | Route | Required direct_internal behavior |
|---|---|---|
| POST | `/rooms` | Continue accepting only group/channel; reject internal kind and caller-selected backing IDs |
| GET | `/rooms/mine` | Return group/channel only; never serialize private backing ID |
| GET | `/rooms/search` | Search public group/channel only; internal rows never discoverable |
| PUT | `/rooms/:roomId/name` | Reject internal row before owner check or update |
| GET | `/rooms/:roomId/members` | Reject internal row before returning account/device membership metadata |
| POST | `/rooms/:roomId/roles` | Reject before role mutation |
| POST | `/rooms/:roomId/capabilities` | Reject before capability mutation |
| POST | `/rooms/:roomId/owner` | Reject before ownership transfer |
| DELETE | `/rooms/:roomId/members/:userId` | Reject before participant removal; direct account pair is immutable |
| POST | `/rooms/:roomId/settings` | Reject before settings mutation |
| POST | `/rooms/:roomId/read` | Reject before read-marker mutation |
| POST | `/rooms/:roomId/join` | Reject before public-room visibility/join logic |
| GET | `/rooms/:roomId/requests` | Reject before listing join requests |
| POST | `/rooms/:roomId/requests/:userId/approve` | Reject before membership/MLS transition |
| POST | `/rooms/:roomId/requests/:userId/reject` | Reject before request deletion |
| POST | `/rooms/:roomId/invites` | Reject before invite creation |
| POST | `/rooms/:roomId/invites/:inviteId/revoke` | Reject before invite revocation |
| POST | `/invites/join` | After resolving invite, reject if target room is not group/channel |
| POST | `/rooms/:roomId/appearance` | Reject before appearance mutation |
| POST | `/rooms/:roomId/assets` | Reject before asset reservation/write |
| GET | `/rooms/:roomId/assets/pending` | Reject before listing pending assets |
| GET | `/rooms/:roomId/assets/:assetId` | Reject before object/asset read |
| GET | `/rooms/:roomId/stickers` | Reject before sticker list |
| POST | `/rooms/:roomId/events` | Reject before legacy event handling (even though this route currently returns 409 after membership check) |
| GET | `/rooms/:roomId/events` | Reject before event history read/serialization |
| POST | `/rooms/:roomId/events/:eventId/redact` | Reject before event lookup/redaction |
| POST | `/rooms/:roomId/events/:eventId/edit` | Reject before event lookup/edit |

The room route handlers in source use these methods and route patterns. The endpoint list is exact for the generic room route declarations inspected in this server file; future route additions must be added to this matrix before implementation.

## 3. Exact generic MLS route inventory

| Method | Route | Required direct_internal behavior |
|---|---|---|
| POST | `/mls/groups/:roomId/commits` | Reject before parsing/applying generic Commit; account add/remove is forbidden for direct pair |
| POST | `/mls/groups/:roomId/messages` | Reject before MLS header validation, event append or push enqueue |
| GET | `/mls/groups/:roomId/epoch` | Reject; do not expose private epoch via generic REST |
| GET | `/mls/groups/:roomId/commits?since=N` | Reject; do not expose Commit stream |
| GET | `/mls/removals` | Current payload includes room IDs; any direct removal item must be consumed only inside native MLS boundary and must not be surfaced to Dart/Flutter |
| GET | `/mls/welcomes` | Current payload includes `roomId`; direct Welcome mapping must be delivered only to native MLS boundary, never generic app DTO/navigation |
| POST | `/mls/welcomes/:welcomeId/ack` | Acknowledge only a Welcome bound to the authenticated device and a valid DirectConversation bootstrap receipt; generic ACK must not permit ID/membership substitution |
| POST | `/mls/key-packages` | Device KeyPackage upload remains device-scoped; must not accept or expose conversation/backing ID |
| GET | `/mls/key-packages/count` | Account/device count only; no conversation ID |
| POST | `/mls/key-packages/last-resort` | Device-scoped only; no conversation ID |
| POST | `/mls/key-packages/:userId/claims` | Reject generic room-scoped claim when backing row is internal; use conversation-scoped resolver/claim |
| DELETE | `/mls/key-packages/claims/:claimId` | Release only a claim owned by authenticated user/device; direct claim must retain conversation binding |
| POST | `/mls/key-packages/:userId/claim` | This roomless org/link claim must not be treated as a direct-conversation claim |

The two room-scoped generic MLS group endpoints and generic KeyPackage claims currently enforce membership and/or organization policy, not a DirectConversation domain invariant. Direct endpoints must be separate and must not accept caller-supplied `mls_room_id`.

## 4. Exact file/object route inventory

| Method | Route | Required direct_internal behavior |
|---|---|---|
| POST | `/files` | Reject internal room before file reservation and quota accounting |
| POST | `/files/:fileId/complete` | Reject internal room before `markFileReady`; do not rely only on NULL-org failure |
| GET | `/files/:fileId/url` | Reject internal room before signed URL creation |
| PUT | `/objects/:fileId` | Re-resolve file's room and reject internal row before object-store write |
| GET | `/objects/:fileId` | Re-resolve file's room and reject internal row before object-store read |

Direct attachments remain disabled until a separate per-conversation authorization, quota, encryption, retention and deletion policy is approved. The current file completion path can reject a NULL-org room indirectly, but that is not an acceptable domain boundary. Read paths are membership-based and need explicit guards too.

## 5. Sync, push, local and admin surfaces

| Surface | Existing identifier-bearing field/path | Required handling |
|---|---|---|
| `GET /sync` room signal | `roomId` and legacy `rooms.changed` | Add separate conversation signal carrying `conversation_id` only |
| `GET /mls/welcomes` | `welcomes[].roomId` | Native-only private transport; Dart must not receive raw value |
| `GET /mls/removals` | `removals[].roomId` | Native-only private transport; no app presentation/logging |
| Generic FCM/FID room event helper | `/rooms/{roomId}/events/{eventId}` | Keep group/channel-only; DirectConversation gets separate public route |
| Flutter offline fallback | `localMlsRoomIds()` -> `InOneRoom.roomId` -> preview ID/name/navigation | Never synthesize preview; use encrypted local public mapping and native resolver |
| Organization admin / link cleanup | Queries scoped through `rooms.org_id` | Keep org-only; explicitly exclude internal rows at route/service boundaries |
| Admin logs / exports / support | actor/action/target/detail or future diagnostics | Never place backing ID or MLS GroupID in user-visible records |

## 6. Negative test matrix to implement after owner authorization

For each route in sections 2–4:
- Create a fixture with an internal backing room and two legitimate participant memberships.
- Invoke the route as each participant with a valid session.
- Assert a fail-closed status and no row, sequence, object, queue, invite, push, MLS epoch or membership side effect.
- Repeat as a nonparticipant and assert the approved non-enumerating response policy.
- Assert response bodies, sync payloads, push payloads, logs and support exports contain neither the private backing ID nor MLS GroupID.
- For every generic route, include a group/channel positive control to prove no regression.

DirectConversation positive controls:
- A valid participant can list/read using `conversation_id`.
- The dedicated resolver maps to exactly one private backing room under transaction/authorization.
- A nonparticipant, blocked participant or closed conversation cannot resolve it.
- Generic endpoints remain unable to resolve it even when the caller is a legitimate participant.
- Native MLS bootstrap, Welcome, Commit, ACK, recovery and device removal use the internal ID only within the native MLS boundary.

These are test requirements only. They were not executed and no test files were created.

## 7. Important route-order observation

Several handlers fetch a room and immediately rely on membership/owner/capability checks. Once `direct_internal` rows exist, such checks may succeed for legitimate participants. Therefore guards must be centralized in a strict group resolver or repeated as a first-line kind check. A late check after:
- parsing/validating a client MLS message,
- querying events/commits,
- creating a signed URL,
- writing/deleting an object,
- enqueuing push/sync,
- mutating memberships or settings,
is too late.

The generic route should not accept an MLS backing ID as a route identifier even if the underlying row exists and the caller is a participant.

## 8. Gate status and change control

- DC-07 remains OPEN: the generic Engine B route declarations in this server file are enumerated, but scripts, backups/restores, complete telemetry sinks and every alternate source tree still need review.
- DC-04 remains PARTIALLY VERIFIED; DirectConversation-specific native bootstrap and mapping are not implemented.
- DC-05/DC-06 remain pending owner decisions.
- DC-08 migration rehearsal and DC-09 independent security/cryptographic review remain NOT DONE.
- Documentation-only; no tests/builds/analyzers/device checks run.
- No production source, schema, migration, Flutter/Rust, dependency, workflow, secret, infrastructure or deployment changed.
- PR #211 untouched. PR #212 remains Draft/unmerged.
- WBS v1.1 and global readiness unchanged. E2EE remains NOT PROVEN.
