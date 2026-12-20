# InOne Calls — authenticated WebSocket signaling contract

- **Дата:** 2026-12-03
- **Статус:** Draft; not an implemented endpoint/protocol
- **Scope:** Beta 1.0 1:1 P2P signaling

## 1. Connection and authentication

Proposed endpoint: `wss://<InOne-host>/calls/signaling`. Exact host/path and WebSocket library are selected only after Engine B route/upgrade integration review.

- Require TLS; reject cleartext.
- Do not put access tokens, signaling tickets or secrets in URL/query strings.
- Preferred authentication: short-lived, single-use ticket issued by authenticated REST operation and scoped to exactly one call, one device, one account, one role, protocol version and expiry. Send ticket in a dedicated Authorization header (not URL); hash at rest; consume atomically on successful upgrade.
- Ticket lifetime proposal: 30–60 seconds, single use. Final TTL follows measured connection setup and threat review.
- Enforce Origin policy where applicable, connection limits and authentication deadline. Close unauthenticated upgrades promptly.
- Bind socket identity from validated ticket and existing active device record; ignore client-supplied account/device identity.
- Re-check device and call authorization on every event and on reconnect. Revocation closes the socket and invalidates ticket.

## 2. Envelope

Every client event uses a strict typed envelope:

```json
{
  "v": 1,
  "call_id": "opaque-call-id",
  "type": "rtc.offer",
  "seq": 12,
  "event_id": "random-opaque-event-id",
  "sent_at": "client timestamp",
  "expires_at": "server-bounded expiry",
  "payload": {}
}
```

Server derives sender account/device from authenticated connection. Client fields cannot override identity. Server assigns authoritative sequence/received timestamp and canonical state version. Use per-direction sequence space or event ID dedup with monotonic ordering; define one consistent model before implementation.

Strict validation:
- maximum envelope and SDP payload size; separate tighter ICE candidate cap;
- allowlisted event types and versioned payload schemas;
- reject unknown fields where they affect security decisions;
- validate SDP type, ICE candidate fields, ufrag/mid/index lengths and candidate count;
- never accept client-defined recipient IDs or arbitrary room/call binding;
- no arbitrary JSON passthrough or binary opaque event.

## 3. Event contract

| Type | Direction | Purpose | Rules |
|---|---|---|---|
| `call.state` | server → endpoints | canonical state/version | server-only |
| `call.invite` | server → invited device | wake-connected invitation | only invited active devices |
| `rtc.offer` | selected caller → selected callee | SDP offer relay | accepted/connecting state only |
| `rtc.answer` | selected callee → selected caller | SDP answer relay | offer exists; once per negotiation revision |
| `rtc.ice` | selected endpoint ↔ peer | ICE candidate relay | bounded count, ordering, negotiation generation |
| `rtc.ice_restart` | selected endpoint → peer via server | ICE restart request/offer revision | active/reconnecting only |
| `call.reconnect` | endpoint → server | rejoin signaling after transport loss | active reconnect grace and fresh ticket |
| `call.error` | server → endpoint | typed non-sensitive failure | no secrets/stack traces |

Accept/decline/cancel/end are Call Control transitions via REST or a typed WS command that invokes the same server transition service. Do not create a second independent state machine in the socket handler.

## 4. Replay, ordering and reconnect

- Each event has unique opaque event ID and monotonically increasing sender sequence scoped to call + device + negotiation generation.
- Server stores or caches replay window with bounded retention; duplicates are idempotently ignored or return prior result.
- Expired event, old sequence, unknown generation, terminal call or unselected device is rejected.
- Reconnect requires a fresh single-use ticket and current server call state; old socket cannot be resumed by bearerless client claim.
- ICE restart increments negotiation generation; candidates from prior generation are discarded.
- State snapshots are fetched from Call Control after reconnect; socket history is not canonical state.
- Bounded reconnect attempts and grace timeout; server ends call after policy expiry.

## 5. Server authorization for every relay

Before relaying each event, verify:
1. ticket/session is valid and not consumed/revoked/expired;
2. call exists and is non-terminal;
3. sender device is still active and bound to account;
4. sender is the selected caller or selected callee device;
5. recipient is the other selected endpoint, not a client-supplied destination;
6. event is valid for current state and negotiation generation;
7. sequence/replay, payload size, rate and schema constraints pass.

