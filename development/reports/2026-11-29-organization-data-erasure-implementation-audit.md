# Organization data erasure — implementation audit

**Date:** 2026-11-29  
**Branch:** `feature/beta1-organization-picker-leave-main-2026-11-29`  
**PR:** #207 (Draft; do not merge)  
**Audited head:** `1e808a89fe55b7a8eb7894f1546d4bd11c1c9b9e`  
**Status:** Source audit completed; implementation not yet complete

## Executive finding

The current code has useful building blocks, but it does not yet provide organization-scoped cryptographic erasure or a durable all-device purge protocol. The existing leave and administrator-removal routes still finalize membership removal directly. The existing generic to-device queue is not a safe substitute for a purge tombstone because its messages expire and are deleted by the ordinary sync drain path.

The current hard-false UI gate in PR #207 is therefore correct and must remain in place.

## Verified existing building blocks

### Device identity and delivery

- The backend has a per-account device registry. Device rows are keyed by account/device and expose revocation state through the existing device inventory.
- The existing authenticated `GET /sync?since=...&signal_since=...` stream carries generic to-device events and signals.
- The generic inbox uses monotonically increasing delivery IDs and delivery watermarks. The client ACK is bounded by the maximum sequence actually delivered to that device.
- Generic to-device items are enqueued with a 30-day expiry. The ordinary drain operation deletes both acknowledged and expired rows. A purge instruction must not inherit this expiry behavior.
- Device revocation and push-token cleanup already exist, but neither operation is an organization purge ACK.

### Organization membership termination

- `POST /orgs/:id/leave` and `DELETE /orgs/:id/members/:userId` currently call `removeOrgMemberAtomic`.
- The PostgreSQL transaction removes organization and room membership rows and writes an admin action. It does not coordinate room-by-room MLS Commits, create device purge work, or wait for device-specific cleanup receipts.
- The mobile organization-removal repository still targets the direct member-delete route. PR #207's UI gate prevents the incomplete flow from being invoked through the new organization screen.
- The native Rust session API exposes `remove_member(room_id, user_id)`. The canonical Engine B client stages a durable MLS membership Commit through its existing journal and canonical commit transport. This is a useful primitive, not yet an organization-wide coordinator. A separate self-leave operation and correct behavior for all of the departing account's devices must be verified before wiring the voluntary leave endpoint.

### Local encrypted storage

- The current Rust MLS runtime opens one SQLCipher database for an account/device identity and stores multiple rooms in that database. Its protected database key is scoped to the account/device identity, not to an organization.
- Existing Rust logout/local-session cleanup removes the whole database and its sidecars and deletes the corresponding platform key. Reusing that operation for organization departure would destroy unrelated rooms and is prohibited.
- Deleting selected rows from the shared database is not cryptographic erasure: old pages/WAL remnants remain protected by the same still-live account/device key.
- The encrypted document store uses AES-256-GCM and a protected key, but the key and directory are scoped to the account owner, not an individual organization. Its existing purge is account-wide.
- The Flutter app's document preview cache is a shared temporary directory, and current cleanup is account/session-oriented rather than operation-scoped to an organization.

### Startup and resume ordering

- During session initialization, Flutter resumes the native MLS session before it performs any organization-purge lookup; no such lookup/ACK contract exists yet.
- The authenticated app load then fetches profile/organization/room data. On app resume, the current lifecycle retries MLS/outbox and room refresh work.
- There is no pending-organization-purge barrier ahead of room restoration, message loading, notification routing, or attachment viewing.
- The PR's server-authorized room-list check and disabled leave/removal UI are important interim guardrails, but do not replace a durable tombstone or a local purge.

## Required architecture

### A. Dedicated durable purge ledger

Add a separate PostgreSQL-backed purge ledger, not a TTL-bound generic inbox event. The logical operation should contain:

- opaque, random operation ID;
- organization ID and an immutable snapshot of the affected room IDs;
- target account ID and the actor/action audit metadata;
- creation/update timestamps and a monotonic operation version;
- one device-specific delivery/ACK row per known non-revoked device at operation creation;
- status values such as pending, delivered, completed and retryable-failure;
- a completion receipt tied to the device and operation ID.

No message body, MLS secret, document key or plaintext belongs in this ledger. Duplicate creation must be idempotent. A device registered after revocation must not inherit access to the removed organization.

The existing sync stream may advertise that a purge is pending, but the authoritative ledger must survive generic inbox expiry and must not be acknowledged by advancing the ordinary to-device watermark. Device-specific fetch and ACK operations must authenticate the current device and validate the operation scope.

### B. Membership and MLS orchestration

