# Calls device-scoped control design v1

- Date: 2026-12-19
- Status: **IMPLEMENTATION DESIGN; NOT IMPLEMENTED**
- Parent source baseline: `main` SHA `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Related: `CALLS-API-CONTRACTS-VERIFIED.md`, `CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`, `2026-12-19-calls-platform-device-identity-compatibility-audit.md`

## Purpose and security boundary

Add exact device ownership to existing Engine B call control using the authenticated session's server-resolved `deviceId`. This closes the current same-account/multiple-device call-control gap and provides an exact endpoint pair for the later cryptographic identity protocol.

This is **not** cryptographic peer authentication. It does not prove the remote device identity against a malicious signaling server, does not authenticate a DTLS fingerprint and does not authorize production media by itself. No media-ready state may be inferred from `connecting`.

## Schema migration (additive)

Create the next canonical Engine B migration with:

- `calls.caller_device_id TEXT NULL`
- `calls.callee_device_id TEXT NULL`
- `call_signals.sender_device_id TEXT NULL`

Nullable columns preserve historical records. New calls must always have `caller_device_id`; Answer atomically sets `callee_device_id`. Existing rows with either missing binding remain legacy-unbound.

Do not backfill a device ID by guessing from the account's current device list or session. Historical calls cannot be attributed to a device after the fact.

Do not alter the account-level unique active participant invariant in `active_call_participants`: it intentionally prevents the same account from participating in simultaneous calls across its devices.

## API authority and compatibility

The server must use only `d.userId` and `d.deviceId` returned by `authed(req)`. Never accept caller/callee device IDs from request JSON, query strings, push payloads or client-supplied signaling fields.

- `POST /calls`: pass `callerDeviceId=d.deviceId` into storage. Keep account/clientCallId idempotency. An exact replay from the original device is idempotent; replay from a different device returns 409 `call_device_mismatch`.
- `GET /calls/incoming`: continue returning ringing invitations to all currently authenticated devices of the callee account. Do not include raw caller device identifiers in the public response.
- `POST /calls/:id/answer`: first valid active callee device atomically wins and is persisted as `callee_device_id`. Exact same-device retry may return the already-accepted call as an idempotent replay. A different device receives 409 `call_answered_elsewhere`.
- `POST /calls/:id/decline`: any currently active callee device may decline only while ringing. A declined/ended/connecting call cannot be resurrected by another device.
- `POST /calls/:id/end`: during ringing, only the bound caller device may end; after Answer, only the exact bound caller or callee device may end.
- `POST /calls/:id/signals`: require exact caller/callee device binding and active call state. Persist `sender_device_id` alongside the account ID. Enforce offer only from caller device and answer only from selected callee device.
- `GET /calls/:id/signals`: require the exact bound endpoint device and return only the opposite endpoint's signals. Never return signals to a second device belonging to the same account.
- `GET /calls/:id`: preserve safe status visibility for ringing invitations on all recipient devices; once connecting, expose full call control only to the exact selected endpoint devices. Other devices receive an explicit answered-elsewhere status through the existing device inbox event, without SDP/ICE disclosure.

The public call response must not serialize internal `caller_device_id`, `callee_device_id` or `sender_device_id` values.

## Atomicity and race handling

PostgreSQL implementation must lock the call row and conditionally set `callee_device_id` in the same transaction as `ringing -> connecting`. The first valid active device wins. A concurrent second device must observe the committed winner and receive `call_answered_elsewhere`, not overwrite the winner.

The in-memory adapter must enforce the same observable behavior. Add tests for concurrent Answer requests and deterministic first-writer semantics in PostgreSQL, plus memory-store parity tests.

Call idempotency must compare the persisted caller device on replay. The uniqueness key remains account + clientCallId to prevent two devices from creating duplicate active calls under separate idempotency namespaces.

## Revocation and lifecycle

Device revocation must terminate any ringing/connecting call bound to that device and release both account-level active participant slots. It must clear signaling records and enqueue state notification to the other endpoint. This termination must be committed with, or serialized against, the device revocation transaction so a revoked device cannot race a call action.

If the current device-revocation transaction cannot safely include call termination without violating lock order, introduce a narrowly scoped store operation with an explicit lock order and PostgreSQL concurrency test. Do not rely only on the next request failing `authed(req)`; otherwise the other participant may remain stuck in an active call until expiry.

## Legacy-unbound calls

Historical calls have null device columns. Preserve their status visibility and allow safe terminal cleanup (decline/end/expiry), but:
- do not permit Answer to move a legacy-unbound call into a media-signaling path;
- do not permit offer/answer/ICE append or retrieval for a legacy-unbound call;
- return a stable 409 code such as `call_device_binding_required`;
- do not silently assign a device based on whichever account session reads the row.

A deployment may naturally expire historical calls before rollout, but the migration must not silently rewrite completed call history.

## PostgreSQL and memory parity

Update together:
- canonical Engine B migration;
- PostgreSQL store methods `callCreate`, `callsIncoming`, `callGetForUser`, `callTransition`, `callSignalAppend`, `callSignalsFor`;
- memory store equivalents;
- server call route dispatcher and public response shaping;
- device revocation lifecycle;
- API contract and route tests.

Do not land only the SQL migration or only the server guard.

## Required tests

1. New call stores the authenticated caller device; client-supplied device fields are ignored.
2. Same account, same idempotency ID, same device returns exact replay.
3. Same account, same idempotency ID, different device receives `call_device_mismatch`.
4. Two callee devices race Answer; exactly one wins and persists.
5. Winner retries Answer; receives the same accepted result.
6. Losing device cannot append or retrieve SDP/ICE after another device wins.
7. Caller account's second device cannot append or retrieve signaling.
8. Caller and callee selected devices can exchange permitted signals.
9. Wrong account, wrong device, wrong role and revoked device are rejected.
10. Decline before Answer releases the account-level active slots.
11. End after Answer is allowed only from either selected endpoint device.
12. Revoking either selected device terminates the call and releases both participant slots.
13. Historical unbound calls remain visible for cleanup but cannot Answer or signal.
14. Legacy signal rows cannot be exposed through a newly bound endpoint.
15. PostgreSQL concurrent Answer and revoke-vs-signal tests prove serialization and no stale media authorization.
16. Memory-store tests assert the same state, response codes and device winner.

## Release boundary

- This control slice is a prerequisite for, not a replacement for, dedicated call-key enrollment and cryptographic DTLS fingerprint binding.
- The current call UI remains visible. Answer/Decline/End actions must return precise state; no blanket feature-off.
- The recovery branch's temporary blanket identity guard may be removed only when the full reviewed identity protocol is implemented in the same coherent change and all required tests pass.
- No production media is enabled based on this device-scoped control change alone.
