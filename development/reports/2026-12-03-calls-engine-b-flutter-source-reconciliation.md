# InOne Calls Beta 1.0 — Engine B / Flutter source reconciliation

- **Date:** 2026-12-03
- **Status:** SOURCE RECONCILIATION COMPLETE FOR THE REVIEWED PATHS; IMPLEMENTATION GATE BLOCKED
- **Reviewed main:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Proposal branch:** `docs/calls-beta1-wbs-identity-control-2026-12-03`
- **Scope:** read-only source inspection; no product implementation, schema, dependency or native-platform changes.

## Executive result

The previous Calls design is directionally consistent with the existing device-scoped auth and PostgreSQL transaction patterns, but several assumed foundations do not exist in canonical Engine B. Most importantly, the current backend does **not** model personal direct conversations as a server-authoritative room kind. The `rooms.kind` constraint allows only `group` and `channel`; `POST /rooms` explicitly rejects `direct` and `support`. Room creation is also organization-gated. A two-member group is not an acceptable substitute for a direct chat.

Therefore Call Control cannot yet authorize the product requirement "individual chat only". The earlier `room_id`-based Calls API remains a conceptual placeholder, not an implementation-ready contract. Before API/SQL freeze, the project must reconcile or define the authoritative personal direct-conversation domain and its membership lifecycle.

No production implementation is authorized by this report.

## 1. Exact source map and findings

### 1.1 Backend startup, persistence and schema

| Concern | Current source evidence | Calls implication |
|---|---|---|
| Production startup | `engine/src/main.js`: PostgreSQL pool is passed to `migrate()`, then `createStore()`; push worker is wired separately | Calls store changes must use Engine B and its migration runner |
| Migration baseline | `engine/src/migrate.js`: `SCHEMA_VERSION = 0035-push-registration-generations` | New Calls migrations must follow the actual 0035 baseline and migration conventions |
| Base schema | `engine/src/schema.sql` plus migrations 0002–0035 | No Calls tables or Call Identity registry currently exist |
| Transaction pattern | `engine/src/store.js`: `inTransaction()`, row locks, conditional updates and unique constraints are already used | Reuse these patterns; do not create a parallel persistence layer |
| Room schema | `rooms.kind` check allows only `group` and `channel`; `rooms.org_id` is non-null and defaults to `org-default` | No valid `direct` room exists in the current DB contract |

### 1.2 Direct-chat authorization is a hard blocker

Verified in:
- `engine/src/schema.sql`: room base table and final inlined migration state.
- `engine/migrations/0010-channels.sql`: `kind TEXT ... CHECK (kind IN ('group', 'channel'))`.
- `engine/migrations/0020-organizations.sql`: every room receives non-null `org_id`; existing accounts are attached to the default organization.
- `engine/src/server.js`: `POST /rooms` rejects any `kind` outside `group` / `channel`; every initial member passes `orgGate()`.
- `engine/src/store.js`: room creation persists organization-bound membership; `roomsOfUser()` lists existing room records.
- `mobile/lib/core/data/inone_chat_preview_mapper.dart`: Flutter presentation mapper recognizes `direct` and `support`, but this UI mapping does not establish backend or database support.

Consequences:
1. The earlier proposed `POST /calls { room_id }` cannot currently prove that the referenced entity is a personal direct chat.
2. A group with exactly two members is still a group and must be rejected for Calls.
3. Support rooms, organization rooms and channels must remain excluded.
4. Do not infer a direct conversation from participant count, room title, client DTO kind or MLS group membership.
5. Do not make `org_id` membership/organization links a prerequisite for a personal call unless the approved personal-chat product contract explicitly requires it.

**Architecture gate:** identify an existing canonical personal-chat domain not represented in the reviewed Engine B room model, or approve a new first-class direct-conversation model and lifecycle. Only then can the Calls API accept a stable conversation identifier and derive the other account from server-owned membership.

Recommendation for further design: keep personal direct conversations as a distinct domain from organization group/channel rooms unless a full source audit proves a pre-existing canonical direct-room model. This avoids weakening organization-room invariants or overloading group ownership/capabilities semantics. This is a recommendation for owner/architecture review, not an approved schema decision.

