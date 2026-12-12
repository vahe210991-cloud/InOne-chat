# Feed Native Screen Integration Audit

**Date:** 2026-12-12  
**Base:** `main` at `73b7caf499012c6752f44e312f13623451bffb3a`  
**Working branch:** `feature/feed-native-screen-integration-2026-12-12`  
**Status:** INVENTORY COMPLETE / UI AND API INTEGRATION BLOCKED BY MISSING PRODUCTION CONTRACTS

## Executive result

The current production Flutter tree does not contain a Feed, post, publication, or news-feed screen that can simply be connected. The only production Feed UI reference is the Feed bottom-navigation tab in `mobile/lib/app/inone_mobile_app.dart`; selecting it currently displays the generic unavailable notice.

The active screen directory `mobile/lib/ui_dart_source/screens/main/` contains chat, messages, profile, organization, workspace and related screens, but no Feed screen. The active `mobile/lib/core/data/` tree has no Feed DTO/model or typed Feed repository. The archived Dart client reference contains organization API/model/picker examples only, not a reusable Feed screen.

The current backend server source `inone-development-archive-0.6.0/engine/src/server.js` has no production Feed publication routes. PRs #241, #242 and #246 supply media-processing, lease/fencing and PostgreSQL persistence foundations, but not post lifecycle, Feed listing, upload HTTP routes, or client-facing media delivery.

## Verified locations

| Area | Current evidence | Result |
|---|---|---|
| Navigation | `mobile/lib/app/inone_mobile_app.dart`, `case InOneTab.feed` | Tab exists, but shares the unavailable branch with Calls |
| Native screens | `mobile/lib/ui_dart_source/screens/main/` | No Feed/post/publication screen |
| Typed data layer | `mobile/lib/core/data/` | No Feed model or repository methods |
| Backend routes | `inone-development-archive-0.6.0/engine/src/server.js` | No Feed/post HTTP handlers |
| Persistence | `inone-development-archive-0.6.0/engine/migrations/0040-feed-media-lease-fencing.sql` and Feed lease-store implementation/tests | Media job/lease persistence exists; not the post/feed domain |
| API contract | `development/architecture/FEED-BETA1-API-CONTRACT-PROPOSAL.md` | Detailed proposal exists, but its status is DRAFT and it is not a production route implementation |

## Required implementation sequence

1. Reconcile and approve the Feed API contract against the merged owner scope and privacy decision. Preserve the approved rule: authenticated sessions only; do not widen profile visibility or introduce follow/block/social-graph behavior.
2. Implement production Feed domain operations and authenticated HTTP routes: upload reservation/content/completion/status, post publication, Feed list/detail, own publications, caption edit/delete, and authenticated media delivery.
3. Connect the existing Feed media processing pipeline to queue/orchestration, heartbeat cancellation and the PostgreSQL lease/fencing adapter. Do not activate production workers before host acceptance.
4. Add typed Dart models and repository methods using the existing authenticated session/client conventions.
5. Implement native Flutter Feed, post detail, create-publication/media selection, upload/processing state, and own-publications screens; wire the existing Feed tab to the real screen.
6. Add backend authorization, PostgreSQL, concurrency, API and Flutter tests; verify on the exact branch HEAD.

## Safety and scope boundaries

- Do not use mock/local-only posts as if they were server-backed data.
- Do not connect Feed to the existing chat/MLS file pipeline.
- Do not expose object-store keys or permanent public media URLs.
- Every Feed/media read must re-authenticate and re-check current publication/media eligibility.
- Preserve the approved profile privacy variant and keep internal account/device identifiers out of Feed DTOs.
- Do not enable worker/decoder production activation before required real-host Docker/cgroup and failure-mode acceptance.

## Conclusion

There are no existing production Feed screens to wire. This branch records the verified inventory and the integration dependency chain. The actual work is a native Feed feature implementation, not a simple navigation callback repair.
