# DirectConversation operational, backup and native-boundary audit — stage 5

- **Date:** 2026-12-03
- **Reviewed main:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Working branch:** `docs/calls-beta1-wbs-identity-control-2026-12-03`
- **Status:** Backup/privacy and Rust↔Flutter identifier-boundary gaps confirmed; DC-07 remains OPEN
- **Method:** Read-only GitHub tree and source inspection of canonical Engine B, backup/restore scripts, logger, mobile Rust FFI, canonical MLS client, Flutter push/offline paths and operations runbook. No commands/tests/builds executed.

## 1. Canonical source and alternate-tree classification

- Canonical backend remains `inone-development-archive-0.6.0/engine`.
- Canonical Flutter source is `mobile/`; the Rust↔Dart bridge is `mobile/rust`, and it directly depends on the canonical archived Engine B `mobile-mls/mls-client` crate.
- The repository also contains `inone-engine-poc-0.6.0`, an older duplicate tree. Its backup scripts/logger/server are not the canonical source for this audit and must not be copied as implementation guidance without separate comparison.
- The current Engine B scripts directory contains backup/restore, restore verification, owner/bootstrap/dev account, platform-role, feature flag, push/registration/SMTP smoke and org-request staging verification scripts. No separate DirectConversation export or purge utility was found in this directory.
- This path inventory is source-tree evidence, not proof that no operator-side scripts or external infrastructure jobs exist.

## 2. Backup and restore findings

Canonical files:
- `engine/scripts/backup-db.sh`
- `engine/scripts/restore-db.sh`
- `engine/scripts/verify-restore.mjs`
- `engine/BACKUP.md`
- `development/runbooks/beta1-production-operations-runbook.md`

Verified behavior:
1. PostgreSQL is backed up with `pg_dump --format=custom`; SHA-256 sidecar is created.
2. If `FILES_DIR` is set, the file directory is archived separately as tar.gz with its own checksum.
3. Retention is a count of the newest N backups per archive type (`BACKUP_KEEP`, default 14), not a time-based DirectConversation retention policy.
4. Database and object-file archives are separate operations, not one atomic cross-store snapshot.
5. Restore verifies checksums, rejects unsafe archive paths/links/special files, restores files into an empty target, then restores PostgreSQL with `pg_restore --single-transaction`.
6. Restore verification compares table names, row counts and migration versions; it is not a semantic verification of conversation-to-MLS mappings, participant invariants, ciphertext readability or account deletion completion.
7. The repository documentation explicitly states that archives contain sensitive data and must be treated as **unencrypted unless the operator separately configures encryption**. SHA-256 protects against accidental corruption, not archive authenticity.
8. The runbook still lists external isolated backup storage, encryption, WAL/PITR, least-privilege backup role, atomic DB/files snapshot, remote-copy monitoring and automated restore drills as open production blockers.

### DirectConversation impact

- A full PostgreSQL dump necessarily includes any future `direct_conversations` rows, private `mls_room_id` mapping, MLS commits/Welcome state and encrypted event records. A full `FILES_DIR` archive includes every object in that directory.
- These are privileged recovery artifacts, not public API leakage. However, if copied to unencrypted/off-host storage, the supposedly private mapping is exposed to anyone with archive access.
- Backup encryption must happen before off-host transfer; encryption keys must be separate from archives and accessible only to the recovery role.
- Retention/deletion policy must include primary DB, object store, every backup generation, WAL/PITR windows, snapshots, CI artifacts and disaster-recovery copies. A row deletion or key erasure in primary does not mean old backups are erased.
- Define backup inventory, restore-point expiry, deletion tombstones and crypto-erasure semantics before promising that account/conversation deletion is complete.
- A DB dump and object archive taken at different instants can restore inconsistent file references. DirectConversation attachments remain disabled until a consistent snapshot/maintenance protocol and per-conversation file policy exist.

## 3. Scheduled cleanup / worker behavior

