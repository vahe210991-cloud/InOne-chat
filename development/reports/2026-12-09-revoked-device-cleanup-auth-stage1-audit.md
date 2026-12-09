# Revoked-device cleanup authentication: implementation boundary audit

Date: 2026-12-09
Status: implementation planning gate; no runtime behavior changed.
Base: `main` merge commit `6aeb6e245ba5c52d7d73da2b4bd1c8acf5cb4f60`.

## Verified current-state findings

1. The canonical backend is `inone-development-archive-0.6.0/engine/src/server.js`.
2. `GET /org-purges/pending` and `POST /org-purges/:operationId/ack` both call `authed(req)`. That helper resolves a bearer token and rejects a device record with `revoked === true`. The original delivery gap is present on the merged main branch.
3. The purge ledger already snapshots per-device assignments in `org_purge_device_acks`; store methods expose only pending work assigned to a device and record an idempotent ACK.
4. The existing `device_signing_keys` / `/devices/signing-key` capability is explicitly the optional biometric step-up key. It can be removed when biometric is disabled and is not guaranteed to exist on every device. It must **not** silently be treated as the universal cleanup identity.
5. The current backend has a one-time `auth_tokens` mechanism, but using it for cleanup challenges requires explicit purpose separation, operation/device binding, expiry, single-use consumption, and rate limiting. A normal auth token or biometric grant must never become a cleanup credential.
6. Existing device identifiers are labels/IDs, not proof of private-key possession.

## Required server-side design

### Separate cleanup identity

Introduce a dedicated per-device cleanup signing key, separate from the optional biometric key:

- A random opaque `keyId` identifies the enrollment. It is not itself an authenticator.
- Store only a validated public P-256 JWK, bound by foreign key to the exact `devices.device_key`; never accept private JWK members.
- Enroll or rotate only while the device has a valid ordinary session and completes fresh step-up confirmation. The native client must generate the private key in Android Keystore / iOS Keychain (hardware-backed/non-exportable where available).
- Device revocation and cleanup-key lifecycle must be serialized. Revocation must not delete the cleanup public key while an immutable purge assignment remains pending.
- The existing biometric key table and biometric APIs remain independent.

### Narrow challenge protocol

The cleanup API is deliberately outside `authed(req)`, but it is not anonymous in the security sense:

1. A request supplies only `keyId` and `operationId`. The server resolves the device from the enrolled key record, checks the immutable purge assignment and pending state, then issues a short-lived single-use challenge.
2. The canonical signed message binds protocol version, server audience, purpose (`fetch` or `ack`), exact keyId, exact device key, exact operationId, nonce, issued-at and expiry.
3. The challenge is consumed atomically before signature acceptance. Invalid signatures consume it too, preventing online guessing/replay against one challenge.
4. A valid `fetch` proof returns only the assigned operation's minimal purge envelope. It must not return profile, room content, message, file, organization metadata, or any general session capability.
5. After the native scoped eraser has persisted the tombstone, hidden the affected organization, removed the assigned local data and completed its local verification checks, the client obtains a separate `ack` challenge and signs it. The server records the ACK idempotently only for that exact assigned device and operation.
6. Repeated fetches are allowed only through fresh challenges while the assignment is pending. Repeated ACKs return the prior result and never cause duplicate side effects.

### Important attestation boundary

A server cannot independently inspect a remote device's storage. A signed ACK proves that the enrolled device key attested to the client-side cleanup result; it is not mathematical proof that a compromised client erased every copy. Native verification, trusted platform key deletion, startup barriers, and release acceptance are still required. Server/product state should say `device-reported cleanup verified`, not imply remote cryptographic proof.

### Failure and compatibility behavior

- A device without a separately enrolled cleanup key remains pending/unverified. Do not fall back to device ID, push payload, email, account token, or the biometric key.
- Offline, lost, reset, or hardware-key-destroyed devices remain unresolved. Administrative exceptions must be visibly distinct from device ACK and must not count as verified local erasure.
- Never remove a device from the immutable snapshot merely to complete an operation.
- Do not expose any normal API route to a cleanup ticket or challenge credential.

## Implementation sequence

1. **Backend persistence and enrollment:** migration for a dedicated cleanup-key table; store methods for enrollment, lookup, rotation/revocation and challenge records; validate key material and lifecycle locking.
2. **Challenge/fetch/ACK routes:** exact canonical message, rate limits, single-use challenge consumption, assignment checks, minimal response envelope, idempotent ACK.
3. **Adversarial backend tests:** valid revoked device; revoked device cannot use ordinary endpoints; wrong key/device/operation; replay, expiry, altered audience/purpose; cross-account substitution; duplicate fetch/ACK; key rotation/revocation races; pending remains unresolved when no valid ACK.
4. **Native integration:** platform keystore/keychain enrollment, signing, durable tombstone-before-delete, cleanup executor, startup/resume barrier, local verification, signed ACK.
5. **End-to-end virtual validation:** PostgreSQL integration and Android/iOS emulator workflows. Physical Android/iOS acceptance is a release gate only after an installable product exists.

## Explicit non-goals for this slice

- Do not enable leave/member-removal UI or change the hard-false purge-ready gate.
- Do not claim secure erasure or completion based on push delivery, HTTP success, server-side revocation, timeout, or admin exception.
- Do not reuse the biometric signing key as the cleanup key.
- Do not modify the existing ordinary `authed(req)` semantics to admit revoked devices.

## Exit criteria for the backend slice

The backend slice is ready for review only when the migration, PostgreSQL and memory-store implementations, route tests, and exact-SHA CI all agree on the invariants above. Native client support remains a separate required dependency before the product feature can be enabled.


## Revalidation addendum — 2026-12-09, main SHA `550b750d93631046684af7a84f14694b105009d9`

The earlier audit correctly identified the missing revoked-device challenge/fetch/ACK path, but its enrollment prerequisite is now partially implemented on current `main` and the original report must not be read as saying the key-enrollment work is still absent:

- Migration `0037-device-cleanup-signing-keys.sql` creates `device_cleanup_signing_keys`; `SCHEMA_VERSION` and migration markers include 0037.
- `POST /devices/cleanup-signing-key` enrolls a dedicated P-256 public key under ordinary authentication plus fresh step-up. Private JWK material is rejected. The key is separate from the optional biometric key and is retained after revocation.
- Store methods `cleanupSigningKeyGet`, `cleanupSigningKeyGetById`, and `cleanupSigningKeySet` exist. `biometric.test.js` covers step-up, private-key rejection, separation from biometric key, concurrent idempotent enrollment, and retention after biometric removal.
- The critical gap remains: `GET /org-purges/pending` and `POST /org-purges/:operationId/ack` still call ordinary `authed(req)`, which rejects revoked devices. No dedicated single-use cleanup challenge persistence or challenge/fetch/ACK proof-of-possession routes were found in the current server source.

Therefore Stage 1 status is **PARTIALLY IMPLEMENTED / NOT ACCEPTED**. Do not repeat the key enrollment migration or endpoint. Next implementation should add a purpose-bound, nonce-backed, expiring, single-use challenge ledger and narrow revoked-device cleanup fetch/ACK routes, plus PostgreSQL/memory-store adversarial tests. Preserve ordinary auth semantics and the immutable per-device purge snapshot. No secure-erasure claim is permitted from an ACK alone.
