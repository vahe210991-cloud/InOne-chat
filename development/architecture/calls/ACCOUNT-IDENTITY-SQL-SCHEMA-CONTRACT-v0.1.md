# F-01 Engine B: SQL schema contract v0.1

- Date: 2026-12-20
- Status: **DRAFT / DESIGN ONLY / NOT A MIGRATION**
- Main source baseline inspected: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Existing Engine B migration head at that baseline: `0047-notifications-inbox`
- Related API: [account-identity.openapi.yaml](account-identity.openapi.yaml)
- Parent architecture: [AIRK/RAK ADR](ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md)

> This contract freezes logical persistence responsibilities and transaction invariants. It is not executable SQL. Final column types, cryptographic encodings, exact constraints and migration order remain subject to independent cryptographic review and live-main revalidation. No migration 0048 is created in this stage.

## 1. Persistence rules

1. Map one private internal `accounts.user_id` to one random opaque `identity_subject_id`. Never expose or derive the public subject from email, phone, nickname, internal user ID or device labels.
2. Persist public key material, signed public statements, hashes and proof metadata only. Never persist AIRK/RAK/DIK private keys, recovery phrase, recovery secret, session tokens or raw one-time challenges.
3. Preserve exact signed bytes. Do not parse a signed object and later reserialize it with JSONB for signature verification. Canonical encoding is still undecided.
4. Root history, directory snapshots, revocation events and transparency checkpoints are append-only. Corrections are new signed events, not row rewrites.
5. Existing `devices`, `approvals`, `device_keys`, biometric signing keys, cleanup signing keys and MLS tables keep their current purposes. No key/table reuse.
6. All account identity state is scoped to the private `user_id` internally. Public APIs return only opaque subject/device identifiers and public cryptographic records.
7. Use UTC timestamps with database time for expiry/ordering. Keep existing Engine B numeric-millisecond conventions only at API adapters if required; the final schema should use a consistent timestamp representation.

## 2. Logical tables

Names below are provisional but canonical for this design. Before migration, reconcile naming with the current schema and existing migration conventions.

### 2.1 `account_identity_roots`

One current identity record per account.

| Logical field | Required | Constraint / meaning |
|---|---:|---|
| `user_id` | yes | FK to `accounts.user_id`, unique; never returned publicly |
| `identity_subject_id` | yes | Random opaque public subject, globally unique |
| `root_epoch` | yes | Monotonic non-negative integer |
| `protocol_version` | yes | Positive protocol version |
| `suite_id` | yes | Identifier from reviewed suite registry; no suite selected yet |
| `airk_public_key` | yes | Exact public key bytes only |
| `rak_public_key` | yes | Exact public key bytes only |
| `directory_version` | yes | Current monotonic directory version |
| `directory_hash` | yes | Hash of exact canonical signed directory payload |
| `transparency_log_id` | no | Reference to independent log |
| `created_at`, `updated_at` | yes | Database timestamps |
| `state` | yes | Active or explicitly suspended identity state |

Required constraints:
- unique `user_id` and unique `identity_subject_id`;
- `root_epoch >= 0`, `directory_version >= 1`;
- root update is compare-and-set against the previously read epoch and directory version;
- public identity subject is never reassigned to another account.

### 2.2 `account_identity_root_history`

Immutable genesis and root-rotation history.

- Primary key: opaque history record ID.
- Unique: (`identity_subject_id`, `root_epoch`).
- Store previous and next AIRK public keys, previous and next RAK public keys, previous/next root epochs, suite/protocol identifiers, exact rotation statement bytes, RAK signature bytes, new-AIRK proof bytes, creation time and transparency checkpoint reference.
- Genesis is epoch zero and has no previous root.
- Root rotation must advance exactly one epoch. No update/delete of accepted history rows.

### 2.3 `device_identity_certificates`

One certificate history per device; active certificate is unique per server device.

- Primary key: opaque certificate ID.
- Internal `device_key` FK references `devices.device_key`; never exposed.
- `identity_subject_id`, opaque identity device ID, root epoch, certificate serial, suite/protocol identifiers, DIK public key bytes, purpose, exact certificate payload bytes, AIRK signature bytes, issued/expiry timestamps, state and revocation-event reference.
- Purpose is fixed to account-device identity in this F-01 contract. It is not interchangeable with MLS, biometric step-up, cleanup or session credentials.
- Unique (`identity_subject_id`, `root_epoch`, certificate serial).
- Partial unique index: one active certificate per `device_key`.
- A certificate is valid only for its exact subject, server-resolved device, DIK, purpose, root epoch, nonce and expiry.

### 2.4 `identity_enrollment_requests`

Short-lived device enrollment workflow.

- Primary key: opaque enrollment ID.
- References private `user_id` and target `device_key`; public API never accepts these as authority.
- Store target DIK public bytes, suite/protocol, challenge hash, challenge purpose, created/expiry timestamps, proof bytes or proof-verification result, state, and approved-by device reference.
- Unique challenge hash; one-time challenge consumption must be atomic.
- State transitions: proof_required -> pending_primary_approval -> approved | denied | expired.
- No private key or raw challenge secret is persisted.
- Enrollment request must be bound to the device resolved from the bearer session at creation.

### 2.5 `identity_directory_snapshots`

Immutable, complete signed device-directory snapshots.

