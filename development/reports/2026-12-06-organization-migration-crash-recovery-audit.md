# Organization migration crash-recovery audit

**Date:** 2026-12-06  
**PR:** #210 (Draft)  
**Audited head:** `bbddef52088bf74843087f32761f9cb3e00e0a5e`  
**Disposition:** P0 #4 remains blocked. No source purge or merge authorization is granted by this audit.

## Scope

Reviewed the session-level migration executor in `mobile/rust/src/api/session.rs`, the application-table migration in `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`, the typed OpenMLS bridge in `mls-client/src/legacy_migration.rs`, the vendored SQLCipher storage provider schema, and OpenMLS 0.9.2 migration API documentation.

## Confirmed safe ordering

The current executor has the intended forward-only journal sequence:

`planned -> copying -> verifying -> cutover_pending_source_purge -> committed`

- Ownership preflight runs before destination reservation and journal creation for a new migration.
- Before durable cutover, a missing legacy room is rejected; destination MLS state alone is not accepted as proof that application data was copied.
- The control-store cutover operation commits destination room bindings, destination readiness, and the `cutover_pending_source_purge` journal state before source cleanup begins.
- Recovery in `cutover_pending_source_purge` skips source-to-destination copying, verifies destination room state, and resumes source cleanup forward-only.
- Each application room-table copy is performed in a destination transaction and compares source and destination rows; conflicting destination application rows abort the transaction.
- Source room purge is retried only while source room state remains, and journal finalization follows source-absence verification.

These are code-path findings, not proof of process-kill recovery at every boundary.

## OpenMLS resume equality: API constraint confirmed

The existing-destination resume branch in `legacy_migration::migrate_legacy_group` checks the durable source-bundle digest, GroupId, epoch, and sorted member signature keys. It does not prove that every imported provider-owned value is unchanged.

The OpenMLS 0.9.2 API review establishes:

- `GroupMigrationBundle` is an opaque import type with private fields and a public `store` method.
- Its normal feature surface provides `Deserialize`; `Serialize` is gated behind `test-utils`.
- The 0.9.2 crate does not expose a supported current-version `export_for_migration` API. OpenMLS migration documentation explicitly describes export on the previous-version crate and import on the current-version crate.
- The bundle owns the group state, queued proposals, pending commit state, group encryption key pairs, and resumption PSK store.
- Signature key pairs, external/application PSKs, and KeyPackages are application-managed and are not in the group migration bundle. They require separate ownership-aware migration.

Therefore, a simple deserialize/serialize round-trip of the current destination group is not an available production API and must not be invented or enabled by turning on test-only serialization in a release build.

### Required correction

Implement a versioned destination-state fingerprint over the exact OpenMLS provider records owned by the migrated group, persisted atomically with the existing source-bundle digest receipt. The fingerprint must cover all group-scoped provider records, including group data, proposals, own leaf nodes, epoch encryption key pairs, and the encryption-key records referenced by the group's imported state (including pending update leaf material). It must use canonical row ordering and unambiguous length-prefixing/type tags before hashing.

The implementation must fail closed if any required table, column, referenced key row, provider version, or ownership relationship cannot be classified. Do not hash only GroupId/epoch/member keys. Do not include unrelated organization rooms in a way that makes multi-room recovery nondeterministic. Application-managed signature keys, external PSKs, and KeyPackages remain separate migration obligations and must not be silently treated as covered by the OpenMLS group receipt.

The fingerprint is computed after `GroupMigrationBundle::store` and before receipt commit, on the same SQLCipher connection and transaction. On resume, recompute it and require exact equality before accepting the existing group.

### Required adversarial tests

1. Mutate a queued proposal row while preserving GroupId, epoch, and member signature keys. Resume must reject.
2. Mutate a group-data row (for example retained epoch/message-secret state) while preserving visible metadata. Resume must reject.
3. Mutate or remove a referenced group encryption-key row, including pending update key material. Resume must reject.
4. Add an unrelated second group and prove that its records do not perturb the first group's fingerprint.
5. Confirm that a failed/mismatched fingerprint leaves the source intact, does not enable destination routing, and does not permit source purge.
6. Confirm fingerprint and receipt are committed atomically with imported provider writes and survive a real process restart.