- `main.js` starts `app.sweepExpired()` on a 10-minute interval after server listen; errors are swallowed by the timer callback (`.catch(() => {})`).
- The same process starts mail and push-delivery workers separately.
- Stage 3 established that the sweep handles operational expiry (tokens/queues/codes, retired approval/invite records, rejected organization request documents and stale uploads), not personal room history or account deletion.
- A swallowed cleanup exception means the current timer does not itself provide durable failure alerting or an observable retry ledger for the DirectConversation lifecycle.
- DirectConversation cleanup must be a durable, idempotent worker/outbox with per-item status, bounded retries, dead-letter/alert path, and no success response until all required stores/backups satisfy the declared deletion contract.
- Do not add a second timer-only deletion implementation or infer successful erasure from a sweep completing without throwing.

## 4. Logger and diagnostic findings

### Backend logger

- `logger.js` serializes `{time, level, msg, ...fields}` as JSON. It does not enforce an allowlist or redact field names/values.
- The HTTP request logger currently applies `safeRequestLogPath()`, reducing paths to an allowlisted root/second segment, and records method/status/duration. This is a positive current control; raw room route IDs are not included by that request-log path.
- Current startup/shutdown and migration log call sites reviewed use non-user identifiers or aggregate counts. No actual current production call site passing `roomId` into the logger was confirmed in this pass.
- Nevertheless, the logger API is unsafe-by-default for future call sites. DirectConversation code must not pass `roomId`, `mls_room_id`, GroupID, account pair, event/message IDs or payloads to generic log fields. Prefer typed event codes and allowlisted scalar metadata, with a keyed non-reversible correlation token if needed.

### Rust diagnostics

- Canonical MLS client has a debug-build-only crash failpoint that prints a fixed test marker and aborts; no room identifier is interpolated in that marker.
- The reviewed Rust sources did not reveal general `tracing`/logging statements containing room IDs. This is limited to inspected source files and is not a proof across all dependencies/platform logs/crash reports.
- MLS error/diagnostic DTOs are a separate issue from logs: current bridge APIs export room identifiers to Dart (see section 5).

## 5. Critical Rust↔Flutter identifier-boundary finding

The native MLS client stores internal room IDs in its SQLCipher-backed tables, but the current Rust FFI contract explicitly returns them to Flutter/Dart:

- `mobile/rust/src/api/session.rs` exposes `IncomingMessage.room_id` for Text, Attachment and Unreadable variants.
- `sync_json()`, `pending_incoming_json()` and `messages_for_room_json()` serialize these DTOs across the FFI boundary.
- `local_room_ids()` returns raw persisted MLS room IDs as `Vec<String>`; `rust_mls_session_bridge.dart` exposes this as `localRoomIds()`.
- Diagnostics such as undecryptable-event lists and quarantined-Commit status include room identity; recovery status, local epoch, members and outbox APIs all accept raw room IDs from Dart.
- Flutter uses these values for room history, chat preview identity, active thread state and push route handling.

**Consequence:** “only Rust knows `mls_room_id`” is not currently true. The proposed native-only resolver cannot be achieved by simply adding a DirectConversation repository while retaining these public FFI DTOs.

Required boundary redesign:
1. Add a public opaque `conversation_id` identity to DirectConversation local metadata.
2. Store the mapping from `conversation_id` to private MLS GroupID inside native encrypted storage, bound to authenticated account/device and verified against server-authorized metadata.
3. Add conversation-scoped native methods such as sync/history/send/epoch/recovery that accept only `conversation_id` and resolve the MLS ID internally.
4. Replace Dart-visible `IncomingMessage.room_id` for direct messages with `conversation_id`; direct diagnostic DTOs must use the public identity or a non-linkable diagnostic code.
5. Do not return direct backing IDs from `local_room_ids()`; keep a group-only legacy method or replace it with typed opaque local identities without breaking group compatibility.
6. Reject unknown, stale, closed or mismatched local mappings; never synthesize a DirectConversation from a raw MLS room discovered in local storage.
7. Add static/API contract checks that no Dart-visible DTO, log, exception, navigation key or notification payload contains the private backing ID.

