# Revoked-device organization purge delivery and recovery design

Date: 2026-12-09
Status: partially implemented on main: dedicated cleanup-key enrollment/schema exists; revoked-device challenge/fetch/ACK protocol remains design-only.
Base: integration branch head `2bb753795d4c3193591db0fd67e9438d03793b0b`.

## Executive finding

The organization purge ledger is durable and device-scoped, but the current pending-delivery and ACK routes both require the ordinary authenticated-device path. The server's `authed(req)` resolves the bearer token to a device record and rejects the request when that record is marked `revoked`. Therefore a device that is included in an immutable purge snapshot and is subsequently revoked cannot use `GET /org-purges/pending` or `POST /org-purges/:operationId/ack` through the current route path.

This is a real protocol gap, not a client retry bug. Push notification is explicitly best-effort and cannot be the durable delivery mechanism. The server must not silently drop a snapshotted device or report the operation complete while its local data may remain.

## Current behavior verified in source

- `GET /org-purges/pending` calls `authed(req)`, then lists operations assigned to `key(userId, deviceId)`.
- The ACK route also calls `authed(req)` before recording the device-bound ACK.
- `authed(req)` returns no device record when `rec.revoked` is true.
- The purge operation snapshots devices and waits for per-device ACKs. The durable ledger is independent of the expiring generic inbox.
- Push alerts are best-effort only. Devices are expected to poll the durable ledger on startup/resume.
- Flutter stages the authenticated server response into the encrypted local control store before invoking native cleanup. Native cleanup sends ACK only after its deletion checks.

Consequence: an offline device that remains active can poll after it reconnects. A device whose account/device credential has been revoked before it polls cannot use the current polling/ACK routes. Its ledger entry remains pending, as it should, but there is no supported cleanup-only recovery channel.

## Security invariants

1. Revoked devices must never regain ordinary account, organization, room, message, file, or refresh-token access merely to receive a purge tombstone.
2. A cleanup capability must be bound to one immutable device identity and one or more exact purge operation IDs. It must not be a bearer credential with broad account scope.
3. The server must authenticate proof of possession from the enrolled device, not trust a client-supplied user ID, device ID, organization ID, or operation ID by itself.
4. The cleanup channel may expose only the minimum purge envelope required by the native eraser and accept an ACK for an assigned operation after the native client reports verified local completion.
5. Duplicate delivery and ACK must be idempotent. Lost responses must be safely retryable.
6. No timeout, push delivery failure, account recovery, or administrative action may be interpreted as proof of local erasure on an offline device.
7. The immutable device snapshot remains authoritative. A device without a valid cleanup proof remains pending/unverified; do not remove it from the denominator to make an operation appear complete.
8. The cleanup-only channel must be rate-limited, audited, replay-resistant, and independent of normal session refresh.

## Proposed protocol direction

Prefer a separate device-bound cleanup authentication capability rather than allowing revoked devices through the existing `authed` helper.

### Enrollment prerequisite

At device enrollment, register a per-device asymmetric signing public key. Generate and retain the private key in the platform keystore/keychain with non-exportable/hardware-backed protection where supported. The server stores the public key against the exact account/device record. This is a new capability and must be introduced with explicit compatibility handling; do not assume the current random `deviceId` is cryptographic proof of possession.

### Challenge-response flow

1. When an organization purge is created, persist a cleanup task for every device in the immutable snapshot. The task contains only the operation ID, organization scope identifier, target identity, required local cleanup version, and a server nonce/challenge reference. Do not include room content or credentials.
2. A device may request a cleanup challenge using its enrolled device public-key identity even if its normal session has been revoked.
3. The device signs a server challenge with its private device key. The challenge binds the server origin, device identity, exact operation ID, nonce, issued-at value, and protocol version.
4. The server verifies the signature, device record, revocation state, assignment, nonce freshness, and operation state. It issues a short-lived, single-purpose cleanup ticket or directly returns the minimal tombstone envelope. The ticket is not accepted by any ordinary API route.
5. The device stores the envelope durably in its encrypted control store, hides the affected organization immediately, closes handles, runs the native scoped eraser, verifies files/sidecars/keys/room rows are absent, and only then submits a signed ACK bound to the same operation and device.
6. The server records the ACK idempotently. The operation is complete only after every device in the immutable snapshot has a valid ACK.

### Compatibility and unrecoverable devices

- Existing devices without an enrolled signing key cannot use this protocol. They must remain pending/unverified until an explicitly approved recovery mechanism exists.
- Do not fall back to device ID alone, push payload possession, email links, or a user-level session token as proof of device identity.
- If a device is permanently lost or its hardware key is destroyed, the system may record an administrative exception for operational tracking, but that exception must not be labelled cryptographic local erasure. Product language must distinguish "server access revoked" from "all device copies erased."
- A future account-recovery flow may provision a replacement device, but it cannot retroactively prove erasure on the old device.

## Required implementation slices

1. **Device-key enrollment:** schema, registration, rotation, backup/recovery semantics, platform keystore integration, and tests. Ensure key rotation/revocation is atomic with device lifecycle.
2. **Cleanup challenge API:** dedicated route and store methods that work for revoked devices only with proof of possession; strict allowlist of fields and operations.
3. **Cleanup ticket / envelope:** exact operation assignment, nonce consumption, expiry/retry semantics, versioning, and no general API authorization.
4. **Native integration:** challenge signing, durable tombstone persistence before deletion, retry after process death, and signed ACK only after native verification.
5. **Ledger state model:** distinguish pending, delivered, locally erased/ACKed, and permanently unverified/exception states without weakening immutable snapshot accounting.
6. **Observability:** privacy-safe audit events for challenge failures, delivery, purge start/completion, ACK, and unresolved devices. Never log private keys, tokens, plaintext, or full tombstone payloads.

## Mandatory tests before enabling

- Revoked device with valid enrolled key can fetch only its assigned tombstone and cannot call any normal authenticated endpoint.
- Wrong device key, wrong operation, stale nonce, replayed challenge, expired ticket, altered organization ID, and cross-account substitution are rejected.
- A valid device can retry delivery and ACK after process death and lost HTTP responses without duplicate destructive side effects.
- Device remains pending when offline, when native purge fails, when file/sidecar/key verification fails, or when ACK is not accepted.
- Revoked device without an enrolled key remains explicitly unverified and does not cause a false completed state.
- Concurrent operation creation, device revocation, device-key rotation, and ACK are serialized correctly in PostgreSQL and memory-store regressions.
- Security tests prove cleanup-only credentials cannot access profile, rooms, messages, files, attachments, organization metadata, refresh, or any unrelated operation.

## Release gate

Keep organization leave/removal UI disabled and the purge-ready gate false until the cleanup-only authentication protocol and physical Android/iOS acceptance are complete. Existing green CI for PR #229 proves only the code paths covered by those workflows; it does not close this protocol gap.

No implementation or production behavior is changed by this design note.


## Implementation status reconciliation — 2026-12-09

Current `main` includes migration `0037-device-cleanup-signing-keys.sql`, the dedicated `/devices/cleanup-signing-key` enrollment endpoint, and separate storage methods. The enrollment endpoint requires ordinary authenticated access plus fresh step-up and stores only the public P-256 JWK. This is not the cleanup delivery protocol described below.

The pending-fetch and ACK routes still use `authed(req)`, so revoked devices remain unable to retrieve/acknowledge assigned purge operations. No single-use challenge ledger or cleanup-only proof-of-possession route has been implemented. The remaining protocol, adversarial tests, native signing/eraser integration and release gate below remain applicable. Treat the previous no-implementation statement as historical and superseded by this addendum.