Support rooms, group rooms, conference sessions and third-party peers are out of scope and rejected.

## 6. Rate limits and resource controls

Proposed initial ceilings for implementation sizing only; tune from measured traffic:
- 1 active signaling socket per selected device per call;
- max 2 simultaneous call signaling sessions per device (including reconnect overlap);
- max 60 signaling messages/minute/device, with separate burst allowance for ICE;
- max 256 ICE candidates per negotiation generation;
- max SDP 64 KiB, envelope 96 KiB; confirm SDK SDP sizes before freezing;
- bounded queue/backpressure and close slow consumers;
- per-account call creation, failed handshake, ticket mint and invite fan-out budgets.

These are proposal values, not production settings. Load tests and abuse review must validate them.

## 7. Privacy and observability

Allowed logs: opaque call ID, account/device internal references under access control, event type, state version, byte count, latency, error code and aggregate network stats.

Forbidden: access tokens, signaling tickets, SDP bodies, ICE passwords/credentials, full candidate addresses unless separately approved, DTLS private material, ECDH secrets, media keys, audio/video, chat content.

Do not persist full SDP/ICE by default. If short-lived diagnostics are necessary, use explicit redaction, access control and retention approval.

## 8. Error and close codes

Machine-readable errors: `AUTH_REQUIRED`, `TICKET_INVALID`, `TICKET_EXPIRED`, `DEVICE_REVOKED`, `CALL_NOT_FOUND`, `CALL_TERMINAL`, `ENDPOINT_NOT_SELECTED`, `EVENT_REPLAYED`, `SEQUENCE_INVALID`, `NEGOTIATION_STALE`, `PAYLOAD_TOO_LARGE`, `EVENT_NOT_ALLOWED`, `RATE_LIMITED`, `PROTOCOL_UNSUPPORTED`.

Use standard WebSocket close codes where possible; never expose internal stack traces or database details.

## 9. Acceptance

- OpenAPI ticket endpoint and AsyncAPI/JSON Schema event definitions are versioned.
- Auth/revoke/replay/order/size/rate tests pass on exact SHA.
- A third device and a group/support room cannot inject or receive signaling.
- Signaling server cannot alter a peer transcript without signature verification failure.
- Existing message push and chat WebSocket behavior, if any, remain unchanged.


---

## Engine B source reconciliation addendum — 2026-12-03

No WebSocket upgrade handler or WebSocket server dependency exists in canonical Engine B's reviewed HTTP server/package. Existing `GET /sync` drains durable device queues; existing `PUT /sendToDevice/{type}/{txn}` queues device messages with idempotency, but cross-account delivery is gated by approved organization or active organization link. Neither is an authenticated Calls WebSocket implementation.

The inbox stream constraint currently allows only `to_device`, `security`, `device_list` and `room`; there is no Calls-specific stream. Do not widen the generic inbox or reuse message events as SDP/ICE transport. A new WS service/upgrade handler, short-lived call/device-scoped single-use ticket, strict event schema, monotonic per-call sequence, byte/rate limits, active-device revalidation, terminal-state enforcement and revoke-driven socket close are new components.

**P0 dependency:** call authorization cannot be finalized until the backend personal direct-conversation domain is identified/approved. The current room model only supports organization-bound group/channel entities.

## DirectConversation owner decision integration — 2026-12-03

The owner approved Option C. WebSocket signaling tickets and every signaling frame must be scoped to `call_id` plus the canonical `conversation_id`; clients do not send or choose a backing `room_id` / `mls_room_id` as authorization.

At ticket issuance, WebSocket upgrade and every state-changing signaling action, the server revalidates:
- call participant is one of the two immutable DirectConversation participants;
- authenticated device belongs to that account and is active/not revoked;
- DirectConversation lifecycle and call state permit the operation;
- current contact/block/call-eligibility policy permits the operation.

The signaling service resolves the peer and device endpoint from server-owned conversation and device records. The MLS backing identifier is not a substitute for call identity or authorization. Pending first-contact call eligibility remains unresolved and must fail closed until the owner policy is approved.

See `CALLS-DIRECT-CONVERSATION-API-SPEC.md`. This addendum does not implement WebSocket routes or change existing message push.
