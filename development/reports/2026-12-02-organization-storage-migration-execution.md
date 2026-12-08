# Organization-scoped MLS storage migration execution

**Date:** 2026-12-02  
**PR:** #210 (Draft)  
**Branch:** `feature/beta1-org-purge-p0-execution-2026-11-30`  
**Status:** P0 #4 remains BLOCKED / NOT ACCEPTED

## Verified implementation state

- `MlsSession` owns a personal `Client` plus a registry of independently opened organization `Client` instances.
- Organization room scope is fetched from the authenticated server endpoint and represented by the private-field `OrganizationStorageGrant`; caller-supplied organization IDs are not routing authority.
- The encrypted control catalog reserves a random 256-bit opaque storage ID. The ID determines the organization database filename and protected key alias; it is not derived from account, device, or organization identifiers.
- `open_organization_client` opens a separate SQLCipher connection and uses the protected account/device session-token coordinator while keeping the device signing identity shared.
- Room-scoped operations route through `with_room_client`. Startup restoration re-authorizes every persisted room binding before opening a catalogued organization database.
- Attachment lookup now restores authorized organization clients before searching their manifests, so organization attachments do not appear missing solely because the process restarted.
- `create_room` remains explicitly personal-only: its current server request omits `orgId`, and the backend assigns `org-default`. Organization room creation requires a separate explicit server-authorized flow.
- Existing organization rooms with local state in the legacy personal database are intentionally blocked by `has_local_room_state`. No legacy mixed-scope state is copied or deleted by provisioning.

## Confirmed migration blocker

The current provisioning path cannot migrate an existing organization room from the legacy account/device database. It fails closed when legacy room state is present. Therefore new organization stores can be provisioned for rooms without legacy local state, but existing rooms remain blocked until a typed migration executor is implemented.

## Migration implementation contract

1. Acquire the account/device cross-process lifecycle lock and a per-room migration lock. Quiesce every source and destination client for the complete operation.
2. Read the server-authorized room-to-organization mapping again. Reject stale, ambiguous, or revoked scope.
3. Reserve or load the destination's random opaque storage ID in the encrypted control catalog. Open a fresh destination SQLCipher database with an independent random protected key.
4. Export the group through OpenMLS-supported typed migration APIs and import it into the destination provider. Do not copy raw SQLite files, rows, serialized blobs, or secret-bearing diagnostic JSON.
5. Separately classify and migrate application-owned room data: room metadata, inbox/outbox, processed-event IDs, unreadable-event diagnostics, membership/recovery journals, attachment manifests, and pending delivery state. Do not move account/device-global signing identity, account session tokens, key-package inventory, or unclassified PSKs as if they were room-owned.
6. Verify destination integrity and load each group through `MlsGroup::load`. Compare exact GroupId, epoch, member/device credentials, group state, queued proposals, pending commit, retained epoch material, and application-owned room data counts/hashes.
7. Persist migration journal checkpoints. A crash before route switch must leave the source authoritative and intact; retry must be idempotent. A failed or partially verified destination remains non-routable.
8. Atomically switch the room catalog binding to the destination only after every verification passes. Keep the source intact until the route switch is durable.
9. After the destination has become authoritative, remove the old room-scoped state using supported typed deletion operations. Never roll back to a stale source after the destination has processed or sent MLS traffic.
10. Permit purge ACK only after the target organization database, sidecars, and its protected key have been removed and independently verified; preserve personal and other organization stores.

## OpenMLS API/version research

The active client currently depends on OpenMLS `0.9.2` with the `0-8-1-storage-format` compatibility feature. The upstream OpenMLS migration guide describes a typed group migration bridge using the previous version's `migration-export` API and the current version's `migration-import` API. The group bundle carries OpenMLS-owned group state, queued proposals, pending commit, group encryption key pairs, and resumption PSKs. Application-managed signature key pairs, key packages, and external PSKs require separate treatment.

Before enabling the migration features, verify the exact compatibility crate version and storage-provider adapter against the committed lockfile. The bridge must keep serialized secret material in a zeroizing byte buffer and must never log, persist, or upload it.

## Automated acceptance tests required

