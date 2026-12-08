# Audit: revoked-device organization data erasure

**Date:** 2026-12-08  
**Audited revision:** `37b457c3abfa10507778041849b89edf8d5c1220`  
**Scope:** local erasure after device revocation, organization SQLCipher stores, organization documents/previews, and server purge delivery.

## Executive result

The normal authenticated organization-purge path has a durable server tombstone, a local deny barrier, a Rust cleanup executor, and a device-bound ACK. That path is useful and must be preserved.

The revoked-device recovery path is **not closed**. A revoked device cannot call the authenticated pending-purge endpoint. When its native refresh is rejected, the client invalidates the session and invokes `purge_local_session`, but that function currently removes only the account/device MLS database and its ordinary session key/token material. It does not enumerate the encrypted organization storage catalog or delete the corresponding organization SQLCipher databases, sidecars, and protected organization keys.

There is a second independent gap: the Flutter organization-purge executor does not invoke the encrypted document store's organization-specific deletion. The current document store is account-scoped, not organization-scoped. The generic unauthorized-session path deletes all documents for the account, which is not a substitute for a per-organization purge and is not called by the normal organization tombstone executor.

**Conclusion:** do not treat offline/revoked-device local erasure or complete organization document cleanup as complete. Do not weaken authentication on `GET /org-purges/pending` to solve this.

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

### 4. Organization document deletion is account-scoped, not organization-scoped

- `mobile/lib/core/data/inone_encrypted_document_store.dart` derives its key and directory from `ownerUserId` only.
- Its public destructive operation is `purgeAccount(ownerUserId)`; there is no `purgeOrganization(orgId)` operation or organization-scoped key/path.
- The normal target-device organization purge path calls the Rust MLS bridge, not `InOneEncryptedDocumentStore`.
- The generic unauthorized-session cleanup purges the entire account document directory and preview cache. It is a broad fallback, not a precise organization purge, and its document purge failure is swallowed by the current caller.

## Required implementation work

### P0: revoked-device local cleanup

1. Add a local-only, fail-closed cleanup operation for a rejected native session.
2. Under the existing account/device lifecycle lock, open the device's encrypted control catalog using the existing protected control key.
3. Enumerate every catalogued organization storage ID for that account/device identity. Do not scan and delete every `org-*.sqlcipher` file globally: the `organizations` directory may contain data belonging to other identities.
4. For each catalog entry, mark it as purging, remove its database and all SQLite sidecars, verify the artifacts are absent, delete the exact opaque storage-ID-bound protected key, verify the key is absent, and only then clear the catalog row.
5. Keep cleanup retryable across crashes. If catalog access, key deletion, path validation, or file deletion fails, return a failure and preserve enough encrypted recovery state to retry. Never regenerate a missing key for an existing database.
6. Preserve other account/device identities and personal data. Add tests proving that another identity's database/key remains untouched.

### P0: organization-scoped document and attachment cleanup

1. Introduce an organization-scoped encrypted document namespace. Bind the organization ID into the key alias, directory derivation, and AEAD associated data.
2. Provide a destructive `purgeOrganization(ownerUserId, orgId)` operation that serializes with in-flight saves/reads, deletes the exact organization key and directory, verifies absence, and is idempotent.
3. Wire this operation into the target-device tombstone executor before server ACK. The ACK must not be sent if document/attachment cleanup fails.
4. Keep account-wide logout cleanup as a separate operation. Do not use it to emulate an organization removal.
5. Inventory all document/attachment staging files, previews, thumbnails, temporary exports, indexes, notifications, deep links, and in-memory viewers. Make the inventory explicit and test every owned location.

### P1: recovery and delivery contract

- Keep revoked-device endpoints authenticated. Do not make pending purge payloads public or authorize them by a device ID supplied by the caller.
- Define a narrow recovery protocol for a revoked device that proves possession of an existing device-bound credential without restoring general API access. The proof must be non-replayable, rate-limited, scoped only to retrieving the device's immutable purge tombstones, and unable to ACK or perform MLS operations until local cleanup is verified.
- If secure proof cannot be established, the server must continue to show the device as pending and the product must not claim that remote erasure occurred. Document the unavoidable limitation for devices that never reconnect.

## Required regression tests

- Revoked refresh purges account/device database, all catalogued organization databases, every sidecar, and every organization key.
- A failed delete/keychain operation leaves retry state and does not report success.
- A second account/device identity on the same installation retains its databases and keys.
- Missing organization database key does not trigger key regeneration.
- A symlink or path escape in the organization database location fails closed.
- Revoked device cannot call ordinary organization or MLS APIs and cannot obtain a general access token through the purge-recovery path.
- Recovery proof is device-bound, expiring, one-time, rate-limited, and cannot ACK a purge.
- Organization document purge deletes only the selected organization while preserving another organization and personal documents.
- Normal organization tombstone ACK is withheld until MLS rows, organization database/key, documents, attachments, previews, and temporary artifacts are verified absent.
- Crash/restart at every destructive boundary resumes safely without reopening a purging organization store.

## Acceptance boundary

CI/unit tests are necessary but insufficient. Before release, perform physical Android and iOS tests with two account/device identities on the same installation, an organization database containing real encrypted test fixtures, pending attachments/previews, forced offline periods, server-side device revocation, app restart, and filesystem/Keychain/Keystore artifact verification. Capture sanitized logs and a signed test report. Simulator/emulator success must not be described as physical-device acceptance.

## Change status

This commit records an audit and implementation requirements only. It does not implement the missing cleanup paths and does not claim that revoked-device erasure, organization-scoped document cleanup, or physical-device acceptance is complete.
