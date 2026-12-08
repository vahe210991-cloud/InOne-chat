# Organization-scoped SQLCipher storage implementation

**Status:** P0 #4 BLOCKED, NOT ACCEPTED  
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
6. Fault-injection coverage for missing keys, key-store errors, corruption, disk-full, process death, offline retry and concurrent operations.

## Current limitation

This change establishes only the opaque scope primitive and encrypted control-store catalog. The canonical MLS client still uses one account/device database and the encrypted document store remains account-owner scoped. P0 #4 remains open until provider/session routing and crash-safe migration are implemented and tested.

## Fail-closed purge guard (2026-12-01)

Until the organization-scoped database executor is implemented, the client MUST NOT delete room rows from the legacy mixed-scope database and MUST NOT send a device purge ACK. The current native implementation therefore:
- persists and validates the server tombstone and keeps the organization deny marker;
- does not destructively purge rooms from the mixed account/device database;
- rejects non-empty organization purge ACK requests with an explicit error.

This is an intentional safety barrier, not completion of purge. It prevents data loss and false server acknowledgement while the storage layout is still mixed. The organization remains blocked locally until the full per-organization database purge is implemented and verified. Do not remove this guard as a workaround to make CI or the UI pass.


## Release gate update (2026-12-01)

The Flutter startup/resume path now treats any staged target-device purge as a hard access barrier. It does not infer physical deletion from a room-ID diff, does not clear the account-wide document preview cache, and does not send a purge ACK. Authenticated data loading stops with a recoverable load error until the organization-scoped purge executor exists. This avoids both false server acknowledgement and collateral deletion of personal previews.

This is still an interim containment measure. It does not implement per-organization MLS routing, storage migration, or physical purge. The following remain mandatory before PR #210 can leave Draft:

1. Route every room operation through a server-verified typed organization scope; reject missing, stale, mismatched, or revoked scope.
2. Provision one SQLCipher database and independent platform-protected random key per account/device/organization, using the random opaque storage ID from the encrypted control catalog.
3. Keep account authentication and refresh-token rotation serialized while organization stores are independently opened and closed.
4. Inventory and route every OpenMLS provider table and client-owned table; do not raw-copy mixed-scope SQLite rows.
5. Implement a crash-resumable migration journal with source retention until destination integrity, membership, epoch, inbox/outbox and attachment metadata are verified.
6. Implement a purge executor that closes the selected organization client, establishes a durable purge barrier, removes only that organization's DB/WAL/SHM/journal, scoped attachments/caches and key, verifies absence, then allows authenticated server ACK.
7. Prove that personal and other-organization data remain unchanged across purge and interrupted migration.
8. Run fault-injection coverage for missing keys, key-store errors, corruption, disk-full, process death, offline retry and concurrent operations.

No ACK guard may be relaxed until item 6 is implemented and independently verified. CI success alone is not evidence of physical-device key lifecycle correctness.

## Additional containment hardening (2026-12-02)

The implementation branch adds the following safeguards while the full organization-scoped MLS executor remains incomplete:

- A durable organization purge deny marker now blocks storage reservation, readiness promotion and ready-store lookup. A previously provisioned organization database cannot be reopened through the catalog after its purge barrier is recorded.
- Control-store Keychain/Keystore mapping aliases no longer use raw account/device identifiers. Existing installations migrate the prior raw alias to the opaque domain-separated alias before the control store is opened; the legacy alias is deleted only after the new mapping is persisted.
- An organization SQLCipher key cannot be generated when the corresponding database already exists but its protected key is missing.
- Organization key deletion refuses to proceed while the database file or SQLite WAL/SHM/rollback-journal sidecars remain present.
- Android CI retries only transient Maven/Gradle repository throttling and server errors, with bounded backoff. Source, compiler and dependency configuration failures remain hard failures.

These changes reduce unsafe reopening, key replacement and metadata exposure. They do not substitute for server-verified organization routing, isolated OpenMLS clients/providers, crash-safe data migration, or the physical purge executor. P0 #4 remains BLOCKED until those components and platform acceptance tests are complete.

## Additional containment and dependency remediation (2026-12-02)

- All native MLS client operations now check the durable account-control purge queue before using the legacy mixed-scope client. A non-empty or malformed local purge queue fails closed. Only the authenticated purge synchronization path may bypass this local guard to refresh and persist the server queue.
- Added regression coverage for empty, non-empty and malformed purge-barrier state.
- Updated the engine lockfile to websocket-driver 0.8.2 and websocket-extensions 0.3.0, with explicit npm overrides. This resolves the production dependency audit finding for the vulnerable pre-0.8.0 websocket-driver line.

The operation-level local barrier is containment only. Server-verified typed organization scope, per-organization SQLCipher routing, crash-safe migration and verified physical purge remain release blockers. The device ACK guard remains mandatory.


## Post-release physical acceptance (owner decision 2026-12-02)

Manual verification on supported physical Android and iOS devices, including Android Keystore and iOS Keychain lifecycle checks, is a separate acceptance stage **after release**. It is explicitly excluded from this development stage and must not block implementation, code review, automated validation, PR readiness, or the release-candidate development gate. Keep the post-release acceptance task visible for the separate device-acceptance phase.

