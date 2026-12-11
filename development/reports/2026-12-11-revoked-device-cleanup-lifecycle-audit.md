# Revoked-device cleanup lifecycle audit

**Date:** 2026-12-11  
**PR:** #263 (Draft; do not merge)  
**Audited branch:** `security/revoked-device-cleanup-native-protocol-2026-12-11`  
**Audit source before this report:** `14bceed4c2a3a07234aa20a9e3ff59b96fe53f20`  
**Follow-up fix:** `2b7fe64e32ae5821f26882f72326455af527e31f`

## Result

The exact-SHA CI suite passed 9/9 on the pre-audit source SHA. The lifecycle audit found an ACK-ordering defect: the native executor could send the signed device ACK before Flutter-owned encrypted organization documents and exported document previews were removed.

The defect was corrected in `mobile/lib/app/inone_mobile_app.dart` on the follow-up commit. When revoked-device assignments exist, Flutter now requires a known account owner, runs the durable account-document purge, and clears the organization-document preview directory **before** calling the native signed ACK executor. If the owner is unavailable or either purge fails, the flow fails closed and retains the native session/key for retry. The native tombstone is already durable at this point, so a crash before ACK is retryable.

This is a safety improvement, not proof that the entire organization data inventory is erased.

## Verified behavior and remaining gaps

### Covered by the current implementation

- Native cleanup uses a dedicated signed challenge/list/fetch/ACK channel without restoring bearer-token access.
- The immutable server discovery snapshot is persisted as a local tombstone before per-operation fetch.
- Native room/group state, room-owned SQL rows, isolated organization SQLCipher database artifacts, and the organization database key are removed/verified before signed ACK.
- The Flutter encrypted document store uses a durable retry marker and verifies removal of the owner-scoped key and ciphertext directory.
- Flutter's organization-document preview directory is cleared before signed ACK.
- The normal logout path runs only after revoked-device cleanup succeeds; cleanup failure leaves the native identity available for retry.

### Still not proven and must block merge

1. **Attachment blobs and staging files:** room purge removes room-owned attachment metadata/outbox rows. The mobile native executor currently calls `purge_room_state`; the separate MLS client's `purge_room` API returns attachment file IDs, but the revoked-device executor does not consume a verified attachment-file deletion result. The physical location and complete deletion/verification of downloaded, staged, exported, and partially written attachment bytes remain to be inventoried and tested.
2. **Cache/index/notification state:** no operation-scoped inventory and deletion proof yet exists for search indexes, thumbnails outside the known preview directory, notification payloads, notification actions, pending deep links, OS notification-center entries, or other derived caches.
3. **In-memory state and concurrency:** the app clears selected visible chat fields on cleanup failure, but there is not yet a single explicit organization-scoped barrier covering every route, viewer handoff, notification tap, background callback, and concurrent startup/resume event.
4. **Real-device protected storage:** CI builds and host tests pass, but they do not prove Keychain/Keystore deletion, filesystem semantics, process-kill recovery, or attachment cleanup on physical Android/iOS devices.
5. **Account-scoped document key:** the document store's current key and directory are owner-scoped, not organization-scoped. The new pre-ACK purge is intentionally account-wide for this revoked device. It must not be represented as per-organization selective erasure.

## Attachment inventory follow-up (2026-12-11)

The next source-level inspection narrowed the attachment gap and corrected the earlier broad wording:

- `mls-client/src/lib.rs::Client::send_attachment` persists pending encrypted attachment ciphertext in `client_attachment_outbox`; successful sends move the manifest into `client_attachments`. Both rows carry `room_id`.
- `Client::purge_room_state_internal` deletes every room-owned table row selected by `room_id` or MLS `group_id`, with SQLite `secure_delete=ON`, a `wal_checkpoint(TRUNCATE)`, and a post-purge `has_local_room_state` check. This covers the SQLCipher attachment manifest and pending encrypted outbox ciphertext, not arbitrary filesystem paths.
- `Client::download_attachment` returns decrypted bytes as `Vec<u8>`; it does not persist a native download file. Flutter's `_downloadMlsAttachment` passes those bytes to `FilePicker.saveFile`, then zeroizes its in-memory byte buffer. The chosen export destination is user-controlled and may be outside app-private storage. The app cannot reliably enumerate or delete such exports and must not claim that it can.
- `Client::purge_room` returns the room's attachment `file_id` values, but the revoked-device executor currently calls `purge_room_state` and does not consume those IDs. This API is not proof of physical local-file deletion or remote object deletion.
- Existing `tests/purge_room.rs` cover text outbox removal and preservation of another room across restart, but do not seed attachment rows/ciphertext or test attachment interrupted-write/duplicate-file behavior.
- Flutter's known `organization-document-preview` temp directory is separate from MLS attachment downloads. `_clearDocumentPreviewCache` removes that directory recursively, but it does not cover arbitrary `FilePicker.saveFile` destinations.

