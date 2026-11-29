# Organization data erasure — implementation progress

**Date:** 2026-11-29  
**PR:** #207 (must remain Draft)  
**Branch:** `feature/beta1-organization-picker-leave-main-2026-11-29`  
**Baseline audited:** `1e808a89fe55b7a8eb7894f1546d4bd11c1c9b9e`  
**Latest implementation SHA:** `15d3114f53f73937048afab8aca552b3ba3de921`

## Implemented source changes

1. Added migration `0036-organization-purge-ledger.sql`:
   - durable organization purge operation rows with immutable room snapshots and state;
   - per-device ACK rows, attempt counters and delivery/completion timestamps;
   - no TTL or dependency on generic inbox cleanup;
   - uniqueness guard for one active operation per organization/account pair.

2. Added PostgreSQL and in-memory store methods:
   - create/replay an idempotent removal operation;
   - snapshot only rooms where the target is currently a member;
   - snapshot all active target devices;
   - recover operations initiated by the authenticated actor;
   - verify accepted MLS Commit metadata for every room and verify server membership is gone;
   - finalize organization membership only after MLS proof;
   - deliver pending purge work only to the assigned authenticated device;
   - accept idempotent device ACKs and complete only when every snapshotted device ACKs.

3. Changed existing leave and administrator-removal routes to return HTTP 202 and a durable operation ID instead of directly deleting membership or claiming success. Added initiated-operation, per-device pending-operation, MLS-proof and device-ACK routes.

4. Added organization-scoped server authorization lookup and a room/resource barrier:
   - room routes, normal MLS application messages, room events/history, room assets, room-file lifecycle routes, and signed object upload/download are denied to a target while purge is active;
   - `/rooms/mine` hides rooms in the purging organization;
   - the account session and personal/other-organization scopes are not globally revoked;
   - during `awaiting_mls`, the only read exception is MLS epoch and encrypted membership Commit metadata for snapshotted rooms, allowing epoch reconciliation without fetching application events;
   - the only write exception is a narrowly validated self-removal MLS Commit for a snapshotted room.

5. The active `inone-development-archive-0.6.0/engine/mobile-mls/mls-client` already contained the durable `remove_member` implementation for removing another account. The FFI adapter already exposed it. Added a dedicated self-leave path:
   - fetches and applies only MLS membership Commits, never room application events;
   - reconciles the local epoch against the server;
   - removes every local MLS leaf for the current account;
   - persists the exact outbound Commit in the existing SQLCipher membership journal before network I/O;
   - replays the durable journal and merges locally after server acceptance;
   - does not attempt ordinary room sync after the account has been removed.
   The existing FFI `remove_member` method routes self-targeted requests to this new path, so no generated bridge signature was added.

6. Added Flutter `InOneOrganizationPurgeCoordinator`:
   - loads initiator-owned operations;
   - processes snapshotted rooms sequentially through the native MLS session;
   - calls the server proof endpoint only after room processing;
   - verifies the server response says `mlsVerified: true` and state is `awaiting_device_purge` or `completed`;
   - skips a target already absent from local MLS membership, leaving the server proof endpoint authoritative.

7. Wired initiator coordination before authenticated profile/organization data loading when a native MLS session is active, and before native MLS room refresh on app resume. Native MLS remains opt-in by default, and the organization leave/removal UI safety flag remains disabled.

8. Repaired the organization purge repository methods for MLS proof advancement and per-device ACK, exposed `targetUserId` in the operation DTO, and added repository contract tests.

9. Updated backend integration assertions for blocked application events/messages and the limited membership-only MLS read exception. Updated the API contract and this progress report.

## Security behavior represented in source, not yet proven

- HTTP 202 means an operation was queued, not completed.
- Server membership is finalized only after accepted MLS Commit proof for every snapshotted room and absence of the target from all organization room memberships.
- Per-device cleanup remains pending until every device captured at initiation acknowledges.
- A push notification is only a wake-up hint; the durable server ledger is authoritative.
- A target cannot read room events or send application messages while purge is active.
- Membership-only epoch/Commit reads do not return room application events, but the authorization boundary still requires adversarial route testing and PostgreSQL-backed validation.
- No global account ban is used.

## Critical work still outstanding

**P0 — authorization barrier validation.** The initial server barrier is implemented but not validated. Audit every room, file, object, media, search, notification and cache-serving route, including any alternate aliases. Verify PostgreSQL and in-memory behavior. Do not treat the current source changes as proven secure.

**P0 — administrator-removal coordination constraints.** The initiating device must have the relevant MLS room state and room-level `remove_members` capability in every snapshotted room. An organization administrator who is not an authorized MLS member in one of those rooms cannot create its Commit. A safe delegated per-room coordinator/authorization design is still needed for that case.

**P0 — target-device purge executor.** `GET /org-purges/pending` is available, but the mobile app does not yet poll it and execute local erasure. No device ACK is sent by the new coordinator. This is intentional: ACK must not be sent until actual local deletion is verified.

**P0 — organization-isolated cryptographic storage.** The active MLS SQLCipher database/key remain account/device scoped. There is no production per-organization SQLCipher database with an independent platform-protected organization key.

**P0 — complete local erasure.** No complete executor yet removes organization-scoped SQLCipher data and sidecars, documents, attachments, staging/downloads, previews, caches, indexes, notification payloads, active screens and in-memory state while preserving personal and other-organization data.

**P0 — target-device startup/resume barrier.** Initiator-owned MLS operations are coordinated before authenticated data loading when native MLS is enabled. However, target devices do not yet poll and execute pending device purges before restoring cached organization content. The native MLS flag defaults to false and the organization leave/removal UI safety flag remains false.

**P1 — evidence.** New tests have been authored but intentionally not run. No build, test, workflow dispatch, rerun or Actions job was started. PostgreSQL migration behavior, partial failure/restart recovery, duplicate requests, offline devices, filesystem/key-store failure handling, and preservation of personal/other-organization data remain unverified. Android and iOS physical-device tests have not been performed.

## Queue and test policy

No validation job was started during this implementation. GitHub reports 9 workflow runs queued for the latest implementation SHA; this is not a repository-wide total. The repository-wide queue restriction remains in force: before any future validation run, inspect the total queued workflow count and do not start a run if more than 20 are waiting.

## Release decision

Not ready to merge. Keep PR #207 Draft. Do not remove the existing UI safety block. Do not report organization deletion as successful based solely on HTTP 202, MLS proof, or one device ACK. Completion requires the remaining authorization audit, delegated admin-removal design, target-device purge executor, organization-isolated cryptographic storage, startup/resume barrier, and Android/iOS evidence.