- Two organizations receive distinct random storage IDs, database paths, and independent SQLCipher keys.
- A key for organization A cannot open organization B's database.
- Migration preserves GroupId, epoch, membership/device credentials, queued proposals, pending commit, and application room data.
- Inject process termination after every journal checkpoint; retry resumes without data loss or mixed-scope access.
- Destination corruption, missing key, key-store error, disk-full, stale authorization, duplicate room mapping, and concurrent open/send/sync all fail closed.
- Purging organization A removes only A's database, sidecars, and key; personal and organization B data remain unchanged.
- Exact-SHA Rust, MLS, Flutter, Android runtime, iOS build, backend, PostgreSQL, and acceptance-gate workflows pass.

## Current disposition

Do not remove the legacy-state guard, do not send purge ACK for an unverified deletion, and do not merge PR #210. Physical/manual device deletion verification is excluded from development and remains a post-release acceptance activity per owner decision.

## Source database ownership inventory (verified against committed schema)

The active vendored OpenMLS SQLite provider creates the following OpenMLS-owned tables (V1-V6 migrations):

| Table | Ownership / migration rule |
|---|---|
| `openmls_group_data` | Group-scoped by `group_id`; migrate only through typed group export/import, never row copy |
| `openmls_epoch_keys_pairs` | Group + epoch + leaf scoped; typed group migration |
| `openmls_own_leaf_nodes` | Group scoped; typed group migration |
| `openmls_proposals` | Group scoped; typed group migration, including queued proposals |
| `openmls_encryption_keys` | Key-pair table keyed only by public key; determine ownership through group references and typed API, do not infer from room ID |
| `openmls_signature_keys` | Device identity / application-managed key material; keep under shared protected device identity policy and migrate separately only when required |
| `openmls_key_packages` | Account/device inventory, not a single-room resource; do not copy wholesale into each organization database |
| `openmls_psks` | No room key in table; external PSK ownership is unresolved unless the application tracks its ID and secret |
| `vc_emulation_group_secrets`, `vc_emulation_bindings`, `vc_operation_trees`, `vc_retained_key_package_material`, `registered_vc_emulation_epochs` | Cross-group/epoch virtual-client state; current purge code already refuses destructive cleanup when unresolved records exist. Must remain a hard migration blocker until ownership is typed and tested |

The current `openmls_sqlite_storage` vendor is version 0.3.0 and uses `openmls_traits` 0.6.0 / `rusqlite` 0.42.0. Its schema has six migrations. The upstream OpenMLS 0.8.1 migration-helper branch provides an old `openmls_sqlite_storage` 0.2.0 with `openmls_traits` 0.5.0 and `rusqlite` 0.32.0. This is the concrete compatibility route to investigate for the source provider; it is not yet wired into the app. SQLCipher feature unification and old-provider opening of the existing encrypted file must be proven in CI before enabling it.

### Application-owned table inventory

The client schema is created in `mls-client/src/lib.rs` and shares the same database file as OpenMLS provider state.

| Table | Ownership / migration rule |
|---|---|
| `client_rooms` | Room-scoped mapping and join epoch; migrate by authorized room |
| `client_inbox`, `client_outbox` | Room-scoped messages and pending delivery; migrate by room |
| `client_attachments`, `client_attachment_outbox` | Room-scoped manifests and pending ciphertext; migrate by room |
| `client_undecryptable`, `client_desync`, `client_waiting_for_commit`, `client_commit_quarantine`, `client_welcome_receipts` | Room-scoped recovery/diagnostic state; migrate by room |
| `client_key_package_claims`, `client_membership_commits`, `client_invite_intents` | Room-scoped membership operations; migrate by room and preserve idempotency |
| `client_processed` | Currently keyed only by `event_id`, with no `room_id`. Existing rows cannot all be safely assigned to an organization by schema alone. Add a room-aware index for future writes and reconcile legacy rows from authoritative event/inbox data; unresolved IDs block destructive source cleanup |
| `client_meta.session_tokens` | Account session secret; never copy into organization stores. Use protected account session coordination |
| `client_meta.signer_public` and provider signature key | Device identity; shared identity, not organization-owned. Keep protected and avoid creating divergent signers |
| `client_remote_config` | Account/server-wide cache, not room-owned; do not duplicate or treat as organization content |

