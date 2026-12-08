# Organization-isolated MLS storage — provider and lifecycle audit

**Date:** 2026-11-29  
**PR:** #207 (Draft; do not merge)  
**Branch:** `feature/beta1-organization-picker-leave-main-2026-11-29`  
**Audited HEAD:** `a68a53e71f5d3015911b8c24b341cd5af023364c`  
**Status:** Source audit completed; no destructive storage migration or production storage behavior changed

## Executive conclusion

The active mobile MLS runtime cannot be safely split into one database per organization by changing only the database filename or KeyStore scope. One `Client` owns one SQLCipher connection, one token pair, one device signer, a map of all loaded groups, and account/device-wide application journals. The current Dart bridge owns one `MlsSession` per account/device identity.

The OpenMLS provider also stores both group-scoped records and device/client-wide records. Some OpenMLS records are keyed by group ID, but key packages, signature keys, PSKs and virtual-client emulation material have broader or cross-group lifecycles. The app's own journal has global session tokens, signer metadata, event IDs, inbox/outbox and attachment records. A raw SQLite copy or deletion of selected room rows is not a verified group migration and is not cryptographic erasure.

No safe destructive implementation was made in this audit. The existing mixed-scope database and key must remain untouched until a protocol-supported re-provisioning/migration has been implemented and verified.

## 1. Active ownership and key scope

### Rust FFI session

- `mobile/rust/src/api/session.rs:70-79` — `ACTIVE_IDENTITIES` reserves `user_id/device_id`; a second live session for that identity is rejected.
- `mobile/rust/src/api/session.rs:129-138` — the SQLCipher filename is SHA-256 of the account/device identity.
- `mobile/rust/src/api/session.rs:554-611` — `open_session` and `resume_session` use that single identity-derived path and KeyStore scope.
- `mobile/rust/src/secure_store.rs:20-25` — platform keyring entries use service `com.inone.mls.sqlcipher-key` and the supplied scope as account.
- `mobile/rust/src/api/session.rs:492-550` — whole-session cleanup removes database, WAL, SHM, journal and the matching platform key. This is account/device-wide and must not be reused for organization-only purge.

### Canonical Engine B client

- `mls_client::Client` owns one token pair, one signer/credential, one OpenMLS provider/SQLite connection, a map of loaded rooms and account/device-wide application state.
- `connect_with_session` and `resume_with_session` derive the key scope as `user_id/device_id`.
- `build_client` opens one SQLCipher connection and shares it between OpenMLS storage and the application journal. This shared connection is intentional: MLS state transitions and durable membership/outbox journal updates participate in SQLite transactions.
- `build_client` reloads all rows from `client_rooms` into one in-memory `groups` map. There is no current per-organization client/session lifecycle.
- Refresh tokens are stored in `client_meta` and rotated by the owning Client. Creating parallel Clients for the same account/device without a single refresh-token owner would introduce token-rotation races and competing session state.

## 2. OpenMLS provider schema inventory

The active vendored provider is `inone-development-archive-0.6.0/engine/mobile-mls/vendor/openmls_sqlite_storage`. Its migrations V1–V6 create:

| Table | Key/lifecycle characteristics |
|---|---|
| `openmls_group_data` | Group ID + data type; contains serialized group state, tree, context, message secrets, epoch secrets and related state |
| `openmls_epoch_keys_pairs` | Group ID + epoch + leaf index |
| `openmls_own_leaf_nodes` | Group-associated own leaf nodes |
| `openmls_proposals` | Group ID + proposal reference |
| `openmls_encryption_keys` | Public-key keyed encryption key pairs; not room-keyed |
| `openmls_signature_keys` | Public-key keyed signature key pairs; device credential lifecycle |
| `openmls_key_packages` | KeyPackage-reference keyed; can be claimed/consumed across group joins |
| `openmls_psks` | PSK ID keyed; not directly room-keyed |
| `vc_emulation_group_secrets` | Virtual-client epoch secrets |
| `vc_emulation_bindings` | Group ID bindings to emulation epochs |
| `vc_operation_trees` | Virtual-client operation trees keyed by emulation epoch |
| `vc_retained_key_package_material` | Retained KeyPackage seed material with epoch references |
| `registered_vc_emulation_epochs` | Group ID registration to emulation epoch |

The schema therefore has both group-scoped and shared credential/KeyPackage/virtual-client records. A database split must define how every cross-group reference and one-time secret is retained, re-created, or safely retired. Copying only rows whose `group_id` matches a room would omit required state; copying all provider tables would duplicate cross-scope secrets and defeat isolation.

The reviewed `SqliteStorageProvider` implements the OpenMLS `StorageProvider` trait through per-object store operations. No complete-group export/import API or migration routine was found in the active `mls-client` integration. This is not evidence that raw row copying is safe.

## 3. Engine B application journal inventory

The active `build_client` schema in `mls-client/src/lib.rs:994-1077` creates these application-owned records:

| Table | Scope issue |
|---|---|
| `client_meta` | Global metadata, including `session_tokens` and `signer_public` |
| `client_rooms` | Room registry and join epoch |
| `client_processed` | Event-ID deduplication; not room-keyed |
| `client_inbox` | Room-scoped message bodies/payloads, acknowledgement and ordering |
| `client_undecryptable` | Room-scoped failure metadata |
| `client_desync` | Room-scoped recovery state |
| `client_waiting_for_commit` | Room-scoped pending Commit recovery |
| `client_commit_quarantine` | Room/epoch/hash quarantine |
| `client_welcome_receipts` | Room-associated Welcome bytes and ACK state |
| `client_outbox` | Room-scoped pending message bodies/payloads and MLS wire messages |
| `client_attachments` | Room/event/file manifest index |
| `client_attachment_outbox` | Room-scoped attachment ciphertext and pending MLS wire message |
| `client_remote_config` | Client-wide cached configuration |
| `client_key_package_claims` | Room + user claim state |
| `client_membership_commits` | Durable room membership Commit journal |
| `client_invite_intents` | Room-scoped pending invitation/Join intent |

Additional event IDs, global metadata and pending-operation relationships must be accounted for before a split. The schema uses no general foreign-key cascade that would prove all dependent records can be safely moved or deleted by removing one room row.

## 4. Migration implications

A safe migration must not move or delete data based on room ID prefixes, names, local cache, or untrusted client mapping.

Required sequence:

1. Obtain a fresh, authenticated server mapping of every local room to a personal or organization scope, and verify the mapping against server-authorized membership.
2. Inventory every OpenMLS provider row and Engine B journal record, including one-time KeyPackages, signer/credential state, PSKs, VC emulation state, staged Commits, Welcome receipts, inbox/outbox, attachment ciphertext and deduplication records.
3. Prove a protocol-supported group-state export/import or define a server-coordinated re-provisioning/rejoin for each room. Preserve MLS epoch, forward-secure secrets, membership, pending Commits and delivery idempotency.
4. Define one account/device control-session owner for access/refresh token rotation. Scoped content clients must not independently rotate the same refresh token.
5. Create each destination store using a fresh random SQLCipher key in Android Keystore/iOS Keychain and a domain-separated opaque storage identifier. Never derive the encryption key from public IDs.
6. Persist a crash-safe migration journal. Keep the source database and key until every destination store has been reopened and verified against authoritative server membership, epoch and durable pending work.
7. Cut over all room reads/writes atomically at the application layer. On any incomplete scope, fail closed for that scope and retain the recoverable source.
8. Retire the mixed-scope source only after every personal and organization scope has a verified disposition. Remove DB and sidecars and delete its old platform key; do not claim crypto-erasure while the old key remains.

If the current OpenMLS provider cannot safely export/import a group with all its related state, use protocol-supported rejoin/recovery. Do not implement an unverified SQLite table copier.

## 5. Target-device executor ordering

The current Flutter session initialization calls Rust `resume`, which constructs the Client and loads all `client_rooms` before the app can call `pendingOrganizationPurges()`. This ordering is not suitable as the final target-device purge barrier.

The session lifecycle needs two distinct phases:

- **Account control phase:** establish the authenticated account/device control session and retrieve pending device tombstones without hydrating or exposing organization room state.
- **Scoped content phase:** install durable local deny markers, process every pending purge, then open only those personal/organization stores whose server authorization and local purge state permit access.

A device-bound ACK is sent only after the scoped executor has closed the target store, removed all scoped DB files/sidecars and files/caches, deleted the independent platform key, verified the required artifacts are absent, and durably recorded completion. Key-store, close, deletion or verification failures keep the deny marker and prevent ACK.

A revoked/offline device requires a separate recovery/re-enrollment path. It must not be counted as erased because a push was sent, credentials were revoked, or another device ACKed.

## 6. Document-store boundary

`mobile/lib/core/data/inone_encrypted_document_store.dart` is account-owner scoped. Its `requestId` identifies a platform organization-request document, not a verified organization membership scope. The corresponding preview feature is separate from organization MLS membership.

Do not pass an assumed `orgId` into this store or purge these documents as part of organization departure without a product/data-ownership contract proving they belong to that organization. A future organization content store must require explicit validated `orgId` at every API and derive a separate key and namespace.

## 7. Next implementation boundary

The next code unit should be the **account-control/session split and scoped storage lifecycle design**, not a destructive migration:

1. Define typed `Personal` and `Organization(orgId)` scope contracts shared across Rust and Dart.
2. Separate account/device authentication and refresh-token ownership from per-scope MLS store handles.
3. Add an authenticated server-side room-scope manifest and reject unknown/unmapped rooms.
4. Add a read-only store inventory/export capability only if it can be backed by complete OpenMLS/provider semantics; otherwise implement a protocol rejoin/recovery workflow.
5. Build and test a migration journal and destination-store verification before any production cutover.
6. Only then implement the target-device executor and ACK integration.

Until then, retain the current shared database and key, keep the purge-ready gate false, and keep PR #207 Draft.

## Validation

This was a source-only architecture audit. No tests, builds, workflow dispatches, physical-device operations, data migration, key deletion, or destructive changes were performed. The repository-wide queue was 0 queued and 7 in progress at the start of this audit. No additional workflow was started.