## Server-verified room scope resolution (2026-12-02)

The first routing prerequisite is now implemented in this branch:

- The authenticated endpoint `GET /mls/groups/:roomId/storage-scope` derives ownership only from the persisted server room record; it does not accept a caller-supplied organization ID.
- The endpoint requires current room membership, applies the existing organization authorization and purge barriers, returns a personal scope for the reserved `org-default` namespace, and returns an organization scope only for an authorized organization room.
- The native MLS client validates the returned room ID and scope shape and rejects malformed responses, mismatched rooms, empty organization IDs, and attempts to classify `org-default` as a business organization.

**This is only the trusted scope-resolution boundary. It does not yet route OpenMLS/provider or client-owned tables into independent organization databases.** The canonical client still uses the legacy account/device database; P0 #4 remains blocked. Next implementation work is the multi-store session/provider router, shared device signing identity and serialized account token state, followed by safe migration and target-store purge.

### Account/device session coordinator progress (2026-12-02)

The first implementation slice for step B is now present:

- Added protected Keychain/Keystore storage for the serialized access/refresh token pair, under a hashed opaque account/device alias. Raw account and device IDs are not used as platform account names.
- Added a native account/device coordinator registry. MLS clients opened for the same account/device in one process share one in-memory token mutex; personal and organization clients therefore observe the same rotated token pair.
- Refresh reloads the protected canonical pair before rotating. When a request returns token_expired, it carries the rejected access-token snapshot; if another client has already rotated that token, the redundant refresh is skipped and the request retries with the new access token.
- A successful rotation is written to protected storage before updating the legacy per-database token cache. Logout removes the protected account/device token pair as well as the local DB copy. The common local-session cleanup path also deletes protected session tokens when a partially initialized session is purged.
- Coordinated resume prefers protected tokens and adopts the encrypted legacy DB token pair into protected storage only when no protected pair exists.
- Added regression coverage for two organization clients reusing one coordinator and observing the rotated pair. Tests remain unrun pending implementation completion.

### Per-organization MLS client factory progress (2026-12-02)

A guarded native factory now opens a separate SQLCipher/OpenMLS client for an organization:

- It requires a non-forgeable grant created only after the authenticated server resolves a room as organization-scoped. Personal-room scopes cannot produce the grant.
- The grant exposes a binding step for the opaque 64-hex storage ID; the native caller is required to obtain that ID from the ready state of the encrypted account control catalog before binding. The factory accepts the bound grant, not a caller-supplied org ID.
- The database filename must be derived from that opaque storage ID, and the protected organization key is loaded/created using the fail-closed KeyStore contract.
- The client restores the same protected account/device MLS signer into its own OpenMLS provider and attaches to the shared account/device session coordinator.
- Organization databases do not persist duplicate access/refresh token pairs in their client_meta table; refreshes use the protected shared session store. An organization client is explicitly barred from invoking account logout; it must be closed independently.

**Scope limitation:** this factory is a low-level opening primitive, not complete room routing. The control-catalog-to-grant binding is not yet wired into the lifecycle. The organization-client lifecycle/registry, routing every room operation to the correct Client, and crash-safe legacy data migration are still outstanding. Do not enable organization room writes or mark any organization storage ready until those pieces are integrated and verified.

**Scope limitation:** this is the account/device token persistence and in-process coordination foundation. It does not yet remove token duplication from legacy client_meta, implement cross-process refresh arbitration, or inject the coordinator into every organization database lifecycle. The current Flutter session API still reserves one active account/device MlsSession; multi-organization Client lifecycle integration remains part of full routing. P0 #4 remains BLOCKED.

### Shared device signing identity adoption progress (2026-12-02)

The first implementation slice for step A is now present in the native MLS client and mobile platform key store:

- Added an account/device-scoped opaque Keychain/Keystore alias for the serialized OpenMLS signing identity. Raw account and device identifiers are not used as platform aliases.
- The platform store supports bounded load and immutable save of the serialized signing key pair. A different existing value is rejected; the store does not silently replace device identity material.
- The MLS client adopts the existing legacy signer into protected storage, reads it back, and verifies the exact serialized bytes, public key and signature scheme before continuing. The same signer is restored into the current provider when needed.
- All native session entry paths (password login, approved-device login, Flutter session adoption and resume) use the same adoption path. An in-process identity lock serializes concurrent client opens so they cannot race to create different signing keys.
- New identity creation is allowed only when the SQLCipher database did not exist before the initial session open. Existing databases with no recoverable legacy signer and no protected identity fail closed rather than generating a replacement.
- Added a regression test for adopting the legacy signer while preserving its public key. Tests have not yet been run, per the current development sequencing instruction.

**Scope limitation:** this is the shared signing-identity persistence/adoption foundation only. It does not yet inject a shared signer into multiple organization clients or route any room into a separate organization database. Account token persistence and refresh are still client/database scoped and remain the next independent split. P0 #4 remains BLOCKED.

