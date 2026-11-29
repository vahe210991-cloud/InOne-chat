# Organization data erasure on membership termination

**Date:** 2026-11-29  
**Status:** Approved product/security requirement; implementation in progress  
**Applies to:** InOne Business organization membership, voluntary leave and administrator removal

## Normative rule

When an account ceases to be a member of an organization, all data belonging to that organization must be removed from every device associated with that account. Retaining organization information after the account no longer represents the organization is prohibited by the organization's charter.

The rule applies equally to:
- voluntary organization leave;
- removal by an authorized organization owner/admin.

A role change that leaves the account as an organization member is not a membership termination and does not trigger this purge.

## Data scope

Purge organization-scoped data only. Do not affect the account profile, personal chats, or data belonging to other organizations.

The purge inventory includes:
- MLS group state, epoch secrets, ratchets, message history, inbox, processed-event markers and unreadable-event diagnostics for every room owned by the organization;
- pending text/attachment outbox items, attachment manifests, ciphertext staging and retry journals for those rooms;
- downloaded organization attachments, document files, previews, thumbnails, temporary files and caches;
- organization-scoped metadata, roster/settings snapshots, search/index entries, notification previews and pending deep links;
- in-memory message/thread/document models and any active viewer state.

## Required removal order

### 1. Authoritative membership termination

- The organization owner/admin or the departing member starts one idempotent removal operation.
- Resolve the complete set of rooms belonging to the organization.
- For every room, use the native OpenMLS account-removal/leave Commit path. Never substitute a raw server membership DELETE for an MLS Commit.
- Require Commit ACK and local epoch reconciliation for each room before finalizing the server-side membership removal.
- Preserve the existing owner/room ownership safeguards.

### 2. Durable per-device purge instruction

- Atomically record the membership termination and a durable purge tombstone addressed to every active device of the removed account.
- Deliver the instruction through the authenticated durable device-sync stream. It must survive offline devices, retries, app restarts and duplicate delivery.
- Include an opaque operation ID and the exact organization/room scope needed for cleanup. Do not include message contents, keys or other organization secrets.
- Block server access to the organization's data immediately after membership termination, independently of whether a device has received the purge instruction.

### 3. Local purge on every device

- Process purge tombstones before loading local rooms, message history, attachment previews or notifications.
- Immediately hide/lock the affected organization while cleanup is pending.
- Close active MLS room handles and viewers for the affected organization.
- Delete all scoped MLS state and associated metadata, inbox/outbox, attachment journals, local files and caches.
- Remove cryptographic material that protects organization-scoped local data.
- Persist a local completion receipt only after all required cleanup steps succeed; retry incomplete cleanup on every app start/resume.
- ACK the server tombstone only after local cleanup succeeds. A failed cleanup must never be reported as successful.
- Make processing idempotent and safe under concurrent app lifecycle events.

### 4. Completion and audit

- Keep per-device purge status: pending, delivered, completed, failed/retryable.
- Record actor, target account, organization, operation ID and timestamps in the organization audit log.
- Do not report the operation as fully completed until every known active device has acknowledged purge. If devices are offline, show the operation as pending remote-device cleanup while server authorization remains revoked.
- A device that reconnects must process pending purge instructions before any organization-local data is made visible.

## Existing implementation findings

- The current backend `POST /orgs/:id/leave` and `DELETE /orgs/:id/members/:userId` call `removeOrgMemberAtomic`. That transaction deletes `room_members` and `org_members` and writes an admin action, but does not stage MLS Commits or enqueue a local-purge instruction.
- The current mobile `removeOrganizationMember` calls the raw organization-member DELETE directly. This is not acceptable as the final flow.
- The native client already exposes account-level `remove_member(room_id, user_id)` through Rust FFI and Flutter. It stages a durable OpenMLS Commit and sends it through the canonical MLS commit flow. The organization UI does not yet orchestrate this across all organization rooms.
- The native SQLCipher database is currently one database per account/device identity and contains multiple rooms. Its existing full-session purge deletes the whole database and account database key; that would also destroy unrelated personal/other-organization data, so it cannot be used as an organization-only purge.
- The SQLCipher metadata tables include room-scoped inbox/outbox and attachment records. OpenMLS group state is stored through the SQLite storage provider. A scoped purge must delete every room-scoped row and all OpenMLS group records, and must not leave pending outbox or attachment retry data.
- The organization document store currently has account-scoped key/directory purge, not an organization-scoped purge.
- The current app can reconstruct local rooms from the local MLS database when the server room list is unavailable. This fallback is unsafe for terminated organization membership unless it is gated by a successful authorization/revocation check.

