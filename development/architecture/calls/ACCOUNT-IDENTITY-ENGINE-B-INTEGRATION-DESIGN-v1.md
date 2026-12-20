# F-01 — Engine B integration: source audit and backend contract design

- Date: 2026-12-20
- Status: **SOURCE AUDIT COMPLETE / BACKEND CONTRACT DESIGN ONLY**
- Main source baseline: da4b8b2bbd01cf00f6510cc61e03d94082385ba1
- Canonical backend: inone-development-archive-0.6.0/engine/
- Parent architecture: ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md

> This document records current source facts and the backend changes required by F-01. Logical entity/operation names below are design labels, not approved SQL DDL or HTTP routes. No endpoint, migration or runtime behavior is implemented here.

## 1. Source audit result

The current Engine B has account sessions, device records, MLS public-key material, an optional biometric signing key, a separate cleanup signing key, and login approval. It has **no Account Identity Root Key, no Recovery Authority public key, no root-signed device certificate, no signed device directory, and no cryptographic root-rotation record**.

The existing device and approval flows are useful UX/session infrastructure, but none is an F-01 trust anchor.

## 2. Current source facts

| Area | Current implementation | F-01 consequence |
|---|---|---|
| Account identity | accounts.user_id; server comment states the internal ID is random and does not contain email/nickname | Keep it private. Public identity records need a separate random opaque subject ID; never derive identifiers from PII |
| Device registry | devices(device_key,user_id,device_id,label,revoked,created_at); device_key is composed as userId + separator + deviceId in store.js | Server session/device inventory exists, but device ID is not proof of private-key possession. Do not publish composite device_key |
| Session authority | authed(req) resolves bearer token to a stored device record and returns userId/deviceId only when not revoked | Retain for account API authorization. Add cryptographic AIRK/DIK proof separately; bearer session is not root authority |
| New-device approval | POST /login creates a six-digit code and random pollSecret; /approvals/:id/claim consumes the approval once and issues a session | May deliver/coordinate enrollment UX only. It does not sign a new device public key or authorize an identity certificate |
| MLS device keys | device_keys and one_time_keys, populated by POST /keys/upload | MLS credentials/KeyPackages are not account identity keys and must not be reused |
| Biometric key | device_signing_keys, POST /devices/signing-key, signingKeyGet/Set/Delete; route requires enable-biometric step-up and validates P-256 public JWK | Optional biometric step-up purpose only. It can be absent or removed; never promote it to AIRK/DIK |
| Cleanup key | device_cleanup_signing_keys, POST /devices/cleanup-signing-key; separate P-256 key with retained lifecycle for revoked-device cleanup | Cleanup-only purpose. Never reuse for account identity or Calls |
| Revocation | DELETE /devices/:deviceId calls revokeDevice; store transaction marks device revoked and deletes MLS/device delivery state | Operational session/device revocation exists, but no AIRK-signed directory update or public revocation proof exists |
| Native key storage | mobile/rust/src/secure_store.rs stores serialized MLS keypair and cleanup private scalar through generic keyring entries; methods load secret bytes into Rust process memory | This does not prove a non-exportable hardware signing API. AIRK/DIK need dedicated native generate/sign/delete APIs and capability evidence |
| Migration state | SCHEMA_VERSION = 0047-notifications-inbox; migrations directory ends at 0047-notifications-inbox.sql | Next available migration prefix is 0048, subject to rechecking live main before implementation |

### Exact source locations

- engine/src/schema.sql: devices lines 9–15; approvals lines 77–91; device_keys lines 114–117; biometric key lines 292–297; cleanup key lines 299–305.
- engine/src/server.js: internal device key composition at line 253; revocation helper around line 310; authed(req) around line 452; biometric/cleanup key routes around lines 1341–1400; login/new-device approval around lines 2661–2835; device list/revoke around lines 2875–2900.
- engine/src/store.js: addDevice around line 173; deviceRecord/devicesOfUser around lines 1310–1330; revokeDevice around line 1518; approval persistence around lines 1585–1645; biometric key storage around lines 3624–3645.
- mobile/rust/src/secure_store.rs: purpose-specific MLS and cleanup aliases around lines 60–90; MLS keypair byte load/save around lines 221–270; cleanup scalar load/save around lines 277–330.

