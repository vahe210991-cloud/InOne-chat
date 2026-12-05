# Organization migration crash-recovery audit

**Date:** 2026-12-06  
**PR:** #210 (Draft)  
**Audited head:** `0bec780ec4ae0d0cbfb03283cbbd5711eac0d15a`  
**Disposition:** P0 #4 remains blocked. No source purge or merge authorization is granted by this audit.

## Scope

Reviewed the session-level migration executor in `mobile/rust/src/api/session.rs`, the application-table migration in `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs`, the typed OpenMLS bridge in `mls-client/src/legacy_migration.rs`, and the existing migration/ownership tests.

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

## Newly identified acceptance gap: OpenMLS resume equality

In `legacy_migration::migrate_legacy_group`, the existing-destination resume branch describes the destination as an “exact match”, but currently compares only:

- GroupId
- epoch
- sorted member signature public keys

It does not compare the complete typed OpenMLS migration state. Consequently, a destination group with the same visible GroupId/epoch/member keys but divergent queued proposals, pending commit, retained epoch state, or other provider-managed material could pass this resume check.

This is not sufficient evidence for idempotent recovery after an interruption between OpenMLS import and application-table/journal advancement. Do not weaken source-retention or routing guards to work around it.

### Required correction

Before accepting an existing destination group as a completed import, establish a version-supported, cryptographically meaningful equality proof for the complete migration payload. The comparison must include all state carried by the typed migration bundle, not just metadata. If OpenMLS 0.9.2 does not expose a supported re-export/comparison API, the recovery design must instead add a durable import receipt/fingerprint with safe handling for the crash window between provider import and receipt persistence, or use a fail-closed recovery path that never mistakes an unverifiable destination for a completed import.

The proof must be tested against a destination deliberately altered while preserving GroupId, epoch, and member signature keys.

## Checkpoint acceptance matrix

| Interruption point | Required recovery result | Current evidence |
|---|---|---|
| Before destination reservation | Source remains authoritative; retry plans cleanly | State-machine/preflight coverage; no process-kill test |
| After destination reservation, before journal | Unreferenced destination remains non-routable and safely reclaimable or explicitly blocked | Not demonstrated end-to-end |
| After journal `planned` | Retry advances to copying; source intact | Journal validation tests |
| After journal `copying`, before OpenMLS import | Retry imports from intact source | Not process-kill tested |
| After OpenMLS import, before application copy | Full import equality must be proven before reuse | **Blocked by incomplete equality check above** |
| During application-table transaction | Transaction rolls back; retry copies all room rows | Transaction/conflict tests exist; no process-kill test |
| After application copy, before `verifying` journal | Retry remains idempotent and verifies complete rows | Partially covered by replay tests |
| After `verifying` journal, before cutover | Source remains authoritative and intact | Ordering visible in code; no process-kill test |
| After durable cutover, before first source purge | Destination remains authoritative; recovery continues cleanup only | Durable journal recovery tests exist; full session restart scenario still required |
| During multi-room source purge | Already purged rooms stay purged; remaining rooms resume; destination never rolls back | Idempotent per-room path; no process-kill test |
| After final source purge, before journal finalization | Recovery verifies source absence and finalizes without recopy | Code path present; dedicated process-kill test still required |
| After `committed` | Normal routing opens destination; source room state absent | Session lifecycle restart test exists, but not combined with this migration |

## Additional required tests

1. Mutate destination OpenMLS state while preserving GroupId, epoch and member signature keys; resume must reject it.
2. Terminate and restart the actual session process at every checkpoint in the matrix, then assert journal state, source state, destination state and routing authority.
3. Verify a source database with a missing/revoked server scope, missing destination key, SQLCipher open failure, disk-full, destination conflict, or unresolved processed-event ownership never reaches source purge.
4. After successful cutover and restart, send and receive an MLS application message through the organization route; prove no fallback to the stale personal source.
5. Verify a multi-room organization migration interrupted after any individual room purge resumes without losing or resurrecting room state.

## Current disposition

- Keep PR #210 Draft and unmerged.
- Keep `safeToPartition: false` for any inventory with unresolved rows or unassigned key material.
- Do not purge source data, send purge ACK, or infer migration completion from green CI alone.
- The exact-SHA CI suite on the audited head passed, but this does not close the missing full-state equality proof or process-kill acceptance tests.
