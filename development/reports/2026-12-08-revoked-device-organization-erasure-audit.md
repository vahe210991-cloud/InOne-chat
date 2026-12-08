# Audit: revoked-device organization data erasure

**Date:** 2026-12-08  
**Audited revision:** `37b457c3abfa10507778041849b89edf8d5c1220`  
**Scope:** local erasure after device revocation, organization SQLCipher stores, organization documents/previews, and server purge delivery.

## Executive result

The normal authenticated organization-purge path has a durable server tombstone, a local deny barrier, a Rust cleanup executor, and a device-bound ACK. That path is useful and must be preserved.

The revoked-device recovery path is **not closed**. A revoked device cannot call the authenticated pending-purge endpoint. When its native refresh is rejected, the client invalidates the session and invokes `purge_local_session`, but that function currently removes only the account/device MLS database and its ordinary session key/token material. It does not enumerate the encrypted organization storage catalog or delete the corresponding organization SQLCipher databases, sidecars, and protected organization keys.

The document-store finding has been narrowed: the Flutter encrypted document store contains organization-creation application documents owned by an applicant account, not existing-organization membership data. It must remain outside member-leave/member-removal purge. Local MLS attachment manifests and pending encrypted upload payloads live inside each isolated SQLCipher database and are covered by database deletion. The remaining gap in this audit is revoked-device cleanup of those catalogued organization databases and their protected keys.

**Conclusion:** do not treat offline/revoked-device local erasure as complete. Do not weaken authentication on `GET /org-purges/pending` to solve this.

## Confirmed implementation facts

### 1. Normal authenticated tombstone flow exists

- `mobile/lib/app/inone_mobile_app.dart` stages pending organization tombstones before authenticated organization data is restored.
- The app hides room content while the local purge is active and calls the ACK bridge only after the native executor returns the complete staged operation set.
- `mobile/rust/src/api/session.rs` persists server tombstones in the encrypted control store, validates the immutable operation/org/room snapshot, removes legacy room-scoped rows, removes the catalogued organization database and SQLite sidecars, verifies absence, deletes the protected organization key, and only then sends the device-bound server ACK.
- The local control store retains a deny marker until the server ACK has succeeded and the local completion transaction commits.

### 2. Revoked devices cannot retrieve pending tombstones

- The `authed` server helper returns no authenticated device record when `devices.revoked` is true.
- `GET /org-purges/pending` uses that helper and returns 401 for a revoked device.
- Server-side purge ledger records are durable and remain pending, but durable retention alone does not deliver the tombstone to a device that has lost its authenticated channel.

### 3. Native refresh rejection purges only the account/device MLS database

- `mobile/lib/core/session/inone_session.dart` detects an unauthorized/revoked native refresh, calls `_invalidateNativeSession`, and invokes the Rust `purgeLocalSession(userId, deviceId)` bridge.
- `mobile/rust/src/api/session.rs::purge_local_session` resolves the account/device database path and calls `cleanup_local_session_with_key_store`.
- `cleanup_local_session_with_key_store` deletes that one account/device SQLCipher database and its WAL/SHM/journal sidecars, then deletes the ordinary account/device database key and session tokens.
- That function does not open the encrypted organization control catalog, enumerate `organization_database_catalog`, delete `org-<storage_id>.sqlcipher` files, or delete their `org-db-v1-<storage_id>` protected keys.
- Organization databases are stored separately under the app-private `organizations` directory, so deleting the account/device database path does not imply deletion of those files.

### 4. Document-store scope correction and attachment inventory

The earlier interpretation that `InOneEncryptedDocumentStore` holds documents belonging to an existing organization was too broad and is corrected here.

- The store is called by the `/org-requests` flow for documents attached to an **organization-creation application**. Server-side requests are keyed by `requestId` and `applicantId`; they are not organization-membership records and do not carry an existing organization ID.
- The store's account-scoped key and directory, plus `purgeAccount(ownerUserId)`, therefore protect applicant/platform-review documents. They must not be deleted by an unrelated member-leave or member-removal tombstone. Adding `purgeOrganization(orgId)` to this store without first changing the data model would risk deleting the wrong user's application documents.
- The preview handoff file under the app temporary directory is also created only by the organization-creation request document viewer. It is not an existing-organization membership artifact. It is currently cleared at app startup, after the external viewer handoff resumes, and during account/session cleanup.
- MLS chat attachments have a different ownership boundary: attachment manifests are stored in `client_attachments`, and pending encrypted upload payloads are stored in `client_attachment_outbox`. These tables live inside the relevant personal or organization SQLCipher database. The organization database deletion path therefore removes its local attachment manifests and queued ciphertext together with the rest of that isolated database. The attachment download path returns plaintext to memory; no separate runtime attachment staging directory was identified in the audited native client path.
- Account-wide unauthorized-session cleanup still uses `purgeAccount(ownerUserId)`. That is appropriate for account revocation/logout, but it is not part of the organization-membership tombstone ACK contract.
- A separate account-revocation reliability issue remains: `purgeAccount` aggregates key/file deletion failures, but `_handleUnauthorizedSessionOnce` catches and discards that error and still displays a notice claiming that local documents and keys were cleared. The current startup cleanup retries only legacy unscoped data, not a failed account-specific purge.

**Corrected conclusion:** no separate organization-scoped purge API is required for the current application-document store. The remaining P0 local-erasure gap is the revoked-device organization SQLCipher catalog cleanup. Physical-device acceptance must still verify that no additional platform-specific caches or viewer copies survive.

