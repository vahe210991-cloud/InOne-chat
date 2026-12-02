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
