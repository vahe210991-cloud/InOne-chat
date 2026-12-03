# InOne Calls — Call Control REST API and state machine draft

- **Дата:** 2026-12-03
- **Статус:** DRAFT; routes are proposals, not existing endpoints
- **Backend target:** canonical Engine B at `inone-development-archive-0.6.0/engine`
- **Scope:** Beta 1.0 personal calls only

## 1. Server invariants

Every request uses existing authenticated device context. Server derives account and device from auth middleware; never trusts account/device identity in request body.

Call creation is allowed only if:
- caller is an active member of the referenced room;
- room kind equals exactly `direct` (no aliases, fallback kinds or inferred DM);
- exactly two active account participants exist;
- caller is one of them;
- callee is derived as the other active account participant;
- all target devices are active, not revoked and registered to that callee account;
- caller has no conflicting active call under the proposed account/device concurrency policy.

Reject support, group, channel, archived, malformed, unresolved or unknown room types. Do not accept arbitrary `callee_account_id` from client.

At accept and every subsequent signaling/credential refresh: re-check call participant, selected device, device active/revoked status and canonical call state. A device revoked during a call cannot continue signaling or refresh TURN credentials.

## 2. Proposed REST contract

All routes below are logical proposals. Exact route naming, auth middleware and database identifiers must be reconciled with current Engine B before implementation.

| Method | Proposed route | Request | Success |
|---|---|---|---|
| POST | `/calls` | `room_id, media_type` + Idempotency-Key header | server call ID, ringing state, expiry, protocol version |
| GET | `/calls/{call_id}` | none | caller-visible canonical state and allowed device metadata |
| POST | `/calls/{call_id}/accept` | optional supported media capabilities | atomic accepted state and selected endpoint |
| POST | `/calls/{call_id}/decline` | optional reason enum | declined/terminal |
| POST | `/calls/{call_id}/cancel` | caller only | cancelled/terminal |
| POST | `/calls/{call_id}/end` | participant endpoint | ended/terminal |
| POST | `/calls/{call_id}/signaling-ticket` | requested scope only | one-time call/device-scoped ticket |
| POST | `/devices/me/call-identity/challenges` | key algorithm/version | enrollment challenge |
| POST | `/devices/me/call-identity` | public key + proof-of-possession | registered key version |
| POST | `/devices/me/call-identity/rotate` | new public key + proof | rotated key version |
| DELETE | `/devices/me/call-identity` | key version | revoked own key |
| PUT | `/devices/me/call-wakeup` | platform + PushKit token or FCM capability | registered wake-up target |
| DELETE | `/devices/me/call-wakeup` | registration ID | removed wake-up target |

Identity and wake-up routes are separate from existing biometric signing-key and message-push routes. They are proposals, not verified current endpoints.

### Create request

```json
{
  "room_id": "existing-room-opaque-id",
  "media_type": "audio_video"
}
```

No recipient account ID, device ID, participant list, server state or push token is accepted from client.

### Call response

```json
{
  "call_id": "256-bit-random-opaque-id",
  "state": "ringing",
  "media_type": "audio_video",
  "protocol_version": 1,
  "created_at": "server timestamp",
  "expires_at": "server timestamp"
}
```

Use cryptographically random opaque IDs; no embedded account, room or timestamp data. Do not assume existing database ID type; reconcile migration types before implementation.

## 3. PostgreSQL model proposal

Logical entities (names and FK types are provisional):
- `calls`: opaque call ID, room reference, caller/callee account references, caller device, selected callee device nullable, state, media intent, protocol version, created/updated/expiry/terminal timestamps, state version.
- `call_device_invitations`: call ID, target device ID, invitation state, wake-up delivery status, expiry, accepted/declined timestamp; unique(call_id, device_id).
- `call_identity_keys`: device/account reference, key version, algorithm, public key/JWK, status, created/rotated/revoked timestamps, attestation metadata; unique(device_id, key_version), at most one active key per device.
- `call_wakeup_registrations`: device, platform/provider, token hash/encrypted token storage per existing secret-handling conventions, status, timestamps; unique active registration policy.
- `call_idempotency`: account/device, operation, idempotency key hash, request fingerprint, response reference, expiry; unique(account_id, device_id, operation, key_hash).
- `call_events`: call ID, monotonic sequence, event type, actor device, safe metadata, created timestamp; no SDP/ICE secrets or content.
- `call_signaling_tickets`: token hash, call/device scope, expiry, consumed timestamp, audience/version.

