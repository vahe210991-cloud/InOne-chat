# OpenMLS migration resume fail-closed correction

**Date:** 2026-12-06  
**PR:** #210 (Draft)  
**Implementation commit:** `2a2f68e7bd4976a2c4f3aa8f14494ad5925597bc`

## Change

The migration bridge previously accepted an existing OpenMLS 0.9.2 destination group as an idempotent resume when only GroupId, epoch, and sorted member signature keys matched the still-authoritative OpenMLS 0.8.1 source.

That comparison is not a full-state equality proof. The bridge now rejects any pre-existing destination group with an explicit unverifiable-state error. It no longer emits a successful migration receipt for such a destination. The existing source remains authoritative; callers must treat this as a blocked recovery and must not advance source purge based on it.

The regression in `legacy_migration.rs` now verifies that a second invocation against the already-imported destination is rejected, rather than accepted as an exact resume.

## Safety trade-off

This is an intentional fail-closed containment, not a complete recovery implementation. A process crash after provider import but before the application journal advances can leave an imported destination that cannot currently be resumed automatically. That state remains blocked for operator/recovery handling, with source retention required. Do not delete or overwrite the destination or purge the source to force progress.

## Still required

1. Establish a supported full-state equality proof for the complete typed migration bundle, or design a durable import receipt that safely closes the provider-import/receipt-persistence crash window.
2. Add a mutation regression that changes provider-managed destination state while preserving GroupId, epoch, and member signature keys.
3. Add real process-kill/restart tests at every migration journal checkpoint.
4. Prove MLS send/receive after organization cutover and restart, with no fallback to stale personal storage.
5. Keep `safeToPartition: false` for unresolved ownership and key-material inventory.

## Disposition

PR #210 remains Draft and unmerged. This correction narrows an unsafe success path but does not close organization migration P0 #4. Required CI must pass on the new exact HEAD before treating the code change as validated.