These line references are tied to the main source baseline above and must be refreshed before code edits.

## 3. Existing flows that must remain separate

1. Account login/session proves possession of a valid bearer session for a server-recognized device. It does not prove AIRK/DIK possession.
2. /approvals approves a new login session. It does not create a root-signed device certificate.
3. Biometric step-up is optional user-presence proof for selected sensitive operations. Its signing key is not a universal device identity.
4. Organization cleanup uses a dedicated retained cleanup identity for assigned purge work. It is not a general account recovery key.
5. MLS owns chat membership and message encryption. MLS signing material, KeyPackages and group secrets are outside F-01.

No compatibility shortcut may collapse these purposes into one key.

## 4. Required backend authority model

The backend is a public-record store, verifier and distribution service, not the authority that chooses trusted keys.

- Resolve the account and current device only from authed(req) and the canonical store.
- Resolve the AIRK from the registered account identity record; never accept a client-supplied root public key as a replacement.
- Verify every AIRK/RAK/DIK signature over the exact versioned statement and its domain/purpose.
- Verify that enrollment requests bind the server-resolved target device, public DIK, one-time nonce, root epoch and expiry.
- Enforce single-use nonce consumption and idempotency in PostgreSQL transactions.
- Persist only public keys, signed certificates, signed directory snapshots, public revocation records and transparency proofs.
- Do not accept a body/query/push device ID as authorization. A supplied ID is data to compare against the server-resolved device, never the source of authority.

## 5. Logical data model (names provisional)

The following logical records are required. Final table names, field types, indexes, retention and foreign keys must be frozen in a separate schema contract after cryptographic review.

### Account identity root

One current root per account, with immutable history of root transitions:

- private internal user_id mapping;
- random opaque identity_subject_id;
- root_epoch, protocol version and signature-suite identifier;
- AIRK public key and fingerprint;
- RAK public key and recovery-key generation;
- current directory version/hash and transparency checkpoint reference;
- created/updated timestamps and lifecycle state.

Never put email, phone, nickname, device label or other personal data in the public identity subject or signed certificate.

### Device identity certificate

One current certificate per enrolled device:

- internal device_key reference kept server-side only;
- opaque identity device ID;
- DIK public key and purpose;
- root epoch and certificate serial;
- AIRK signature;
- enrollment nonce reference, issued/expiry timestamps;
- capability claims with evidence level, not self-asserted hardware labels;
- active/revoked state and revocation event reference.

The signed payload must bind the account identity subject, exact target device, DIK public key, key purpose, root epoch, protocol version, nonce and expiry.

### Enrollment request

A short-lived pending record:

- opaque request ID;
- account subject and server-resolved target device association;
- DIK public key and proof-of-possession result;
- nonce hash, created/expiry timestamps and state;
- approval actor device and AIRK signature after owner confirmation.

Do not store the private DIK or recovery phrase. The existing approvals table may remain the session-approval flow; do not overload its code_hash/poll_hash fields as a cryptographic certificate.

### Signed directory and root events

Append-only records for:

- full signed device-directory snapshots with monotonic version and previous hash;
- device enrollment and revocation events;
- root rotation/recovery events;
- transparency checkpoint and witness signatures.

Directory version mutation, certificate state change and event append must be atomic. Enforce unique identity_subject_id + root_epoch + directory_version, reject same-version conflicting hashes, and serialize concurrent enroll/revoke/rotate operations on the account identity row.

The transparency log must not be hosted solely inside the same Engine B trust boundary. The Engine B database can cache signed checkpoints and proofs but cannot be the only witness.

## 6. Logical operations (route names intentionally not specified)

