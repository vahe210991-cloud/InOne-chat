# DirectConversation REST API and route-isolation specification

- **Date:** 2026-12-03
- **Status:** DETAILED DESIGN; no endpoints implemented
- **Target:** Engine B `inone-development-archive-0.6.0/engine/src/server.js`
- **Domain:** first-class personal 1:1 DirectConversation

## 1. API boundary

Public application and Calls APIs use `conversation_id`. The server resolves the internal `mls_room_id` only after participant/device authorization.

Clients never submit:
- `roomId` / `mlsRoomId`;
- `orgId`;
- participant arrays;
- callee account/device IDs for calls;
- owner, status, MLS epoch or server timestamps.

The route contracts below describe the application-visible conversation API. The authenticated native Rust transport is a separate trusted consumer: when bootstrap or reconciliation requires it, the server may send a transport-only envelope containing the private backing binding directly to Rust. The proposed endpoint and wire envelope are specified in `CALLS-DIRECT-CONVERSATION-NATIVE-BINDING-TRANSPORT-THREAT-MODEL.md`; they still require owner/security review and source-level verification before implementation. It must not be exposed through a Dart HTTP client, application response model, FRB argument/result, notification or log. The public create/list/read responses below intentionally omit the backing identifier.

Existing `/rooms` and `/mls/groups` remain group/channel-only and must reject `direct_internal`. Do not silently make those routes dual-purpose.

## 2. DirectConversation routes

| Method | Proposed route | Purpose |
|---|---|---|
| POST | `/direct-conversations` | create-or-get canonical pair |
| GET | `/direct-conversations` | list conversations for authenticated account |
| GET | `/direct-conversations/{conversation_id}` | retrieve one participant-visible conversation |
| POST | `/direct-conversations/{id}/mls/key-package-claims` | claim peer or own additional-device KeyPackages within this conversation |
| POST | `/direct-conversations/{id}/mls/commits` | apply direct MLS Commit |
| GET | `/direct-conversations/{id}/mls/commits?since=N` | retrieve authorized Commit history |
| GET | `/direct-conversations/{id}/mls/epoch` | retrieve current epoch |
| POST | `/direct-conversations/{id}/mls/messages` | send MLS Application message |
| GET | `/direct-conversations/{id}/mls/messages?since=N` | retrieve encrypted events through the existing event cursor contract |

No close/archive/block/contact-accept route is defined here. Those require the pending policy decisions in the ADR.

### Native-only binding transport

Separate from the application route table above, the proposed native Rust transport route is:

- `GET /native/direct-conversations/{conversation_id}/binding`;
- authenticated using the current account/device session;
- request contains only a fresh Rust-generated request nonce and optional known binding version;
- server derives account/device from the authenticated session and resolves the private backing mapping;
- response contains the private backing `room_id` string only in a native-only transport envelope consumed directly by Rust; the current MLS client uses its UTF-8 bytes as the OpenMLS GroupID;
- the response body must never pass through Dart, Flutter HTTP models/interceptors, FRB or application logging.

The exact request/response schema, replay controls, TLS/cache/logging rules, residual risks and acceptance tests are defined in `CALLS-DIRECT-CONVERSATION-NATIVE-BINDING-TRANSPORT-THREAT-MODEL.md`. This route is not an application API and is not implemented.

## 3. Create-or-get contract

Request:

```json
{
  "peerUserId": "opaque-account-id"
}
```

Require an Idempotency-Key header (or a request ID with equivalent durable deduplication) bound to authenticated account/device and canonical request fingerprint.

Success:

```json
{
  "conversationId": "server-generated-opaque-id",
  "state": "provisioning",
  "peer": {
    "userId": "server-derived-peer-id"
  },
  "mlsEpoch": 0
}
```

The peer DTO must obey current privacy policy and return only fields explicitly approved for personal conversation UI. Do not expose phone, email, device inventory or unrelated profile fields.

The server:
- derives caller from `authed(req)`;
- validates peer != caller and account exists;
- applies a separately approved contact/block policy;
- canonicalizes the pair and uses the unique database constraint;
- returns existing conversation on repeated create;
- does not create a conversation as a side effect of Calls;
- never reveals whether an unrelated pair exists.

If contact acceptance is pending, first-message delivery semantics already approved by the owner must be preserved. The API does not treat contact acceptance as a prerequisite to create/read the encrypted first message. Whether Calls are permitted in this state is not decided here.

## 4. List and read contracts

List is participant-scoped and paginated with a stable cursor. It returns only conversations where authenticated account is participant_a or participant_b.

Each item includes:
- `conversationId`;
- `state` (`provisioning` or `active`; `closed` only if a future approved lifecycle API exists);
- server-derived peer identifier and minimal allowed profile projection;
- `mlsEpoch`;
- server timestamps.

No backing room row, backing MLS identifier, org metadata, owner/admin roles, group capabilities, invite links or public visibility fields are returned to application/Dart callers.

Single read normalizes unauthorized and nonexistent IDs to the same response class (404) to reduce enumeration.

## 5. Direct MLS KeyPackage claim

Request:

```json
{
  "claimId": "16-128 URL-safe characters",
  "target": "peer"
}
```

`target` is an enum, not an account identifier. `peer` resolves to the other participant; `self_other_devices` resolves to the authenticated account. Server derives the target account.

Response:

```json
{
  "conversationId": "opaque-id",
  "claimId": "same-id",
  "packages": [
    { "deviceId": "server-derived-device-id", "package": "base64" }
  ]
}
```

The server checks the caller is a participant, device is active, target is one of the two participants, KeyPackage claim is conversation-bound, all returned target devices are active and claim replay returns the exact still-valid package set. The claim cannot be replayed for another conversation or requester device.

