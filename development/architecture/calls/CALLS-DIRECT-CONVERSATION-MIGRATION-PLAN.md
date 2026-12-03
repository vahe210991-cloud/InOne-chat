# DirectConversation migration, rollout and rollback plan

- **Date:** 2026-12-03
- **Status:** PROPOSED IMPLEMENTATION PLAN; migration not created or run
- **Target:** Engine B PostgreSQL schema
- **Current schema version:** `0035-push-registration-generations`

## 1. Scope

Introduce first-class personal DirectConversation without migrating existing groups, changing group/channel semantics or attaching personal conversations to organizations.

## 2. Pre-migration source gates

Before authoring executable 0036:
1. Complete room-ID consumer inventory in `server.js`, `store.js`, push delivery, file storage, sync and Flutter repository/model paths.
2. Identify every SQL query assuming `rooms.org_id NOT NULL`.
3. Confirm all group routes reject `direct_internal` before owner/capability/organization logic.
4. Confirm all org deletion, org link, quota and membership cleanup queries exclude NULL-org rows.
5. Confirm the Rust MLS client supports the proposed initial group/Welcome bootstrap with fixed account participants and per-device claims.
6. Agree on contact/block and first-contact policy hooks, without changing the approved first-message delivery behavior.
7. Freeze exact schema names, FK actions, lock order and migration marker behavior.

## 3. Migration 0036

Proposed name: `0036-direct-conversations-foundation.sql`.

Changes:
- make `rooms.org_id` nullable;
- extend `rooms.kind` to include `direct_internal`;
- add a consistency CHECK requiring direct_internal => NULL org_id and group/channel => non-null org_id;
- add a composite `(room_id, kind)` unique key for a typed mapping FK;
- create `direct_conversations` with TEXT IDs, immutable ordered pair, unique pair, unique typed MLS backing mapping and lifecycle timestamps;
- add participant/status indexes;
- add a robust internal-room mapping integrity guard;
- mirror DDL in `src/schema.sql`;
- update `SCHEMA_VERSION` and the migration marker map.

No data backfill. No conversion of two-member groups. No change to existing room IDs or MLS ciphertext.

## 4. Deployment sequence

### Phase A — schema compatibility
- Deploy code that understands nullable org_id and direct_internal but keeps feature flag disabled.
- Apply migration 0036.
- Verify existing group/channel rows all retain non-null org_id and unchanged kind.
- Verify no direct_internal row exists before feature enablement.
- Compare schema snapshot and migration state.

### Phase B — route guards and domain service
- Deploy shared direct resolver and group-only route guards.
- Keep direct creation disabled.
- Run negative tests proving all generic room/group endpoints reject direct_internal.
- Ensure `/rooms/mine` and public search do not expose internal backing rows.

### Phase C — create/read
- Enable create-or-get and list/read for internal test accounts.
- Verify pair concurrency, reversed ordering, opaque ID generation, duplicate handling and non-enumerating authorization.
- Keep MLS and message creation disabled until the Rust client path is ready.

### Phase D — MLS integration
- Enable direct-scoped KeyPackage claims, initial Commit/Welcome, typed Welcome delivery, messages, additional-device onboarding and revoke removal.
- Validate epoch transitions, retries, concurrent Commit, claim replay and device revocation races.
- Require independent cryptographic review before E2EE is called proven.

### Phase E — message and Calls readiness
- Enable encrypted message send only after MLS acceptance.
- Preserve existing first-message delivery behavior and Accept/Block UI policy.
- Calls remains independently gated by Call Identity, signaling, TURN, PushKit/CallKit, Android Telecom and physical-device tests.

## 5. Rollback

- Disable direct create/read/write feature flags.
- Stop new direct MLS commits/messages and Calls entry.
- Preserve DirectConversation rows, private backing rows, MLS commits, Welcomes and ciphertext.
- Keep existing group/channel behavior online.
- Do not set org_id to org-default to make old code work.
- Do not convert direct_internal rooms to groups.
- Do not cascade-delete history or remove the other participant's data.
- Repair forward with a new migration. No destructive down migration after user data exists.

## 6. Operational monitoring

Track aggregate counters only:
- create-or-get success/conflict/duplicate resolution;
- provisioning age and stuck provisioning rows;
- initial Commit success/failure and Welcome queue latency;
- KeyPackage claim conflicts/replay;
- stale epoch / Commit CAS conflicts;
- direct resolver denials by safe reason;
- device revocation cleanup lag;
- generic group-route attempts against direct_internal.

Never log message plaintext, Welcome bytes, KeyPackages, MLS Commit bytes, SDP, ICE, TURN credentials or private key material.

## 7. Acceptance gates

- migration tested on fresh DB and current production-like DB copy;
- migration idempotency and rollback behavior documented;
- group/channel regression tests pass;
- generic-route negative matrix passes;
- pair uniqueness race tests pass;
- MLS interoperability tests pass on iOS and Android;
- revocation and recovery tests pass;
- independent AppSec and cryptographic review complete;
- owner explicitly accepts lifecycle and contact/block policy.

No production rollout before every gate is green.

## Revocation plan refinement

The current Engine B `mlsRecordDeviceRemovals()` already schedules removal for every epoch-positive MLS group where the revoked account is in `room_members`. Direct backing rows can use this existing table/query because their two account memberships are present.

Do not create a second direct-removal table. Instead, close the existing non-atomic gap between `revokeDevice()` and `mlsRecordDeviceRemovals()` by moving the pending-removal insert into the same transaction or by adding a durable cleanup outbox. Verify direct Commit paths consume only the exact pending removal and cannot race a revoked device.
