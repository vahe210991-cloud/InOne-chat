# Calls: post-merge architecture re-audit

Date: 2026-12-09
Status: documentation-only audit; no production code, schema, migrations, dependencies, or runtime behavior changed.
Audited base: `main` at `114e047b400ccbf7b57dfea14cf1fbdd3d068428`.

## 1. Integration state

The following pull requests are merged:

| PR | Merge commit | Scope |
|---|---|---|
| #207 | `6aeb6e245ba5c52d7d73da2b4bd1c8acf5b4f60` | Organization picker/leave flow and purge foundations |
| #210 | `1bd5dd30fc738d0f9705dd0c3a6760c53455919f` | Organization-scoped SQLCipher/OpenMLS stores and purge executor |
| #233 | `e763e1f386912b37b166a3cff77ed38048524377` | CI concurrency and exact-SHA gates |
| #232 | `114e047b400ccbf7b57dfea14cf1fbdd3d068428` | Dedicated per-device cleanup signing identity enrollment |

Current `main` is `114e047b400ccbf7b57dfea14cf1fbdd3d068428`.

The current main-head Actions runs inspected for this audit completed successfully:
- Backend Docker Compose runtime acceptance
- OpenMLS client validation
- Email delivery and PostgreSQL validation
- Dev Container Compose runtime validation
- Validate recovered InOne P0 source

The recovered P0 workflow's jobs were all successful, including Rust bridge tests, OpenMLS tests, RustSec audit, formatting, SBOM, PostgreSQL integration, PIN/recovery concurrency, room-list regression, and backend Node tests. These are existing CI results; no new tests were started as part of this audit.

## 2. Current MLS client topology