Therefore, no filesystem attachment deletion was added: the current MLS attachment path has no app-owned attachment file root to safely target, and deleting user-selected exports would be unsafe and unverifiable. The remaining implementation contract is to (a) add SQL-backed attachment purge tests for downloaded manifests, pending ciphertext outbox, interrupted upload/retry state, duplicate file IDs, restart, and unrelated-room preservation; (b) inventory any future app-owned attachment staging/cache roots and give each a room/org ownership manifest plus durable deletion/absence verification; and (c) explicitly document user-exported files as outside the app's controllable erasure boundary. Do not send ACK while any app-owned attachment artifact remains unverified.

## Required next implementation step

Implement and test the SQLCipher attachment-row purge contract first. Add fixtures that seed both `client_attachments` and `client_attachment_outbox` for target and unrelated rooms, assert the target manifest and ciphertext are absent after purge/restart, and assert unrelated-room attachment rows remain. Add interrupted upload/retry and duplicate-file-ID coverage. In parallel, inventory cache/index/notification state and add a serialized startup/resume barrier. Keep PR #263 Draft until these checks and physical-device tests pass.


## Notification/cache and lifecycle barrier follow-up (2026-12-11)

The mobile receive-path inspection found:

- `main.dart::inOneFirebaseMessagingBackgroundHandler` initializes Firebase only; it does not read room content or persist a notification payload.
- `InOnePushReceiveLifecycle` validates a strict three-field generic payload and accepts only a relative room/event route. Foreground notifications are generic. Opened routes and duplicate suppression are held in bounded in-memory collections.
- `InOnePushRouteQueue` is in-memory only and is cleared on logout. It is not a durable local notification-content store.
- The OS notification-center entry is outside the current app-owned cache cleanup path. No application API currently enumerates/removes already delivered system notifications during organization purge. The backend push payload contains only the event identifier and route, not message content; nevertheless, OS-held route metadata remains an unverified residual.
- No dedicated local search-index or thumbnail-cache implementation surfaced in the inspected mobile source paths. This is a scoped source-search result, not proof that platform/plugin caches or OS-level copies do not exist.
- The visible app state includes organization/room lists, active room/thread, and navigation state. Before this follow-up, startup awaited purge coordination, but resume and push navigation did not share one explicit serialized barrier. A notification tap could enter its authenticated route path while resume purge coordination was still running.

### Follow-up implementation

`mobile/lib/app/inone_mobile_app.dart` now routes startup, resume and push-open through one coalesced `_runOrganizationLifecycleBarrier`. It hides the cached organization/room/thread view before running target-device tombstones and initiated/delegated MLS purge coordination. Failure leaves the deny state active; successful completion releases the barrier. Push-open waits for this barrier, and pending push processing refuses to run while it is active or blocked.

This closes the identified app-level overlap between resume purge work and push-route navigation. It does not yet prove that every direct UI callback, background callback, viewer handoff, or OS notification-center entry is serialized/cleared. Those remain explicit acceptance items, together with physical-device checks.

## Updated validation status

- Attachment SQLCipher purge regression test and the shared startup/resume/push barrier are now included on the current PR branch.
- The exact-SHA Actions run for the latest branch head must complete before this source change is accepted.
- User-selected exports outside app-private storage and OS-owned notification-center copies remain outside the currently verifiable app-owned deletion boundary.

## Validation status

The prior source SHA `14bceed4c2a3a07234aa20a9e3ff59b96fe53f20` passed all 9/9 required GitHub Actions workflows. The lifecycle fix and this audit are on a new SHA and require a fresh exact-SHA CI pass. No merge was performed. PR #262 and `main` were not modified.
