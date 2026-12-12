# InOne SQL schema and migration-to-feature inventory — stage 5

**Status:** IN PROGRESS — source-level schema/migration inventory  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Base schema:** `inone-development-archive-0.6.0/engine/src/schema.sql`  
**Migration root:** `inone-development-archive-0.6.0/engine/migrations/`

## 1. Verified schema inventory

The current `schema.sql` contains **62 CREATE TABLE definitions**. The migrations directory contains **38 SQL files**, numbered consecutively from `0002` through `0039`. The base schema and migration history are separate evidence sources and must be reconciled rather than counted twice.

### Table families (62 tables total)

| Domain | Tables | Count |
|---|---|---:|
| Accounts, identity and security | `accounts`, `devices`, `tokens`, `pins`, `recoveries`, `one_time_keys`, `login_throttle`, `approvals`, `recovery`, `device_keys`, `phones`, `profiles`, `email_codes`, `provider_links`, `auth_tokens`, `backup_emails`, `device_waits`, `recovery_cancel_codes`, `device_signing_keys`, `device_cleanup_signing_keys`, `refresh_tokens` | 21 |
| Rooms and collaboration | `rooms`, `room_members`, `join_requests`, `invites`, `group_assets` | 5 |
| Messaging and delivery | `sends`, `inbox`, `room_events`, `mls_client_messages`, `delivery_marks`, `email_deliveries` | 6 |
| MLS protocol state | `mls_key_packages`, `mls_groups`, `mls_commits`, `mls_welcomes`, `mls_device_removals`, `mls_key_package_claims`, `mls_commit_operations` | 7 |
| Files and object transfer | `files` | 1 |
| Push | `push_tokens`, `push_deliveries` | 2 |
| Feature configuration | `feature_flags`, `flag_changes` | 2 |
| Organizations and administration | `organizations`, `org_members`, `platform_roles`, `org_requests`, `org_request_documents`, `org_request_log`, `org_settings`, `org_settings_log`, `org_links`, `admin_action_log`, `org_purge_operations`, `org_purge_device_acks`, `org_purge_cleanup_challenges` | 13 |
| DirectConversation V2 | `direct_conversations`, `direct_conversation_members`, `direct_conversation_backings` | 3 |
| Operational counters/rate limits | `counters`, `rate_limits` | 2 |
| **Total** |  | **62** |

## 2. Migration-to-domain map (38 files)

