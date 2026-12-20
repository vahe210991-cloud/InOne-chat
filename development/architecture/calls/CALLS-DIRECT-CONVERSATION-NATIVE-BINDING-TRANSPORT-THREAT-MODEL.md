# DirectConversation native binding transport and threat model

- Date: 2026-12-03
- Status: design proposal for owner/security review; no implementation authorization
- Scope: delivery of the private MLS backing identifier from Engine B to the native Rust MLS boundary
- Public selector: `conversation_id`
- Private value: server-side `mls_room_id` / `rooms.room_id` string; the current MLS client constructs OpenMLS `GroupId` from its UTF-8 bytes
- Depends on: DirectConversation ADR Option C, REST API contract, MLS lifecycle contract, Rust↔Dart FFI v2

## 1. Security objective and hard boundary

The server must let the authenticated native Rust MLS client resolve the private backing `rooms.room_id` string for a DirectConversation without exposing that value to the application/Dart layer. In the current canonical client, that exact string's UTF-8 bytes are used as the OpenMLS `GroupId`.

The required path is:

`Flutter UI → FFI(conversation_id) → Rust native transport → authenticated Engine B route → Rust resolver/store → native MLS operation`

The private backing room identifier may exist in:
- the Engine B database and trusted server-side service memory;
- the TLS-protected response body delivered to the native Rust transport;
- short-lived Rust memory during validation and MLS operations;
- the protected native SQLCipher mapping store.

It must not exist in:
- Dart arguments, return values, DTOs, JSON models or generated FRB signatures;
- Flutter HTTP response objects or application interceptors;
- notification payloads, deep links, analytics, crash reports, traces or support exports;
- request URLs, query strings, filenames, user-visible errors or ordinary logs;
- generic group endpoints or generic group DTOs.

This is a process/API boundary, not a claim that a fully compromised device, rooted OS, debugger, memory inspector or malicious instrumented process cannot observe values in memory. That residual risk is stated explicitly below.

## 2. Trust boundaries and prerequisites

### Trusted components

1. Engine B authentication middleware, provided it derives account and device identity from the validated session and current device record.
2. The DirectConversation authorization resolver and database transaction.
3. The native Rust transport and resolver, provided the HTTP response is consumed directly in Rust and never returned through FFI.
4. The protected native SQLCipher store, with its key held by the existing platform key store.

### Untrusted or lower-trust inputs

- All caller-supplied `conversation_id`, request nonce, known binding version and operation identifiers.
- All network responses until TLS validation, schema validation, request-nonce matching and binding checks complete.
- Cached data, persisted mapping rows and local MLS state until account/device scope and integrity checks pass.
- Any Dart/UI value, including a conversation ID, even when it was originally issued by the server.

### Mandatory source verification before implementation

The current FFI specification confirms that Rust owns MLS operations, but it does not yet prove that the production authenticated HTTP client and access-token lifecycle are available inside Rust. Before coding, inspect the exact current auth/session/network path and answer:

- Can Rust make the authenticated HTTPS request without routing the response through Dart?
- How does Rust obtain the current access token without introducing a new long-lived token copy or exposing the backing ID?
- Is the authenticated device identity derived from the server-side session, rather than trusted from a caller header/body?
- Can logout, token refresh, account switch and device revocation invalidate in-flight binding requests?
- Does the native HTTP/TLS implementation validate certificate chains and hostnames using the configured trust roots, and what is the root-update policy?

If any answer is unknown, stop at the design gate. Do not implement a Dart HTTP request followed by a hidden/private DTO, and do not invent a new custom cryptographic transport.

## 2.1 Source-audit findings (stage 12)

Read-only source inspection confirmed that the canonical Rust MLS client already owns a native `ureq` HTTP agent, access/refresh token pair, serialized token refresh and SQLCipher session store. The FFI session-adoption/resume path constructs the agent with redirects disabled. This makes a native Rust request feasible without using the Dart `ApiClient`.

Important constraints discovered:
- The generic Rust HTTP helper includes HTTP error response bodies in returned error strings. The binding route requires a dedicated bounded parser that discards error bodies and exposes only allowlisted error codes.
- The locked `ureq 2.12.1` dependency graph includes `rustls` and `webpki-roots`; do not describe this as platform trust-store integration. Verify root configuration and update policy on Android/iOS.
- Server `authed()` derives the device from the access token and rejects revoked devices, but current device revocation and MLS cleanup are separate store operations. The new route must close the race with a transactionally locked active-device check.
- The existing native client can rotate access tokens internally. Do not obtain the token through the Dart bridge for this route.

