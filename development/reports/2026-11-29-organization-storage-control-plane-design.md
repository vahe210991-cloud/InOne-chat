# Organization storage isolation: control-plane and migration design

**Status:** implementation contract, not an erasure claim  
**Scope:** PR #207, InOne Beta 1.0  
**Decision:** do not enable target-device purge ACK until scoped storage migration and startup barriers are implemented and verified.

## 1. Current invariant and blocker

The active native path is:

1. Flutter calls Rust `resume_session()`.
2. Rust calls Engine B `resume_with_session()`.
3. Engine B opens the account/device SQLCipher database, loads persisted session tokens and constructs one `Client`.
4. `build_client()` opens one SQLite connection shared by OpenMLS storage and the Engine B journal, then hydrates the client's room state.

Therefore a Flutter-side call to the pending-organization-purge endpoint happens too late to be a security barrier: organization room state may already have been restored into the process. The database and platform key are account/device-wide. Deleting them would also destroy personal and other-organization state.

The current Client also owns the refresh-token pair, signer/credential, OpenMLS provider, room map and account/device journal. Creating parallel Clients against the same identity/database is not an acceptable workaround: it duplicates ownership of refresh-token rotation and the same SQLCipher/OpenMLS state.

## 2. Required two-phase session contract

### Phase A: account control session

A control session is authenticated for exactly one `(user_id, device_id)` and is the sole owner of refresh-token rotation for that identity.

It may:
- read/refresh the account access token;
- fetch the immutable device purge/tombstone ledger;
- fetch signed/authoritative room-to-scope metadata;
- persist received tombstones and migration state in a small control store;
- report device identity and control-plane health.

It must not:
- construct an OpenMLS provider;
- query or hydrate `client_rooms`;
- expose room IDs, inbox/outbox, attachments, or plaintext;
- create an organization content store;
- send a purge ACK.

The control store uses its own random platform-protected key and a distinct storage identifier. It is not the existing mixed-scope MLS database.

### Phase B: scoped content sessions

Content sessions can be opened only after the control phase has:
1. fetched the authoritative device tombstone set;
2. durably installed deny markers for every pending organization purge;
3. completed or safely blocked every required scoped-store disposition;
4. obtained a fresh server authorization decision for each scope to be opened.

A denied, stale, unavailable, or unverifiable control-plane result fails closed. The app must not fall back to loading the legacy mixed database and must not expose cached room data while a purge is pending.

## 3. Typed storage-scope model

The storage API must accept typed scopes, not arbitrary strings:

- `PersonalStorageScope`: account-owned personal data.
- `OrganizationStorageScope`: opaque organization storage identity, bound to a server-authoritative organization identifier and membership generation.
- `ControlStorageScope`: device control-plane state only.

The storage identifier is a random, persisted opaque value with domain separation per scope. It is not a hash of a public user, device, or organization ID and is not itself an encryption key. Each content store receives an independent random SQLCipher key protected by the platform keystore/keychain. Scope-to-key mappings are local protected metadata and must be checked against server-authoritative scope metadata before opening.

A room is not assigned to a scope from a caller-provided `orgId`, a display model, a deep link, or a local room cache. The server must provide a validated room-to-scope manifest with version/generation semantics. Missing or conflicting entries deny access.

## 4. Migration from the mixed database

No raw SQLite row-copy migration is approved.

The existing OpenMLS provider contains both group-specific records and shared client/device cryptographic material. Engine B also stores global event deduplication, tokens, signer metadata, pending delivery work, attachment journals, membership commits, invite intents and Welcome receipts. A naive group-row copy can omit required protocol state; a full copy duplicates shared secrets and defeats scope isolation.

Migration must use one of two proven strategies:

**A. Protocol-supported export/import.** Implement only if OpenMLS provides a complete, validated group export/import path covering every required group secret, epoch, membership state and pending protocol transition, plus a separately specified disposition for all Engine B journal records.

**B. Server-coordinated re-provision/rejoin.** Re-establish each room through supported MLS protocol flows, preserving server membership authorization, epoch consistency, pending Commits, delivery idempotency and recoverability. No hand-built SQLite copier may substitute for protocol operations.

Required migration journal:
- stable migration ID and schema version;
- source database identity and inventory digest;
- per-scope destination identity;
- per-room protocol disposition and verified epoch;
- durable progress and retry state;
- explicit cutover state.

The source database and key remain intact until every personal and organization scope has a verified disposition, each destination can be reopened, and pending durable work has been reconciled. Cutover is atomic at the application authorization layer. Only then may the legacy mixed database and its WAL/SHM/journal sidecars be retired and its old platform key deleted.

## 5. Purge completion and ACK contract

A target-device ACK is permitted only after all of the following are true for the exact operation and scope:
- deny marker is durable and survives process restart;
- scoped store is closed and cannot be reopened through stale handles;
- scoped SQLCipher database and all sidecars are absent;
- scope-owned files, attachment staging, previews, caches, indexes and notifications are removed;
- independent platform-protected scope key deletion succeeded;
- post-delete verification found no remaining scope-owned artifacts;
- the result is durably recorded locally and bound to the server operation/device IDs.

Any failure retains the deny marker, blocks content restoration and blocks ACK. An ACK from another device, server credential revocation, push delivery, or removal of a user from an MLS group is not proof that an offline device erased its local data.

## 6. Implementation sequence

1. Introduce the independent control-store schema and a control-only Rust session API. Prove by tests that this path never constructs `DeviceProvider`, runs OpenMLS migrations, reads `client_rooms`, or returns room data.
2. Move refresh-token ownership into the single control session. Content clients receive short-lived access-token snapshots through a narrow internal interface; they do not persist or rotate refresh tokens independently.
3. Add typed scope identities, independent key lifecycle and the server-authoritative room-to-scope manifest.
4. Implement and adversarially test one approved migration strategy. Until then, legacy mixed-store sessions remain explicitly non-purgeable.
5. Add the pre-hydration tombstone barrier and scoped content-store open policy.
6. Implement scoped file/cache cleanup and target-device purge executor.
7. Send per-device ACK only after verified completion. Test restart, crash, keychain failure, offline/revoked device, stale manifest, duplicate operation, and partial deletion on Android and iOS.

## 7. Explicit non-goals for this change

This design does not:
- change MLS protocol contracts or registration/Identity;
- delete or rename the current SQLCipher database;
- copy OpenMLS provider rows;
- create a second Client over the same identity/database;
- enable leave/member-removal UI or the purge-ready gate;
- claim physical erasure or send target-device ACKs.

## 8. Acceptance criteria for the first implementation PR

- Control-only resume is independently callable from Flutter and Rust.
- A test spy proves no OpenMLS provider or room hydration is reached during control-only resume.
- Refresh-token rotation has exactly one owner per account/device identity.
- Control-store key and content-store keys have independent random lifecycles.
- Failure to fetch or validate tombstones prevents all content-session construction.
- Existing mixed-scope data remains readable only through the legacy path and is never represented as organization-erased.
- No purge ACK path exists until the migration and deletion acceptance criteria are met.