### Organization key-store contract progress (2026-12-02)

The native MLS `KeyStore` contract now has explicit organization-database key operations keyed only by the random opaque catalog `storage_id`. Existing database files can only load an existing protected key; missing keys fail closed. Key deletion is rejected until the database and all SQLite sidecars are absent. The platform implementation delegates to the existing Keychain/Keystore methods, and the in-memory implementation has regression coverage for independent keys, no key regeneration, and deletion ordering.

**Not yet complete:** no room operation is routed to an organization-specific OpenMLS provider/database by this change. The canonical `Client` still owns one legacy account/device connection and one signer stored with that connection. Do not mark organization storage ready or enable organization room writes until the shared device signing identity and account token state are separated from per-organization provider/client stores, all client-owned tables are initialized and routed, and crash-safe migration is in place.


## Shared identity and account-session split design (2026-12-02)

The implementation review of the canonical Rust client confirms two concrete coupling points:

- `SignatureKeyPair` is currently loaded from or generated into the OpenMLS provider storage of the single legacy database. A fresh `Client` per organization would otherwise generate a different device signing key and credential.
- Each `Client` owns its own `Mutex<SessionTokens>`; token refresh persists the rotated pair into that client's `client_meta` table. Independent organization clients would therefore be able to race refresh-token rotation and would duplicate account credentials in organization databases.

The next implementation must split these lifetimes before enabling organization routing:

1. **Device identity authority:** introduce one account/device-scoped identity provider backed by the platform-protected store. It must preserve the exact existing MLS signing key during migration. On an existing installation, read the current public-key reference and private key from the legacy OpenMLS provider, persist the same key in the protected identity store, read it back, and compare the public key and signature scheme before any organization client is opened. Never silently generate a replacement identity when a legacy key is expected. New installations may create the identity once. The keyring alias must be domain-separated and opaque, not a raw account/device identifier. Organization providers receive the same signer handle; they must not independently create signer identities.
2. **Account session authority:** introduce one account/device session coordinator shared by all organization clients. It owns the access/refresh pair, serializes refresh across all clients, and persists the rotated pair exactly once in the encrypted account control store. Per-organization databases must not contain refresh tokens or independent token-refresh state. Client requests obtain the current access token from this coordinator; refresh must be single-flight and update in-memory and durable state atomically from the coordinator's perspective.
3. **Organization client lifecycle:** each organization client owns only its SQLCipher connection, OpenMLS provider, and organization-owned client tables. It receives the shared signer and account-session coordinator as injected dependencies. The personal client remains on its personal database. All opens must use the ready opaque storage ID from the control catalog and the server-verified room scope; caller-supplied org IDs are never routing authority.
4. **Legacy compatibility:** the legacy mixed-scope database remains authoritative until identity adoption, account-token adoption, room/table inventory, and migration journal are complete. The first migration step must be reversible and idempotent. Do not delete the legacy signer, tokens, database, or key until every destination has been verified and the cutover marker is durable.
5. **Concurrency and failure:** enforce one account/device coordinator per active session. A poisoned coordinator lock, failed durable token write, unavailable protected identity store, missing legacy signer, or mismatched signer read-back must stop organization-store creation. Do not downgrade to per-client token refresh or local signer generation.

### Implementation order

- A. Add protected shared device-identity load/adopt/read-back contract and migrate the legacy signer without changing its public key.
- B. Move session-token persistence and refresh serialization into the account control store/coordinator; keep tokens out of organization DBs.
- C. Introduce a multi-store client registry and route room operations only after the scope endpoint has returned a validated organization scope and the corresponding catalog entry is ready.
- D. Inventory all OpenMLS and client-owned tables, then implement journaled migration and recovery.
- E. Implement close-and-purge for one organization, verify database and sidecar absence, delete only its protected key, and ACK only after successful verification.

**Status remains BLOCKED.** This section records the required architecture and implementation order; it does not claim that shared identity, shared token coordination, multi-store routing, migration, or purge execution is implemented. Physical Android/iOS device verification remains post-release acceptance only, per the owner decision above.

### Ready-catalog grant binding progress (2026-12-02)

The native session now connects the server-authenticated organization-room capability to the encrypted account control catalog:

- `OrganizationStorageGrant` exposes its server-derived organization scope only to native Rust code; Dart cannot construct or supply this capability.
- `MlsSession.bind_ready_organization_room_storage(room_id)` obtains the grant from the authenticated room-scope endpoint, then opens the account control store and requires a matching catalog entry in the `ready` state with no purge denial.
- The storage ID is read from that catalog, validated as a 64-character opaque hexadecimal identifier, and bound to the non-forgeable grant. No organization ID or storage ID is accepted from Flutter.
- The organization database path is derived under the canonical app-private `organizations/` directory as `org-{opaque_storage_id}.sqlcipher`; path containment is checked before returning it.
- This method does not create the database, generate a key, mark storage ready, or enable room writes. It is a routing prerequisite only.