| Migration | Domain / schema change | Functionality affected |
|---|---|---|
| `0002-room-capabilities.sql` | Adds `room_members.capabilities`; backfills member/admin capability sets | Server-owned room permissions and moderation |
| `0003-room-settings-and-reads.sql` | Adds room name/visibility and member `read_seq` | Room settings, private/public visibility and read markers |
| `0004-public-groups.sql` | Adds join policy and `join_requests` | Public room discovery, open join and approval queue |
| `0005-invites.sql` | Creates `invites` | Invite creation, lookup, join and revocation |
| `0006-group-appearance.sql` | Adds room description/background/asset references; creates `group_assets` and foreign keys | Group avatar, cover, background and stickers/assets |
| `0007-mls-key-packages.sql` | Creates `mls_key_packages` and available-package index | MLS KeyPackage upload/claim |
| `0008-phone-unique.sql` | Adds unique partial index on verified/non-null phone ownership | Phone uniqueness and account verification |
| `0009-mls-groups.sql` | Creates `mls_groups`, `mls_commits`, `mls_welcomes` and pending-Welcome index | MLS epoch, Commit, Welcome and acknowledgement |
| `0010-channels.sql` | Adds room kind and normalized unique channel-name constraint | Group/channel distinction and channel creation |
| `0011-last-resort.sql` | Adds KeyPackage last-resort marker and per-device unique index | MLS fallback package lifecycle |
| `0012-device-removals.sql` | Creates `mls_device_removals` | Device removal propagation across MLS groups |
| `0013-client-message-id.sql` | Creates `mls_client_messages` | Client message IDs and idempotent send tracking |
| `0014-client-message-reserve.sql` | Allows nullable sequence during client-message reservation | Durable pending/outbox reservation before append |
| `0015-sessions.sql` | Adds token expiry and creates `refresh_tokens` | Access/refresh session lifecycle and replay revocation |
| `0016-files.sql` | Creates `files` and status/creation index | File reservation, upload completion, download and cleanup |
| `0017-push.sql` | Creates `push_tokens` | Device push registration |
| `0018-flags.sql` | Creates `feature_flags`, `flag_changes` | Remote config, feature rollout and audit history |
| `0019-delivery-marks.sql` | Creates `delivery_marks` | Per-device delivery/read progress |
| `0020-organizations.sql` | Creates `organizations`, `org_members`; adds `rooms.org_id` | Organization membership and room scoping |
| `0021-org-requests.sql` | Creates `platform_roles`, `org_requests`, `org_request_documents`, `org_request_log` | Organization application, document review and platform decisions |
| `0022-org-settings.sql` | Creates `org_settings`, `org_settings_log` | Organization policy/configuration and audit |
| `0023-org-links.sql` | Creates `org_links` | Organization-to-organization linking and shared access |
| `0024-admin-actions.sql` | Creates `admin_action_log` | Platform/organization administrative audit |
| `0025-mls-commit-change-metadata.sql` | Adds Commit changes and Welcome recipient metadata | Server-side MLS transition validation and audit |
| `0026-mls-key-package-claim-replay.sql` | Creates `mls_key_package_claims` and creation index | Idempotent KeyPackage claim replay |
| `0027-mls-commit-idempotency.sql` | Creates `mls_commit_operations` | MLS Commit operation idempotency and conflict detection |
| `0028-mls-key-package-claim-reservation-finalization.sql` | Adds room/state/commit/release fields and room-state index to claims | Claim reservation, commit finalization and release |
| `0029-email-delivery.sql` | Creates `email_deliveries` and worker indexes | Durable email outbox, retries and delivery status |
| `0030-profile-email-locale.sql` | Adds locale to profiles and email codes | Persisted UI language and localized security/registration email |
| `0031-file-upload-device-binding.sql` | Adds `files.owner_device_id` | Upload URL/device binding and revocation safety |
| `0032-push-delivery-queue.sql` | Adds encrypted push token columns; creates `push_deliveries` and worker indexes | Encrypted push registration, outbox, retry and delivery |
| `0033-org-request-document-metadata.sql` | Adds filename and MIME type to request documents | Correct document preview/download and metadata |
| `0034-expired-security-state-indexes.sql` | Adds expiry/window indexes for rate limits and login throttle | Cleanup performance and authentication throttling |
| `0035-push-registration-generations.sql` | Adds push registration generation and index | Prevents stale queued delivery after token replacement |
| `0036-organization-purge-ledger.sql` | Creates `org_purge_operations`, `org_purge_device_acks` and active-target uniqueness | Durable organization leave/purge and per-device acknowledgement |
| `0037-device-cleanup-signing-keys.sql` | Creates `device_cleanup_signing_keys` | Retained revoked-device cleanup identity |
| `0038-org-purge-cleanup-challenges.sql` | Adds cleanup fetch timestamp; creates `org_purge_cleanup_challenges` and expiry/assignment indexes | Signed, one-use device cleanup challenge/list/fetch/ack |
| `0039-direct-conversations.sql` | Creates DirectConversation aggregate, member and backing tables; adds three PostgreSQL guard functions/triggers and user lookup index | DirectConversation V2 persistence and backing-room integrity constraints |

## 3. DirectConversation V2: revised evidence classification

Migration `0039` is more than three inert tables. It defines:
- `direct_conversations` aggregate state and binding generation;
- `direct_conversation_members` with active/removed/blocked state;
- `direct_conversation_backings` linking one conversation to one private, non-organization group room;
- a trigger that rejects invalid backing rooms and requires the backing room owner to be an active direct member;
- a trigger that prevents a backing room from being widened or reclassified;
- a trigger that prevents the backing owner from being removed/deactivated while the backing exists.

