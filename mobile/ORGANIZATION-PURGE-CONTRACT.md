# Organization purge protocol API (Beta 1)

**Status:** Backend protocol foundation only. Not approved for production use until the mobile purge executor and authorization barrier are integrated.

## Initiating a removal

- `DELETE /orgs/:orgId/members/:userId` starts an administrator-removal operation.
- `POST /orgs/:orgId/leave` starts a voluntary-leave operation.
- Both return HTTP 202 with `operationId`, `state: awaiting_mls`, a snapshot of room IDs in which the target is currently a member, and the active-device count when newly created.
- HTTP 202 means only that the durable workflow was created. It does not mean the user has left or has been removed.
- A client may send an opaque `operationId` to make retries idempotent. Only one unfinished operation per organization/account pair is allowed.

## MLS stage

The initiating client must use the existing canonical MLS commit path for every room in the returned snapshot. Each accepted commit must include the target account in `changes.removes`. The server stores commit metadata and removes the corresponding `room_members` row in the same accepted commit transaction.

After all room commits have been accepted, the initiator calls:

`POST /org-purges/:operationId/mls-complete`

The server independently checks the persisted MLS commit metadata for every snapshotted room and confirms that no server room membership remains for the target. Only then does it finalize organization membership removal and advance the operation to `awaiting_device_purge`.

An incomplete or missing room Commit returns HTTP 409 and leaves the operation pending. The initiator can recover unfinished operations after restart using:

`GET /org-purges/initiated`

## Per-device purge stage

Each authenticated device polls:

`GET /org-purges/pending`

The endpoint returns only operations assigned to the authenticated device key. The authoritative operation and device-ACK rows are stored in the separate purge ledger and do not use the ordinary inbox TTL or delivery watermark.

The client must hide the organization immediately, close room/session handles, cryptographically erase its organization key, delete the isolated organization database and all sidecars, remove organization documents/attachments/previews/cache/index/notification state, clear active in-memory views, and durably record local completion before calling:

`POST /org-purges/:operationId/ack`

ACK is device-bound through the authenticated session. A duplicate ACK is idempotent. The operation becomes `completed` only after every device snapshotted at initiation has ACKed. Offline devices remain pending and receive the operation when they next authenticate and poll. Generic inbox expiry cannot delete the ledger record.

## Current implementation boundary and critical gaps

Implemented in this branch:
- PostgreSQL migration for durable operation and per-device ACK tables.
- PostgreSQL and in-memory store operations for operation creation, idempotency, active-operation conflict handling, MLS metadata verification, per-device delivery, and ACK aggregation.
- HTTP routes for initiating leave/removal, resuming initiator work, device-specific pending operations, MLS-completion verification, and device-specific ACK.
- Existing direct membership deletion routes no longer directly delete membership; they start the workflow and return 202.

Not yet implemented:
- The Flutter repository now exposes typed operation creation, initiated/pending polling, MLS-completion and device-ACK methods. It does not yet coordinate the actual native calls or persist/recover a room-by-room MLS workflow.
- A mobile coordinator that stages/submits a real OpenMLS Commit in every affected room and resumes the workflow across app restarts.
- Complete organization-scoped server authorization denial during the `awaiting_mls` stage. Organization role lookups and organization listing hide the pending target, and membership re-add/role changes are blocked. However, room-scoped history, MLS message, file and attachment endpoints still need a consistent deny barrier that preserves the initiator's ability to submit the required MLS Commits. Membership finalization currently occurs only after MLS proof; therefore immediate revocation is not yet complete.
- Organization-isolated SQLCipher databases and per-organization platform-protected keys. The current active MLS database is account/device scoped.
- Organization-scoped document/attachment/preview/cache/index/notification/in-memory cleanup on Android and iOS.
- Startup/resume barrier that blocks all organization data until server authorization and purge completion.
- Physical-device evidence and full security tests.

Do not enable the UI, claim deletion success, or merge this work until every gap is closed. In particular, a server-side device ACK endpoint is only a receipt mechanism; it does not itself perform or prove local deletion.