## Checkpoint acceptance matrix

| Interruption point | Required recovery result | Current evidence |
|---|---|---|
| Before destination reservation | Source remains authoritative; retry plans cleanly | State-machine/preflight coverage; no process-kill test |
| After destination reservation, before journal | Unreferenced destination remains non-routable and safely reclaimable or explicitly blocked | Not demonstrated end-to-end |
| After journal `planned` | Retry advances to copying; source intact | Journal validation tests |
| After journal `copying`, before OpenMLS import | Retry imports from intact source | Not process-kill tested |
| After OpenMLS import, before application copy | Destination provider fingerprint must match before reuse | **Blocked by missing full-state fingerprint** |
| During application-table transaction | Transaction rolls back; retry copies all room rows | Transaction/conflict tests exist; no process-kill test |
| After application copy, before `verifying` journal | Retry remains idempotent and verifies complete rows | Partially covered by replay tests |
| After `verifying` journal, before cutover | Source remains authoritative and intact | Ordering visible in code; no process-kill test |
| After durable cutover, before first source purge | Destination remains authoritative; recovery continues cleanup only | Durable journal recovery tests exist; full session restart scenario still required |
| During multi-room source purge | Already purged rooms stay purged; remaining rooms resume; destination never rolls back | Idempotent per-room path; no process-kill test |
| After final source purge, before journal finalization | Recovery verifies source absence and finalizes without recopy | Code path present; dedicated process-kill test still required |
| After `committed` | Normal routing opens destination; source room state absent | Session lifecycle restart test exists, but not combined with this migration |

## Additional required tests

1. Terminate and restart the actual session process at every checkpoint in the matrix, then assert journal state, source state, destination state and routing authority.
2. Verify a source database with a missing/revoked server scope, missing destination key, SQLCipher open failure, disk-full, destination conflict, or unresolved processed-event ownership never reaches source purge.
3. After successful cutover and restart, send and receive an MLS application message through the organization route; prove no fallback to the stale personal source.
4. Verify a multi-room organization migration interrupted after any individual room purge resumes without losing or resurrecting room state.
5. Verify the separately managed signature-key, external-PSK, and KeyPackage ownership paths before declaring the complete organization migration accepted.

## Current disposition

- Keep PR #210 Draft and unmerged.
- Keep `safeToPartition: false` for any inventory with unresolved rows or unassigned key material.
- Do not purge source data, send purge ACK, or infer migration completion from green CI alone.
- The exact-SHA CI suite on the audited head passed, but this does not close the missing full-state fingerprint, application-managed key-material, or process-kill acceptance gates.


## Follow-up implementation review (2026-12-06)

The branch has since added meaningful implementation and test coverage beyond the audited baseline above:

1. `Client::migrate_legacy_room_to` now opens one destination SQLCipher transaction, calls `migrate_legacy_group_in_transaction`, copies the explicitly room-owned application tables through that same transaction, and commits only after both MLS and application data succeed. The destination OpenMLS provider, receipt, and application rows therefore share one transaction and one physical connection.
2. The migration bridge writes a versioned destination provider-state fingerprint and source-bundle digest receipt in that transaction. It fingerprints group data, proposals, own leaf nodes, epoch key pairs, and exact encryption-key public-key references captured during import.
3. The bridge now has subprocess-abort tests for termination after provider writes but before receipt, after receipt but before application copy, after application copy but before transaction commit, and after the combined transaction commit. The tests reopen SQLCipher and verify that the MLS group, receipt schema and application rows are all absent before commit and all present after commit; the legacy source group remains present.
4. The control-store test suite now has a subprocess-abort recovery test at the durable journal checkpoints: planned, copying, verifying, cutover, source-purged-before-finalized, and finalized. It reopens the control store and source database after child-process termination, checks the durable journal/catalog state and source row count, and exercises forward recovery to finalization.

