# DirectConversation V2 — implementation stage 1

**Date:** 2026-12-09  
**Base:** `main` at `334068b5f4078f1a41f887ce343e337593679f22`  
**Branch:** `feat/direct-conversation-backend-foundation-2026-12-09`  
**Pull request:** [#239](https://github.com/vahe210991-cloud/InOne-chat/pull/239)  
**Status:** Draft; validation queued; not merged.

## Owner authorization

The owner authorized implementation of the complete DirectConversation V2 architecture and its staged plan. Work is being split into independently reviewable PRs. This authorization does not mean that Calls should be enabled or that an unverified change should be merged.

## Implemented

- Added migration `0039-direct-conversations` after the integrated `0038-org-purge-cleanup-challenges` migration.
- Added `direct_conversations` with opaque public `conversation_id`, lifecycle state, binding generation and timestamps.
- Added `direct_conversation_members`; this is the future authoritative membership source for direct access.
- Added `direct_conversation_backings` with a unique private backing-room mapping.
- Added a database trigger that rejects backing rooms unless they are private, group-kind and in the reserved personal namespace (`org-default`), which the MLS contract classifies as personal storage.
- The mapping trigger requires the backing room owner to be an active DirectConversation member and locks that membership while binding.
- Database guards prevent changing the backing room owner or deactivating/removing that owner membership while the backing exists.
- Added a room-update trigger that prevents a mapped backing room from being reclassified as public/channel or moved into an organization.
- Registered the migration marker and advanced the schema version.
- Included the same DDL in `src/schema.sql` for fresh databases.
- Extended migration integrity tests to assert aggregate/backing separation and the guard triggers.

## Security and compatibility boundary

- The migration creates no DirectConversation records and no backing rooms.
- Personal backing rooms use `org_id = 'org-default'`; this is the existing server-defined personal namespace, not a business organization.
- No endpoint currently creates or resolves a DirectConversation.
- Generic room routes and MLS global operations have not yet been modified in this stage.
- No private backing ID is returned by any new API because no new API exists yet.
- No Rust, FRB, Dart, Flutter, Calls, signaling, WebRTC or feature-flag changes.
- No dependency, infrastructure or CI configuration changes.
- PR #211, #237 and #238 were not modified.
- No merge to `main`.

**Important:** do not create DirectConversation backing rows until the next backend stage has implemented native-only authorization and generic-route exclusion. The schema is a foundation, not a user-visible feature.

## Validation

At report creation, The previous branch conflicted with current main because both used migration number 0038. The branch now preserves cleanup-challenge migration 0038 and assigns DirectConversation migration 0039. Fresh exact-head checks are required. Fresh exact-head checks must complete before this stage is accepted. No PASS result is claimed. PostgreSQL fresh-schema and legacy-upgrade paths must complete successfully before this stage is considered validated.

## Next stage

1. Add a separate device-bound native capability identity; do not reuse cleanup-signing or biometric keys.
2. Implement direct aggregate creation and binding resolution with account/device, membership, lifecycle and generation checks.
3. Exclude backing rooms from every generic room list, group route, Welcome enumeration, MLS device-removal operation and diagnostic/export path.
4. Add memory/PostgreSQL parity and negative tests, including revoke/delete races.
5. Keep Calls and DirectConversation feature activation disabled until native storage, MLS lifecycle and platform cleanup gates pass.