### 1.3 Authentication and device lifecycle

Verified in `engine/src/server.js` and `engine/src/store.js`:
- `authed(req)` extracts the Bearer access token, resolves its device key with `deviceKeyForToken(raw, now)`, reads `deviceRecord()`, and rejects missing or revoked devices.
- Device records bind `device_key`, `user_id`, `device_id`, label and revoked state.
- The internal device key is composed as `userId|deviceId`; the public device ID alone is not authorization.
- `POST /logout` ends the current device session and deletes its push registration.
- `DELETE /devices/{deviceId}` authorizes the current account, resolves the target under that account and invokes `revokeDevice()`.
- PostgreSQL `revokeDevice()` locks the device row and atomically marks it revoked, removes MLS device keys/one-time keys, queued inbox records, push registration and pending push deliveries, plus unconsumed MLS packages/welcomes.
- No Call Identity key, Call wake-up registration, call invitation, signaling ticket, active WebSocket or media session currently exists to revoke.

Calls must extend this lifecycle explicitly. Device revocation must atomically invalidate Call Identity key status and call credentials, then publish a durable revocation event to active call control/signaling. Existing `authed()` is a suitable HTTP authorization base, but it does not by itself authorize a WebSocket after the initial HTTP request.

### 1.4 Existing cryptographic key stores are not Call Identity

Current tables have distinct purposes:
- `device_keys`: MLS/device key bundle data uploaded through `POST /keys/upload`.
- `device_signing_keys`: public JWK for the existing biometric/step-up signature flow, bound to one device key.
- MLS client keys are managed by the canonical Rust MLS client and its protected SQLCipher/native lifecycle.

None is a Call Identity registry. Do not reuse the MLS key bundle or biometric signing key. Add a separate key table and enrollment/rotation/revocation contract only after the independent cryptographic design is approved.

### 1.5 Signaling and transport

- Engine B creates a Node `http.createServer()` request handler; the reviewed source contains no WebSocket upgrade handler.
- Backend `package.json` has no WebSocket server dependency.
- Existing `GET /sync` drains durable `to_device` and signal queues; it is not a WebSocket signaling channel.
- Existing `PUT /sendToDevice/{type}/{txn}` uses authenticated account/device context, idempotent transaction IDs and durable queueing.
- PostgreSQL inbox stream constraint currently permits `to_device`, `security`, `device_list`, `room`, not a dedicated Calls stream.
- `enqueueToDevice()` enforces same approved organization or active organization link for cross-account delivery. It is not a general personal-contact signaling authorization path.
- The route is not a substitute for the required call-scoped WebSocket contract, nor should it be widened generically to carry SDP/ICE.

A dedicated authenticated WebSocket endpoint, one-time call/device-scoped ticket, strict message schemas, per-call sequence, rate limits, revocation closure and no-persistence policy for SDP/ICE are all new work.

### 1.6 Push lifecycle

Current verified state:
- Flutter has `firebase_messaging: 17.0.1`, `InOnePushRepository` and `InOnePushLifecycle`.
- Both Android and iOS register a Firebase Installation ID (FID) as provider `fcm`; iOS waits for APNs readiness because Firebase routes FCM delivery through APNs.
- Backend Firebase Admin sender targets FIDs and validates a strict message-only payload: `type=message`, `event_id`, safe relative `path`. It creates a generic "New message" notification.
- Push registration is device-scoped and encrypted at rest in PostgreSQL; logout/revocation removes registrations and cancels queued deliveries.
- Existing FCM message push must remain unchanged.

Not present:
- PushKit VoIP token registration or separate VoIP endpoint.
- Direct APNs VoIP sender.
- CallKit incoming-call lifecycle.
- Android native Telecom/ConnectionService incoming-call lifecycle.
- Opaque call wake-up payload contract.
- Calls-specific push credentials, registration lifecycle, retry policy or provider tests.

Calls wake-up must be a separate provider/purpose from message push. Push payloads contain only opaque call ID, nonce and event type; no SDP, ICE, TURN credentials, media keys or conversation content.

### 1.7 Flutter / native / WebRTC