1. Create/read the identity genesis record.
2. Start a device enrollment request and retrieve its one-time QR/pairing context.
3. Submit the AIRK-signed enrollment certificate and DIK proof-of-possession.
4. Fetch the current signed device directory and transparency proof.
5. Publish a root-signed directory update for enrollment or revocation.
6. Submit a RAK-authorized root rotation with new-AIRK proof-of-possession.
7. Fetch root-rotation history and verify the transparency checkpoint.
8. Obtain a short-lived call authorization lease only for a currently enrolled, non-revoked DIK and valid directory/checkpoint.

These operations are contract requirements, not new endpoints. Before adding routes, inspect existing route grouping, OpenAPI coverage, request limits, error conventions and rate-limit policy.

## 7. Revocation and transaction boundaries

The current revokeDevice transaction is an operational session/device revocation. F-01 adds a cryptographic directory state transition:

- primary identity device signs the new directory/revocation statement;
- backend verifies signature, current root epoch, previous directory version/hash and target device;
- one PostgreSQL transaction locks the identity root, consumes the update nonce, persists the new directory/event and applies the operational device revocation;
- the same transaction or durable outbox publishes the new checkpoint and notifications;
- replay, stale version, conflicting hash or wrong signer returns a stable conflict/authorization error;
- memory-store test adapter must expose identical observable semantics.

If the primary identity device is lost, RAK recovery/root rotation is required before another device can issue identity-level revocation. The existing account session revoke path remains available as an operational control, but cannot be misrepresented as cryptographic revocation proof.

## 8. Legacy account/device compatibility

- Existing accounts and devices have no AIRK/RAK/DIK records. Do not fabricate or backfill keys from MLS, biometric or cleanup keys.
- Existing login, chat and account recovery flows continue under their existing contracts.
- Legacy devices are labelled identity_not_enrolled in the identity state until the primary device completes enrollment.
- Calls UI remains visible. A call on a device without a valid DIK certificate displays the exact blocker and cannot enable E2EE media.
- A new device may obtain a normal session through existing approval, but remains cryptographically unenrolled until the primary device signs its certificate.
- Existing server device revocation still revokes sessions and operational access. The signed directory is the separate peer-verifiable identity state.
- No plaintext fallback, hidden feature flag or global account-wide call shutdown is introduced.

## 9. Migration and implementation sequence

1. Complete independent cryptographic review of the parent AIRK/RAK architecture.
2. Freeze signature suite, canonical encoding, recovery derivation, certificate payload and transparency proof format.
3. Freeze the Engine B API and SQL schema contract from the logical records above.
4. Add the next additive migration (currently expected prefix 0048; recheck live main first) and update schema.sql/migration markers/SCHEMA_VERSION together.
5. Implement PostgreSQL and memory-store parity with atomic enrollment, directory versioning, revocation and root rotation.
6. Implement native AIRK/DIK signing APIs and recovery ceremony; no private key bytes leave native provider.
7. Add API/DB concurrency, replay, rollback, equivocation, signature, recovery and fault-injection tests.
8. Integrate Calls signed challenge and actual DTLS fingerprint only after device identity passes.

## 10. Source-backed acceptance matrix

| Requirement | Current main | F-01 target |
|---|---|---|
| Account/device session lookup | Implemented | Preserve |
| Existing login approval UX | Implemented | Reuse only for UX/session delivery |
| Cryptographic account root | Absent | AIRK + RAK |
| Root-signed device certificate | Absent | Required |
| Signed monotonic device directory | Absent | Required |
| First-contact QR verification | Absent | Required |
| Recovery-authorized root rotation | Absent | Required |
| Transparency witnesses | Absent | Required |
| Non-exportable AIRK/DIK signing provider | Not proven | Native API + platform evidence |
| Peer-verifiable device revocation | Absent | Signed directory + transparency event |

## 11. Explicit non-claims

No database migration, API route, key provider, certificate, root record, recovery phrase, transparency service or production behavior is implemented by this document. No cryptographic approval, test pass, physical-device acceptance, Calls media activation or WBS progress increase is claimed.
