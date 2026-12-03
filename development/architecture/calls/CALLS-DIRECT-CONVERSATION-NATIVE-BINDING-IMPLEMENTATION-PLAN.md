# DirectConversation native binding implementation plan

- Date: 2026-12-03
- Status: implementation blueprint only; production implementation not authorized
- Basis: stages 10–12, DirectConversation ADR Option C, FFI v2 contract and native binding transport threat model

## 1. Decision and verified feasibility

The canonical Rust MLS client already owns:
- a native `ureq` agent;
- the access/refresh token pair and serialized token rotation;
- a SQLCipher connection shared with OpenMLS storage;
- the current OpenMLS random provider;
- the active account/device identity.

The FFI session-adoption and resume paths construct the native agent with redirects disabled. The DirectConversation binding request can therefore be performed inside the existing Rust client without using the Dart `ApiClient` or returning the private value through FRB.

### Identifier invariant

The private backend value is the opaque TEXT `rooms.room_id` backing identifier (stored in the proposed aggregate as `mls_room_id`). The current canonical client calls:

`GroupId::from_slice(room_id.as_bytes())`

for group creation, restore and reload, and checks the Welcome GroupID against the same server room ID. Thus the exact UTF-8 bytes of the private backing room ID are the OpenMLS GroupID in the current implementation. Do not invent a second binary identifier or transform the string.

## 2. Target request flow

1. Dart calls a public DirectConversation FFI operation with `conversation_id` only.
2. Rust checks the active session and account/device scope.
3. Rust looks up the protected local binding. If valid, it uses the mapping internally.
4. If missing, Rust creates a fresh 32-byte nonce using the verified native MLS random provider.
5. Rust sends `GET /native/direct-conversations/{conversation_id}/binding` through the existing `ureq` agent, with bearer token, nonce header, optional known-version header and no-store request header.
6. Server derives account/device from the access token, checks active device and DirectConversation membership, resolves the immutable private backing room ID and returns the native-only response envelope.
7. Rust consumes a bounded response directly from the HTTP reader, validates protocol/version/conversation/nonce/time/lifecycle/room-ID format and local binding consistency.
8. Rust persists the mapping in the existing SQLCipher database and proceeds with native MLS operations.
9. The FFI returns only a safe DirectConversation status or public conversation DTO. The backing room ID never appears in an FFI value, Dart model, error or log.

No request/response body is routed through Flutter. No generic room API is used.

## 3. Planned source changes (not applied)

### Rust MLS client

Target file:
`inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`

Planned components:
- Private response type, e.g. `DirectBindingEnvelope`, with strict deserialization and no `Debug` implementation. The private field is `backingRoomId: String`; it is not an FFI type.
- Private typed error enum with stable safe variants; do not store or format raw HTTP bodies or MLS errors.
- A dedicated `call_direct_binding_once` path that:
  - uses the existing native `ureq::Agent` and current access token;
  - rejects redirects (existing adopted/resumed agent is configured with redirects disabled);
  - enforces a strict response byte limit and expected JSON content type;
  - checks no-store response headers;
  - discards error bodies, extracting only an allowlisted error code from a small bounded buffer when needed to preserve the existing `token_expired` refresh flow;
  - never returns raw response text in an error.
- A wrapper that serializes with `renew()` and retries once on `token_expired`, without exposing the refresh token.
- Native nonce generation using the existing MLS random provider after confirming its CSPRNG/entropy contract.
- A resolver that validates the envelope and local mapping, then keeps `backing_room_id` private.
- DirectConversation operations that take `conversation_id` and resolve the private backing room internally. Do not add an FFI method that returns the binding itself.

### Local SQLCipher store

Target file:
`inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`

Proposed logical table:

```sql
CREATE TABLE client_direct_conversation_bindings (
  conversation_id TEXT PRIMARY KEY,
  backing_room_id TEXT NOT NULL UNIQUE,
  account_scope TEXT NOT NULL,
  binding_version INTEGER NOT NULL,
  lifecycle_state TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
```

This is a design shape only. Before writing SQL, verify:
- whether the current schema migration mechanism can add this table without breaking existing encrypted databases;
- how OpenMLS storage writes, `client_rooms`, Welcome receipt and mapping can share one SQLite transaction;
- account/device scoping and logout/account-switch cleanup;
- migration/restart behavior when the key is missing or the DB is corrupt.