These are real child-process terminations, not connection-close simulations. They materially close the previously identified import-transaction and control-journal crash-test gaps.

### Remaining boundary

The new process-kill tests exercise the OpenMLS+application SQLCipher transaction and the control-store journal state machine independently. They do **not yet** prove a single end-to-end `MlsSession` process-kill/restart scenario that invokes the actual server-authorized migration orchestrator, verifies destination routing remains disabled before durable cutover, and resumes source cleanup through the full session lifecycle. The control-store recovery test manually drives the journal transitions after reopening rather than invoking `MlsSession::migrate_legacy_organization_rooms` itself.

The complete P0 acceptance therefore remains blocked by:
- actual session-level crash/restart recovery and route-authority assertions across every journal checkpoint;
- negative end-to-end cases for stale/revoked scope, missing destination key, destination conflicts, unresolved processed-event ownership, disk failures and key-store failures;
- separate ownership-aware handling of application-managed signature keys, external PSKs, KeyPackages, virtual-client state and event-related global rows;
- successful required CI on the final exact HEAD.

The source ownership inventory remains fail-closed. No source purge or merge authorization is granted by these follow-up tests.

### Source key manifest integrity hardening (2026-12-06)

The follow-up implementation now validates every source-side encryption-key manifest, including manifests that import zero encryption keys. Each manifest must have a canonical migration ID and destination storage ID, a non-empty UTF-8 GroupId mapped to a known source room, a 64-character hexadecimal source-bundle digest, a non-negative imported-key count, and an exact match between the declared and recorded ownership-row counts.

The same integrity check is applied in both the ownership inventory and the source-key purge preflight. The no-provider-key-table path also validates manifest-only metadata, so an empty key table cannot bypass malformed or orphaned zero-key manifests. Regression tests cover malformed zero-key manifests, valid empty manifests, and manifest-only databases.

Latest implementation commits:
- `067ad91e` — validate every source key ownership manifest
- `db8b1673` — reject malformed zero-key source manifests
- `960d8582` — validate key manifests without provider key table
- `f5bf1fa0` — test empty provider manifest-only ownership
- `c02f772d` — enforce manifest identity before source key purge

This closes a narrow inventory/purge-preflight consistency gap. It does not close the remaining application-managed key ownership or session-level crash/restart acceptance gates.


### Virtual-client ownership regression coverage (2026-12-06)

The room-purge preflight's virtual-client guard has been extracted into a single helper and covered with focused SQLCipher-provider tests. The tests enumerate all five known virtual-client state tables and prove that a non-empty table blocks purge when epoch ownership is unresolved. A companion test proves that the presence of empty virtual-client tables does not block cleanup when there are no records to preserve.

This is a narrow regression-coverage improvement. It does not establish room/epoch ownership for populated virtual-client records; those records remain fail-closed and prevent source purge. Application-managed PSKs and KeyPackages also remain unassigned and purge-blocking; signature key pairs remain device-global and are retained rather than room-purged.

Validation is pending on the updated branch head. No source purge or merge authorization is granted.


### Rust formatting repair and provider-key purge preflight coverage (2026-12-06)

The failed exact-SHA validation run was traced to rustfmt-only differences in the process-kill journal test and the session migration call sites. Those formatting changes were applied in:
- `c55eb7fe` — format the control-store process-kill recovery tests.
- `6934fc65` — format the organization migration calls in the session orchestrator.

A follow-up audit confirmed that `openmls_psks` and `openmls_key_packages` are intentionally not assigned to a room by the current migration inventory. Their rows must therefore block source purge until ownership is explicitly resolved. `openmls_signature_keys` are device-global and are not room-purged.