Required indexes/constraints:
- active call lookup by account/device;
- unique invitation per call/device;
- one selected callee device per call;
- unique call sequence;
- unique idempotency tuple;
- active key uniqueness per device;
- expiry/retention indexes;
- constraints prevent terminal state resurrection.

Exact FK types, table naming, account model and migration placement must be confirmed against Engine B schema before SQL is authored. Do not ship a migration from this logical model alone.

## 4. State machine

```text
created -> ringing
ringing -> accepted | declined | cancelled | missed | busy
accepted -> connecting | failed | ended
connecting -> active | reconnecting | failed | ended
active -> reconnecting | ended | failed
reconnecting -> active | failed | ended

terminal: declined, cancelled, missed, busy, failed, ended
```

- `created` is transaction-internal; clients observe `ringing` only after call and invitation rows commit.
- Callee accept is atomic compare-and-set/row-locked. First valid device wins; other device invitations become answered_elsewhere.
- Caller cancel is valid only before accepted/connecting according to explicit policy; late cancel returns current canonical state.
- Timeout is server-owned and idempotent; expiry cannot be extended by client.
- Busy is server-calculated from authoritative active-call state, not client declaration.
- Network loss is not immediately terminal: active -> reconnecting with bounded grace window, then failed/ended.
- Terminal states are immutable; duplicate/late events return current terminal state and never resurrect call.
- End/revoke is idempotent and safe under retries.

## 5. Transition authorization

| Transition/action | Authorized actor | Server checks |
|---|---|---|
| Create | caller device | active auth, direct room, exact two accounts, membership, no busy conflict |
| Accept | invited callee device | device is invited/current/active, key valid, call ringing, not expired |
| Decline | invited callee device | same invitation/device checks |
| Cancel | originating caller device | caller endpoint, pre-accept state |
| End | selected participant endpoint | active selected endpoint, participant and state |
| Reconnect | selected endpoint | active call, endpoint identity, reconnect window, fresh handshake |
| Signaling | selected call endpoint | scoped ticket/session, current state, device not revoked, sequence and payload schema |
| Revoke | device/account security service | revoke key/device, invalidate tickets, close signaling and media authorization |

## 6. Idempotency, busy and errors

- Require Idempotency-Key for create/accept/decline/cancel/end and key registration/rotation.
- Store only hash of idempotency key; bind to account, device, operation and canonical request fingerprint.
- Same key + same request returns same result; same key + different request returns conflict.
- Suggested errors: `CALL_NOT_FOUND`, `CALL_EXPIRED`, `CALL_TERMINAL`, `CALL_BUSY`, `NOT_DIRECT_ROOM`, `NOT_CHAT_MEMBER`, `INVALID_PARTICIPANT_COUNT`, `DEVICE_REVOKED`, `DEVICE_NOT_INVITED`, `CALL_ALREADY_ACCEPTED`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `PROTOCOL_UNSUPPORTED`, `IDENTITY_KEY_REQUIRED`, `IDENTITY_VERIFICATION_FAILED`.
- Avoid revealing whether an unrelated account, room or call exists; normalize unauthorized/not-found where appropriate.
- Rate limit by account, device, IP/network and operation; add abuse budgets for repeated invites and failed key proofs.

## 7. WebSocket and transaction relationship

WebSocket never mutates canonical state by itself. Control events call the same transition service/transaction used by REST. SDP/ICE relay requires current call state and selected endpoints. On revocation, server denies new events, closes active socket and invalidates outstanding signaling ticket. See `CALLS-WEBSOCKET-SIGNALING-CONTRACT.md`.

## 8. Sequence diagrams

### Create and accept (multi-device callee)

```mermaid
sequenceDiagram
  participant A as Caller device
  participant API as Call Control
  participant DB as PostgreSQL
  participant Push as APNs/FCM
  participant B1 as Callee device 1
  participant B2 as Callee device 2
  A->>API: POST /calls (room_id, media_type)
  API->>DB: authorize direct room + create call/invitations
  DB-->>API: commit ringing
  API->>Push: opaque wake-up to B1/B2
  B1->>API: authenticated accept
  API->>DB: lock call; compare state; select B1
  DB-->>API: accepted; B2 answered_elsewhere
  API-->>B1: selected endpoint
  API-->>A: call.state accepted
```