The exact file/function inventory and remaining source-level gaps are recorded in `development/reports/2026-12-03-calls-direct-conversation-native-auth-transport-source-audit-stage12.md`.

## 3. Proposed endpoint contract

Proposed native-only route:

`GET /native/direct-conversations/{conversation_id}/binding`

The route is not part of the public application REST client. It is consumed only by the native Rust transport. The route still uses normal authenticated HTTPS and the existing account/device authentication middleware.

### Request

Headers:
- `Authorization: Bearer <current access token>` (or the existing authenticated session mechanism, once verified);
- `X-InOne-Request-Nonce: <base64url-encoded 32 random bytes>`;
- `X-InOne-Known-Binding-Version: 3` (optional, advisory only);
- `Cache-Control: no-store`.

The route is a read-only GET. The nonce and optional version are headers, never query parameters, so they do not enter URLs, route logs or cache keys. The endpoint accepts no request body.

Rules:
- The path's `conversation_id` is the only conversation selector.
- Account ID and device ID are derived from the authenticated session. They are not accepted from caller-supplied headers or any request payload.
- The nonce is generated by Rust's cryptographically secure random provider for each request; the exact provider and entropy source must be confirmed against the pinned MLS crypto implementation. It is not an authentication credential.
- `X-InOne-Known-Binding-Version` is optional and advisory; it never authorizes access or requests a rebind.
- No `room_id`, `mls_room_id`, GroupID, participant list, target account or device ID is accepted.
- The route must reject malformed IDs, malformed/duplicate nonce headers and oversized header values.

### Successful native-only response

```json
{
  "protocol": "inone.direct-binding.v1",
  "conversationId": "<same public conversation id>",
  "bindingVersion": 3,
  "bindingState": "active",
  "backingRoomId": "<opaque private rooms.room_id string>",
  "mlsEpoch": 1,
  "requestNonce": "<exact nonce from this request>",
  "issuedAt": 1796320000000,
  "expiresAt": 1796320060000
}
```

This is a transport envelope, not an application DTO. The example field `backingRoomId` is permitted only in the native Rust HTTP response parser and private Rust store/resolver. It must never be represented in a Dart type, generated binding, application JSON model or generic response logger.

The response carries the exact opaque `rooms.room_id` string, not a separately encoded binary GroupID. The current client calls `GroupId::from_slice(room_id.as_bytes())`; Rust must validate the server room-ID format and length, preserve the string byte-for-byte, and let the MLS adapter perform this existing conversion. Do not normalize, case-fold or invent a new encoding.

The proposed 60-second validity window is a design default to validate against clock behavior and offline bootstrap requirements. A response outside its validity window is rejected. A successful response is never treated as a renewable bearer capability.

### Errors

Return stable, non-enumerating application-safe codes:
- `DIRECT_CONVERSATION_NOT_FOUND` for nonexistent or inaccessible conversation;
- `DIRECT_BINDING_STALE` when server lifecycle or version cannot satisfy the request;
- `DIRECT_BINDING_CONFLICT` when local and server bindings disagree;
- `DEVICE_REVOKED` when the authenticated device is no longer active;
- `TEMPORARY_FAILURE` for retryable infrastructure failure.

Do not return internal room IDs, database keys, SQL errors, MLS parser messages, participant pair details or resolver internals. Normalize inaccessible and nonexistent resources to the same external response.

## 4. Server authorization and response construction

Within one read-consistent transaction:

1. Authenticate access token and resolve the account/device from the session.
2. Re-check that the device is active and belongs to the authenticated account.
3. Resolve `conversation_id` through the single DirectConversation resolver.
4. Verify the account is one of the immutable pair participants and the device belongs to that account.
5. Verify aggregate lifecycle permits the requested native operation. Closed, provisioning and active states have distinct allowed purposes; binding retrieval alone must not activate a conversation.
6. Verify the backing row is `direct_internal`, has `org_id IS NULL`, matches the aggregate's unique mapping and is not exposed by generic room APIs.
7. Verify exactly the expected two account memberships and no third account membership.
8. Read the current immutable backing room ID, binding version, lifecycle state and safe epoch metadata.
9. Construct the response using the request nonce. Do not persist or log the private backing room ID in request/response audit records.
10. Commit/close the read transaction before any network response write.