The inline PSK/KeyPackage SQL guard was extracted into `ensure_no_unassigned_openmls_key_material`, used directly by `purge_room_state_internal`, and covered by SQL-backed tests for:
- a populated PSK table blocking purge preflight;
- a populated KeyPackage table blocking purge preflight;
- empty PSK and KeyPackage tables allowing preflight.

Implementation commit: `a89cfb1d`.

Validation on the formatting-fix SHA and the new provider-key test SHA is running; no green exact-HEAD result is claimed yet. This test coverage exercises the real SQL preflight helper but does not resolve ownership of existing application-managed PSK/KeyPackage rows. Signature-key retention is confirmed by the current purge scope (the table has no room/group ownership columns and is excluded from room-scoped deletes), but a dedicated full purge integration test remains outstanding.

PR #210 remains Draft and unmerged. No source purge or merge authorization is granted.

### Purge integration coverage and exact-head CI repair (2026-12-06)

The next implementation pass added direct coverage at the Client::purge_room_state boundary rather than testing only extracted preflight helpers:

- A full room purge test seeds a device-global openmls_signature_keys record, runs the real room purge, verifies room-owned state is removed, and asserts both signature-key columns remain byte-for-byte unchanged.
- A real purge-path regression test seeds populated openmls_psks and openmls_key_packages tables in separate SQLCipher clients. Each call to purge_room_state must fail closed, preserve the room, and retain the unassigned provider row.
- The earlier preflight helper tests remain as focused unit coverage.

The first exact-head CI inspection found two additional build gates:
- Eight Rust borrow-checker errors caused by returning query_map(...).collect() as a block tail while the prepared statement was being dropped. The row iterators are now bound to local variables and collected before statement destruction.
- Rustfmt differences in the migration journal process-kill tests, migration transaction tests, and source-key ownership tests. These have been corrected.

Implementation commits:
- d0243157 — fix migration query iterator lifetimes.
- 88c7e944 — add signature-key retention integration test.
- 4b3af05c — add real purge-path PSK/KeyPackage blocking tests.
- 13c91072, b9d0de71, bf30589e — Rust formatting repairs.

Validation boundary:
- The previous exact-head CI at 4ffb04ab failed. The P0 Rust job exposed formatting differences; OpenMLS compatibility and FRB generation exposed the eight borrow-checker errors. Flutter/iOS jobs consequently failed downstream of Rust compilation.
- CI runs for the repaired code and test commits were started, but the latest branch head at the time of this report update is bf30589ecd762a5274fd3e4a0ee029bc12fbb5bc; its P0 validation is pending. No successful exact-HEAD CI is claimed.
- The real MlsSession process-kill/restart orchestration, route-authority assertions, and unresolved application-managed PSK/KeyPackage ownership are still open acceptance gates. The new tests prove safe refusal and signature-key retention, not ownership migration for existing global PSK/KeyPackage material.

PR #210 remains Draft and unmerged. Source data remains protected; no purge or merge authorization is granted.


### Exact-HEAD CI failure analysis (2026-12-07)

The exact-head validation for `1d5d0ffe1a5af3e392b5be6f493ea639538f13b9` has now completed. The result is **not green**:

- Organization P0 validation: failed.
- OpenMLS legacy migration compatibility: failed.
- Native MLS client validation: failed.
- Exact-SHA acceptance gate: failed.
- Recovered-source validation: failed.
- Backend Docker Compose runtime, email/PostgreSQL validation, Dev Container Compose, Flutter mobile, Flutter iOS, and Flutter Rust Bridge generation: passed.

The P0 backend organization/membership regressions and PostgreSQL purge regressions passed. The P0 Rust job stopped at `cargo fmt --check`, so its Rust tests were skipped. The format gate reports rustfmt 1.94 differences in `mls-client/src/legacy_migration.rs` and `mls-client/src/lib.rs`; the earlier formatting repair did not format the complete files with the exact CI toolchain.

The recovered-source validation independently reached compilation and found test-module scope errors in the newly added ownership preflight tests in `lib.rs`: `Connection`, `ensure_no_unowned_virtual_client_state`, and `ensure_no_unassigned_openmls_key_material` are not in scope in `migration_ownership_schema_tests`. The OpenMLS client compile therefore failed before its regression tests could execute. This is a real code/test integration defect, not a transient runner failure.