- Primary key: opaque snapshot ID.
- Store `identity_subject_id`, root epoch, directory version, previous directory hash, current directory hash, exact canonical payload bytes, AIRK signature bytes, issued/expiry timestamps and transparency checkpoint reference.
- Unique (`identity_subject_id`, `root_epoch`, directory version).
- A directory version cannot be overwritten. Same version + different hash is a hard conflict.
- Snapshot payload includes active device certificates and revocation tombstones; server must verify the payload against persisted certificate state before commit.

### 2.6 `identity_events`

Append-only event journal for genesis, enrollment, revocation and root rotation.

- Primary key: opaque event ID; monotonic per-subject sequence.
- Store subject, event type, root epoch, directory version, exact signed payload bytes, signer key reference, signature bytes, event hash and creation time.
- Unique (`identity_subject_id`, sequence) and unique event hash within the subject.
- No update/delete path for accepted events.
- Event, snapshot and corresponding root/certificate state transition are committed atomically.

### 2.7 `identity_transparency_checkpoints`

Cached external transparency checkpoint evidence.

- Primary key: opaque checkpoint ID.
- Store independent `log_id`, tree size, root hash, exact checkpoint bytes, issue/expiry times and consistency-proof bytes/reference.
- Unique (`log_id`, tree size).
- Engine B is a cache/distribution service, not the only log or witness.

### 2.8 `identity_transparency_witness_signatures`

Witness evidence attached to a checkpoint.

- Foreign key to checkpoint.
- Store stable witness ID, witness key/version reference, signature bytes and signed checkpoint hash.
- Unique (checkpoint ID, witness ID).
- Quorum policy and witness registry are not frozen. Do not hardcode a 2-of-3 threshold in DDL until the independent review approves it.

## 3. Transaction boundaries

### Genesis

- Lock/serialize identity creation for the private account.
- Verify the signed genesis statement, AIRK signature, RAK proof and primary DIK proof using the finalized crypto provider.
- Insert root, epoch-zero history, primary certificate, directory version 1, event and transparency outbox/reference atomically.
- Unique account and subject constraints prevent duplicate or conflicting genesis.

### Enrollment

- Create a short-lived challenge bound to the authenticated target `device_key`.
- Verify DIK proof-of-possession and consume challenge exactly once.
- Primary AIRK signature must bind the target device, subject, DIK, purpose, root epoch, nonce and expiry.
- Commit certificate, next full directory snapshot and event in one transaction.

### Revocation

- Operational `revokeDevice` is not a cryptographic directory revocation.
- For peer-verifiable revocation, require current AIRK signature over next directory version and target certificate/device.
- In one transaction: lock root row, verify current epoch/version/hash, consume update nonce, append revocation tombstone/event/snapshot, update active certificate state and apply operational device/session revocation.
- If the primary device is lost, root recovery/rotation is required before another device can perform identity-level revocation.
- Publish checkpoint via a durable outbox or retryable publication state; never mark transparency complete before independent evidence is verified.

### Root rotation

- Lock root row and require exact current epoch + 1.
- Verify RAK signature against the previously registered RAK public key, new-AIRK proof-of-possession, subject, nonce, expiry and rotation statement.
- Append root history and root-rotation event; set current root; establish the new directory under the new epoch; retire prior root authority atomically.
- No session approval, email/SMS code, biometric key, cleanup key or MLS key can authorize rotation.

## 4. Concurrency and integrity

- Serialize all root/directory mutations for one account using row-level `SELECT ... FOR UPDATE` on `account_identity_roots` (or a reviewed equivalent for genesis before the row exists).
- Use one transaction for nonce consumption and the state mutation it authorizes.
- Reject stale root epoch, stale directory version, wrong previous hash, same-version conflicting hash, expired challenge, replayed nonce, duplicate serial and revoked target device.
- Enforce unique constraints in PostgreSQL, not only in application code.
- Memory-store adapter must provide identical externally observable atomicity and conflict behavior.
- External transparency publication should use a durable outbox; an API response must distinguish "directory committed, checkpoint pending" from "directory and independent checkpoint verified". The exact allowed trust state is defined by the crypto review.

## 5. Indexing and query boundaries

- Unique index on `account_identity_roots.user_id` and `identity_subject_id`.
- Index pending enrollment requests by (`user_id`, state, expiry).
- Index certificates by (`identity_subject_id`, state) and by internal `device_key`.
- Index directory snapshots by (`identity_subject_id`, root_epoch DESC, directory_version DESC).
- Index root history by (`identity_subject_id`, root_epoch DESC).
- Index events by (`identity_subject_id`, sequence DESC).
- Index checkpoints by (`log_id`, tree_size DESC); witness signatures by checkpoint.
- Avoid public search endpoints and global enumeration of identity subjects.

## 6. Migration plan (not authorized by this draft)

- Recheck live `main`, migration registry, schema version and all migration files immediately before implementation.
- The audited baseline ended at `0047-notifications-inbox`; `0048` is only the expected next prefix, not yet reserved.
- Add the migration and update `schema.sql`, migration runner/version markers, PostgreSQL store, memory store and migration-integrity fixtures together.
- Do not backfill existing devices from MLS, biometric, cleanup or session material.
- Existing accounts remain `identity_not_enrolled` until a real primary-device enrollment ceremony completes.

## 7. Explicit non-claims and blockers

- No SQL DDL or migration is supplied here.
- No API route, database table, key provider or runtime behavior is implemented.
- Signature suite, canonical signed-byte encoding, recovery derivation, certificate serialization, transparency log format, witness quorum, platform hardware floor and exact challenge format remain unresolved.
- This contract must be revised against the independent cryptographic review before any runtime implementation.
