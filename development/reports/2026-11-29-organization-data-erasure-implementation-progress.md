# Organization data erasure — implementation progress

**Date:** 2026-11-29  
**PR:** #207 (must remain Draft)  
**Branch:** `feature/beta1-organization-picker-leave-main-2026-11-29`  
**Baseline audited:** `1e808a89fe55b7a8eb7894f1546d4bd11c1c9b9e`

## Implemented as source changes

1. Added migration `0036-organization-purge-ledger.sql`:
   - durable organization purge operation rows with immutable room snapshots and state;
   - per-device ACK rows, attempt counters and delivery/completion timestamps;
   - no TTL or dependency on generic inbox cleanup;
   - uniqueness guard for one active operation per organization/account pair.
2. Added PostgreSQL and in-memory store methods:
   - create/replay an idempotent removal operation;
   - snapshot only rooms where the target is currently a member;
   - snapshot all active target devices;
   - recover initiated operations after restart;
   - verify accepted MLS commit metadata for every room and verify server membership is gone;
   - finalize organization membership only after MLS proof;
   - deliver pending purge work only to the assigned authenticated device;
   - accept idempotent device ACKs and complete only when every snapshotted device ACKs.
3. Changed the existing leave and administrator-removal routes to return HTTP 202 and a durable operation ID rather than directly deleting membership or claiming success.
4. Added routes:
   - `GET /org-purges/initiated`
   - `GET /org-purges/pending`
   - `POST /org-purges/:operationId/mls-complete`
   - `POST /org-purges/:operationId/ack`
5. Added the API contract in `mobile/ORGANIZATION-PURGE-CONTRACT.md`.
6. Organization-role lookups and the user's organization list hide a target with an active purge operation; re-addition and role changes for that target are rejected until the operation completes.\n7. Added an organization-scoped access lookup in both stores and a server authorization barrier for room routes, MLS room reads/messages, room history/assets, room-file creation/completion/download links, and signed object upload/download. The target's ordinary room list is filtered while purge is active. The only room-scoped exception is a narrowly validated MLS Commit that removes the target itself from a snapshotted room during `awaiting_mls`. The account session and unrelated organization/personal scopes are not globally revoked.
6. Added a typed Flutter purge-operation DTO and repository methods for initiating leave/removal, resuming initiated operations, polling device-specific work, reporting MLS completion, and sending device ACKs.
7. Updated organization-management and mobile repository tests to express the asynchronous, fail-closed contract and added a store-level test for per-device delivery and ACK aggregation.

## Security behavior now represented in the backend

- A leave/removal request is not treated as completed when the operation is merely created.
- The operation records the affected room set and device set.
- A device cannot fetch another device's purge command or ACK it.
- The generic 30-day inbox expiry cannot delete the authoritative purge ledger.
- The server refuses to advance while any snapshotted room lacks an accepted MLS commit with the target in `changes.removes`, or while server room membership remains.
- Organization membership is removed only after that MLS proof.\n- While the purge is active, room-scoped reads/writes and file/object access are denied for the target, and organization rooms are hidden from the ordinary room list.\n- The target can reach only the constrained self-removal MLS Commit route for room IDs captured by the purge operation. The only additional GET exceptions are MLS epoch and encrypted membership Commit records for those rooms, needed to safely reconcile the local epoch; application events/messages and file routes remain blocked.
- The operation is completed only after every device captured at initiation has ACKed.

## Critical work still outstanding

**P0 — authorization barrier: initial server-side barrier is now implemented but not yet validated.** The active purge lookup is enforced across room-scoped routes, normal MLS reads/messages, room history/assets, file lifecycle routes, and signed object upload/download. `/rooms/mine` hides rooms in the purging organization. Only a self-removal Commit in a snapshotted room is allowed during `awaiting_mls`. This remains a high-risk change until route-level tests and PostgreSQL-backed behavior are run; audit any newly added room/file endpoint before release. Do not treat this as proven secure before validation.

**P0 — MLS client orchestration:** The Flutter/Rust client does not yet automatically submit and resume a real Commit for every snapshotted room, including recovery after app restart and partial failure.

**P0 — local cryptographic storage:** The active MLS SQLCipher database/key remain account/device scoped. There is no production organization-isolated SQLCipher store and independent platform-protected organization key yet.

**P0 — local purge executor:** No complete organization-scoped purge currently covers database sidecars, documents, attachments, staging/downloads, previews, caches, indexes, notification payloads, active screens, and in-memory state.

**P0 — startup/resume barrier:** The mobile app does not yet poll and execute pending purge operations before any organization data can be restored or rendered.

**P1 — evidence:** The new tests have been authored but intentionally not run. The added authorization-barrier integration assertions and membership-only access assertions are also unexecuted. No build or workflow was started. PostgreSQL migration behavior, multi-device offline recovery, duplicate/restart cases, filesystem/key-store failure handling, and preservation of personal/other-organization data remain unverified. Android and iOS physical-device tests have not been performed.

## Queue and test policy

No tests, builds, workflow dispatches, reruns or Actions jobs were started during this implementation. The queue restriction remains in force. Validation should begin only after checking the repository-wide queue and confirming 20 or fewer queued runs.

## Release decision

Not ready to merge. Keep PR #207 Draft. Do not remove the existing UI safety block. Do not report organization deletion as successful based solely on HTTP 202, MLS proof, or a server ACK endpoint. Completion requires the missing authorization barrier, real mobile MLS orchestration, local cryptographic erasure, startup/resume barrier, and Android/iOS evidence.
