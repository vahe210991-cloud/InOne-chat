# InOne Calls Beta 1.0 — Native auth/transport source audit, stage 12

Date: 2026-12-03  
Branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`  
Status: read-only source audit. No code, schema, migration, dependency, workflow, secret or infrastructure changes. No tests/builds run.

## 1. Result

**The existing Rust client is a viable foundation for the native-only binding request.** It already owns an authenticated HTTP client, the current access/refresh token pair, token rotation and the encrypted session store. The binding response can be consumed inside Rust without passing through Dart.

This is a source-level feasibility finding, not an implementation approval or proof that the new route is secure.

## 2. Verified source facts

### Identifier mapping verified in the canonical MLS client

- `Client::create_room(room_id)` calls `MlsGroup::new_with_group_id(..., GroupId::from_slice(room_id.as_bytes()), ...)`.
- Session restore and group reload use the same `GroupId::from_slice(room_id.as_bytes())` conversion.
- Welcome processing converts the actual MLS GroupID bytes back to a string and compares it with the server `room_id`.

Therefore, in the current implementation, the private server backing `rooms.room_id` string is intentionally also the byte representation used for the OpenMLS GroupID. It is not a separate binary identifier returned by the backend. The native transport response must carry the exact opaque string as `backingRoomId`; Rust validates it and the existing MLS adapter performs the byte conversion. Preserve it byte-for-byte.

### Native Rust authentication and HTTP

- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`
  - `Client` owns `base`, `SessionTokens`, authenticated `ureq::Agent`, `user_id`, `device_id` and the SQLCipher connection.
  - `connect_with_session()` validates the API base URL as HTTPS (loopback HTTP only in debug) and constructs `ureq::AgentBuilder::new().redirects(0)`.
  - `resume_with_session()` uses the same redirect-disabled native agent.
  - `Client::call_once()` clones the current access token into a `Zeroizing` value and makes the authenticated request from Rust.
  - `Client::call()` recognizes `token_expired`, rotates the token through `renew()` and retries once.
  - `renew()` serializes refresh-token rotation, persists the replacement pair in the encrypted SQLCipher database, then replaces the in-memory pair.
  - Existing Rust MLS random-provider calls use `self.provider.rand().random_array/random_vec`; a suitable 32-byte nonce can be generated natively after confirming the pinned provider's entropy guarantees.
- `mobile/rust/src/api/session.rs`
  - `MlsSession` owns the Rust `Client` behind a mutex and serializes operations.
  - `open_session()` adopts the Flutter-issued session through `connect_with_session()`; `resume_session()` restores it from Rust-protected storage.
  - `access_token_snapshot()` and `refresh_session()` expose only the short-lived access token through FFI for ordinary Flutter API calls. The native binding request does not need to call these methods or return a token to Dart.
- `mobile/lib/core/network/api_client.dart`
  - The ordinary application HTTP client is Dart `package:http`; it materializes response bodies in Dart. It must not be used for the private binding route.
- `mobile/lib/core/mls/rust_mls_session_bridge.dart`
  - The bridge calls Rust session methods through generated bindings; no native DirectConversation binding method exists yet.

### Server-side device authentication

- `inone-development-archive-0.6.0/engine/src/server.js`
  - `authed(req)` resolves the bearer access token to a device key, loads the device record and returns it only when the device is not revoked.
  - The account and device identity are therefore server-derived from the token/device record, not trusted from a client-supplied user/device field.
  - The server checks access-token expiry before route dispatch and returns the stable `token_expired` code.
  - No DirectConversation binding route exists in the reviewed source.
- `inone-development-archive-0.6.0/engine/src/store.js`
  - Access-token lookup is backed by token hashes and device-key records.
  - Current `revokeDevice()` orchestration in `server.js` calls device revocation, push-token deletion, KeyPackage cleanup and MLS removal scheduling as separate store operations. It is not a single transaction.

### Locked TLS dependency facts

- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/Cargo.toml` declares `ureq = { version = "2", features = ["json"] }`.
- The checked-in MLS client lockfile pins `ureq 2.12.1` and includes `rustls` and `webpki-roots 0.26.11`.
- The source does not configure a custom certificate verifier. The locked dependency graph indicates bundled WebPKI roots; it does **not** prove integration with the iOS/Android platform trust store. Root update and platform behavior require explicit review.
- The native session agent disables redirects in the FFI session-adoption/resume path. The new endpoint must use that existing agent and must never forward Authorization to a redirected origin.

## 3. Critical implementation hazards

1. **Do not use the generic `request()` error path for this route.** It reads an HTTP error body into a string and returns it in the error. A private backing room ID echoed in an error body could then flow into FFI error text or diagnostics.
2. **Do not use generic `Client::call()` without a reviewed wrapper.** It is useful for token refresh, but it delegates to the body-echoing generic request helper. Add a dedicated binding call that:
   - preserves the same token-expiry/refresh behavior;
   - parses only an allowlisted stable error code;
   - discards and never formats the error body;
   - bounds response bytes and validates content type/schema;
   - returns a private Rust-only binding type.
3. **Do not route through Dart `ApiClient`.** It materializes response JSON in Dart and violates the boundary.
4. **Serialize binding resolution with session lifecycle.** The current `MlsSession` mutex helps serialize native calls, but logout/account-switch cancellation and stale in-flight response handling still need explicit design and tests.
5. **Close the revocation race.** Current `authed()` and `revokeDevice()` are not one shared transaction. The new binding route must revalidate/lock the active device in the same transaction/lock order as DirectConversation authorization, or otherwise prove that a revoked device cannot receive a binding after revocation wins.
6. **Do not claim platform trust-store use.** Verify the current rustls/WebPKI root configuration and update policy on Android and iOS. No custom certificate pinning or home-grown transport cryptography is recommended by this audit.

## 4. Design recommendation

Keep the proposed read-only route:

`GET /native/direct-conversations/{conversation_id}/binding`

Use:
- the existing Rust-owned `ureq` agent from the adopted/resumed MLS client;
- the current access token from the Rust token store, with the existing serialized refresh path;
- a fresh 32-byte nonce from the verified native random provider, sent in a dedicated request header (never query string);
- strict response parsing into a private Rust struct, never a generic `serde_json::Value` that can be debug-printed;
- safe error enums and a body-discarding HTTP error path;
- a transactionally revalidated active device and DirectConversation mapping;
- no-store response headers and infrastructure log/cache exclusions.

The response's private backing room ID must be passed directly from the private Rust resolver to the MLS client and protected native mapping store. The current client constructs OpenMLS `GroupId` from `backing_room_id.as_bytes()`. No FFI return value contains it.

## 5. Remaining evidence

- Verify exact `ureq` TLS root behavior on supported Android/iOS targets and the update mechanism.
- Verify the cryptographic random provider's entropy source and use it for the 32-byte request nonce.
- Design and test revocation-vs-binding transaction/lock order.
- Verify SQLCipher atomicity for binding plus MLS group/Welcome state.
- Add a body-discarding typed HTTP request path and sentinel leak tests only after implementation authorization.
- Verify proxy/CDN/APM/access-log configuration in the actual deployment environment.

## 6. Validation and boundaries

- Read-only inspection of Rust FFI/session, canonical Rust MLS client, lockfile, Dart API client, server auth middleware and store methods.
- No tests, builds, migrations, dependency updates or deployment checks run.
- DirectConversation remains disabled.
- Production implementation remains unauthorized.
- PR #211 untouched; WBS v1.1 and global readiness unchanged.
- E2EE is not proven.
