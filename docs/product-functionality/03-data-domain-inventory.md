# InOne data and domain inventory

**Status:** IN PROGRESS  
**Source:** `inone-development-archive-0.6.0/engine/src/schema.sql` at `424a27479b575b9bd266c0a61fb1d151ea2f5f23`

The current schema source contains the following table families. Exact constraints, relationships, retention rules, migration provenance and read/write ownership are still being mapped.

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

## Data model audit still required

- Read every table definition and all 38 current SQL migration files (0002–0039) from the canonical engine tree; reconcile the base `schema.sql` separately.
- Map foreign keys, unique constraints, partial indexes, transaction boundaries and retention/cleanup.
- Map every store method in `store.js` and `store-memory.js` to domain functions and API handlers.
- Reconcile direct-conversation schema with room backing and mobile conversation listing.
- Reconcile organization-scoped SQLCipher stores, local document store, attachment manifests and purge behavior.
- Distinguish production schema from POC schema and vendored OpenMLS prototype migrations.
- Map feature flags to user-visible or operator-visible functionality.
- Record tables that have no current read/write path or have only test/legacy references.