The database test `direct-conversation-db.test.js` verifies a PostgreSQL owner-removal/backing-bind race and integrity constraints, but it is skipped unless `DATABASE_URL` is configured. No test was executed in this audit.

**Still missing from the inspected canonical runtime:** no DirectConversation handler or direct-conversation method/reference was found in `server.js`, `store.js` or `store-memory.js`. The current app shell's chat creation remains the room/MLS flow. Therefore the accurate status is **DB MODEL + TRIGGER GUARDS + CONDITIONAL DB TEST / NO SERVICE API OR ACTIVE UI MAPPING CONFIRMED**. Do not describe the database foundation as a complete DirectConversation feature.

## 4. Store and schema ownership work still required

The 62 table names and 38 migration purposes are inventoried, but full data ownership mapping is not yet complete. For every table/column, the next pass must identify:
- PostgreSQL store methods that read/write it;
- Memory-store equivalent and semantic behavior;
- server route/worker/lifecycle caller;
- transaction boundary, row locks, uniqueness and partial-index invariants;
- data retention, expiry sweep, purge and cascade behavior;
- tests that assert the schema constraint and failure cases;
- user-visible feature/control or SYSTEM-only rationale.

Do not infer that a table is live merely because it exists in `schema.sql`; require a current read/write path or explicitly classify it as schema-only/legacy/test support.

## 5. Migration verification boundaries

- Source tree confirms 38 migration files (0002–0039) and 62 current `schema.sql` table declarations.
- This pass did not execute migration upgrade from an empty database or from each historical schema version.
- Migration checksums, ordering, transactional behavior, rollback/recovery, and live PostgreSQL compatibility remain to be verified by the existing migration tests and CI.
- No claim is made that every migration was applied successfully in this session.
- The base schema is counted separately from migration files; do not invent a `0001` file where none exists in the current migration directory.

## 6. Next pass

- [ ] Map all 62 tables to exact PostgreSQL and Memory store methods.
- [ ] Extract all SQL reads/writes and map every route/worker to the table operations it invokes.
- [ ] Record transaction/locking/unique-index guarantees and negative tests for each critical mutation.
- [ ] Map all 38 migrations to exact test names in `migrate.test.js`, `migration-integrity.test.js`, `db.test.js` and feature-specific DB tests.
- [ ] Verify conditional tests execute with PostgreSQL CI configuration, especially DirectConversation race coverage.
- [ ] Reconcile `schema.sql` with the migration chain and test fresh-install and upgrade paths.
- [ ] Map data retention and purge behavior to organization/device erasure requirements.

**Conclusion:** stage 5 establishes a complete source-level list of 62 current schema tables and all 38 migration purposes. Table-to-store/API/test/UI ownership is still IN PROGRESS.


## 7. Migration runner and schema-version verification

Source: `engine/src/migrate.js`.

- `SCHEMA_VERSION` is `0039-direct-conversations`, matching the last migration in the directory.
- New database path: apply the complete `schema.sql` inside a transaction, then mark every migration version up to the current schema version as recorded.
- Existing database without a `schema_migrations` table: check structural markers in migration order and mark only the contiguous migrations already present; then apply remaining migrations one at a time with transaction/rollback.
- Migration runner uses a PostgreSQL advisory lock to serialize migration execution.
- `migration-integrity.test.js` statically verifies marker/file parity, contiguous numbering, schema version equals latest migration, and DirectConversation schema guard fragments.
- `migrate.test.js` has three PostgreSQL integration cases: fresh database from schema.sql; upgrade from alpha.21 while preserving data; and idempotence of a manually applied migration without resetting rights. These tests are skipped unless `DATABASE_URL` is set.
- The DirectConversation race test is also skipped unless `DATABASE_URL` is set.

No migration test was executed in this audit. Exact CI results must be checked at the current PR head before acceptance.