A single server-controlled removal operation must:

1. authorize the actor and preserve last-owner/owned-room rules;
2. snapshot all rooms owned by the organization and all active devices for the target account;
3. establish an idempotent removal operation before any irreversible partial work;
4. coordinate a native OpenMLS Commit for every affected room using the existing canonical commit path;
5. reconcile and verify each resulting epoch/Commit ACK;
6. only then finalize membership removal and revoke organization data access;
7. persist per-device purge instructions in the same transaction boundary as finalization, or use a recoverable operation state machine if MLS network work cannot be part of one database transaction.

Any partial or uncertain MLS state must fail closed. A raw membership DELETE is never an acceptable substitute for the Commit.

### C. Organization-isolated cryptographic storage

The safe target is one SQLCipher database and one independently protected key per organization, plus a distinct personal-data store. The organization key must be scoped to the account/device and organization without exposing personal identifiers in filenames.

Migration must be explicit and crash-safe. Existing shared-database records cannot be declared cryptographically erased merely because selected rows were copied or deleted. The migration needs a verified disposition for legacy shared-store records and WAL/SHM/journal artifacts before the new store is trusted.

Purge order must prevent re-creation or use of the key while the operation is pending. Key deletion failure, database close failure or any filesystem deletion failure prevents completion ACK. Database, WAL, SHM, rollback journal and operation-specific temporary artifacts must be handled. Other organization and personal keys/files must remain untouched.

### D. Local purge barrier and complete inventory

The native client needs an idempotent organization-scoped purge API that closes affected room handles and deletes the organization store/key. Flutter must then clear organization-specific document files, attachment staging/downloads, thumbnails/previews, caches/indexes, notification payloads, pending deep links and in-memory screen/viewer state.

The startup/resume sequence must be:

1. establish authenticated device identity;
2. fetch pending purge operations and current server authorization;
3. synchronously hide/lock all affected organization scopes;
4. execute and durably record local purge;
5. submit the device-specific completion ACK only after every required deletion succeeds;
6. fetch fresh authorized organizations/rooms;
7. only then restore room history, notification routes and attachment viewers.

Concurrent lifecycle events must share one serialized purge operation. Interrupted operations must resume safely. Failure leaves the organization hidden and the ACK absent.

## Implementation sequence

1. Add backend purge-ledger schema, migration, PostgreSQL/in-memory store contracts and focused tests. Keep ordinary inbox ACK/expiry semantics unchanged.
2. Add authenticated per-device pending-operation fetch and completion ACK, including idempotency, device binding, audit state and offline-device behavior.
3. Add an organization-removal state machine for voluntary leave and administrator removal. Integrate room enumeration and canonical MLS Commit orchestration; retain fail-closed behavior on any partial result.
4. Add per-organization SQLCipher database/key isolation in Rust and a crash-safe migration strategy from the existing shared database.
5. Add organization-scoped document/attachment/cache cleanup and a Flutter startup/resume/notification/viewer barrier.
6. Add multi-device, multi-room, offline, duplicate, interrupted, key-store failure, filesystem failure and preservation tests.
7. Only after Android and iOS physical-device acceptance, enable the UI gate and consider marking PR #207 ready.

## Queue guard and validation

At handoff, the repository-wide queue was reported as 67 queued and 19 in progress. The exact audited head already has nine PR-triggered runs queued. The available repository integration can inspect runs associated with a commit, but does not expose a repository-wide queued-run listing. Therefore the repository-wide count cannot be freshly verified from this audit.

No workflow was dispatched, rerun or otherwise started. No test result is claimed. Do not request new validation until a repository-wide check confirms 20 or fewer queued runs.

## Acceptance evidence still required

- Backend migration and store tests prove durable tombstones survive restart and never expire before device ACK.
- API tests prove each device sees only its own purge work and cannot ACK another device's operation.
- Removal tests prove every organization room receives the correct MLS Commit and partial failures do not finalize membership.
- Rust tests prove organization key destruction plus DB/WAL/SHM/journal removal while other organizations and personal data remain readable.
- Flutter tests prove startup/resume and notification/viewer paths cannot expose an organization while purge is pending.
- Android and iOS physical-device tests verify protected-key deletion, filesystem cleanup, restart/reconnect behavior and device-specific ACK.
- The PR remains Draft until all evidence above is attached and reviewed.

## Current conclusion

The implementation is not complete. The most important architectural constraint is that the existing generic delivery queue, account-wide SQLCipher database and account-scoped document key cannot be repurposed as organization erasure primitives. The next code change should establish the independent durable purge ledger and its store tests without changing the current membership-removal behavior or weakening the UI gate.