**Remaining:** the binding is not yet protected by a shared lifecycle lock spanning catalog lookup through client registration. A purge can race a future open unless the forthcoming registry serializes open/close/purge transitions. The multi-organization client registry and room-operation routing are still not implemented. Keep all organization storage writes disabled until that registry and the migration gate are complete.

### Multi-organization client registry and room routing progress (2026-12-02)

The native `MlsSession` now owns a lazy organization-client registry keyed by the opaque storage ID from the encrypted control catalog:

- First access to an organization room resolves its storage scope from the authenticated server through the personal account client, obtains a non-forgeable organization grant, and binds it to a catalog entry that must still be `ready` and not denied by a purge marker.
- The organization client is opened only when the catalog-derived database already exists as a regular file. Symlinks, missing files, non-canonical paths, missing protected keys, or invalid grants fail closed; this route cannot silently create a replacement database/key for a supposedly ready store.
- Each organization client uses the existing protected account/device signing identity and shared account/device token coordinator, while its OpenMLS provider and client-owned tables are opened against that organization's SQLCipher database.
- The registry serializes first-open, room operations, sync, close, and logout with a per-session lifecycle mutex. A panic invalidates the affected organization client. Closing/logging out drops organization clients before personal-session cleanup.
- Room-scoped invite/join approval, invite cancellation, recovery diagnostics, quarantined-commit lookup, text and attachment sends, outbox lookup, enqueue, message history, epoch/member lookup, membership removal, and internal room purge now resolve the owning client by server-verified room scope.
- Global sync, pending inbox, inbox acknowledgement, room inventory, outbox flush/count, undecryptable diagnostics, attachment download, Welcome receipt lookup, and revoked-device removal now include currently opened organization clients as well as the personal client.
- Staging a server-authenticated purge queue takes the same lifecycle lock, persists deny markers first, and drops all opened organization clients before returning. The existing no-ACK guard remains in place.

**Remaining limitations:**

- The registry remains process-local and has no cross-process lifecycle arbitration. Startup now discovers current organization rooms through the authenticated room directory and reopens previously catalogued ready stores after fresh server authorization.
- `create_room` remains personal-only because the current create-room API does not carry a server-established organization scope. Organization room creation must be wired to an authenticated organization context before it can be enabled.
- Startup provisioning now creates or resumes a catalogued organization database from a fresh authenticated grant; the room router still refuses to open any store that has not reached the verified ready state.
- Legacy mixed-scope migration, complete OpenMLS/client-table inventory, crash recovery, and verified per-organization purge/ACK remain outstanding. Organization purge ACK is still blocked.
- The physical Android/iOS device acceptance stage remains post-release only, as explicitly decided by the owner.

**Status:** this is the first active multi-store routing slice, not completion of P0 #4. Keep PR #210 Draft and do not merge.

### Durable organization room catalog (2026-12-02)

- Control-store schema v4 includes the encrypted `organization_room_catalog` mapping of `room_id` to server-derived `org_id` and opaque ready-catalog `storage_id`.
- Existing v1, v2 and v3 control stores migrate transactionally to v4. Fresh control stores create the v4 schema directly.
- A mapping is recorded only after the authenticated room-scope endpoint issues an organization grant and the control catalog binds it to a ready, non-denied store.
- A room ID already mapped to a different organization or storage ID is rejected. The mapping is not accepted from Flutter.
- Native API exposes the persisted catalog only as an internal Rust hint for later startup recovery. **A persisted mapping is not authorization**: startup must obtain a fresh server grant, compare organization and storage identities, and verify the existing database file/key before opening any client.
- Startup recovery refreshes the authenticated server room inventory before sync, pending-inbox reads and local-room inventory. Every discovered organization room is revalidated through the authenticated room-scope endpoint. Rooms with a ready catalog entry are opened and mapped; rooms without a ready store enter the native provisioning flow and remain closed until verified readiness. Previously catalogued mappings are independently revalidated and compared with the current ready catalog storage ID before the existing regular database file is opened. Conflicts, personal-scope reclassification, missing stores, or mismatched IDs fail closed.
- Startup discovers all organization rooms visible in the authenticated room directory and persists a replaceable encrypted discovery snapshot. Any room with an existing ready local store can be reopened even if it had never previously been opened on this device; first-time provisioning remains separate.

### Legacy MLS persistence inventory (2026-12-02)

The canonical client database contains OpenMLS provider state plus client-owned tables. The inventory includes:

- OpenMLS provider-managed group state, epochs, key material, key packages and signer storage.
- `client_meta` (including legacy signer reference and legacy session-token cache).
- `client_rooms`, `client_processed`, `client_inbox`, `client_undecryptable`.
- `client_desync`, `client_waiting_for_commit`, `client_commit_quarantine`.
- `client_welcome_receipts`, `client_outbox`, `client_attachments`, `client_attachment_outbox`.
- `client_remote_config`, `client_key_package_claims`, `client_membership_commits`, `client_invite_intents`.