Never silently overwrite an existing `conversation_id → backing_room_id` mapping. Never recreate a new MLS group after mapping loss.

### Rust FFI and Dart boundary

Target files:
- `mobile/rust/src/api/session.rs`
- `mobile/lib/core/mls/mls_session_bridge.dart`
- `mobile/lib/core/mls/rust_mls_session_bridge.dart`
- `mobile/tool/frb_ci.mjs`

Planned contract:
- Direct methods accept `conversation_id` as the only conversation selector.
- DTOs carry `conversation_id`, event IDs, message metadata and safe status only.
- The private binding envelope and private backing room ID are not FRB-exported types, arguments or results.
- Existing group methods and DTOs remain group/channel-only.
- Global sync, Welcome processing, outbox and device-removal flows must be explicitly split so legacy group methods cannot enumerate or serialize DirectConversation backing rooms.

Do not add DirectConversation to the current global `Client::sync()` path and then filter the Dart output. Scope separation must occur inside Rust before generic serialization.

### Engine B route and resolver

Target files:
- `inone-development-archive-0.6.0/engine/src/server.js`
- `inone-development-archive-0.6.0/engine/src/store.js`
- dedicated DirectConversation route/store modules if the repository's current architecture supports them.

Planned route:
`GET /native/direct-conversations/{conversation_id}/binding`

Requirements:
- use the existing `authed(req)` identity derived from the bearer token;
- lock/revalidate the active device in the same transaction/lock order as the DirectConversation resolver;
- normalize inaccessible and nonexistent conversations;
- return the private backing room ID only in the native transport envelope;
- enforce no-store and exclude response bodies from application/proxy/APM logs;
- reject generic group route access to `direct_internal`;
- serialize against device revocation so a revocation that wins cannot be followed by a binding response.

The current `authed()` plus `revokeDevice()` orchestration is not yet a single transaction. The new route must not rely on the current check alone; its transaction and lock order need a dedicated review.

## 4. Test plan to be implemented after authorization

### Rust unit/integration
- nonce generation and exact one-time response matching;
- malformed, duplicate-key, oversized, expired, future, wrong-version and wrong-conversation responses;
- unknown JSON fields and invalid backing room ID format/length;
- error body containing a sentinel backing room ID never reaches errors/logs/FFI;
- token expiry refreshes and retries once without routing through Dart;
- redirects are rejected and Authorization is never forwarded;
- mapping conflict, stale version, cross-account/device scope and corrupted SQLCipher DB fail closed;
- crash/restart atomicity for mapping plus MLS group/Welcome state;
- logout/account switch clears in-memory binding state.

### Engine B
- participant and active-device authorization;
- nonparticipant and revoked-device access denied with normalized responses;
- request-supplied account/device/backing IDs are ignored or rejected;
- no-store response and no body capture;
- binding retrieval races against device revocation, DirectConversation close and mapping conflict;
- generic room/MLS routes reject the private backing row.

### Boundary and CI
- sentinel backing room ID absent from FRB signatures, generated Dart, DTO fixtures, logs, diagnostics, crash fixtures and support exports;
- group API behavior remains compatible;
- generated FRB artifacts are produced and inspected for the exact implementation SHA;
- Rust, Dart, Android and iOS validation runs after implementation is believed complete.

No tests are claimed by this blueprint.

## 5. TLS, randomness and operational gates

- Locked `ureq 2.12.1` dependency graph uses rustls and `webpki-roots`; this is not proof of platform trust-store integration. Verify root set and update policy on iOS/Android.
- Confirm the existing Rust MLS random provider uses a suitable CSPRNG for a 32-byte nonce.
- Do not add dependencies or custom certificate pinning/cryptography without separate review.
- Verify deployment CDN/proxy/APM/access-log body-capture exclusions; repository code cannot prove external configuration.

## 6. Explicit non-authorization

This blueprint does not authorize:
- production Rust, Dart or backend code changes;
- schema or migration changes;
- dependency updates;
- workflow, secret, infrastructure or deployment changes;
- DirectConversation or Calls feature activation.

DirectConversation remains disabled. WBS v1.1 and global readiness remain unchanged. E2EE is not proven by this blueprint.