### Implementation decision

The migration executor must have two explicit phases, not one generic database copy:

1. **OpenMLS phase:** compile the upstream 0.8.1 export side against its own traits/provider types, bridge through a zeroizing serialized buffer, import with OpenMLS 0.9.2 `migration-import`, then load and verify the destination group.
2. **Application phase:** transfer only rows whose schema has a verified room ownership key. Keep account/device state in the control store. Legacy `client_processed` rows without resolvable room ownership and any external PSK without application-held secret remain fail-closed blockers.

Do not enable `migration-import` or add the old provider dependency until a committed Cargo.lock can be regenerated and the exact old SQLCipher database can be opened by the old provider. Do not attempt an in-place migration: the organization destination must be a fresh SQLCipher database with its own key.


## Follow-up implementation: isolated legacy fixture and migration guard

**Commit series:** `6457d67` → `1f95963` → `fc42798` → `a991ca3` → `2d8d1f2` → `2247f12`.

- Removed the OpenMLS 0.8.1 crypto test dependencies from the current 0.9.2 MLS client dependency graph. Their HPKE/Libcrux dependency chain caused Cargo to select incompatible `hax-lib` packages with conflicting native `links` metadata.
- Added `development/openmls-legacy-fixture`, a separate Cargo package that builds a real OpenMLS 0.8.1 group in its own dependency graph and writes it to an independently keyed SQLCipher database. This keeps old and current crypto dependency graphs out of the same Cargo resolution.
- Updated `.github/workflows/openmls-legacy-migration-compat.yml` to generate that fixture, run the current typed migration test against it, compile the bridge and Flutter Rust integration, check formatting, and publish all generated lockfiles for exact-SHA commit.
- Hardened `migrate_legacy_group`: both connections must expose SQLCipher, source and destination must be distinct canonical file paths, and the destination must not already contain the target GroupId. The test also exercises same-database rejection and duplicate destination rejection.
- Corrected Rust formatting in the migration source.

**Validation status:** these changes are committed, but no GitHub Actions run has yet been observed for the new head. The latest available Actions run still targets the previous SHA `6d41e345`; therefore the fixture generator, Cargo resolution, formatting, and real SQLCipher migration test are **not yet confirmed passing**. Do not treat the migration as accepted until the exact-SHA workflow passes.

**Remaining:** obtain CI execution for the current head; commit generated lockfiles; address any compile/runtime failures; then integrate the verified migration primitive with organization storage provisioning, application-owned room tables, migration journal, atomic routing, and verified purge cleanup. P0 #4 remains blocked.

## Follow-up: crash-safe catalog cutover ordering (2026-12-04)

A code review of the session-level recovery path found a critical ordering defect: the legacy source was purged before the catalog binding and migration journal were atomically committed. A crash or catalog transaction failure in that interval could leave the source deleted while the destination remained non-routable.

The migration state machine now uses an explicit post-cutover cleanup state:

`planned → copying → verifying → cutover_pending_source_purge → committed`

- Destination verification completes while the legacy source remains intact.
- The control-store transaction atomically switches every room binding, promotes the destination catalog entry to `ready`, and persists `cutover_pending_source_purge`.
- Only after that durable cutover does the executor purge legacy source room rows.
- Startup recovery includes `cutover_pending_source_purge` in the pending journal query, reopens the destination through its ready catalog binding, verifies destination room state, and resumes source cleanup without copying source state again.
- Finalization to `committed` occurs only after source absence is verified.
- The room router remains fail-closed while legacy source state remains present, even though the destination catalog cutover is durable.

Added ControlStore tests for durable journal recovery after reopening the encrypted catalog, forward-only finalization, and session checkpoint validation for the new state.

**Current validation:** changes are committed on PR #210. Exact-SHA GitHub Actions for the latest code are queued; no new run is yet confirmed successful. This fixes the cutover/source-purge ordering defect, but does **not** complete the requested combined OpenMLS + application-table + session-restart end-to-end acceptance suite. P0 #4 remains blocked.