- `mobile/pubspec.yaml` includes `flutter_secure_storage` and `cryptography`, but no `flutter_webrtc`, CallKit plugin or Calls-specific native package.
- The committed iOS and Android projects are generated by `mobile/tool/generate_flutter_platforms.sh`; the tracked platform README files document Firebase setup only.
- No Call Identity key-generation/DTLS fingerprint binding implementation was found in the reviewed Flutter source.
- No CallKit/PushKit implementation or Android Telecom integration was found in tracked native generation/source.
- No TURN/coturn deployment or short-lived credential issuer was found in the reviewed Calls/Engine B tree.

`flutter_webrtc 1.7.0` remains an SDK spike candidate only. Presence of `cryptography` or `flutter_secure_storage` does not prove Secure Enclave/Keystore signing, FrameCryptor, media gating, codecs, background-call lifecycle or device compatibility.

## 2. Confirmed reuse boundaries

Safe foundations to reuse after design approval:
1. Existing HTTP Bearer auth/device context for REST calls.
2. PostgreSQL transaction helper and row-lock/CAS patterns for call state transitions.
3. Existing account/device foreign-key model, after exact ID mapping.
4. Existing device revocation entry point, extended with Calls-specific cleanup.
5. Existing feature-flag/config conventions, if Calls rollout needs a server kill switch.
6. Existing logger conventions that log route/status/timing only, never call payloads or secrets.

Must remain separate:
- MLS identity and encrypted chat message pipeline.
- Biometric step-up signing key and grants.
- FCM message push and its payload schema.
- Organization group/channel room semantics.
- Existing sync/to-device inbox as a generic replacement for WebSocket signaling.

## 3. Required architecture decisions before API/SQL freeze

| ID | Decision / blocker | Priority | Required evidence |
|---|---|---:|---|
| SRC-CALL-01 | Authoritative personal direct-conversation model is absent from reviewed Engine B room schema/routes | P0 | Full direct-chat source trace or owner-approved domain/schema contract |
| SRC-CALL-02 | Calls API currently references `room_id`, but no server-verifiable `direct` room exists | P0 | Replace with canonical conversation identifier and membership authorization |
| SRC-CALL-03 | Existing cross-account to-device path is org/link-gated | P0 | Separate Calls authorization and recipient-device derivation |
| SRC-CALL-04 | No WebSocket upgrade/signaling server exists | P0 | Authenticated WS ticket/connection/message contract and revocation design |
| SRC-CALL-05 | No Call Identity key registry/enrollment lifecycle exists | P0 | Independent cryptographic review and new schema/API |
| SRC-CALL-06 | Existing device revoke has no Call cleanup or active media close | P0 | Atomic DB invalidation + durable event + client close behavior |
| SRC-CALL-07 | Existing FCM sender is message-only; no VoIP wake-up | P1 | Separate PushKit/APNs and Android wake-up design |
| SRC-CALL-08 | No CallKit or Android Telecom lifecycle in tracked native source | P1 | Generated-platform native integration and physical-device validation |
| SRC-CALL-09 | No WebRTC dependency or native media implementation | P1 | Physical iOS/Android SDK spike |
| SRC-CALL-10 | No coturn deployment/credential issuer | P1 | Own infrastructure design and protected short-lived credentials |
| SRC-CALL-11 | First-contact public-key directory trust remains open | P0 | Key transparency or user-verifiable safety confirmation, independently reviewed |
| SRC-CALL-12 | No Calls migration/schema or rate-limit entries exist | P0 | Exact PostgreSQL design from the resolved direct-conversation domain |

## 4. API contract correction

The previous Calls Control draft's `room_id` is not implementable as written. Do not ship `POST /calls` until the direct-conversation model is resolved. The final request should contain only the server-recognized conversation identifier and media intent; callee account and device targets must be derived server-side. Never accept caller-supplied callee ID, participant list, device list, room kind or authorization result.

The existing room endpoint's `kind=direct` validation must not be assumed from Flutter display mapping. Any schema migration must preserve organization-room constraints and reject group/channel/support entities.

## 5. Verification status

- GitHub source inspection: performed on exact main SHA above.
- Source reconciliation: complete for listed paths.
- Static contract review: performed.
- Tests, builds, database migrations, WebSocket runtime, native platform builds, physical iOS/Android calls, WebRTC codec/media checks, PushKit/APNs, Android Telecom, TURN deployment/load and cryptographic review: **NOT RUN**.
- No local user computer access or manual operations requested.
- No production code, dependency, migration, workflow, secret, infrastructure or deployment changed.

