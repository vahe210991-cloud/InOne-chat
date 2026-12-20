# InOne Calls — verified current Engine B API contract

- Audit date: 2026-12-19
- Source branch: `main`
- Source SHA: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Canonical runtime: `inone-development-archive-0.6.0/engine`
- Status: **verified source snapshot; incomplete for approved Beta 1.0 Calls**
- This document describes only behavior present in the cited source. It does not turn missing draft operations into implemented routes.

## Authentication and authorization observed

All listed routes require the existing authenticated session via `authed(req)`. The session resolves an account and device ID, but the call handlers pass the account ID to call storage operations. The current call data model, transitions and signals are therefore account-scoped, not device-scoped.

Call creation validates that the room is an individual conversation with exactly two active members and that both participants retain membership/access. Call reads and transitions re-check membership and organization/purge access. These are useful account/resource checks, but they do not prove which device is operating the call or authenticate the remote DTLS peer.

## Existing routes

| Method | Route | Request | Current response / behavior |
|---|---|---|---|
| GET | `/calls/incoming` | No body | `{ calls: [...] }`; up to five ringing calls for the authenticated callee account, with static STUN configuration |
| POST | `/calls` | `{ roomId, media: "audio", clientCallId }` | 201 for a new call, 200 for idempotent replay; returns call fields and `iceServers` |
| GET | `/calls/{callId}` | No body | `{ call }` if the authenticated account is a participant with current room access |
| POST | `/calls/{callId}/answer` | Empty JSON body accepted by current Flutter repository | `{ call }`; only the callee can answer a ringing call |
| POST | `/calls/{callId}/decline` | Empty JSON body | `{ call }`; only the callee can decline a ringing call |
| POST | `/calls/{callId}/end` | Empty JSON body | `{ call }`; either participant can end a ringing or connecting call |
| POST | `/calls/{callId}/signals` | `{ signal }` | `{ sequence }`; appends an authenticated account-scoped offer, answer or ICE event |
| GET | `/calls/{callId}/signals?after={sequence}` | Non-negative integer cursor | `{ call, signals: [...] }`; returns up to 100 signals from the other account |

There is no separate `cancel` route. The current `end` transition can terminate a ringing call, but the API does not distinguish outgoing cancellation from ending a connecting call.

## Validation and limits observed

### Create

- `roomId` must be a non-empty string.
- `media` must equal `audio`; video is rejected.
- `clientCallId` must match `^[A-Za-z0-9_-]{16,64}$`.
- Server-generated `callId` is 16 random bytes encoded as hex.
- Ringing expiry is 45 seconds.
- Idempotency is unique per caller account and clientCallId.
- Only one active call per participant account is allowed by the PostgreSQL active-participant table.

### State transitions

- New call: `ringing`.
- Callee answer: `ringing -> connecting`; connecting expiry is extended to four hours.
- Callee decline: `ringing -> declined`.
- Either participant end: `ringing|connecting -> ended`.
- Expiry: `ringing|connecting -> expired`.
- The persisted state constraint does not include `active`, `reconnecting` or `failed`. There is no server-side transition from connecting to active or reconnecting.

### Signaling

- Supported signal types: `offer`, `answer`, `ice`.
- Serialized signal size limit: 16 KiB.
- SDP length: 1..12,000 characters.
- ICE candidate length: 1..4,096 characters.
- Optional `sdpMid`: at most 256 characters.
- Optional `sdpMLineIndex`: integer 0..65,535.
- Offer is restricted to the caller account; answer to the callee account.
- Sequence is monotonic per call; at most 128 signals are accepted.
- Signal reads return only the other account's signals after the supplied cursor.

### Rate limits

The handlers apply the configured account-level limits for call creation, incoming-call reads and signaling. The inspected call handlers do not apply a device-level or network-level rate limit, and transition actions do not have a dedicated call-action rate limit.

## Persistence and delivery observed

Migration `0046-beta1-six-mobile-flows.sql` creates:

- `calls(call_id, room_id, caller_id, callee_id, media, state, client_call_id, created_at, expires_at, ended_at)`
- `active_call_participants(user_id, call_id)`
- `call_signals(call_id, sequence, sender_id, signal, created_at)`

The schema contains no caller-device or callee-device binding and no call identity/fingerprint transcript fields. Signal sender is an account ID, not a device ID.

Call state notifications are enqueued to the existing per-device inbox stream `calls` for each active device belonging to the two accounts. This is not a dedicated APNs PushKit/VoIP or Android call wake-up adapter. The current Flutter client retrieves signaling by REST polling; no authenticated WebSocket call channel is implemented in this runtime.

The current response advertises only the public Google STUN server. No short-lived TURN credential contract is returned by these routes.

## Error behavior observed

- 401: missing/invalid authenticated session.
- 400: malformed create request, non-direct room, malformed signal or cursor.
- 403: membership failure or invalid signal sender role.
- 404: call not found or not visible to the authenticated account.
- 409: idempotency conflict, busy participant or invalid state.
- 410: call expired.
- 429: account rate limit or signal limit.
- 200/201: successful read/write or idempotent replay.

Error responses are not yet normalized to the complete stable error-code set in the draft API contract.

## Gaps against approved Beta 1.0 scope

| Area | Current source | Required work |
|---|---|---|
| Media | Audio only | Audio and video 1:1 |
| Identity | Account-scoped calls | Authenticated caller and recipient device binding; device revocation |
| E2EE | No signed DTLS fingerprint transcript | Dedicated call identity key and signed call-context binding; replay/MITM/downgrade protection |
| State | Ringing/connecting/ended/declined/expired | Explicit active/reconnecting/failed lifecycle and cleanup semantics |
| Signaling | REST polling | Approved authenticated transport contract; WebSocket remains planned, not implemented |
| Multi-device | Notifications to all active devices; account-level accept | Atomic first-valid-device accept and answered-elsewhere state, bound to exact device |
| Wake-up | Existing inbox queue | Dedicated iOS PushKit/APNs and Android call wake-up adapters |
| ICE/TURN | Public STUN only | Owned STUN/TURN policy and scoped short-lived TURN credentials |
| Rate limiting | Account-level create/incoming/signals | Device/network limits and action-specific abuse controls |
| Observability | Call activity and inbox events | Safe call telemetry, no SDP/ICE secrets or key material |

## Recovery-branch guard is not part of this contract

The recovery branch currently adds `CALLS_IDENTITY_BINDING_READY = false` and blanket `503 call_security_not_ready` responses. That code is absent from the live-main source snapshot above. It is a branch-only containment change, not a valid API contract or an accepted product solution. It must be replaced by per-call/per-device identity validation. Simply removing it without implementing the secure replacement would expose unverified media.

## Source locations

- Routes and request validation: `inone-development-archive-0.6.0/engine/src/server.js`, call route dispatcher around lines 1922–2070.
- Per-device inbox notifications: same file, `notifyCallDevices` around lines 790–810.
- PostgreSQL call state and signaling: `inone-development-archive-0.6.0/engine/src/store.js`, call methods around lines 3302–3480.
- In-memory parity: `inone-development-archive-0.6.0/engine/src/store-memory.js`, call methods around lines 2048 onward.
- Schema: `inone-development-archive-0.6.0/engine/migrations/0046-beta1-six-mobile-flows.sql`.
- Flutter repository: `mobile/lib/core/data/inone_repositories.dart`, call methods around lines 180–252.
- Call screen and current branch gate: `mobile/lib/ui_dart_source/screens/main/inone_audio_call_screen.dart`.

## Acceptance status

This is a verified inventory of the current source contract, not acceptance of the Calls feature. Per-device authorization, call identity, DTLS binding, signaling security, video, native platform lifecycle, push wake-up, TURN and physical-device acceptance remain NOT IMPLEMENTED or NOT RUN. The independent cryptographic review remains required before media-security acceptance.