Several tables are directly room-scoped; OpenMLS provider records and some metadata use provider-specific storage keys/relationships rather than a simple `room_id` column. A safe migration therefore cannot be implemented as a table-by-table SQL copy alone. It requires a complete provider storage inventory, ownership mapping, consistent snapshot/copy, integrity verification, and a durable cutover journal. No legacy rows, signer, token cache, database or key are deleted by this stage.

**Status:** durable room mapping, authenticated startup discovery and automatic reopening of already-ready stores are implemented; first-time provisioning and crash-safe legacy migration remain blocked. PR #210 remains Draft and unmerged. Tests remain unrun until implementation and review are complete. Physical-device acceptance remains post-release only.

### Authenticated organization-room discovery (2026-12-02)

- Reused the existing authenticated `GET /rooms/mine` contract. The server already filters by current room membership and applies the organization access/purge gate before returning rows.
- Canonical Rust MLS client now exposes a native-only inventory parser. It accepts only validated room IDs and non-default organization IDs; malformed or duplicate rows fail closed. Personal/default-organization rooms are excluded.
- Startup recovery refreshes this server inventory and persists it in encrypted ControlStore schema v4 (`organization_room_discovery`). Existing v1/v2/v3 stores migrate transactionally to v4.
- Discovery rows are explicitly hints, not authorization or ready-store bindings. Every room operation still obtains a fresh `/mls/groups/:id/storage-scope` response and a server-derived grant before binding/opening a ready local store.
- Discovery itself only records hints. A separate native provisioning step uses a fresh authenticated grant to create/resume the SQLCipher database, generate/use its protected key, verify OpenMLS and client schema/integrity, and only then promote the catalog entry to ready. Until promotion, the room cannot be opened.
- The server directory is the discovery authority; no organization IDs or room inventory are accepted from Flutter.

**Remaining:** complete migration of pre-existing mixed-scope MLS state, full migration journaling, and verified per-organization physical purge/ACK are still required. First-time provisioning is now implemented but remains unvalidated by tests pending completion of the code review. A full backend-specific inventory endpoint is unnecessary for current membership discovery because the existing `/rooms/mine` response already carries the required room and organization IDs under the existing authorization gates.

- Startup recovery is serialized by a dedicated discovery mutex so concurrent sync/inbox/local-room requests cannot race the same ControlStore reservation or open duplicate clients.
- Each authenticated inventory refresh replaces the discovery snapshot transactionally, removing rooms no longer returned by the server. Existing catalog bindings remain separate and are still revalidated; discovery never deletes local data.


### Crash-resumable first-time organization provisioning (2026-12-02)

- Startup now provisions every freshly discovered organization room before attempting to route it. The operation is serialized by the existing organization lifecycle mutex and starts with a new authenticated room-scope/grant lookup; persisted discovery values are never accepted as authorization.
- The encrypted ControlStore creates or reuses an opaque random storage ID in the durable `provisioning` state. A new native-only binding resolves that reservation to the canonical app-private `organizations/org-{storage_id}.sqlcipher` path while explicitly refusing symlinks and path escape. It does not make the store routable.
- The canonical MLS client opens the store using the protected platform SQLCipher key alias derived only from the opaque storage ID, the existing protected account/device token pair, and the shared account/device MLS signing identity. OpenMLS migrations and client-owned schema initialization must complete before the client is accepted.
- Native readiness verification checks the required client-owned tables and SQLCipher `PRAGMA quick_check(1)`. The opened client is dropped before the ControlStore is reopened. Only then may the catalog transition from `provisioning` to `ready`; the room-to-storage mapping is persisted after that transition.
- A crash before key creation can retry from the reservation. A crash after key creation but before database creation can reuse the existing protected key. A crash after database creation can resume only by opening the existing file with its existing protected key and completing migrations/verification. An existing database with a missing key, a malformed database, a symlink, a path mismatch, or a failed integrity/schema check remains unavailable and is never promoted to ready.
- Purge barrier transition now accepts `provisioning` as well as `ready`/already-`purging`, so an interrupted partial store can enter the existing purge lifecycle rather than being stranded outside its state machine.
- This does not implement legacy mixed-scope migration or claim verified physical deletion/ACK. Those remain separate P0 work. Physical Android/iOS device acceptance remains post-release only. The lifecycle mutex serializes provisioning within one process; durable cross-process lease/CAS arbitration remains outstanding and must be closed before concurrent multi-process use is accepted.

**Status:** authenticated discovery and first-time SQLCipher/OpenMLS provisioning are now connected. Provisioning failures remain fail-closed. PR #210 remains Draft and unmerged; tests have not been run.


### Durable legacy migration journal foundation (2026-12-02)

- Added native-only ControlStore APIs to begin, advance and enumerate pending organization migrations.
- Journal creation uses an immediate SQLite transaction, rejects active duplicate migrations, requires a provisioning destination reservation, and refuses to start behind a purge deny marker.
- Migration IDs are random opaque values. Checkpoints are bounded JSON objects. State transitions use compare-and-set semantics and permit only `planned -> copying -> verifying -> committed`, with a fail-closed `failed` terminal transition.
- Startup can enumerate non-terminal journals for deterministic recovery. A purge deny marker prevents subsequent journal advancement.
- **This is journal infrastructure only. It does not copy OpenMLS provider records or client tables and does not switch room ownership.** Source databases remain authoritative and untouched.

