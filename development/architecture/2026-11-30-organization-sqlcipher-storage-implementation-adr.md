# Organization-scoped SQLCipher storage implementation

**Status:** P0 #4 IN PROGRESS, NOT ACCEPTED  
**Date:** 2026-11-30  
**Implementation branch:** `feature/beta1-org-purge-p0-execution-2026-11-30`

## Required boundary

Every organization-owned local data store must be independently encrypted and keyed by `(account, device, organization)`. Key namespaces and database filenames must not contain raw account IDs, device IDs, organization IDs, email addresses, or phone numbers. The Rust helper `organization_database_scope` uses domain-separated, length-prefixed SHA-256 over the tuple to create a stable opaque lookup namespace. This digest is not a secret or a strong anonymization primitive; production database filenames and key aliases must use random per-scope identifiers persisted inside the encrypted account control store (or a keyed HMAC namespace). The platform key store must create an independent random SQLCipher key for each scope, protected by Android Keystore or iOS Keychain.

## Target layout

- **Account control store:** session/device control state, purge tombstones, deny markers and migration journal only.
- **Personal store:** personal rooms and personal content.
- **Organization store:** one independent SQLCipher database per organization and device, containing that organization's OpenMLS group state, message inbox/outbox, membership journals, attachment metadata and organization-scoped application data.
- **File/cache namespace:** per organization; no shared plaintext attachment or document cache.

## Session and routing requirements

The current Engine B client uses one account/device SQLCipher database for all MLS rooms. That is not organization isolation. Implementation must introduce an explicit typed storage scope and route every room-scoped OpenMLS/provider and client-table operation to the database for that room's server-verified organization. Authentication/session-token refresh must remain account-scoped and serialized so multiple organization stores cannot race token rotation. Device signing identity must remain stable across organization stores without copying unrelated group secrets.

## Migration constraints

- Do not rename the current database and call it isolated.
- Do not delete the account-wide database or key during an organization purge.
- Do not raw-copy mixed-scope SQLite/OpenMLS rows.
- Inventory all OpenMLS provider tables and client-owned tables before migration.
- Use supported OpenMLS group/provider operations or a controlled rejoin/re-provision flow. Keep the source database and key intact until every destination store passes integrity, membership, epoch and content-preservation checks.
- Journal every migration step so process death, disk-full and key-store errors resume safely. A failed migration remains fail-closed and does not erase the source.

## Acceptance tests

1. Two organizations on one account/device receive different database paths and independent random SQLCipher keys.
2. A key for organization A cannot open organization B's database.
3. Purging A deletes A's database, sidecars and key but preserves personal and B data byte-for-byte.
4. Crash injection after each migration step resumes without data loss or mixed-scope access.
5. Revoked-device, key-store failure, filesystem failure and offline retry cases remain fail-closed.
6. Android Keystore and iOS Keychain physical-device acceptance is recorded separately from CI.

## Current limitation

This change establishes only the opaque scope primitive. The canonical MLS client still uses one account/device database and the encrypted document store remains account-owner scoped. P0 #4 remains open until provider/session routing and crash-safe migration are implemented and tested.