### Identity handshake before media

```mermaid
sequenceDiagram
  participant A as Caller
  participant S as Authenticated signaling
  participant B as Callee
  A->>S: signed transcript (ephemeral key + DTLS fingerprint)
  S->>B: relay envelope
  B->>S: signed transcript + proof
  S->>A: relay envelope
  A->>A: verify peer identity/fingerprint
  B->>B: verify peer identity/fingerprint
  Note over A,B: Media gate opens only after mutual verification
```

## 9. Implementation gate

Before implementing routes or migration:
1. Re-read current Engine B schema, room participant query, auth middleware, device revocation and transaction helpers.
2. Map the exact existing IDs/types and route registration conventions.
3. Resolve call concurrency policy (one active call per account or per device) and timeout values.
4. Finalize OpenAPI and SQL constraints from verified source.
5. Review with backend/security owners.


---

## Source reconciliation addendum — 2026-12-03 (P0 BLOCKED)

The `room_id` contract above is a conceptual placeholder and is **not implementable against current Engine B**. The current database and `POST /rooms` route accept only `group` and `channel`; the room table is organization-bound and creation runs `orgGate()` for each member. Flutter's mapper recognizing the string `direct` is presentation mapping only and does not prove server support.

Do not accept a two-member group as a direct chat. Do not infer directness from member count, room title, client-supplied kind or MLS group ID. Do not create a `direct` room migration until the personal-chat domain is traced and its ownership model is approved.

**Required contract change:** the final Calls create request must use the authoritative personal conversation identifier, not assume `room_id`. Server derives the other account from server-owned conversation membership, verifies exactly two active account participants, confirms caller membership and rejects group/channel/support/unknown entities. Client cannot supply callee account or device IDs.

Other verified source constraints:
- REST auth can reuse Engine B `authed(req)` (Bearer token → token/device binding → active non-revoked device), but a future WebSocket must use a short-lived call/device-scoped ticket and re-check revocation.
- Existing `PUT /sendToDevice/{type}/{txn}` is not a general Calls transport: cross-account delivery is restricted by approved organization or active org-link membership. Existing `GET /sync` is queue polling, not WebSocket signaling.
- Existing PostgreSQL store exposes `inTransaction()` and row-lock/CAS patterns. Calls schema must be a new migration after 0035, but exact FK types and indexes depend on the resolved direct-conversation domain.
- Device revocation currently clears device keys, MLS packages/welcomes, inbox and push registrations/deliveries; it has no Call Identity, call-ticket, invitation, socket or media cleanup. Calls must extend the revoke transaction and durable revocation fan-out.

**Gate:** SRC-CALL-01/02 are P0. Keep all REST/SQL contracts provisional until the personal direct-chat source trace or owner-approved domain decision is complete. See `CALLS-ENGINE-B-FLUTTER-SOURCE-RECONCILIATION.md`.

## Owner-approved DirectConversation integration — 2026-12-03

The owner approved Option C. The earlier conceptual `POST /calls { room_id }` request above is superseded and must not be implemented.

**Final Calls domain identifier:** `conversation_id` from the first-class DirectConversation aggregate. Calls must never accept a generic `room_id`, internal `mls_room_id`, group ID, peer account ID or peer device ID from the client.

The Call Control resolver must:
1. authorize the authenticated caller account/device against the DirectConversation aggregate;
2. verify active lifecycle and approved contact/block policy;
3. resolve the immutable peer account server-side;
4. verify the caller and peer device eligibility;
5. return no internal MLS room handle to the Calls service unless a separately documented cryptographic handshake explicitly requires a non-authoritative opaque binding.

Use `POST /calls { conversation_id, media_type }` as the revised proposal. Exact field casing and endpoint versioning are to be aligned with the DirectConversation API spec before OpenAPI freeze.

See `CALLS-DIRECT-CONVERSATION-API-SPEC.md` and `CALLS-DIRECT-CONVERSATION-IMPLEMENTATION-ADR.md`. No Calls production endpoint is implemented.
