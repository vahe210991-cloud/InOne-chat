# Organization leave lifecycle barrier implementation

Date: 2026-12-31

Status: Partial implementation; organization purge readiness remains blocked.

## Baseline

- Base branch: `main`
- Base SHA: `5f8c5d526077fa44005253b09ee79036e5f209fc`
- Work branch: `fix/beta1-org-purge-two-device-acceptance`

## Confirmed code gaps addressed here

1. The leave handler previously sent the server leave request, changed the visible organization selection, and refreshed the room directory without immediately running the existing MLS and local organization purge lifecycle barrier.
2. The shared lifecycle barrier returned a successful no-op when no authenticated native MLS session existed. That is acceptable for some optional startup paths, but not after an irreversible organization leave.
3. A barrier already in flight before the leave request could have fetched its purge work before the server created the new leave operation. Reusing that Future could miss the newly created operation.
4. The leave handler retained the organization cover byte buffer and active/selected project state after deselecting the organization.

## Changes

- Added `InOneSession.requireNativeMlsSessionForOrganizationPurge()`, which requires an authenticated session, an adopted native MLS session and a non-empty account identity.
- Added an explicit fail-closed precondition before the server leave request.
- Added a strict barrier mode that rejects a missing native session instead of silently returning success.
- Added a forced second barrier pass after any pre-existing barrier completes, so an in-flight pre-leave fetch cannot swallow the newly created leave operation.
- Immediately block organization UI and clear active MLS room/thread and project state after the server accepts leave.
- Evict the selected cover's `MemoryImage` from Flutter's image cache and zero the retained byte buffer.
- Keep the UI deny barrier active if the local barrier fails or cover-cache eviction cannot be verified.
- Added a session regression test proving that an authenticated session without an adopted native MLS runtime cannot pass the organization-purge precondition, and that an adopted bridge can.

## Safety boundaries

- `_organizationPurgeReady` remains `false`. This change does not enable Screen 195.
- No claim is made that all devices have completed purge. The success notice distinguishes local-device cleanup from server-tracked remaining devices.
- No account-wide document purge was added. Applicant-owned organization-creation documents remain outside member-leave purge.
- No plaintext fallback, SQLCipher key exposure, or weakening of MLS membership checks was introduced.

## Still blocked / not proven by this PR

- A real two-independent-device end-to-end journey against a real backend and persistent PostgreSQL.
- Native SQLCipher persistence on two independent device stores in the same end-to-end leave journey.
- Offline device B reconnect and proof that old queues/cache cannot restore organization data.
- Process interruption/restart at every critical leave/purge boundary.
- Physical Android Keystore and iOS Keychain acceptance.
- Complete preview/cache/push/OS-owned notification-copy cleanup evidence.

These are required before setting `_organizationPurgeReady = true`. This PR is a necessary orchestration repair, not completion of Stage 1.

## Additional server and native integration work

- The target device now may resolve `GET /mls/groups/:id/storage-scope` only for a room in its immutable purge snapshot while the operation is `awaiting_mls`. This is needed because the native session resolves the existing organization SQLCipher client before creating the self-removal Commit. The exception closes when MLS removal completes.
- A backend regression test asserts the narrow storage-scope allowance during `awaiting_mls` and denial once the operation reaches `awaiting_device_purge`.
- Added a native Engine-backed two-device integration test with two independent device sessions for the same Alice account and separate SQLCipher stores. Device B goes offline; device A leaves, removes all Alice MLS leaves, stages a durable tombstone, restarts before ACK and purges only organization A. Device B reconnects, discovers its pending assignment and purges its own organization A store. A second organization database and message history must remain available on both devices. The test also uses two rooms in organization A and restarts device A after the first room's self-removal Commit but before the second; recovery must reopen the snapshotted store, recognize the accepted first Commit, and finish the remaining Commit.

The new two-device test uses the canonical Engine B HTTP server and real SQLCipher stores, but its server-side store is currently the test harness's in-memory backend. Exact-SHA execution is pending, and persistent PostgreSQL execution is still required before claiming full real-backend acceptance.

- The canonical Engine test harness now supports an isolated PostgreSQL schema when `DATABASE_URL` is present and performs graceful schema cleanup on shutdown. The native workflow includes a dedicated PostgreSQL + SQLCipher job for the exact two-device test; that job has not yet run successfully on the final PR head.

- The purge-time storage-scope exception is bound to the authenticated `userId|deviceId` assignment in `org_purge_device_acks`, not just the target account. A newly approved device after the purge snapshot receives no exception; all assigned-device membership/scope exceptions close after MLS completion.

- The device-bound scope exception is available for self-leave and for administrator-initiated removal only when the initiating coordinator cannot access that room as a member with owner/`remove_members` capability, requiring target-device self-removal. Where the coordinator can perform the Commit, target devices remain blocked; backend regressions cover both paths.

- Push registrations are device-wide and must remain available for the user's other organizations. The push worker now decrypts the allowlisted route and checks current room membership plus active organization purge state immediately before provider submission; stale queued room deliveries are cancelled without deleting the device registration. Foreground push snackbars also revalidate the room event through the server. A notification already accepted by FCM/APNs before the purge begins cannot be recalled from OS notification storage; payloads remain generic and contain no message plaintext.

- The existing native SQLCipher regression `room_purge_removes_attachment_manifests_and_pending_ciphertext_but_preserves_other_room` already seeds target-room attachment manifests, uploaded/pending ciphertext and interrupted staging rows, then verifies they are absent after purge/reopen while unrelated-room attachment data remains. No separate app-private attachment staging directory was identified; user-selected FilePicker exports are outside app control and are not claimed deleted.