## Required architecture decision for secure erasure

The existing account-wide SQLCipher key is shared by multiple organizations. Deleting selected SQL rows does not provide cryptographic erasure of those rows from SQLite/WAL remnants while the shared key remains available.

Implement an organization-isolated encrypted storage boundary before claiming secure erasure. Preferred direction:
- separate SQLCipher database and protected database key per organization (and a separate personal-data store);
- organization database/key scope must be bound to the authenticated account and device without embedding personal identifiers in filenames;
- deletion removes the organization database, WAL/SHM/journal files and its protected key;
- other organization and personal stores remain intact.

If implementation chooses a different design, it must demonstrate equivalent cryptographic erasure and prove that SQLite pages, WAL, attachment files, temporary files and backups cannot restore the removed organization's data.

## Offline-device limitation

A physically offline device cannot receive a remote wipe command at the instant of removal. The server must revoke authorization immediately and retain the purge tombstone. On the next network connection/app resume, the device must process the tombstone before showing any local organization data. Do not claim physical deletion on an offline device before its completion receipt is received.

## Acceptance criteria

- Voluntary leave and admin removal use MLS Commit operations for every organization room and fail closed on partial/uncertain commit state.
- Every known active device receives a durable purge tombstone.
- App startup/resume applies pending tombstones before local organization data is loaded or displayed.
- Organization-scoped MLS history, group secrets, inbox/outbox, attachments, files, previews, caches and metadata are purged.
- Other organizations and personal data survive the purge.
- The organization database key is destroyed and database artifacts are removed; no recoverable organization data remains in SQLite/WAL or app-private files.
- Offline devices remain server-denied and are marked pending until they reconnect and acknowledge.
- Repeated/duplicate purge delivery is safe; partial failure is retried and not acknowledged.
- Automated tests cover multi-room organizations, multiple devices, offline/reconnect, duplicate signals, interrupted cleanup, key-store failure, file deletion failure, and preservation of other organization/personal data.
- Android and iOS device acceptance verifies local file/key removal and restart behavior.

## Implementation sequence

1. Replace the direct organization removal calls with a fail-closed MLS removal coordinator for all organization rooms.
2. Add the durable per-device organization-purge tombstone, ACK and status contract to the backend sync stream.
3. Add organization-isolated SQLCipher storage/key scope and native Rust purge API.
4. Add scoped purge for encrypted document storage, attachment staging, caches and in-memory app state.
5. Gate startup/resume and offline local-room fallback on pending purge processing and fresh server authorization.
6. Add integration/regression tests and Android/iOS runtime acceptance.
7. Only then remove the production blocker from the organization leave/member-removal UI and mark the PR ready.

## Progress — 2026-11-29

- Extended the authenticated `GET /rooms/mine` response with authoritative `orgId` for each room; updated PostgreSQL and in-memory stores, the server response, the Flutter room DTO and source regressions. This gives the client a trusted organization-to-room mapping instead of guessing from local state.
- Removed the Flutter fallback that reconstructed the chat list from local SQLCipher room IDs after a server transport outage. The app now fetches the server-authorized room list before MLS sync/outbox work, compares it with local room IDs, and blocks history display, sync and outbox flush if any local room is no longer authorized. This is an immediate guardrail, not a replacement for the durable multi-device purge.
- Added this policy and acceptance contract to the current Draft PR #207. The PR must remain Draft and must not merge until the complete erasure flow is implemented and verified.
- Organization leave and member removal controls are now disabled behind a hard-false purge-ready gate. The screen states the approved full-erasure rule; no direct server-only removal can be triggered from this UI.
- Not yet implemented: organization room enumeration contract, voluntary MLS self-leave Commit, all-room removal orchestration, durable per-device purge tombstones/ACKs, organization-scoped SQLCipher isolation/key destruction, attachment/document/cache purge, and the native startup/resume purge operation that resolves the current blocked state.
