# ADR: organization-isolated mobile storage and purge

**Date:** 2026-11-29  
**Status:** Accepted design direction; implementation and migration are not yet approved  
**Scope:** InOne Beta 1.0 organization data erasure, PR #207  
**Related:** `mobile/ORGANIZATION-PURGE-CONTRACT.md`, `development/reports/2026-11-29-organization-data-erasure-implementation-progress.md`

## Decision

Organization data must be cryptographically and operationally isolated from personal data and from every other organization on each device. A purge of organization A must not require deleting the account-wide MLS database, account key, personal messages, or organization B's data.

The target storage boundary is:

- **Account control scope:** authenticated account/device control state and non-content metadata only.
- **Personal content scope:** its own encrypted database, protected key, files and caches.
- **Organization content scope:** one independent encrypted database, protected key and file/cache namespace for each `(account, device, organization)`.

The organization identifier is never used as a plaintext filename or secure-store key. Derive opaque names using a domain-separated keyed derivation or a cryptographically strong hash over a canonical, validated tuple. The derivation and key lifecycle must be reviewed before production use. The actual SQLCipher key is random, independent per organization, and protected by Android Keystore / iOS Keychain. Do not derive the SQLCipher key directly from public identifiers.

## Current implementation facts

1. `mobile/rust/src/api/session.rs` currently hashes `user_id/device_id` to choose one SQLCipher filename. The same account/device scope is passed to `PlatformKeyStore`.
2. `ACTIVE_IDENTITIES` reserves only `user_id/device_id` and rejects a second simultaneous MLS session for that identity. A multi-store implementation therefore cannot merely add an organization-specific filename; session reservation and the Rust/Dart session ownership model must be redesigned together.
3. One `MlsSession` owns one `Client` and one SQLCipher-backed OpenMLS client connection. The app currently exposes one active native MLS session through its Dart bridge.
4. `InOneEncryptedDocumentStore` uses an owner/account-scoped key and directory. Its `purgeAccount` intentionally deletes all documents for that account and is unsafe for an organization-only purge.
5. Organization request document previews are a distinct platform-request feature. Do not silently reinterpret their request IDs as organization IDs or change their ownership semantics in this work.

## Required implementation shape

### A. Session and database ownership

- Introduce an explicit storage scope type, not an optional unvalidated string. It must distinguish personal scope from organization scope.
- Validate organization IDs at the boundary and domain-separate the canonical scope before deriving opaque local identifiers.
- Make the active-session registry reserve the actual database/key scope. It must still reject two writers for the same scope, while allowing independently scoped stores for one account/device only after the Dart lifecycle and Rust client ownership are updated.
- Preserve the current account/device session authentication identity. Storage scope must not be confused with server user identity, device identity, MLS credential identity, or authorization.
- Ensure every room is mapped to an organization by authenticated server metadata. Never infer organization ownership from a room ID prefix, display name, local cache, or client-supplied mapping.
- Do not enable multiple simultaneous MLS clients until close, logout, refresh-token rotation, token serialization, and background/resume behavior are safe across the scoped clients.

### B. Existing database migration

The current SQLCipher database is a mixed-scope store. It cannot be deleted or copied wholesale as part of organization migration.

Before implementation, inventory the active OpenMLS storage schema, foreign keys, indexes, references, journals, inbox/outbox tables, attachment metadata and every room-keyed record. Establish whether the provider supports a complete transactional export/import of one group and all related client records.

Migration must:
1. Obtain an authenticated, authoritative mapping of every local room to personal or organization scope.
2. Create the destination database and a new random protected key without altering the source.
3. Move or re-establish MLS state using a documented OpenMLS-supported method. Raw SQL row copying is prohibited unless referential integrity and cryptographic state completeness are proven.
4. Verify destination membership, epoch, pending Commit journal, inbox/outbox and attachment references before cutover.
5. Persist a durable migration journal and support restart/retry at every boundary.
6. Keep the source database and key until every destination scope has been verified. On any failure, keep the old session available and do not delete the source.
7. After successful cutover, remove old mixed-scope copies only through a separately reviewed cleanup phase. Never silently reset or strand an MLS group.

If the OpenMLS provider cannot safely export/import scoped group state, use a protocol-supported rejoin/recovery or staged server-mediated re-provisioning design. Do not invent a client-side database migration that loses group secrets or forward-secure state.

### C. Organization files and caches

Every persistent organization-owned artifact must carry a validated `orgId` in its storage API and be placed in that organization's namespace/key domain:
- encrypted attachment/document blobs and manifests;
- downloads, staging and temporary files;
- previews, thumbnails and media transcodes;
- search indexes and local metadata;
- notification payloads and pending deep-link state;
- in-memory room, thread and active-screen state.

Do not include account-wide profile/avatar data, personal conversations, or another organization's data in this purge. Plaintext exports intentionally saved by the user outside app-private storage cannot be remotely revoked; the UI and product contract must state this boundary.

### D. Purge executor and ACK

The target-device executor must be idempotent and serialized per organization:
1. Persist a local tombstone and hide the organization before any asynchronous work.
2. Block organization reads, writes, background sync, notifications and restoration on startup/resume.
3. Stop in-flight tasks and close all clients/DB handles for that organization.
4. Delete organization-specific files, DB and SQLite sidecars.
5. Delete the organization SQLCipher key from platform-protected storage. If key deletion fails, do not claim crypto-erasure.
6. Verify that no required artifact or key remains; clear in-memory state and persist a durable local completion record.
7. Only then send the device-bound server ACK.

Any failed step keeps the tombstone and pending operation, blocks the organization, and retries safely. Never ACK on HTTP 202, server MLS proof, file deletion alone, or an unverified key-store result.

## Non-goals and prohibitions

- No account-wide logout or account-key deletion to simulate organization purge.
- No server-generated or fabricated MLS Commit.
- No raw room-ID prefix mapping.
- No ACK before verified local cleanup.
- No claim of secure physical overwrite on flash storage. Cryptographic erasure relies on successful destruction of the independent protected key.
- No enablement of native MLS or organization leave/remove UI until migration, target-device executor, startup/resume barrier and validation are complete.

## Delivery gates

1. Schema and lifecycle audit of the active OpenMLS provider and platform key stores.
2. ADR-backed storage scope and Dart/Rust session registry design.
3. Tested migration/re-provisioning strategy preserving active MLS state.
4. Scoped document/attachment/cache APIs and cleanup inventory.
5. Target-device purge executor, tombstone and startup/resume barrier.
6. Per-device ACK only after local verification.
7. Adversarial restart/offline/failure tests, PostgreSQL integration, Android and iOS device evidence.

Until all gates pass, PR #207 remains Draft and the existing organization purge UI safety block remains disabled.
