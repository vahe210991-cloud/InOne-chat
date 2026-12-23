# Feed Beta 1.0 comments and likes API contract proposal

**Status:** APPROVED — owner approved the complete proposal on 2026-12-23; implementation may proceed under this exact contract.
**Product scope:** APPROVED by owner in `development/roadmaps/2026-12-22-feed-product-roadmap.md` §11.2–11.3 (2026-12-22).
**Canonical task:** FEED-INTERACTION-001.
**Baseline:** `main` at `8de7802c400235534d80d7edc065ae3c5ce50d1f` (2026-12-23).
**Source candidate reviewed:** PR [#346](https://github.com/vahe210991-cloud/InOne-chat/pull/346), head `766a111ffe170b86f158b3a2b89d45125f88d1c4`. Its implementation is not accepted and is not the contract.

## 1. Binding product rules

The following behavior is already approved and is not reopened by this proposal:

- A user may comment only while the current server-side post audience ACL grants access; the post owner may comment on their own post.
- Comments are plain text only, with no attachments and no nested replies in the initial version.
- Comment create/list/edit/delete all inherit the current post audience. There is no independent comment audience.
- A user may edit or delete only their own comment.
- Comment creation is idempotent; ordering is stable; concurrent changes are protected.
- New-comment notifications use the existing InOne notification architecture and must not reveal comment text or a closed post to anyone lacking access.
- A user may have at most one active like per post. Add/remove are idempotent and race-safe.
- Like counts and `likedByMe` are returned only after successful post audience authorization.
- Post deletion immediately hides comments and likes and denies further operations.
- No follow/block/subscription semantics, public profiles, anonymous access, Chat/MLS changes, or broader social graph are introduced.

## 2. Proposed HTTP routes

All routes require a currently active authenticated device session. Author/user IDs are derived exclusively from the session and are never accepted from request bodies.

| Method | Proposed route | Purpose |
|---|---|---|
| GET | `/feed/posts/:postId/comments?cursor=:cursor` | Read one authorized post's comments |
| POST | `/feed/posts/:postId/comments` | Create a comment |
| PATCH | `/feed/comments/:commentId` | Edit the caller's own comment |
| DELETE | `/feed/comments/:commentId` | Delete the caller's own comment |
| PUT | `/feed/posts/:postId/like` | Ensure the caller has one active like |
| DELETE | `/feed/posts/:postId/like` | Ensure the caller has no active like |

These routes are the approved implementation contract. They are added on the Feed interaction branch and remain unavailable on main until merge.

## 3. Proposed request and response shapes

### 3.1 Comment create

Request body: `{ "body": "plain text" }`

Required header: `Idempotency-Key`.

Response: comment DTO. First creation returns 201; exact replay of the same canonical request returns 200. Reuse of the same key for a different post/body returns 409.

### 3.2 Comment list

Response:

```json
{
  "items": [
    {
      "commentId": "opaque-id",
      "postId": "opaque-post-id",
      "body": "plain text",
      "author": { "nickname": "display nickname" },
      "createdAt": "server timestamp",
      "updatedAt": "server timestamp",
      "revision": 1,
      "isMine": false
    }
  ],
  "nextCursor": "opaque-signed-cursor-or-null"
}
```

Proposed ordering is chronological ascending by `(created_at, comment_id)`. Cursor contents must preserve PostgreSQL timestamp precision, be signed and bound to the viewer/post, and contain no user/account/device/session IDs. The cursor must not be treated as an authorization credential; every page rechecks current post ACL.

### 3.3 Comment edit/delete

Edit request body: `{ "body": "updated plain text", "expectedRevision": 1 }`. A stale revision returns 409 without changing the comment. Delete accepts no mutable fields and is author-only.

### 3.4 Like add/remove

No request body. Both operations are state-setting and idempotent. The response is proposed as:

```json
{
  "postId": "opaque-post-id",
  "likedByMe": true,
  "likesCount": 12
}
```

For DELETE, `likedByMe` is false. The post DTO also gains `commentsCount`, `likesCount`, and `likedByMe`, but these fields are returned only after post authorization succeeds. Counts should be derived from persisted rows or updated transactionally; they must always equal the authoritative rows.

No liker-list route is proposed in this minimal contract. See the open decision in §7 because roadmap §11.6 mentions a list while §11.3 makes a liker list conditional.

## 4. Proposed persistence and transaction rules

- `feed_comments`: opaque comment ID, post FK, author FK, normalized body, published/deleted state, revision, create-idempotency hash/fingerprint, server timestamps and deletion timestamp.
- `feed_post_likes`: post FK, authenticated user FK, server timestamp, unique constraint on `(post_id, user_id)`. Unlike removes the active row; post cleanup cascades only after the post is already inaccessible.
- Comment create locks the published parent post row and rechecks current audience before inserting.
- Comment edit/delete must lock the parent post row and comment row in a consistent order before mutation. This serializes them against post deletion and prevents a late mutation from succeeding after the post enters deleting state.
- Like/unlike must lock and reauthorize the published parent post in the same transaction as the unique insert/delete.
- Post deletion immediately makes all comments, likes, counts and related notifications unavailable, independent of later physical cleanup.
- No comment or like operation may use a cached audience or membership result.

## 5. Privacy and authorization

- Reuse the exact central post visibility predicate from the accepted Feed audience ACL implementation.
- Recheck the active authenticated session and current post ACL on every list/create/edit/delete/like/unlike request.
- Hidden and deleted posts return a non-enumerating 404; do not reveal comment counts, like counts, comment existence, liker existence or notification previews.
- Public DTOs contain only opaque post/comment IDs and nickname projection. Never return author account IDs, device/session IDs, storage keys, media URLs or private profile fields.
- A comment cursor is opaque to clients and must not contain a decodable internal account identifier. Bind its MAC to the viewer and post without embedding the viewer ID in its payload.
- Do not add comment text to notifications or push payloads.

## 6. Notifications

The approved requirement is to use the existing notification architecture with privacy checks. Approved notification behavior:

- Notify only the post owner when another account creates a comment.
- Do not notify the owner about their own comments.
- Use generic title/body text and an opaque post reference; never include comment text.
- Only the post owner can read/mark that notification, and only while the post remains published. Remove/hide the notification when the comment or post is deleted.
- Likes do not create notifications in this minimal contract.

The notification recipient rule and the no-like-notification rule are proposals requiring owner confirmation.

## 7. Decisions required before implementation

Owner approval recorded 2026-12-23: the following contract details are binding for this implementation.

1. **Routes and payloads:** accept the six routes and request/response shapes in §2–3, or provide corrections.
2. **Comment length:** approved maximum is 4,000 Unicode code points after NFC normalization and trimming.
3. **Pagination:** approved page size is 20 comments, oldest-first chronological ordering.
4. **Rate limits:** use the existing centralized per-account rate limiter. The implementation reuses the established `notificationsPerAccount` limiter; no new numeric limits are introduced. PR #346's candidate values (60/minute and 1,000/hour) remain rejected.
5. **Notifications:** approved: post-owner-only, generic, no-self-notification behavior in §6.
6. **Liker list:** approved: Beta 1.0 exposes only `likesCount` and `likedByMe`, with no list of accounts who liked a post.

## 8. Error semantics

Proposed stable outcomes:

- 400: malformed body, invalid ID/cursor or unsupported fields.
- 404: post/comment absent, deleted, or inaccessible under current ACL.
- 409: idempotency-key conflict or stale comment revision.
- 429: account rate limit exceeded, with a bounded retry timestamp.
- 503: the canonical Feed/notification dependency is unavailable.

Exact error names and response envelope should follow the existing Engine API conventions and be finalized with the route contract.

## 9. Explicit non-goals

- No replies/threads, attachments, reactions beyond a single like, ranking, shares, follows, blocks or subscriptions.
- No new notification transport or changes to Chat/MLS.
- No public or long-lived media URLs.
- No production upload/decoder activation or change to the existing Feed publishing gate.
- No Flutter implementation before the backend contract is approved and verified.

## 10. Source candidate audit

PR #346 is preserved as an unaccepted implementation candidate. It is based on merge base `fc8dcbdda1d93316edb5eb959cc5ee9899b85c3c`, diverges from current main by 35 commits ahead / 1 behind, and is not mergeable. Its exact-head checks had 6/10 workflows succeed; PostgreSQL/Email and recovered-P0 workflows failed on a comment pagination assertion (expected one item, received two), Native MLS had a cancelled iOS Keychain job, and the exact-SHA gate failed.

The source audit identified:
- PostgreSQL timestamps carry microsecond precision, while serializing the cursor timestamp through JavaScript `Date.toISOString()` truncates to milliseconds. The existing second-page test fails at `test/feed-comments.test.js:78`; the precise cursor representation needs correction and a regression test.
- The base64url cursor payload includes `viewerId`, exposing an internal account identifier to anyone who decodes the supposedly opaque cursor.
- Comment update/delete check parent post visibility in SQL but do not lock the parent post row before mutation; add parent-row locking to serialize these writes with post deletion.
- The branch retains the old Native MLS workflow concurrency setting (`cancel-in-progress: true`) while current main has `false`; the old iOS Keychain job was cancelled.

No code from PR #346 is accepted or ported by this contract stage.
