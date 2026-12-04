# MLS device-global key material and legacy ownership migration

**Status:** design proposal, not implementation  
**Repository baseline:** PR #213 head 9dcbb2f98737aadc67f5b041deb394f11b9e144f  
**Working branch:** work/mls-key-material-ownership-2026-12-04  
**Scope:** legacy personal MLS database -> isolated organization MLS database

## 1. Decision summary

Do not classify provider-wide key rows as room-owned from their table names, row counts, or the presence of a room migration. Keep the migration fail-closed until the exact ownership and dependency of every row is proven.

For an organization Welcome, do not copy all device key material into the organization database. The only acceptable initial design is a **journaled, exact-object transfer of the one-time KeyPackage material actually referenced by that Welcome**, including every dependency required by the OpenMLS provider. The source object must be reserved before the destination can use it, and the source copy must not be deleted until destination consumption and the durable Welcome receipt are confirmed.

This is a design decision to validate against the exact OpenMLS storage APIs before implementation. If the exact KeyPackage reference and complete dependency closure cannot be obtained without guessing, the Welcome remains pending and the migration fails closed.

## 2. Verified implementation facts

At the PR #213 baseline:

1. Client::ensure_key_packages() builds KeyPackages using the personal client's provider and signer, then publishes the serialized public KeyPackage through POST /mls/key-packages. The last-resort package is published through a separate endpoint.
2. The local OpenMLS SQLite provider stores KeyPackage entities in openmls_key_packages, keyed by key_package_ref. Encryption key pairs are stored separately in openmls_encryption_keys, keyed by public_key. The schema does not declare a foreign key between these tables.
3. openmls_psks and openmls_signature_keys are also provider tables without a room_id or group_id ownership column.
4. The organization client has a separate provider/database. Its Welcome path calls StagedWelcome::new_from_welcome() with that organization provider. The Welcome processing, KeyPackage consumption, room index, and Welcome receipt are intentionally performed in one destination SQLite transaction.
5. The server KeyPackage upload/count endpoints in this client are device-oriented; the client code shown does not assign an organization scope to an uploaded KeyPackage.
6. Existing room migration exports/imports group state, but does not define a reviewed ownership-transfer protocol for device-global KeyPackages, encryption keys, or PSKs.

Relevant source files:
- inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs
- inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/legacy_migration.rs
- inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage/migrations/V1__initial.sql
- inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage/src/key_packages.rs
- inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage/src/encryption_key_pairs.rs

## 3. Ownership classes

| Class | Data | Rule |
|---|---|---|
| Room-owned | OpenMLS group rows with group_id; application rows with verified room_id | Migrate only after exact room/group mapping and schema validation |
| Device-global | Signature identity and device-level KeyPackage inventory | Never assign to a room by table name or by co-location |
| KeyPackage dependency | Encryption key pair(s) required to use a specific KeyPackage | Transfer only when the OpenMLS storage API proves the exact dependency |
| Unclassified provider-global | PSKs and any provider row without a proven owner | Block migration if present and relevant; never copy wholesale |
| Derived/event state | Processed markers and receipts | Resolve through exact event/room references; orphan rows block |
| Virtual-client state | Virtual-client secrets, operation trees, retained KeyPackage material, registered epochs | Block until every row is mapped to a verified owning group and epoch |

A zero-row table is not proof that the table is irrelevant. The inventory must record its schema fingerprint and row count, and distinguish “known empty” from “not inspected”.

## 4. Exact KeyPackage transfer protocol

### Preconditions

- Authenticated server metadata confirms the Welcome's room belongs to the target organization and target storage ID.
- The OpenMLS Welcome parser/API identifies the exact KeyPackage reference that the Welcome consumes. Do not derive it from a guessed byte offset or a SQL heuristic.
- The source provider can load that exact KeyPackage and all dependencies.
- The source and destination schema/provider versions are explicitly supported.
- A durable migration journal can serialize all operations for the same device and KeyPackage reference.

If any precondition fails, do not import the Welcome, do not ACK it, and do not delete or quarantine its source material.

### State machine

1. **PREPARE:** create a source-side journal entry containing migration ID, room ID, organization ID, destination storage ID, KeyPackage reference, provider version, schema fingerprint, and a digest of the serialized transfer bundle. The source provider must treat the reserved KeyPackage as unavailable to every competing operation.
2. **EXPORT:** use OpenMLS storage APIs to export only the exact KeyPackage entity and its proven dependency closure. Do not issue broad table copies.
3. **IMPORT:** in one destination transaction, insert the exact entities and a matching destination journal record. Reject a conflicting existing row; identical content is accepted only when the journal identity and digest also match.
4. **VERIFY:** read the entities back through the destination provider API. Verify KeyPackage reference, public key/dependency references, provider version, and bundle digest.
5. **CONSUME:** run the existing Welcome processing transaction in the destination database. OpenMLS consumes the KeyPackage; the same transaction persists the organization group, room index, and durable Welcome receipt.
6. **FINALIZE:** only after destination commit and receipt verification, mark the source journal consumed and delete the exact source KeyPackage/dependency rows that are proven exclusive to it. If a dependency is shared or ownership is ambiguous, retain it and block final cleanup.
7. **ACK:** acknowledge the server Welcome only after the durable destination receipt is confirmed, preserving the current ACK-after-persistence rule.

