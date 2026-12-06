# OpenMLS destination provider-state fingerprint implementation

**Date:** 2026-12-06  
**PR:** #210 (Draft, unmerged)  
**Working branch:** `feature/beta1-org-purge-p0-execution-2026-11-30`  
**Implementation commits:** `1dc691a8e01e35a64b0c6bfe6fd33a60ef589093`, `3465b6c825ea26fd554a2ef907a6ec2a61758438`, `b136f0f73ebb74db92474b6f9c9e4a7fcdfe6ac0`, `241dce558c286304316e6c82d94ba917d9d8194b`, `2c22e0e1285c755628458bcd642f0350c1b0b2ce`, `208fb12dc0ce55d64f12628435a802d7fed3e339`

## Implemented in the migration bridge

The OpenMLS 0.9.2 destination migration path now contains a versioned provider-state fingerprint implementation in `mls-client/src/legacy_migration.rs`.

The fingerprint includes, for the migrated GroupId only:

- `openmls_group_data`;
- `openmls_proposals`;
- `openmls_own_leaf_nodes`;
- `openmls_epoch_keys_pairs`;
- exact `openmls_encryption_keys` rows referenced by a migration-specific ownership table.

Rows are queried in canonical order. The digest includes a domain separator, fingerprint version, GroupId, table/type tags, explicit length-prefixes, typed SQL values, and per-table row counts. Provider table inventory, ordered column names/types, primary-key definitions, nullability constraints, provider versions and known group-data variants are checked; unknown provider tables, unsupported schema shapes, unsupported SQL value types, missing referenced encryption-key rows, or shared key ownership fail closed.

## Encryption-key ownership capture

The OpenMLS encryption-key table has no GroupId. The bridge therefore installs a transaction-local SQLite trigger on the exact destination connection before calling `GroupMigrationBundle::store`. The trigger records public-key references written during that import. Those exact references are persisted in `inone_legacy_migration_key_ownership` in the same SQLCipher transaction as provider writes and the receipt.

The bridge does not select all encryption-key rows and does not infer ownership from epoch coincidence. A key already owned by another migrated group causes a safe refusal.

## Receipt and resume behavior

The versioned receipt stores:

- GroupId;
- receipt version;
- source-bundle SHA-256;
- destination fingerprint version;
- destination-state SHA-256.

The receipt is inserted in the same SQLCipher transaction and on the same connection as `GroupMigrationBundle::store`. A failed receipt insert therefore rolls back the imported provider state.

When a destination group already exists, resume requires a complete receipt, matching source digest, supported receipt/fingerprint versions, a freshly recomputed matching destination fingerprint, and matching GroupId, epoch and sorted membership. Any mismatch refuses resume and leaves the legacy source authoritative.

## Added adversarial coverage

The migration regression now exercises:

- a successful matching resume and SQLCipher close/reopen;
- unrelated organization group data not perturbing the target fingerprint;
- mutations to proposals, group data, own leaf-node material, epoch key-pair material and referenced encryption-key bytes changing the fingerprint;
- resume refusal after destination provider-state tampering;
- refusal when a referenced encryption-key row is missing;
- atomic rollback when receipt persistence is deliberately failed;
- a combined OpenMLS plus room-owned application-table copy fixture, with account-global tokens/config not copied.

## Important limitations; acceptance remains blocked

This implementation is an initial code increment, not proof that all migration P0 criteria are closed.

1. GitHub Actions for the latest implementation SHA must complete successfully. Queued/cancelled runs are not passing results.
2. The current fingerprint covers the reviewed OpenMLS group tables and exact imported encryption-key references. It does not migrate or classify application-managed signature keys, external PSKs, KeyPackages, virtual-client state, or event-related global rows. Their ownership inventory must remain fail-closed.
3. The combined fixture test exercises the OpenMLS bridge and room-table copy primitive, but it is not yet a full `MlsSession` end-to-end test through catalog routing and source purge.
4. SQLCipher connection reopen is not a true process-kill/restart test. Forced process termination and recovery must still cover every durable journal checkpoint, especially source cleanup completed before catalog finalization.
5. Negative end-to-end tests for stale/revoked scope, missing destination key, destination conflicts, unresolved processed-event ownership, disk failures and key-store failures remain required.
6. The schema validator checks known provider table inventory, ordered column names/types, primary-key definitions and nullability constraints. Additional schema mutations should still be covered by the native MLS CI suite.
7. The transaction-local capture proves which encryption-key public keys were written by this import. It does not authorize deleting any source/global key material; source cleanup still requires independently proven ownership.

## Safety disposition

- Keep `safeToPartition: false` for any unclassified source inventory.
- Do not purge source state or send purge ACK on receipt presence alone.
- Keep destination routing disabled until the application migration journal commits the verified cutover.
- PR #210 remains Draft and must not be merged until every acceptance criterion passes on the exact final HEAD.
