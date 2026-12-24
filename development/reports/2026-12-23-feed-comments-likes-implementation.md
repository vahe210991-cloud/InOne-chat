# Feed comments and likes implementation — 2026-12-23

## Approval and baseline

- Owner approved the complete comments/likes API contract on 2026-12-23.
- Canonical task: FEED-INTERACTION-001, P1 / Beta 1.0.
- Contract: `development/architecture/FEED-COMMENTS-LIKES-API-CONTRACT-PROPOSAL-v1.md`.
- Repository baseline: `main` SHA `8de7802c400235534d80d7edc065ae3c5ce50d1f`.
- Branch: `feat/feed-comments-likes-beta1-2026-12-23`.
- Branch HEAD at report authoring: `ee430c2fb17d81f0412f9ae40237d1099309858f`.
- Compare against baseline: ahead 24, behind 0.
- Stage status: **IN PROGRESS**. Pull request and exact-SHA checks are not yet created at report authoring.

## Implemented on the branch

### PostgreSQL schema / migration 0053

- Adds `feed_comments` with author/post FKs, normalized plain-text body (1–4,000 code points), revision, idempotency key hash/fingerprint and active/deleted state.
- Adds `feed_post_likes` with unique primary key `(post_id, user_id)`.
- Adds indexes for comment timeline and user likes.
- Extends existing notification inbox for generic `feed_comment` notifications targeting `feed_post`, with nullable room-event sequence and a partial unique source key.
- Fresh `schema.sql`, migration registry, schema version and legacy/new migration assertions updated.

### Engine store and routes

- Adds authorized comment list/create/update/delete and like add/remove methods to Feed PostgreSQL store.
- Every operation locks and rechecks the published parent post using the existing current-audience visibility predicate. Comment edit/delete lock parent post before comment row, serializing against post deletion.
- Comment create uses owner-scoped advisory locking, a unique idempotency key and request fingerprint. Exact replay returns the same comment; key reuse with different content returns 409.
- Comment cursor is HMAC-bound to both viewer and post. Cursor payload contains only version, exact six-digit UTC PostgreSQL timestamp and comment ID; no account/user ID. SQL uses timestamp precision rather than JavaScript Date serialization.
- Comments are chronological oldest-first, 20 per page. Only own comments can be edited/deleted.
- Likes use database uniqueness and state-setting PUT/DELETE; counts are read from persisted rows.
- Post DTO includes `commentsCount`, `likesCount` and `likedByMe` only after successful post ACL.
- Generic comment notification goes only to post owner, contains no comment text and is deleted when the comment is deleted. Notifications are hidden when the post is no longer published and are removed on post deletion.
- Existing centralized `notificationsPerAccount` rate limiter is reused. No new numeric limit is introduced.
- Feed production publishing/upload flag remains unchanged and disabled by default.

### Flutter typed repository

- Adds typed comment, comment-page and like-state models.
- Adds authenticated repository methods for list/create/edit/delete comments and like/unlike.
- Adds safe request extra-header transport for the required idempotency key, without allowing caller-supplied Authorization/Host/Cookie/Content-Type headers.
- Adds Flutter repository and API-client tests.

## Added test coverage

- Engine API/DB test covers comment idempotency, edit revision, foreign edit/delete, generic owner notification, concurrent repeat likes, unlike/relike, private post non-enumeration, 20-item pagination, microsecond cursor precision, viewer-bound cursor replay rejection and parent-post delete race.
- Migration tests assert 0053 on fresh and legacy schema paths.
- Static API contract test asserts routes, transaction locking, cursor precision, unique like constraint and privacy-safe notification target.
- Flutter tests cover typed comment page, idempotency header, update/delete and like/unlike routes.

## Acceptance still required

- Run the full Engine Node test suite.
- Run PostgreSQL integration suite including migration 0053 and Feed interaction race tests.
- Run Flutter tests and static analysis.
- Verify all exact-SHA GitHub Actions workflows on the final PR head.
- Audit mobile app host/navigation before claiming the comments screen is end-to-end wired; this branch adds typed repository operations but does not activate a new Feed tab or route.
- Keep PR Draft until the above checks and review are complete. Do not merge without the owner's separate authorization for this PR.

## Scope boundaries

- No comment replies, comment likes, liker list, follow/block graph or new transport.
- No Chat/MLS changes.
- No Feed production decoder/upload enablement.
- No WBS v1.1 weight or historical progress percentage changes.