### Crash recovery

- Crash before PREPARE: no state changed.
- Crash after PREPARE but before IMPORT: source KeyPackage remains reserved; resume using the same migration ID.
- Crash after IMPORT but before CONSUME: verify destination digest and resume; never create a second transfer identity.
- Crash after CONSUME but before FINALIZE: destination receipt proves completion; finalize the source tombstone idempotently.
- Any digest mismatch, conflicting journal, unsupported schema, or uncertain ownership: stop and require explicit recovery. Never “repair” by overwriting either database.

The journal must enforce one active reservation per KeyPackage reference across the device. Concurrent organization Welcomes cannot reserve or consume the same one-time package.

## 5. Special handling

### Last-resort KeyPackage

Treat last-resort KeyPackages as a separate type with explicit reuse semantics. Do not route them through the ordinary one-time transfer path until the server's claim/consumption contract and OpenMLS behavior are proven. A generic “copy all KeyPackages” implementation is prohibited.

### PSKs

A PSK row has no room owner in the current schema. Parse the imported group's PSK references using supported OpenMLS APIs. Transfer a PSK only if its application provenance, exact reference, and target authorization are all proven. Otherwise block the migration. Never copy all openmls_psks rows into every organization store.

### Signature identity

Treat the signing identity as device identity, not room state. Continue using the platform-protected identity source and verify that the organization provider resolves the same expected public identity. Do not export plaintext private signing material into an organization database merely to make migration pass.

### Encryption key pairs

A row in openmls_encryption_keys is not automatically owned by the KeyPackage with a similar or associated name. Determine the exact storage key dependency through the provider API. If the same encryption key is referenced by multiple live objects, it cannot be deleted as part of one room's cleanup.

## 6. Inventory requirements

Replace the current heuristic-only inventory with a versioned report containing:

- database identity and SQLCipher/provider version;
- exact schema fingerprint for every user table;
- primary-key and unique-key definitions;
- foreign-key definitions and PRAGMA foreign_key_check result;
- row count for every table;
- ownership class and evidence for every table and every row class;
- exact room/group mapping evidence;
- KeyPackage dependency graph and duplicate/shared-reference checks;
- orphan and unclassified row counts;
- migration journal consistency and destination collision checks.

The report may set safeToPartition=true only when every row is classified, every dependency is closed, every schema is supported, and all integrity checks pass. Empty-but-known tables are explicitly classified; unknown tables or columns force false.

## 7. Required implementation sequence

1. Add read-only schema/inventory reporting and fixtures for every supported legacy schema version.
2. Implement OpenMLS API-level extraction of the exact KeyPackage reference and dependency closure from a Welcome.
3. Add the source reservation journal and concurrency barrier.
4. Add destination import/verification and crash-resumable state transitions.
5. Integrate Welcome consumption and source finalization without weakening ACK semantics.
6. Classify PSK and virtual-client records independently.
7. Add failure-injection tests for every journal transition, duplicate reservation, process restart, digest mismatch, shared dependency, and unsupported schema.
8. Only then consider enabling safeToPartition for a fully classified database.

## 8. Explicit non-goals

- No blanket copying of provider-global tables.
- No automatic deletion of unclassified source records.
- No weakening of safeToPartition or migration preflight.
- No migration of MLS data based only on a room name, table name, or assumed UTF-8 GroupId.
- No changes to PR #207, #210, or #213 in this design step.
- No merge.

## 9. Open technical gates before implementation

- Confirm the exact OpenMLS API path for extracting the consumed KeyPackage reference from a Welcome without mutating storage.
- Confirm the complete storage dependency closure for the relevant OpenMLS version, including whether KeyPackage decryption material is stored inside the KeyPackage entity or in separate provider rows.
- Confirm last-resort KeyPackage reuse/consumption semantics end-to-end.
- Confirm whether a device-level shared vault or a journaled per-destination transfer is the safer long-term provider architecture.
- Confirm how PSK IDs are created by InOne and whether any supported room flow uses external PSKs.
- Confirm all supported legacy schema fingerprints and the ownership of every virtual-client table.

Until these gates are closed, implementation must remain fail-closed.