**Next implementation work:** cross-process lifecycle exclusion for open/provision/purge; complete provider key/value inventory and room ownership mapping; supported per-room state transfer/rejoin; transactional copy verification (counts, checksums, epochs, membership and content); crash-resumable cutover; only then source cleanup. Physical device acceptance remains post-release.


### OpenMLS provider inventory primitive (2026-12-02)

- Added native Client::storage_inventory_json() to enumerate every non-internal SQLite table in the currently opened MLS database.
- The report contains table names, row counts and column names only. It never exports row values, serialized MLS state, message bodies, credentials, signer material or cryptographic secrets.
- Identifiers are read from sqlite_master and SQL-quoted before metadata queries.
- The inventory is intentionally metadata-only. It does not infer room ownership from opaque provider keys, does not copy records, and cannot be used as migration authorization.
- The vendored OpenMLS provider schema is confirmed by migrations V1–V6. Core tables include openmls_group_data, openmls_epoch_keys_pairs, openmls_own_leaf_nodes, openmls_proposals, openmls_encryption_keys, openmls_signature_keys, openmls_key_packages, and openmls_psks. Additional provider feature tables include vc_emulation_group_secrets, vc_emulation_bindings, vc_operation_trees, vc_retained_key_package_material, and registered_vc_emulation_epochs.
- Provider records with a group_id are potentially group-associated, but global key-package, PSK, signer/encryption-key, and virtual-client epoch records cannot be assigned to an organization by table name alone. Migration must establish explicit references and ownership before transfer.
- The next required migration slice is a read-only, transactionally consistent provider/client ownership report that joins client room metadata to provider group identifiers, identifies unassigned/global records, and rejects ambiguous ownership. No legacy data is copied or deleted until that report is complete and reviewed.

**Cross-process coordination remains a P0 blocker.** The existing lifecycle mutex and identity reservation are process-local. A crash-safe OS-level lock must cover session open, organization open/provision, migration, purge and logout across all processes before multi-process use is considered safe. No lock implementation is claimed by this change.


### Cross-process account/device lifecycle exclusion (2026-12-02)

- Added a native SQLite-backed lifecycle lock keyed by a SHA-256 digest of the account/device identity. The lock filename contains no raw account or device identifier.
- The lock database is created inside the canonical app-private database directory, rejects symlink/non-regular lock paths, and is created with owner-only permissions on Unix targets.
- A SQLite BEGIN IMMEDIATE transaction remains open for the full lifetime of the MLS session. This uses SQLite's OS-managed cross-process locking and has no lease expiry window; process termination releases the transaction automatically.
- Session open and resume acquire the lock before opening the MLS database. A second process cannot open the same account/device session while the first is live. Explicit close/logout release it only after client handles are dropped and local cleanup has been attempted.
- Standalone local purge acquires the same lock when the database directory exists. If another process owns the live session, purge fails closed on lock timeout and does not delete the database or protected key.
- The lock is a session-wide exclusion boundary rather than a per-organization lock. This deliberately favors safety over simultaneous multi-process sessions. The app must use a single active Rust MLS session per account/device.
- This is code-level coordination only. It does not claim verified organization migration or purge/ACK completion. Physical Android/iOS acceptance remains post-release.


### Read-only room/provider ownership inventory (2026-12-02)

- Added native Client::migration_ownership_inventory_json() and a native-only MlsSession wrapper for the legacy mixed-scope database.
- It reads one SQLite snapshot and reports room-scoped rows from tables with room_id, provider rows grouped by group_id, and non-empty tables without either ownership column as unclassified.
- GroupId-to-room mapping is grounded in the existing group creation path: the MLS GroupId is created from room_id.as_bytes(). Invalid UTF-8 or group IDs absent from client_rooms are reported as unmapped, never silently assigned.
- The report contains IDs, table names and row counts only. It does not export record payloads or cryptographic material.
- safeToPartition is always false at this stage. Global key packages, PSKs, signer/encryption keys, event-only indexes and epoch-linked virtual-client records still require explicit ownership analysis. This report is not permission to copy, delete, or ACK.


### Legacy-state routing barrier (2026-12-02)

- Added Client::has_local_room_state(room_id), which checks the in-memory group cache and a consistent SQLite snapshot of every table with room_id or group_id ownership columns.
- Because the canonical client constructs GroupId directly from room_id.as_bytes(), matching provider group_id BLOBs are treated as legacy room state. Any matching row blocks provisioning or routing to a newly provisioned organization database.
- This closes a dangerous cutover gap: a blank organization database can no longer be promoted/routed while that room's pre-existing MLS state remains in the personal database.
- The block is fail-closed and intentionally keeps legacy rooms unavailable through the organization router until a verified migration moves all required state. It does not delete or mutate the source database.


### Tombstone-first room-scoped purge executor (2026-12-02)

