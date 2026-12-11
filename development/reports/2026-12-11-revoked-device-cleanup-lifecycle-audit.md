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

## Required next implementation step

Build an explicit attachment storage inventory and purge contract:
- enumerate every attachment persistence location (native MLS database metadata, encrypted blob store, temporary download/staging files, document viewer exports, and OS handoff copies);
- add a native purge result that returns the exact room-owned attachment identifiers/paths only after durable deletion and absence verification;
- ensure the revoked-device executor consumes that result before ACK;
- add tests for downloaded, pending-outbox, interrupted-write, duplicate-file, and restart cases while proving unrelated rooms' attachments remain intact.

Then add an explicit notification/cache/index cleanup inventory and a serialized startup/resume barrier. Keep PR #263 Draft until these acceptance checks and physical-device tests pass.

## Validation status

The prior source SHA `14bceed4c2a3a07234aa20a9e3ff59b96fe53f20` passed all 9/9 required GitHub Actions workflows. The lifecycle fix and this audit are on a new SHA and require a fresh exact-SHA CI pass. No merge was performed. PR #262 and `main` were not modified.