No network call, push, email or other external operation occurs while the database transaction is open.

A response must not be generated from a caller-supplied `room_id`, a two-member heuristic, a stale client cache or a generic room lookup. Generic `/rooms` and `/mls/groups` routes continue to reject `direct_internal`.

## 5. Native Rust validation and persistence

Rust accepts a response only if all checks pass:

1. HTTPS request completed with valid TLS chain and hostname verification.
2. HTTP status and content type match the expected protocol.
3. Response size is within a strict limit; JSON has no duplicate keys or unknown protocol version.
4. `protocol` is exactly the supported version.
5. `conversationId` equals the request selector.
6. `requestNonce` exactly matches the nonce for the in-flight request and has not already been consumed.
7. `issuedAt` / `expiresAt` are valid, within the accepted skew/window and not expired.
8. `bindingVersion` is valid and not lower than the persisted version.
9. `bindingState` is valid for the requested operation.
10. The backing room ID passes the exact server room-ID format/length validation and is preserved byte-for-byte for the current OpenMLS GroupID conversion.
11. Existing local mapping, if any, matches the returned backing room ID and binding version. A mismatch is a hard conflict, never an automatic overwrite.
12. Authenticated account/device scope matches the scope stored with the local mapping.

Persist the mapping and any associated MLS group/Welcome state in one native SQLCipher transaction where possible. If the current MLS store cannot provide that atomicity, use a durable native journal/outbox with explicit crash recovery and prove it with fault-injection tests before activation.

Do not persist a successful mapping before all validation completes. Do not return the backing room ID from the resolver. The FFI method returns only a typed safe status or DirectConversation data DTO.

## 6. Replay, race and lifecycle protections

### Replay

- Every Rust request uses a fresh 256-bit random nonce.
- Rust accepts a response only for the exact in-flight nonce and consumes it once.
- The server echoes the nonce; it does not treat the nonce as identity or authorization.
- TLS protects the request/response in transit. No custom response signature or home-grown encryption layer is proposed.
- Short response expiry limits stale response reuse. Local monotonic binding-version checks reject older state.
- A copied old response cannot satisfy a new request nonce.

### Concurrent requests

- Server authorization and mapping read are transactionally consistent.
- Local persistence serializes updates by `conversation_id`.
- Concurrent identical responses are idempotent.
- Conflicting backing room ID or version values fail closed and trigger a safe recovery state; no last-write-wins behavior.
- Logout/account switch cancels pending requests and clears in-memory resolver state before another account scope is opened.

### Binding immutability

The pair-to-backing-room mapping is immutable for the lifetime of the DirectConversation. A schema migration or protocol version change may update metadata, but it may not silently replace the backing room ID. Any proposed remapping requires a separately approved recovery protocol, independent review and explicit user/account recovery semantics.

## 7. Caching, logging and observability

- Send `Cache-Control: no-store` on request and response.
- Disable CDN, reverse-proxy, application and client HTTP response caching for the route.
- Do not emit ETag or Last-Modified for the private envelope.
- Do not include the backing room ID in URLs, query strings, headers, trace baggage or metric labels.
- HTTP access logs may record route template, status, duration and a non-reversible request correlation token only.
- Application logs use stable error codes and operation names; never serialize request/response bodies.
- Disable body capture for this route in proxies, APM, crash reporting and debug interceptors.
- Redact authorization tokens and request nonce from logs. The nonce is not a secret, but logging it provides no operational value.
- The public `conversation_id` should also be omitted from ordinary logs by default.
- Diagnostics report only safe state such as `mapping_missing`, `mapping_conflict`, protocol version and elapsed duration.

## 8. Threat model

