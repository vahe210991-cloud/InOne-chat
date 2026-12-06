# OpenMLS migration import atomicity audit

Date: 2026-12-06  
Repository: `vahe210991-cloud/InOne-chat`  
PR: #210  
Audited branch: `feature/beta1-org-purge-p0-execution-2026-11-30`  
Audited HEAD: `8227b8f22c6d3c8912fe03644d70952c2e63760b`

## Scope

Determine whether OpenMLS 0.9.2 provides a supported full-state re-export/equality proof for a group imported from the OpenMLS 0.8.1 migration bundle, and identify a crash-safe import boundary without weakening source retention.

## Confirmed upstream API facts

The repository pins the legacy exporter to OpenMLS commit `c2fc93330d4b0d40518920e253ea3645f2adb3af` and uses crates.io OpenMLS `=0.9.2` for the importer.

1. The 0.8.1 `GroupMigrationBundle` contains the complete `MlsGroup` plus:
   - current-epoch encryption key pairs;
   - encryption key pairs belonging to pending (uncommitted) update leaf nodes.

   Its `export_for_migration` implementation loads those key pairs from storage. Source: https://github.com/openmls/openmls/blob/c2fc93330d4b0d40518920e253ea3645f2adb3af/openmls/src/group/mls_group/mod.rs

2. In OpenMLS v0.9.2, the importer bundle has the same three logical components. Its public `store` method writes the group state, current epoch key pairs, and pending-update key pairs. The group-state helper writes the public tree/context/confirmation tag/transcript hash, clears and rewrites proposal queue and own-leaf-node accumulation, and writes group secrets/config/state. Source: https://github.com/openmls/openmls/blob/v0.9.2/openmls/src/group/mls_group/migration_import.rs

3. The v0.9.2 crate exposes `migration-import`, but does not expose a corresponding `migration-export` feature. The migration-import bundle is deserializable; serialization is only conditionally derived under `test-utils`. There is no public v0.9.2 API to re-export a destination group as a migration bundle for production equality comparison. Source: https://github.com/openmls/openmls/blob/v0.9.2/openmls/Cargo.toml and https://github.com/openmls/openmls/blob/v0.9.2/openmls/src/group/mls_group/migration_import.rs

4. The v0.9.2 import `store` documentation explicitly states that it replaces existing state for the same GroupId. The method performs multiple storage writes; it is not itself an application-level atomic transaction. Therefore it must not be treated as a single atomic operation merely because it is one Rust method call.

## Consequence

The current fail-closed behavior in `legacy_migration.rs` is correct: an already-present destination group cannot be accepted as a completed import based only on GroupId, epoch, and member signature keys.

A post-import receipt written in a separate transaction is not sufficient. A process crash between provider writes and receipt persistence leaves an ambiguous partial destination. A receipt must be committed atomically with every OpenMLS provider write.

## Safe implementation direction

The viable near-term design is an application-controlled SQLite transaction boundary on the exact destination SQLCipher connection:

1. Quiesce MLS access under the existing account/device lifecycle lock. Keep destination routing disabled until the application migration journal has committed cutover.
2. Export the still-authoritative legacy group and compute a SHA-256 digest over the exact serialized bridge bytes.
3. Start an explicit write transaction on the destination connection.
4. Call OpenMLS 0.9.2 migration bundle `store` using a provider backed by that same connection.
5. Insert a versioned migration receipt containing the GroupId and source-bundle digest into a dedicated destination control table, using the same connection and transaction.
6. Commit the transaction. Any provider write or receipt failure must roll back the whole import.
7. On restart, accept an existing destination only if the receipt exists, its GroupId and digest match the still-authoritative source export, the destination group loads successfully, and the migration lifecycle guarantees that no destination MLS operation was permitted before cutover. Otherwise fail closed and preserve source.
8. The receipt must not be treated as a general-purpose integrity proof after destination routing is enabled. It proves atomic completion of the import boundary, not immutability of future group state.

This design must be validated with process termination before transaction commit, after commit but before journal checkpoint, destination receipt deletion/mutation, source-bundle digest mismatch, and injected provider write failures. The SQLCipher transaction and receipt must be tested on the same physical connection used by the OpenMLS storage provider.

## Remaining limitation

This does not create a public full-state re-export/equality API in OpenMLS 0.9.2. If the lifecycle cannot guarantee that the destination remains quiescent between atomic import and journal cutover, the receipt design is insufficient and migration must remain blocked. In that case the correct next step is a reviewed OpenMLS fork/API extension that supports destination bundle export or a complete typed storage-state comparison, followed by mutation tests for provider-managed state.

## Disposition

- Keep the current fail-closed guard until the atomic import boundary and lifecycle barrier are implemented and tested.
- Do not purge the legacy source on receipt presence alone.
- Do not change `safeToPartition: false` or any ownership fail-closed guard.
- PR #210 remains Draft and unmerged.