The existing `/mls/key-packages/{userId}/claims` route remains group-only. The legacy `/claim` endpoint must not be used as a DirectConversation authorization shortcut.

## 6. Direct MLS Commit

Request follows existing parsed Commit payload fields but omits all room IDs:

```json
{
  "epoch": 0,
  "clientOperationId": "opaque-id",
  "claimId": "claim-for-this-commit",
  "commit": "base64",
  "welcomes": [
    { "userId": "server-derived-or-validated-participant", "deviceId": "device-id", "welcome": "base64" }
  ],
  "changes": {
    "adds": [],
    "removes": [],
    "removeDevices": []
  }
}
```

The final wire shape should not accept a userId for a Welcome target unless the server confirms it is one of the pair and matches the KeyPackage claim. The client may send device identifiers for exact claim matching; the server resolves account ownership from devices.

Rules:
- account participants are immutable; `adds` and `removes` must be empty;
- first Commit must be base epoch 0 and result in epoch 1;
- first Commit must include a validated Welcome to at least one active device of the other participant;
- later commits may add a new device of either existing participant or remove only a server-recorded revoked device;
- every Welcome device must belong to one of the two participants, be active, and match the durable KeyPackage claim;
- duplicate/late exact operation replay returns the stored epoch; operation ID reused with different fingerprint returns 409;
- epoch compare-and-set, Commit, Welcome, claim settlement and DirectConversation activation are one transaction.

## 7. Direct MLS messages

The client submits encrypted MLS Application data and the usual clientMessageId. Server checks:
- authenticated active device;
- DirectConversation participant membership;
- state is active and MLS epoch > 0;
- MLS wire GroupID equals server-mapped `mls_room_id`;
- header epoch equals current persisted epoch;
- payload is a valid MLS application message;
- idempotency receipt is bound to conversation, account, device and clientMessageId;
- file attachments are rejected until a separate direct-file contract is approved.

The server stores only ciphertext and safe metadata. Existing FCM message push remains message-only and is not redesigned here.

## 8. Welcome and removal DTOs

Existing `GET /mls/welcomes` returns `roomId`; that generic route remains group/channel-only and must never return direct backing rows. Direct Welcome, removal and sync delivery use dedicated conversation-scoped native transport operations selected by `conversation_id`.

A transport-only envelope may carry the private backing `room_id` string from the authenticated server to the Rust transport so Rust can bind the Welcome/removal to its protected local mapping. This envelope is not an application DTO: it must be decoded inside Rust, never surfaced through Dart/FRB, logs, diagnostics, notifications or support exports. Dart receives only `conversationId` and safe status/message metadata.

Do not present a direct internal backing row as a group. Group DTOs retain `roomId` for group/channel compatibility; DirectConversation DTOs contain `conversationId` only.

## 9. Generic route guard matrix

Every legacy route below must explicitly require `kind IN ('group','channel')` before using room owner, capabilities, org settings or group membership semantics.

| Existing surface | Direct internal behavior |
|---|---|
| `POST /rooms` | remains group/channel only; never creates direct_internal |
| `GET /rooms/mine` | excludes direct_internal; personal chats come from /direct-conversations |
| `GET /rooms/search`, public join/discovery | excludes and rejects direct_internal |
| `/rooms/{id}/name`, `members`, `roles`, `capabilities`, `owner`, `settings`, `read` | reject direct_internal |
| `/rooms/{id}/join`, `requests`, `invites` | reject direct_internal |
| `/rooms/{id}/appearance`, `assets`, `stickers` | reject direct_internal |
| `/rooms/{id}/events`, event edit/redact | reject direct_internal; direct uses conversation-scoped routes |
| `/mls/groups/{id}/commits`, `messages`, `epoch`, commit list | group/channel only |
| `/mls/key-packages/{userId}/claims` | group/channel only |
| file reserve/upload/download with roomId | reject direct_internal until direct file contract exists |
| organization member removal/link revoke/quota | must not touch null-org direct rows |

The generic `lockRoomWriteAccess()` must return a dedicated `direct_conversation_required` result for direct_internal. Do not let null org_id flow into org lookup.

## 10. Resolver contract

Every direct route calls one shared transaction-aware resolver. It checks aggregate, pair, internal room kind, null org_id, exact two room_members, active device, lifecycle and purpose-specific state. It returns the internal room handle only to trusted server code and the authenticated native Rust transport envelope. No route may reimplement pair authorization ad hoc; no application/Dart DTO may contain the internal handle.

Use a consistent lock order across create, message, commit and device revoke. Device revoke must win or the concurrent operation must commit before revoke; no stale device may commit after revoke.

## 11. Error policy

- 401 unauthenticated/revoked device.
- 404 unknown and nonparticipant conversation IDs normalized together.
- 409 provisioning/not-ready, stale epoch, closed conversation, duplicate operation conflict.
- 400 malformed payload.
- 429 per-account/device/IP abuse limits.
- Do not reveal whether a peer account exists to an unauthenticated or unauthorized caller.
- Do not echo internal mls_room_id in errors.

## 12. Required route tests before merge

- Pair create concurrency (same pair, both orderings) creates one aggregate and one backing room.
- Caller cannot create self-chat or inject another participant.
- Nonparticipant cannot read, claim packages, read commits, send commits or messages.
- Generic group routes reject direct_internal, including legacy room ID supplied by a client.
- Direct route rejects group/channel IDs and forged conversation/MLS mapping.
- Org removal/link revocation does not remove direct participants.
- Device revoke races against KeyPackage claim, Commit, Welcome and message.
- KeyPackage claim cannot be replayed across conversations/devices.
- First Commit activates only after peer Welcome is durably stored.
- First message delivery and pending contact UI semantics remain unchanged.
- Calls API accepts conversationId only and resolves peer/devices server-side.