## Required implementation work

### P0: revoked-device local cleanup

1. Add a local-only, fail-closed cleanup operation for a rejected native session.
2. Under the existing account/device lifecycle lock, open the device's encrypted control catalog using the existing protected control key.
3. Enumerate every catalogued organization storage ID for that account/device identity. Do not scan and delete every `org-*.sqlcipher` file globally: the `organizations` directory may contain data belonging to other identities.
4. For each catalog entry, durably mark it as purging, remove its database and all SQLite sidecars, verify the artifacts are absent, delete the exact opaque storage-ID-bound protected key, and verify the key is absent. Retain the encrypted purging catalog entry as the idempotent retry ledger until a separately verified finalization step safely retires it.
5. Keep cleanup retryable across crashes. If catalog access, key deletion, path validation, or file deletion fails, return a failure and preserve enough encrypted recovery state to retry. Never regenerate a missing key for an existing database.
6. Preserve other account/device identities and personal data. Add tests proving that another identity's database/key remains untouched.

### P0: verify the actual local attachment boundary

1. Preserve the existing organization SQLCipher deletion as the local attachment cleanup boundary. It must delete the complete catalogued database, WAL/SHM/journal sidecars, and the exact protected key before ACK.
2. Add regression coverage proving that the selected organization's `client_attachments` and `client_attachment_outbox` rows/ciphertext are inaccessible after database deletion, while another organization and personal database remain intact.
3. Do not wire `InOneEncryptedDocumentStore.purgeAccount` into organization tombstone handling. That store contains organization-creation application documents and is account-scoped by design in the current data model.
4. Keep account-wide logout/revocation cleanup separate. Verify its account document directory, key, and temporary preview handoff cleanup independently from organization membership removal.
5. During physical-device acceptance, inspect OS temp/cache behavior and external document-viewer handoff copies. If any future artifact becomes organization-owned, give it an explicit org ID, isolated key/path, and a verified purge hook before adding it to the ACK contract.


### P1: account-wide application-document purge reliability

1. Keep account-owned organization-creation application documents separate from organization membership purge.
2. When an account-wide session revocation triggers `purgeAccount(ownerUserId)`, do not discard a cleanup failure or display a success message unless the store confirms its key and file cleanup contract.
3. Persist a narrowly scoped retry marker for the applicant account before destructive cleanup, and retry it before a later login/session is accepted. If marker persistence is unavailable, keep the app in a fail-closed cleanup-pending state.
4. Verify both the secure-storage key and the account document directory. The purge operation should remain idempotent and must not touch other account hashes.
5. Treat the temporary document-viewer handoff directory as account-level transient data. Do not bind it to an existing organization ID that the application request does not possess.

### P1: recovery and delivery contract

- Keep revoked-device endpoints authenticated. Do not make pending purge payloads public or authorize them by a device ID supplied by the caller.
- A rejected native refresh is the signal for device-wide local cleanup. The revoked-device cleanup path should enumerate and delete every organization store in that device identity's encrypted catalog, so it does not need to retrieve per-organization tombstones to erase local data.
- Do not introduce a special revoked-device recovery credential merely to fetch tombstones. Possession of a device signing key can prove device identity, but it cannot cryptographically prove that local files and keys were actually deleted. A recovery credential must never be treated as proof of erasure or grant general API/MLS access.
- Because a revoked device cannot send the ordinary authenticated ACK, retain the server purge ledger entry as pending. Do not mark it complete or claim verified remote erasure based only on a local client assertion. If a future product requirement needs server-side reconciliation, design it as a separate status-only protocol with an explicit trust model.
- A device that never reconnects cannot be remotely erased. Keep that limitation explicit.

## Required regression tests

- Revoked refresh purges account/device database, all catalogued organization databases, every sidecar, and every organization key.
- A failed delete/keychain operation leaves retry state and does not report success.
- A second account/device identity on the same installation retains its databases and keys.
- Missing organization database key does not trigger key regeneration.
- A symlink or path escape in the organization database location fails closed.
- Revoked device cannot call ordinary organization or MLS APIs and cannot obtain a general access token through the purge-recovery path.
- Recovery proof is device-bound, expiring, one-time, rate-limited, and cannot ACK a purge.
- Organization SQLCipher deletion makes that organization's attachment manifests and queued ciphertext inaccessible while preserving another organization's and personal database.
- Organization tombstone ACK is withheld until MLS rows, the selected organization database, sidecars, and protected key are verified absent.
- Organization membership removal does not delete organization-creation application documents owned by the account.
- Account-wide logout/revocation removes the applicant document store key/directory and preview handoff files; failures are not swallowed or reported as success, and pending cleanup is retried before a later login.
- Crash/restart at every destructive boundary resumes safely without reopening a purging organization store.

## Acceptance boundary

CI/unit tests are necessary but insufficient. Before release, perform physical Android and iOS tests with two account/device identities on the same installation, an organization database containing encrypted message and attachment fixtures plus pending attachment outbox entries, forced offline periods, server-side device revocation, app restart, and filesystem/Keychain/Keystore artifact verification. Separately verify that account-owned organization-creation application documents are preserved during membership removal and removed only by account-wide cleanup. Capture sanitized logs and a signed test report. Simulator/emulator success must not be described as physical-device acceptance.

## Change status

This commit records an audit and implementation requirements only. It does not implement the missing cleanup paths and does not claim that revoked-device erasure, physical-device acceptance is complete.