## 6. Five previous / five next tasks

### Previous
1. Revalidate main and PR #211/#212 before continuation.
2. Publish Calls WBS v1.2 proposal and acceptance matrix.
3. Draft dedicated per-device Call Identity and threat model.
4. Draft Call Control REST/state machine and WebSocket signaling.
5. Preserve Beta 1.0 1:1-only scope and existing FCM message push.

### Next
1. Trace the entire existing personal direct-chat path across current main, including Flutter chat creation/navigation, API calls, server handlers, persistence and MLS mapping; establish whether an authoritative backend direct-conversation model exists outside `rooms`.
2. If no such model exists, prepare an owner-review architecture decision for a first-class direct-conversation domain; do not overload group/channel rooms without approval.
3. Revise Call Control API and PostgreSQL logical model against the approved conversation domain, actual account/device keys and existing transaction helpers.
4. Finalize Call Identity enrollment/rotation/revocation and first-contact trust only after independent cryptographic review.
5. Proceed to WebSocket and physical-device SDK/push/TURN spikes only after the P0 model and protocol gates are closed.

**Current gate:** architecture/source reconciliation identified P0 blockers. Calls is not ready for production implementation.


## 7. Follow-up trace — Flutter personal-chat creation path

A focused follow-up search across the current tracked Flutter production source and canonical Engine B route/store source found:
- `InOneRepositories` exposes `myRooms()` for `GET /rooms/mine`, but no typed personal direct-conversation creation or lookup repository method.
- The production app maps the `kind` value returned by `/rooms/mine` into a presentation model. The mapper recognizes `direct` / `dm` / `person`, but the matching direct-room examples are test fixtures, not server-created production records.
- No `createDirectChat`, `directConversation`, `directRoom` or equivalent production method/route was found in the searched tracked mobile/backend source.
- The only canonical room-creation handler is `POST /rooms`, whose allowed kinds are explicitly `group` and `channel`; the room table's check constraint matches this.

This strengthens SRC-CALL-01/02: no authoritative personal direct-chat creation path was identified in the reviewed main source. It does not prove that no untracked/external service exists; the GitHub repository's canonical Beta 1.0 implementation currently provides no evidence of one. The direct-chat domain must be explicitly resolved before Calls can be safely bound to it.



## 8. Proposed prerequisite ADR

Created `development/architecture/calls/CALLS-DIRECT-CONVERSATION-FOUNDATION-ADR-PROPOSAL.md` for owner and backend/MLS review. It compares extending `rooms` with a `direct` kind against a first-class DirectConversation aggregate mapped transactionally to the existing MLS room ID. It recommends the separate aggregate as the domain boundary, but does not authorize a schema or implementation decision. All approval gates remain PENDING.

## Owner decision and detailed design update — 2026-12-03

The owner explicitly approved Option C: a first-class personal DirectConversation aggregate with a private explicit MLS backing mapping. This resolves the architecture selection gate (DC-01/DC-02) but not implementation readiness.

Detailed design artifacts are indexed in `development/architecture/calls/README.md`:
- implementation ADR;
- PostgreSQL / proposed migration 0036;
- conversation-scoped REST and generic room-route isolation;
- MLS KeyPackage/Commit/Welcome and device lifecycle;
- migration, rollout and rollback;
- initial room-ID consumer inventory.

The public chat and Calls identifier is `conversation_id`; the private MLS backing ID is resolved server-side and exposed only as the authenticated MLS GroupID needed by the MLS client. Generic `/rooms` and `/mls/groups` remain group/channel-only.

The current `mlsRecordDeviceRemovals()` query already schedules removals for every epoch-positive MLS group joined through `room_members`; direct rows can use this existing persistence. The outstanding defect to close is atomicity/retryability between device revoke and pending removal scheduling, not a separate removal table.

DC-04..DC-09 remain open. No production source, migration, Flutter or MLS client change was made; no tests/builds/device/cryptographic checks run. E2EE remains NOT PROVEN.
