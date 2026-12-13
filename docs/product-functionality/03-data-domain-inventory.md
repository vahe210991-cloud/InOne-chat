# InOne data and domain inventory

**Status:** IN PROGRESS  
**Source:** `inone-development-archive-0.6.0/engine/src/schema.sql` at `424a27479b575b9bd266c0a61fb1d151ea2f5f23`

The current schema source contains **62 CREATE TABLE definitions**. The migrations directory contains **38 SQL migrations (0002–0039)**. The exact 62-table grouping and per-migration feature map are recorded in [17 — SQL schema and migration-to-feature inventory](17-sql-schema-migration-feature-map-stage5.md). The table families below are a high-level summary; exact constraints, relationships, retention rules, migration provenance and read/write ownership are still being mapped.

| Domain | Tables / structures discovered |
|---|---|
| Accounts and identity | accounts, devices, tokens, auth_tokens, provider_links, profiles, phones |
| Recovery and security | pins, recoveries, recovery, recovery_cancel_codes, login_throttle, approvals, device_waits, device_signing_keys, device_cleanup_signing_keys |
| Device and key material | one_time_keys, mls_key_packages, mls_key_package_claims, mls_commit_operations |
| Messaging and delivery | sends, inbox, delivery_marks, room_events, direct_conversations, direct_conversation_members, direct_conversation_backings |
| Rooms and collaboration | rooms, room_members, join_requests, invites, group_assets |
| MLS state and lifecycle | mls_groups, mls_commits, mls_welcomes, mls_device_removals, mls_client_messages |
| Files and push | files, push_tokens, push_deliveries |
| Organizations | organizations, org_members, platform_roles, org_requests, org_request_documents, org_request_log, org_settings, org_settings_log, org_links, admin_action_log |
| Background delivery | email_deliveries, push_deliveries |
| Operations | feature_flags, flag_changes, rate_limits, counters |

## Stage 5 reconciliation

Migration 0039 provides a DirectConversation V2 database aggregate, members, backing-room mapping and PostgreSQL trigger guards. One concurrency/integrity test exists and is skipped unless `DATABASE_URL` is configured. No current canonical service route or store method was found. See document 17 for the corrected evidence classification.

## Data model audit still required

- Read every table definition and all 38 current SQL migration files (0002–0039) from the canonical engine tree; reconcile the base `schema.sql` separately.
- Map foreign keys, unique constraints, partial indexes, transaction boundaries and retention/cleanup.
- Map every store method in `store.js` and `store-memory.js` to domain functions and API handlers.
- Reconcile direct-conversation schema with room backing and mobile conversation listing.
- Reconcile organization-scoped SQLCipher stores, local document store, attachment manifests and purge behavior.
- Distinguish production schema from POC schema and vendored OpenMLS prototype migrations.
- Map feature flags to user-visible or operator-visible functionality.
- Record tables that have no current read/write path or have only test/legacy references.

## Stage 6 table ownership cross-reference

The first SQL reference pass found 58 tables used by `store.js`, `email_deliveries` used by `email-delivery.js`, and `push_deliveries` also processed by `push-delivery.js`. Three DirectConversation tables have no current server/store/memory SQL caller. Candidate method references and worker owners are recorded in [18-store-table-access-map-stage6.md](18-store-table-access-map-stage6.md); method-level semantic verification remains open.