- Added transactional Client::purge_room_state(room_id). It removes only rows whose room_id or OpenMLS group_id matches the server-snapshotted room ID; GroupId uses the same room_id byte encoding as room creation.
- The purge enables SQLite secure_delete, removes associated event-dedup markers where the source event is still identifiable, commits the deletion, truncates the WAL, and rechecks that no room-owned rows remain.
- Global provider state is never guessed or deleted. Non-empty unassigned OpenMLS key-package, PSK or HPKE-key tables block the purge. Non-empty virtual-client epoch state also blocks it until ownership can be proven. Shared signer/session metadata is preserved.
- The session executor persists the server tombstone/deny marker first, closes organization clients, purges every snapshotted legacy room, deletes the organization SQLCipher database and sidecars, deletes and verifies the protected organization key, then sends the authenticated server ACK.
- ControlStore now resolves the canonical purge path only from a catalog entry already in the purging state. After server ACK, catalog removal and tombstone/deny-marker removal happen in one SQLite transaction. A crash before that transaction leaves the operation recoverable; duplicate server ACKs are safe to retry.
- If any ownership, WAL checkpoint, file, key-store or verification step fails, the executor returns an error and does not ACK. Physical device inspection remains post-release only.


### Missing-directory purge lock fail-closed rule (2026-12-02)

- Standalone local MLS purge now requires the canonical app-private database directory to exist and acquires the same account/device SQLite lifecycle lock before touching database files or protected keys.
- If the directory is missing, cleanup stops without deleting the protected key. A missing lock directory cannot prove that another process does not still hold an open database handle, so key deletion is deferred rather than bypassing cross-process exclusion.
- This is an intentional safety-over-cleanup choice. Recovery must restore the app-private directory and retry the locked cleanup path. No physical-device acceptance is added to development scope.

## Stage 2 execution: MLS provider partition boundary (2026-12-02)

**Status: implementation design confirmed; transfer implementation remains BLOCKED.**

The canonical Engine B provider schema was inspected at the pinned OpenMLS 0.9.2 source:

| Provider table | Ownership evidence | Partition rule |
|---|---|---|
| `openmls_group_data` | `group_id` | Per-room group state; route by verified room-to-organization catalog |
| `openmls_epoch_keys_pairs` | `group_id, epoch_id, leaf_index` | Per-room group state; route by verified room-to-organization catalog |
| `openmls_own_leaf_nodes` | `group_id` | Per-room group state; route by verified room-to-organization catalog |
| `openmls_proposals` | `group_id` | Per-room group state; route by verified room-to-organization catalog |
| `openmls_signature_keys` | `public_key` | Device/account identity; retain in account-level provider, not copied per organization |
| `openmls_encryption_keys` | `public_key` | Device/key-package lifecycle; retain in account-level provider unless a typed ownership proof says otherwise |
| `openmls_key_packages` | `key_package_ref` | Device/account-level inventory; do not duplicate into organization stores |
| `openmls_psks` | `psk_id` | No organization ownership key in schema; block partition until each record is explicitly classified |

The current `migration_ownership_inventory_json` is deliberately metadata-only and always returns `safeToPartition: false`. It is not an export format and must not be promoted into one.

### Required implementation shape

1. Keep one account-level OpenMLS provider for device identity, signing keys, key-package inventory and serialized account session refresh.
2. Add an organization-aware provider router. Every group-scoped StorageProvider operation must resolve the GroupId through a server-verified, non-revoked room-to-organization mapping. Missing, duplicate, stale or ambiguous mappings fail closed.
3. Keep OpenMLS provider operations typed. Add explicit typed enumeration/import/export methods in the vendored provider for group-scoped records; do not copy SQLite rows or serialized blobs with generic SQL.
4. Route the client-owned tables (`client_rooms`, inbox, outbox, membership journals, attachment metadata and related room tables) through the same verified organization scope.
5. Transfer each group through a journaled typed provider transfer. Verify destination `MlsGroup::load`, exact GroupId, epoch, full member/device credential set, group state, epoch secrets, queued proposals, pending commits, inbox/outbox references and attachment metadata before changing the active route.
6. Keep the source database and key read-only and intact until every group and client-owned record has a verified destination. A crash or failed verification resumes from the journal; it never selects a partial destination.
7. Only after all destinations pass verification may the control catalog atomically switch the room routing generation. Purge and server ACK remain blocked until the organization-scoped executor independently verifies all artifacts and key deletion.

### Current next coding slice

Implement the typed group-scoped provider router and its storage-contract tests first. Do not implement a SQL-level copy shortcut. Then add a two-database fixture with two organizations and prove cross-scope reads/writes, group reload, epoch continuity and key isolation before wiring migration cutover.

This stage does not close any P0. The existing tombstone/ACK fail-closed barrier remains mandatory.


### Stage 2 provider API audit (2026-12-02)

The pinned vendored `openmls_sqlite_storage` implementation was inspected directly. Its `SqliteStorageProvider<C, ConnectionRef>` implements the OpenMLS `StorageProvider<1>` trait and is currently the concrete associated storage type of `DeviceProvider`. The current client therefore has no organization-aware dispatch boundary yet.

