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
2. The local OpenMLS SQLite provider stores a KeyPackageBundle in openmls_key_packages, keyed by key_package_ref. The bundle includes the public KeyPackage and its private init/encryption key material. openmls_encryption_keys is a separate provider store and must not be assumed to be a dependency of every KeyPackage. The schema does not declare a foreign key between these tables.
3. openmls_psks and openmls_signature_keys are also provider tables without a room_id or group_id ownership column.
4. The organization client has a separate provider/database. Its Welcome path calls StagedWelcome::new_from_welcome() with that organization provider. The Welcome processing, KeyPackage consumption, room index, and Welcome receipt are intentionally performed in one destination SQLite transaction.
5. The server KeyPackage upload/count endpoints in this client are device-oriented; the client code shown does not assign an organization scope to an uploaded KeyPackage.
6. Existing room migration exports/imports group state, but does not define a reviewed ownership-transfer protocol for application-managed KeyPackages, signature key pairs, or PSKs. The OpenMLS 0.9.2 compatibility migration tests demonstrate separate migration helpers for these application-managed objects.
7. The Flutter session routes ensure_key_packages() only to the personal Client. During sync(), it syncs the personal Client and then each organization Client separately. Each organization Client processes its own pending Welcomes against its own provider/database. This confirms the source/destination split: published device KeyPackages are held by the personal provider, while organization Welcome processing looks in the organization provider.

8. The pinned OpenMLS 0.9.2 implementation resolves a Welcome's KeyPackage by iterating Welcome.secrets() and reading each EncryptedGroupSecrets.new_member() reference. It loads the full bundle through StorageProvider::key_package(). For an ordinary KeyPackage it deletes that bundle; for a last-resort package it deliberately does not delete it. The public Welcome API therefore provides the exact reference without byte-offset parsing or SQL guessing.
9. OpenMLS 0.9.2 compatibility tests demonstrate the 0.8.1 -> 0.9.2 bridge for a KeyPackageBundle: read the old bundle through the old StorageProvider API, bridge the value through serde_json, compute/verify the current KeyPackageRef, and write it with the current StorageProvider API. The same test file separately demonstrates migration helpers for signature key pairs and PSKs.

Relevant source files:
- inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs
- inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/legacy_migration.rs
- inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage/migrations/V1__initial.sql
- inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage/src/key_packages.rs
- inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage/src/encryption_key_pairs.rs
- OpenMLS v0.9.2: openmls/src/group/mls_group/creation.rs (Welcome lookup and last-resort behavior)
- OpenMLS v0.9.2: compat_tests/tests/test_migration.rs (0.8.1 -> 0.9.2 application-managed material migration)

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
- Read the exact KeyPackage reference from the parsed Welcome by iterating Welcome.secrets() and reading each new_member() reference, matching OpenMLS 0.9.2's own keys_for_welcome() implementation. Do not derive it from a guessed byte offset or a SQL heuristic.
- The source provider can load the full KeyPackageBundle for that reference. First attempt the current 0.9.2 provider API; if the bundle is not present there, attempt the legacy 0.8.1 provider API and bridge the bundle to 0.9.2. The bundle contains the public KeyPackage plus private init and encryption key material.
- The source and destination schema/provider versions are explicitly supported.
- A durable migration journal can serialize all operations for the same device and KeyPackage reference.

If any precondition fails, do not import the Welcome, do not ACK it, and do not delete or quarantine its source material.

### State machine

1. **PREPARE:** create a source-side journal entry containing migration ID, room ID, organization ID, destination storage ID, KeyPackage reference, provider version, schema fingerprint, and a digest of the serialized transfer bundle. The source provider must treat the reserved KeyPackage as unavailable to every competing operation.
2. **EXPORT:** read the exact KeyPackageBundle through the current 0.9.2 StorageProvider API when available. If it is a legacy 0.8.1 bundle, read it through the 0.8.1 StorageProvider API and bridge it to 0.9.2 using the serde_json compatibility technique demonstrated by OpenMLS v0.9.2 compat_tests/tests/test_migration.rs. Compute the 0.9.2 hash reference and require its bytes to equal the Welcome's new_member() reference before writing. Do not issue broad table copies or copy openmls_encryption_keys as an assumed KeyPackage dependency.
3. **IMPORT:** in one destination transaction, call the 0.9.2 StorageProvider::write_key_package() with the bridged bundle and write a matching destination journal record. Reject a conflicting existing row; identical content is accepted only when the journal identity and digest also match.
4. **VERIFY:** read the KeyPackageBundle back through the destination provider API. Verify the Welcome reference, recomputed KeyPackageRef, ciphersuite, public package, provider version, and bundle digest.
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

Treat last-resort KeyPackages as a separate type with explicit reuse semantics. OpenMLS 0.9.2 deliberately does not delete a last-resort bundle when processing a Welcome. Do not route it through the ordinary one-time transfer/delete path. Confirm server claim behavior and concurrent reuse semantics before choosing whether to keep it in a device-level vault or make a controlled destination copy. A generic “copy all KeyPackages” implementation is prohibited.

### PSKs

External/application PSKs are application-managed: OpenMLS 0.9.2's compatibility tests show that the application must already hold the PSK ID and secret bytes, then re-store the secret under the current-version PSK ID. The stored PSK secret is not publicly readable through the provider API. Resumption PSKs, including reinit/branch usages, are group-owned and travel inside the group migration bundle. Therefore classify external/application PSKs separately from group resumption PSKs. InOne must prove whether it creates any external/application PSKs and retain their IDs/secrets in an application-owned registry; if it has no registry or cannot prove provenance, block when such rows are present. Never copy all openmls_psks rows into every organization store.

### Signature identity

Treat the signing identity as device identity, not room state. Continue using the platform-protected identity source and verify that the organization provider resolves the same expected public identity. Do not export plaintext private signing material into an organization database merely to make migration pass.

### Encryption key pairs

A row in openmls_encryption_keys is not automatically part of a KeyPackageBundle and is not automatically owned by a room. Determine its role through the 0.8.1/0.9.2 StorageProvider API and the group migration implementation. Group epoch key pairs must be handled by the group-state migration path; do not copy this table as a blanket KeyPackage dependency. If the same key is referenced by multiple live objects, it cannot be deleted as part of one room's cleanup.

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

- Implement and verify extraction of the exact KeyPackage reference from Welcome.secrets().new_member() without mutating storage.
- Confirm the 0.8.1 -> 0.9.2 serde_json bridge for the exact KeyPackageBundle types and assert the old/new hash reference is identical.
- Confirm group migration covers all openmls_encryption_keys and epoch key-pair records needed by the migrated group; do not conflate these with KeyPackageBundle contents.
- Confirm last-resort KeyPackage reuse/consumption semantics end-to-end.
- Confirm whether a device-level shared vault or a journaled per-destination transfer is the safer long-term provider architecture.
- Confirm whether InOne creates external/application PSKs, where their IDs and secret bytes are held, and whether any supported room flow uses them. Resumption PSKs are group-owned and already belong to the group migration bundle.
- Confirm all supported legacy schema fingerprints and the ownership of every virtual-client table.

Until these gates are closed, implementation must remain fail-closed.