Required repair sequence:
1. Move the virtual-client and PSK/KeyPackage tests into the module that owns the corresponding helpers, or import the helpers and connection type through their actual defining module with the narrowest visibility needed. Do not widen production visibility solely to satisfy tests.
2. Run rustfmt 1.94 over the complete two affected Rust source files and commit the resulting formatting.
3. Re-run the complete Rust formatting and compilation/test gates, then all required exact-SHA workflows on one final HEAD.
4. Only after Rust tests execute, inspect their results for behavioral failures before resuming session-level crash/restart work.

No P0 acceptance is granted. PR #210 remains Draft and unmerged. No source purge is authorized.


### Test-module scope repair (2026-12-07)

The ownership-schema regression module's compile errors were traced to a missing explicit import list. The tests call the parent module's private SQL preflight helpers and use the OpenMLS SQLite connection alias and rusqlite transaction type, but the module imported only the schema-classification helpers. The test module now imports `ensure_no_unassigned_openmls_key_material`, `ensure_no_unowned_virtual_client_state`, `Connection`, and `Transaction` from its parent module. No production visibility was widened and no purge behavior was changed.

Implementation commit: `0d7b7dd9cccce208b96919c5f89cf93549a14887`.

A fresh `Organization purge P0 validation` run (run 47703725380) has been created for this exact HEAD and is pending. Formatting and Rust test execution remain unverified until that run completes. The prior run on `34c99bca` was still in progress when this repair was committed and is not evidence for the new HEAD.

PR #210 remains Draft and unmerged. No source purge or merge authorization is granted.

## MLS regression localization and repair (2026-12-07)

Reviewed the exact-HEAD failures from the previous Native MLS run and applied four targeted repairs:

1. **Legacy fixture key material:** the OpenMLS 0.8.1 fixture staged a self-update but never merged its pending commit. The fixture therefore did not persist the generated encryption-key record that the collision/ownership tests require. The fixture now merges the pending commit and asserts epoch 1, so the test data contains persisted provider key material rather than assuming it exists.
2. **Processed-event assertion:** the atomic migration regression queried only `event-1` while expecting two rows. It now counts both `event-1` and `event-2`, matching the seeded inbox and undecryptable-event ownership evidence.
3. **Ownership inventory classification:** source key manifest tables contain `group_id`, but are migration metadata, not OpenMLS group-provider rows. The inventory previously routed them through the generic `group_id` branch first and incorrectly labelled them as room state. Migration metadata is now classified before generic group ownership and is not included in room purge ownership.
4. **Rust formatting:** applied the exact rustfmt 1.94 diff emitted by the previous Native MLS CI job to `legacy_migration.rs` and `lib.rs`; no formatting suppression attributes were introduced.

Changes are committed on the PR branch:
- `b5ac4e074b872a024bb4abae98b8be8b98996e81` fixture persistence repair
- `ffcf14c21d98e8eab47aa7e21b7f25c081a9059f` processed-event assertion repair
- `5d6775bcba56ab7e0369179badccaf302c741120` migration metadata ownership classification repair
- `97e12938a0c12bfd54479e4e3dc2c7142f6b9438` rustfmt 1.94 for `legacy_migration.rs`
- `ff9252533bfb51a0bda36e1a1853bfaea6f9e733` rustfmt 1.94 for `lib.rs`

The exact-HEAD CI matrix has been created for `ff9252533bfb51a0bda36e1a1853bfaea6f9e733`. At report time the relevant jobs are queued; none of these changes is marked verified until the new CI results finish. In particular, SQLCipher fixture import, OpenMLS group-data persistence, the full native test suite, crash/restart recovery and exact-SHA P0 acceptance remain pending.

PR #210 remains Draft and unmerged. No source purge or destructive cleanup was run.