This is a cross-layer architectural P0, not a cosmetic refactor. It must be resolved before DirectConversation is enabled.

## 6. Push notification and deep-link revalidation

- `mobile/lib/core/session/inone_push_receive_lifecycle.dart` parses a generic `/rooms/{roomId}/events/{eventId}` route and exposes `roomId` to Dart.
- `inone_mobile_app.dart` resolves the event through generic `/rooms/{roomId}/events`, loads native MLS history using the same raw room ID, then uses it as active thread ID and display name.
- This confirms the earlier Stage-2 push disclosure and the Stage-3 offline restoration disclosure. Direct push must instead carry a public `conversation_id` deep link; native MLS resolves its private backing ID only after server authorization.
- Generic group push remains unchanged. Direct messages must not be passed to the generic `enqueueRoomEvent` helper or its `/rooms/{roomId}` deep link.

## 7. Exact future test and operational evidence required (NOT RUN)

1. DirectConversation backup encrypted before any off-host transfer; key stored in separate secret-management boundary.
2. Restore drill validates public conversation IDs, private mapping integrity, exact two-account invariant, MLS epoch/Welcome state, device revocation state and encrypted object references, not just row counts.
3. DB/files restore at one consistent point; simulate failure between file archive and DB dump and verify no false recoverability claim.
4. Delete a conversation/account, then restore every supported backup/PITR point and prove documented tombstone/crypto-erasure behavior.
5. Retention worker retries after process crash/object-store outage and exposes durable failure status; repeated sweep is idempotent.
6. Inject a private MLS backing ID into every Rust-to-Dart DTO and assert it is rejected/not serialized for DirectConversation.
7. Assert direct sync/history/outbox/recovery/epoch/push/navigation all use `conversation_id`; generic group behavior remains compatible.
8. Scan structured logs, crash/diagnostic payloads, CI artifacts, backup metadata, support exports and notification data for private MLS IDs.
9. Test terminated/foreground push flows and offline restoration with missing/stale mappings; no generic room fallback is permitted.

These are requirements only. No tests/builds/restore drills/device checks were run.

## 8. Stage-5 conclusion and gate status

- **P0:** current Rust↔Flutter FFI exports raw MLS room IDs to Dart in message, history, local-room and diagnostic DTOs. Native-only private mapping requires a redesigned FFI contract.
- **P0 operational/privacy gap:** documented backup process does not encrypt archives by default; DB and FILES_DIR archives are not an atomic snapshot. DirectConversation private mapping and deletion lifecycle must be included in backup threat model.
- **P1 reliability gap:** periodic expiry sweep swallows errors and has no demonstrated durable per-conversation deletion outbox/alert state.
- **Push:** generic push parser/navigation still uses raw `roomId`; direct push requires a separate `conversation_id` route.
- **Logging:** HTTP request path normalization is positive; generic logger accepts arbitrary fields without allowlist/redaction. No current production room-ID logger call was confirmed, but future direct diagnostics must use strict schema.
- **DC-07 remains OPEN:** backup/restore, native FFI, push and logger reviewed; external operator scripts, cloud backup/PITR configuration, full dependency/platform diagnostics and support/export infrastructure remain unverified.
- **DC-04 remains PARTIALLY VERIFIED**; no DirectConversation native mapping/bootstrap exists.
- **DC-05/DC-06 remain PENDING** owner decisions; DC-08/DC-09 not done.
- No production source/schema/migration/Flutter/Rust/dependency/workflow/secret/infrastructure/deployment changes. No tests/builds/restore drills/device checks.
- PR #211 untouched. PR #212 remains Draft/unmerged. WBS v1.1/global readiness unchanged. E2EE remains NOT PROVEN.