Canonical files inspected:
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/lib.rs` at blob `3d951f557baffa47bb3ad2f6730cfa9a3678a755`
- `mobile/rust/src/api/session.rs` at blob `a0d81aed9ba79eb87455d89f1f6b965cfad4cfe8`
- `mobile/rust/src/secure_store.rs` at blob `c79ab17ca679aa7da339769e6204fe101861b122`
- `mobile/lib/core/mls/rust_mls_session_bridge.dart` at blob `e56f8baaa85d59565fbb4f6ff073d6798f1038c6`

The post-#210 topology is materially different from the earlier one-client assumption:

1. `MlsSession` owns one personal `Client` plus an organization-client registry keyed by opaque organization storage IDs.
2. Organization clients are opened only after fresh server-authorized room-scope resolution, control-catalog binding, ready-state verification, and path checks.
3. Organization databases use separate SQLCipher keys and database files. The control catalog and protected key aliases avoid using raw account/device/organization identifiers as organization database key aliases.
4. Organization clients reuse the protected account/device session-token coordinator and device signing identity. They do not establish independent account identities.
5. Room-scoped operations route through `with_room_client`, which resolves the room scope from the personal client and then selects the personal or authorized organization client.
6. The current OpenMLS GroupID representation remains `GroupId::from_slice(room_id.as_bytes())`. A private backing room ID string is therefore the exact UTF-8 input used by the current client, not a separately generated identifier.

This is a useful foundation for Calls, but the routing model is currently generic room routing, not a DirectConversation security boundary.

## 3. Critical DirectConversation isolation finding

The following session methods aggregate across the personal client and every restored organization client:
- `sync`
- `pending_incoming`
- `local_room_ids`
- `acknowledge_incoming`
- `outbox_len`
- `flush_outbox`
- `remove_revoked_devices`
- `undecryptable_json`

The Dart bridge consumes JSON/DTO forms of sync and pending messages, exposes room IDs in message DTOs, and exposes `localRoomIds()`. The existing generic API is still room-ID-oriented.

Consequences for DirectConversation:

- A DirectConversation backing room must not be inserted into a generic enumeration path that returns its private backing ID to Dart.
- Filtering after serialization in Dart is not an acceptable privacy boundary: the private ID has already crossed Rust/FRB.
- A DirectConversation room must not be treated as an organization room merely to gain a separate store. Its aggregate and authorization semantics are distinct.
- A personal-scope backing room would otherwise be eligible for the existing personal MLS sync and room enumeration paths unless those paths are explicitly made DirectConversation-aware.
- The generic room APIs must remain limited to their existing group/channel contract and must reject DirectConversation backing records at the server authorization boundary.

The source tree at the audited main SHA contains Calls architecture documents but no DirectConversation implementation, binding endpoint, `conversation_id` resolver, or `backingRoomId` transport implementation. A source scan of the canonical Engine B `server.js` found no DirectConversation route or backing-binding fields.

## 4. Device cleanup dependency introduced by PR #232

PR #232 adds a dedicated per-device P-256 cleanup signing identity, separate from the optional biometric signing key. The public key and opaque key ID are persisted server-side, and enrollment requires an authenticated session plus step-up confirmation.

The merged slice is explicitly backend persistence/enrollment only. The merged audit report and source confirm that these required stages remain separate:
- revoked-device cleanup challenge protocol;
- signed fetch of the exact assigned purge operation;
- separately challenged signed ACK;
- native Android Keystore/iOS Keychain key generation and signing;
- native tombstone-first device erasure and startup/resume barriers;
- local verification and end-to-end acceptance.

Calls device-removal and recovery semantics must not assume that a revoked device can already complete this cleanup protocol. No fallback to device ID, ordinary bearer token, push delivery, or optional biometric key is acceptable.

## 5. Organization purge interaction

The native organization purge path persists a deny barrier, clears active organization clients, verifies the assigned room snapshot, removes organization database files and SQLite sidecars, verifies protected-key deletion, checks legacy personal-store room state, and only then sends the server ACK.

This means a DirectConversation design must explicitly define:
- whether its backing state belongs to the personal account store or a separately scoped DirectConversation store;
- how account deletion and device revocation erase that state;
- how organization purge remains unable to enumerate or erase DirectConversation state;
- how shared account/device token rotation and lifecycle locks behave while DirectConversation operations are active.

The existing organization purge ledger is not a DirectConversation lifecycle mechanism.

## 6. Revised implementation constraints for Calls

Before any production implementation is approved, the design must be revised for the post-#210 topology:

1. Keep the public application identifier as `conversation_id`.
2. Resolve the private backing room ID only inside Rust through a dedicated native-only server contract.
3. Keep the backing ID, OpenMLS GroupID bytes, and binding metadata out of Dart DTOs, FRB method signatures, logs, diagnostics, support exports, and generic room APIs.
4. Add a dedicated DirectConversation operation surface in Rust. It must not reuse generic room enumeration or generic global sync serialization.
5. Define how DirectConversation sync, Welcome processing, inbox/outbox, ACK, device removal, and recovery are isolated from the personal group/channel API while respecting the shared account/device token coordinator.
6. Make the backend resolver derive account/device identity from the authenticated native session, enforce active-device and conversation membership checks, and reject generic room routes for DirectConversation backing records.
7. Define transactional behavior for device revocation versus binding resolution and DirectConversation lifecycle transitions.
8. Add negative route tests, cross-scope tests, privacy/DTO tests, restart/recovery tests, and exact-SHA CI gates before enabling any feature.
9. Re-audit the PR #232 cleanup challenge/native implementation when those stages merge; do not treat the enrollment-only stage as completed device erasure.
10. Preserve the Beta 1.0 scope: personal 1:1 voice/video only; conferences and related features remain deferred.

## 7. Open decisions and gates

| Gate | State after this audit |
|---|---|
| Post-#210 multi-store integration understood | Reviewed at source level |
| DirectConversation server aggregate and binding endpoint | Not implemented |
| Native-only binding transport | Design exists; must be revised against current session topology |
| DirectConversation-specific Rust storage/routing | Not implemented |
| Generic API negative isolation matrix | Not implemented |
| Welcome/sync/inbox/outbox isolation | Not implemented |
| Revoked-device cleanup challenge/native erasure | Not implemented; PR #232 is enrollment-only |
| Migration/restart/recovery rehearsal | Not performed |
| Independent security/cryptographic review | Not performed |
| Production implementation authorization | Not granted |

## 8. Recommendation

Do not begin Calls production implementation yet. First approve a revised documentation/design slice that defines the DirectConversation-specific native boundary and the treatment of global MLS operations under the new multi-store session. Then perform a route and DTO negative-isolation review. Only after that review should a separate request seek approval for production implementation.

No production files were edited. No migration or dependency was added. No tests/builds were run by this audit; the CI results above are existing GitHub Actions runs. No pull request was merged as part of this work.
