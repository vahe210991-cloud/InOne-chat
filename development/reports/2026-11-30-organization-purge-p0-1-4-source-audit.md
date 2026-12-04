# Organization purge P0 workstream 1–4 — source audit and execution blocker

**Date:** 2026-11-30  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Task branch:** `audit/beta1-org-purge-p0-1-4-2026-11-30`  
**Base:** `main` at `1f3dc57443967222b7c15b0a3a9e3eb38254c699`  
**Related PR:** [#207](https://github.com/vahe210991-cloud/InOne-chat/pull/207), Draft  
**PR #207 head inspected:** `2b3203b67d6f51140eefec262ada2b827caa6681`  
**Status:** Source reconnaissance completed; implementation BLOCKED pending a complete working copy / Codespace.

## Scope

Owner authorized work on the first four P0 items for organization data removal:

1. Complete route-level authorization audit.
2. Safe delegated MLS coordination for administrator removal.
3. Target-device tombstone polling and durable local purge executor.
4. Independent organization-scoped SQLCipher databases and random platform-protected keys, with safe migration.

WBS mapping: Beta 1.0 Backend/API and data (25%) and MLS/mobile security and storage (20%). WBS v1.1 weights and cumulative percentages are unchanged.

## Repository and integration findings

- Live `main` at inspection: `1f3dc57443967222b7c15b0a3a9e3eb38254c699`.
- PR #207 head: `2b3203b67d6f51140eefec262ada2b827caa6681`.
- GitHub compare reports the PR branch as **diverged**, 156 commits ahead and 1 commit behind current `main`. Its recorded base SHA is `6a180ef2c9cb57cb00a603cb79e9e4944b59ecb9`.
- PR #207 is not a safe integration base. It contains broad edits to the canonical Engine B backend, Rust MLS client, Flutter app and session lifecycle.
- Active PRs overlap the same production files. PR #176 changes Engine B `src/server.js`, `src/store.js`, `src/store-memory.js`, `src/schema.sql`, and `mobile-mls/mls-client/src/lib.rs`. PR #127 also changes backend `server.js`, stores, schema and migrations. PRs #86, #90, #116 and #125 touch overlapping backend/MLS paths. Their patches and ancestry must be reconciled before any selective port.
- Canonical backend source is `inone-development-archive-0.6.0/engine`; canonical MLS client is `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`. Do not port from `inone-engine-poc-0.6.0`.

## P0 findings

### 1. Complete route-level authorization audit — BLOCKED / PARTIAL

Evidence from current `main`:

- The common `authed()` helper validates the bearer token against the device registry and rejects revoked devices.
- The existing room-member DELETE route still removes membership through `storage.removeRoomMember()` after room-level owner/capability checks. It is a separate route family from organization membership removal and must be included in the authorization matrix.
- Current `main` has no `/org-purges` routes or organization-purge authorization barrier. The relevant purge implementation exists only on the divergent PR #207 branch.
- PR #207 adds purge-specific authorization and route barriers, but the full matrix across room history/events, messages, file lifecycle, signed object access, sync, notifications, search, deep links and alternate membership operations has not been independently audited against the latest canonical source.

Required next action: enumerate every route that reads/writes organization-owned data; trace its authentication, account/device revocation, organization membership, room membership, purge-state and exception checks; add negative tests for every alternate route. Do not mark complete based on the presence of a shared helper alone.

### 2. Delegated MLS coordination for administrator removal — BLOCKED

Evidence from PR #207:

- The canonical Engine B client has a durable room-level `remove_member` primitive, and the branch adds a self-leave path.
- The organization purge flow creates an asynchronous operation for administrator removal.
- The `mls-complete` route currently permits only the operation initiator to finalize MLS coordination.
- This does not solve the case where the administrator's initiating device is not an authorized MLS member in every affected room. No reviewed, persisted per-room delegated-coordinator assignment and recovery protocol has been demonstrated.
- The server must not fabricate or sign MLS Commits. A real authorized remaining member/device must stage and submit the canonical OpenMLS Commit, with durable journal/retry and server-side verification.

Required next action: define and implement a per-room coordinator selection/authorization state machine, including no-eligible-coordinator, offline coordinator, duplicate work, epoch races, retries, restart recovery and partial-room failure. Membership removal must remain pending until every room's real Commit is verified.

### 3. Target-device tombstone polling and durable local purge executor — BLOCKED

Evidence from PR #207:

- A durable server purge ledger and device-specific pending/ACK API are present on the branch.
- Rust control-plane code introduces a local tombstone/control database and strict pending-operation parsing.
- PR #207 explicitly states that Flutter coordinates initiator-owned operations only; target devices do not yet execute full local erasure or send a purge ACK.
- Therefore server-side pending work and a local tombstone schema are not evidence of a functioning target-device executor.

Required next action: implement authenticated target-device polling; persist and enforce the tombstone before asynchronous cleanup; close scoped MLS/database handles; remove organization DB/files/sidecars and platform key; verify absence; clear memory/cache/notification/deep-link state; only then submit device-bound ACK. Failures must preserve the tombstone and withhold ACK. Revoked devices need a separately reviewed recovery/revocation policy and must never be silently counted as erased.

### 4. Independent organization-scoped SQLCipher databases and protected keys — BLOCKED

Evidence from PR #207's storage ADR and provider audit:

- Current Rust MLS storage is one SQLCipher database per `(user_id, device_id)`, with the protected key scoped to the same account/device identity.
- One active `MlsSession` owns one OpenMLS client connection; the session registry reserves the account/device identity, not an organization store scope.
- The encrypted document store is account-owner scoped. Its account purge is unsafe for organization-only deletion.
- The PR's ADR correctly targets separate personal storage and one independent organization database/key for each `(account, device, organization)`, but records the implementation and migration as not yet approved/completed.
- A filename change, raw SQLite row copy, selective row deletion or account-wide key deletion is not an acceptable migration. OpenMLS provider tables, references, journals, inbox/outbox and pending Commit state must be inventoried and migrated/re-provisioned through a supported method.

Required next action: implement an explicit typed storage-scope model, independent random SQLCipher keys protected by Android Keystore/iOS Keychain, scoped session ownership and file/cache namespaces, plus a crash-safe migration/re-provisioning plan that preserves the source until every destination scope is verified.

## Why implementation is blocked in this session

The repository instructions require a complete clone or Codespace for broad backend/Rust/mobile multi-file changes, generated code, history-aware reconciliation and builds. The available GitHub connector can inspect and edit individual text files, but it does not provide a complete clone/worktree, Cargo/Flutter/Node/PostgreSQL execution environment, or Codespaces creation. The task also overlaps multiple open PRs in the same production files.

Using piecemeal Contents API writes for these broad changes would violate the repository's working rules and risk overwriting concurrent work. Therefore no product source, migration, test, workflow, session or storage code was changed in this audit. No Actions were dispatched or rerun. No tests were executed. This is not an implementation pass.

## Acceptance gates before this workstream can be accepted

- Full route inventory and negative authorization tests pass on PostgreSQL and in-memory stores.
- Admin removal succeeds only through real, authorized per-room OpenMLS Commit coordination; partial failure remains fail-closed.
- Target devices persist tombstones before exposure, complete every required cleanup step, and ACK only after verified key and data removal.
- Each organization has an independent SQLCipher database and random protected key; migration/re-provisioning is restart-safe and preserves personal/other-organization data.
- Failure injection covers offline devices, revoked devices, retries, process death, key-store failure, filesystem failure, epoch races and partial multi-room completion.
- All required GitHub Actions are green on one exact final SHA; Android/iOS physical-device acceptance remains a separate requirement.
- PR #207 remains Draft. No merge or release-gate enablement is authorized by this report.

## Five preceding tasks / context

1. Preserve the existing durable purge ledger and device ACK records; do not replace them with the TTL-bound generic inbox.
2. Preserve the HTTP 202 operation receipt semantics; it is not proof of completion.
3. Preserve the server-side purge access block and current hard-false UI gate.
4. Preserve the canonical Engine B OpenMLS client and durable membership Commit journal.
5. Preserve the storage ADR prohibition on account-wide deletion and unverified raw SQLite row copying.

## Five next tasks

1. Obtain a complete repository clone or owner-authorized Codespace with history, submodules and LFS as applicable.
2. Re-fetch live `main`, PR #207 and overlapping PRs #176/#127/#86/#90/#116/#125; inspect ancestry and full patches.
3. Complete the route-by-route authorization matrix and implement missing guards/tests on a clean main-based task branch.
4. Design and implement delegated per-room MLS coordinator selection/recovery, then target-device tombstone execution.
5. Implement scoped SQLCipher/key/session migration only after the provider inventory and migration strategy are independently reviewed; validate the final exact SHA.

## Verification record

- GitHub tree/source inspection: **PASS** for the files and refs listed above.
- Complete authorization audit: **BLOCKED**.
- MLS delegated coordination: **BLOCKED**.
- Target-device executor: **BLOCKED**.
- Organization-scoped SQLCipher/key migration: **BLOCKED**.
- Tests / analyzers / builds / Actions: **NOT RUN**.
- Physical Android/iOS acceptance: **NOT RUN**.
- Main modified: **NO**.
- PR #207 merged or closed: **NO**.