| Threat | Mitigation | Residual risk / acceptance |
|---|---|---|
| Unauthenticated caller requests arbitrary binding | Existing authenticated session; account/device derived server-side | Credential theft remains an account compromise |
| Authenticated nonparticipant guesses conversation ID | Pair authorization; normalized 404; rate limits | Timing side channels require measurement |
| Revoked device reuses old token | Device status checked on every request; auth revocation; cancellation of in-flight operations | A request already authorized before revocation must be serialized against revocation or rejected at final commit/use |
| Client supplies another room ID | No room ID accepted; server resolves mapping from conversation ID | Compromised server remains trusted |
| Network MITM | TLS certificate-chain and hostname validation using the configured trust roots | The currently locked `ureq` dependency graph includes `rustls` and `webpki-roots`; this is a bundled root set, not proof of platform trust-store use. Root update policy and platform behavior must be reviewed. A compromised OS trust store/rooted device can defeat transport assumptions |
| Response replay | Fresh Rust nonce, exact in-flight match, one-time consumption, expiry, monotonic version | A fully instrumented process can capture a live response |
| Stale or conflicting local mapping | Immutable mapping, account/device scope, version check, fail closed | Recovery path requires separate approval |
| Mapping leaks through Dart/FRB | Rust-owned HTTP client/parser; no FFI field or return value | Process memory inspection/debugging can still observe native memory |
| Mapping leaks through logs/APM/crash | Body capture disabled, allowlisted logging, sentinel leak tests | Third-party infrastructure configuration must be independently verified |
| Cache or shared proxy exposes response | no-store, route excluded from caches, no validators | Misconfigured infrastructure remains an external operational risk |
| Concurrent revoke and binding fetch | Shared lock/serialization policy; active-device recheck | Exact lock order must be proven against current store implementation |
| Malicious/malformed server response | Strict version/schema/size/nonce/ID validation | A compromised server can return malicious but authenticated data |
| SQLCipher store copied from device | Existing platform-held key, account/device scope and integrity checks | Device compromise and key extraction remain outside this boundary |

## 9. Required tests and security evidence

### Server route tests
- participant A and B active devices receive only their own authorized binding;
- nonparticipant, unknown conversation and revoked device cannot retrieve binding;
- generic group routes reject a direct backing ID;
- request headers cannot override account/device or supply a backing ID;
- provisioning/active/closed lifecycle rules are enforced;
- response contains nonce echo and no unrelated participant/device data;
- response is no-store and does not generate body logs, cache entries or ETags;
- revoke races against binding retrieval have deterministic outcomes.

### Rust native tests
- malformed, duplicate-key, oversized, wrong-version, wrong-conversation and wrong-nonce responses fail closed;
- expired/future timestamps and stale binding versions fail closed;
- same nonce cannot be consumed twice;
- conflicting local/server mappings never overwrite;
- cross-account and cross-device mapping access is rejected;
- process restart preserves a valid protected mapping;
- missing key, corrupted DB or partial transaction does not auto-create/rebind;
- sentinel backing room ID never appears in FFI output, Dart fixtures, logs, errors or diagnostics;
- logout/account switch clears resolver memory and cancels in-flight operations.

### End-to-end acceptance
- Rust sends the authenticated request without routing the response body through Dart.
- The generated FRB contract contains only `conversation_id` and safe operation arguments/results.
- Android and iOS use verified TLS behavior and protected platform key storage; confirm the actual `ureq`/rustls root configuration and update policy rather than assuming native platform trust-store integration.
- Exact-SHA generated binding artifacts are inspected.
- A security reviewer inspects the endpoint, resolver, native HTTP client, persistence transaction, logs and recovery behavior.

No tests or security evidence are claimed by this design document.

## 10. Open decisions before implementation

1. Confirm the existing Rust network/authentication stack can perform the request without exposing the response to Dart.
2. Confirm whether the existing device/session model provides a suitable native proof-of-possession key. Do not introduce a new custom signature scheme without a separate design review.
3. Confirm server `rooms.room_id` validation/maximum length and the existing OpenMLS `GroupId::from_slice(room_id.as_bytes())` contract from the pinned MLS client.
4. Confirm server transaction isolation and the lock order shared with device revocation, MLS Commit, Welcome ACK and message append.
5. Confirm the native SQLCipher transaction boundary can atomically persist mapping plus MLS state.
6. Confirm CDN/proxy/APM/logging exclusions in the actual deployment environment; source code alone cannot prove external configuration.
7. Define approved recovery behavior for missing/corrupt local mapping or unavailable platform key.

## 11. Release gates and non-authorization

DirectConversation remains disabled until the endpoint and native transport are implemented, negative and positive tests pass, operational exclusions are verified, and independent security review is complete.

This document authorizes no production code, schema, migration, dependency, workflow, secret, infrastructure, deployment or feature-flag change. It does not prove E2EE. It does not change WBS v1.1 or global readiness.
