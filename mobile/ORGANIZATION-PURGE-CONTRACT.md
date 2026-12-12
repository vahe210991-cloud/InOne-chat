# Organization purge protocol API (Beta 1)

**Mainline status (2026-12-12):** Native revoked-device cleanup key enrollment, signed cleanup-only transport, local purge orchestration, and the startup/resume/push-open barrier are integrated into `main` by PR #267 (`424a27479b575b9bd266c0a61fb1d151ea2f5f23`). The leave-organization UI remains hard-disabled (`_organizationPurgeReady = false`). This protocol is not production/release-approved: physical Android/iOS acceptance and the residual erasure boundaries listed below remain open.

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

## Revoked-device cleanup-only channel

A revoked device cannot use its ordinary bearer token. Its dedicated P-256 cleanup public key is enrolled while the device is still authenticated through:

`POST /devices/cleanup-signing-key`

Enrollment is step-up protected and separate from the optional biometric signing key. The private key must remain in platform-protected storage on the device.

For devices that were offline when the purge began, operation IDs cannot be assumed to have arrived through push. The cleanup-only protocol therefore supports signed discovery:

1. Request `POST /org-purges/cleanup/challenge` with `{keyId, purpose: "list"}` and no operation ID.
2. Sign the exact server-provided `message` using the dedicated cleanup key.
3. Submit `POST /org-purges/cleanup/list` with `{challengeId, signature}`. The response contains only pending assignments snapshotted for that revoked device.
4. For each returned operation, request a fresh challenge with `purpose: "fetch"` and its operation ID, sign the message, then call `POST /org-purges/cleanup/fetch`.
5. Only after native local cleanup verifies organization database files, sidecars, protected keys and associated local state are gone may the device request a fresh `purpose: "ack"` challenge and call `POST /org-purges/cleanup/ack`.

Every challenge is short-lived, stored by hash, single-use, and bound to the key ID, device, purpose, operation, audience, nonce and expiry. Challenge issuance and proof verification are rate-limited. Fetch and ACK are available only to the revoked device whose immutable assignment is being processed. ACK requires a prior successful signed fetch. This channel never restores ordinary API access or creates a session.

The list purpose is essential for offline recovery: a revoked device can discover assigned work without a bearer token, push notification, or pre-known operation ID. It returns an empty list when no assignments are pending.

## Historical backend-foundation snapshot (superseded by the mainline update below)

The following lists describe the earlier backend-foundation stage and are retained as historical context. They are not the current implementation inventory.

Implemented at that historical stage:
- PostgreSQL migration for durable operation and per-device ACK tables.
- PostgreSQL and in-memory store operations for operation creation, idempotency, active-operation conflict handling, MLS metadata verification, per-device delivery, and ACK aggregation.
- HTTP routes for initiating leave/removal, resuming initiator work, device-specific pending operations, MLS-completion verification, and device-specific ACK.
- A cleanup-only revoked-device channel with step-up enrollment of a separate P-256 key, signed offline assignment discovery, per-operation fetch and ACK challenges, expiry/replay protection, proof rate limits, and revoked-device/assignment binding. PostgreSQL migration 0038 and in-memory parity are included.
- Existing direct membership deletion routes no longer directly delete membership; they start the workflow and return 202.\n- While an operation is active, server-side room-scoped access, normal MLS reads/messages, room history/assets, file lifecycle routes, and signed object upload/download are denied for the target. The normal room list hides rooms in that organization. A narrowly constrained MLS Commit that removes the target from a snapshotted room remains available during `awaiting_mls`.

Items still outstanding at that historical stage:
- The Flutter repository now exposes typed operation creation, initiated/pending polling, MLS-completion and device-ACK methods. It does not yet coordinate the actual native calls or persist/recover a room-by-room MLS workflow.
- Native cleanup-key generation/enrollment, protected private-key persistence, signed challenge/list/fetch/ACK integration, and revoked-device local organization erasure before ACK. The backend channel is implemented, but this client path is not yet wired.
- Validation and continued audit of the initial organization-scoped authorization barrier. The allowed MLS epoch/Commit reads are membership metadata and encrypted MLS Commits only; room events remain blocked. The barrier is now wired into current room/history/assets/MLS/file/object routes, but tests have not been run and newly introduced endpoints must be covered before release. Ensure the MLS exception remains limited to self-removal Commits for snapshotted rooms.
- Organization-isolated SQLCipher databases and per-organization platform-protected keys. The current active MLS database is account/device scoped.
- Organization-scoped document/attachment/preview/cache/index/notification/in-memory cleanup on Android and iOS.
- Startup/resume barrier that blocks all organization data until server authorization and purge completion.
- Physical-device evidence and full security tests.

Historical gate from the backend-foundation stage: a server-side device ACK endpoint is only a receipt mechanism; it does not itself perform or prove local deletion. The current release gate is stated in the mainline status section below.


## Implementation status update (2026-12-11)

The earlier “Not yet implemented” list above is a historical planning snapshot. The implementation merged into main by PR #267 adds the native cleanup-key enrollment/signing bridge, revoked-device challenge/list/fetch/ACK transport, durable native tombstones, SQLCipher organization-store cleanup checks, Flutter-owned account-document/preview cleanup before signed ACK, and a coalesced startup/resume/push-open lifecycle barrier. The leave-organization UI remains hard-disabled by `_organizationPurgeReady = false`.

The following are still explicit acceptance limits and must not be represented as verified erasure:

- Physical Android Keystore and iOS Keychain/Secure Enclave behavior, process-kill recovery, and filesystem deletion semantics have not been demonstrated on real devices by CI.
- User-selected attachment exports outside app-private storage cannot be enumerated or deleted by the app. SQLCipher attachment metadata/outbox rows are covered by room-scoped purge; arbitrary exported files are not.
- OS notification-center entries and platform-owned notification/cache copies are outside the app's current deletion proof.
- Direct UI/background callbacks beyond the startup/resume/push-open barrier have not all been independently proven to serialize against purge.
- A device with no enrolled cleanup key cannot use the cleanup-only protocol. It remains pending/unverified; there is no fallback to a device ID, bearer token, email code, or biometric key. The mobile app now reports this state explicitly rather than implying organization-data erasure.

CI can validate source, PostgreSQL, Rust/MLS, Flutter and build workflows on one SHA. It cannot substitute for physical-device acceptance. Keep production release and any claim of complete device erasure blocked until the listed device-level limits are resolved or explicitly accepted by the product/security owner.