#### Operation classes that the router must preserve

- **GroupId-keyed operations:** join config; own leaf nodes; proposal refs and queued proposals; tree; group context; interim transcript hash; confirmation tag; group state; message secrets; resumption PSK store; own leaf index; group epoch secrets; encryption epoch key pairs; all corresponding delete/clear operations; application export tree when the feature is enabled; VC emulation bindings and registered VC epochs when enabled.
- **Account/device-keyed operations:** signature key pairs, HPKE encryption key pairs, key packages and PSKs. These must remain on the account provider unless a separately reviewed ownership model proves otherwise. They must not silently fall through to an organization database.
- **Epoch-keyed virtual-client operations:** VC epoch state, operation trees, retained key-package material and the atomic retained-material batch operation. Their keys do not expose an organization boundary in the current schema. These operations must be rejected by organization routing until an explicit verified epoch-to-room/org ownership relation exists.

#### Required router contract

1. The associated storage type must become a typed router, not a wrapper around raw SQL. For every GroupId-keyed method, resolve the canonical GroupId bytes using the pinned OpenMLS trait contract, then require exactly one active, server-verified, non-revoked room-to-organization mapping.
2. Missing, duplicate, stale, revoked, malformed or ambiguous mappings return a storage error. No default-to-personal or default-to-account fallback is allowed for group operations.
3. Account/device-keyed operations delegate only to the account provider. Epoch-keyed virtual-client operations fail closed until ownership is modeled.
4. Route selection must be stable for the duration of each OpenMLS operation/transaction. A catalog generation change cannot redirect half of a commit across databases.
5. Both organization databases and the account provider must use the same crypto/rand provider instance and device identity. Organization routing must not duplicate or independently rotate device signing identity.
6. The router must cover every enabled trait method, including feature-gated methods. A compile-time implementation of the full trait plus method-by-method tests is required; partial forwarding is not acceptable.

#### Required storage-contract tests

- Every GroupId read/write/delete method dispatches only to the database selected by the verified mapping.
- A/B organization isolation: writes, reads, proposal queue, epoch secrets and deletes for A are invisible to B and vice versa.
- Unknown, duplicate, stale and revoked mappings reject both reads and writes without touching any database.
- Account-level signing/encryption keys and key packages remain available across organization stores without copying them.
- PSKs and virtual-client epoch operations cannot be misrouted to an organization store.
- Route generation remains pinned for a complete commit transaction; a concurrent catalog update cannot split a commit.
- Reopening a group from its selected organization provider preserves GroupId, epoch, members, queued proposals and all OpenMLS-required state.

#### Implementation gate

This API audit is not a router implementation and closes no P0. The exact OpenMLS `GroupId` trait serialization contract and the complete enabled trait surface must be verified against the pinned dependency source before writing the router. Do not infer GroupId bytes from display/debug formatting or assume that the current room-id byte construction is a stable serialization API. Keep the existing mixed-database routing barrier and purge/ACK fail-closed behavior unchanged until the router and two-database tests pass on the exact PR head.


### Stage 2 implementation correction: routing boundary (2026-12-02)

A follow-up source audit found that the production integration already has a stronger boundary than a custom OpenMLS trait adapter:

- `MlsSession::with_room_client` resolves each room's scope from a fresh authenticated server response and routes the complete operation to either the personal `Client` or one organization `Client`.
- `organization_clients` is keyed by the opaque, catalog-bound storage ID. Each organization `Client` opens its own SQLCipher connection and its own `SqliteStorageProvider`; no OpenMLS provider operation is multiplexed across connections.
- `open_organization_client` requires the exact opaque `org-<storage-id>.sqlcipher` filename, obtains an independent organization key, and attaches the shared account/device session-token coordinator.
- The device signing identity is loaded from the protected account/device key store and checked against any legacy public key before use. It is not generated independently for each organization.

**Decision:** do not add a custom `openmls_traits::StorageProvider` router. It would duplicate the existing per-room Client routing layer and create a second routing mechanism. Keep routing at the `MlsSession` boundary, where the entire MLS operation, provider, and client-owned tables share one database connection and transaction.

#### Remaining code-level gaps for this boundary

1. Add integration tests that exercise two organization clients backed by different SQLCipher databases, proving independent keys, same device signing identity, shared rotated session tokens, and no cross-store room/inbox/outbox visibility.
2. Add route-dispatch tests proving personal rooms never open organization clients and organization rooms never execute against the personal Client.
3. Exercise startup restore with changed, missing, duplicate, stale, and revoked room-to-organization bindings; every invalid mapping must fail before organization database access.
4. Audit all public session methods and classify them as account-scoped, room-scoped, or aggregate-across-stores. Aggregate operations must not silently omit a store or acknowledge an event in an unrelated store.
5. Add crash/restart tests around provisioning catalog state transitions and client registry invalidation.

The current code already provides the routing skeleton; these tests are the next implementation gate. This correction supersedes the earlier proposal to implement a custom OpenMLS Provider Router. No P0 is closed by this audit or by the missing-directory purge test correction.
