# D06 Notifications Feed — approved Beta 1.0 API contract

**Status:** owner-approved baseline, 2026-12-14. The owner approved the three operations and baseline semantics in this document. The canonical contract is recorded in `mobile/API-CONTRACTS-BETA-1.md`. Backend route handlers, migration, store operations and Flutter typed repository methods have now been added on the PR branch. They are source changes awaiting exact-SHA test/CI verification; do not infer deployment or production acceptance.

## 1. Proposed resource model

A notification is a server-owned inbox record addressed to one account. Push delivery is a wake-up/preview channel only; it is not the source of truth for the in-app feed.

Proposed DTO:

```json
{
  "id": "opaque-notification-id",
  "type": "task_due",
  "title": "Task due",
  "body": "A task needs your attention",
  "createdAt": "2026-12-14T12:00:00Z",
  "readAt": null,
  "mention": false,
  "target": {
    "type": "task",
    "id": "opaque-target-id"
  },
  "display": {
    "actorName": "Optional safe display name",
    "icon": "task"
  }
}
```

Rules:
- IDs are opaque and stable; no sequential identifiers.
- `mention` is server-derived for the authenticated recipient. A CRM category or notification type does not imply a mention.
- `target` is a typed reference, never an arbitrary URL/path.
- Do not include message plaintext, MLS content, document contents, access tokens, cleanup proofs or private organization metadata.
- The API must not accept a recipient account ID from the client. Recipient identity comes from the authenticated session.

## 2. Proposed operations (names/paths require approval)

| Proposed operation | Purpose |
|---|---|
| `GET /notifications?filter=all|unread|mentions&cursor=...` | Read the authenticated account's feed |
| `POST /notifications/:notificationId/read` | Idempotently mark one owned notification as read |
| `GET /notifications/unread-count` | Return current account unread count |

Alternative bulk-read operation is out of scope until product explicitly requests it. Server may choose different route names while preserving the contract semantics.

## 3. Proposed list response

```json
{
  "items": [],
  "nextCursor": null,
  "unreadCount": 0
}
```

- Cursor is opaque, server-issued, bound to account and filter, and safe under concurrent inserts.
- Ordering is deterministic by server creation sequence/time plus stable ID.
- Server enforces a bounded page size.
- Filter semantics:
  - `all`: all visible, retained notifications.
  - `unread`: `readAt == null`.
  - `mentions`: explicit mention records for the authenticated account only.
- Cursor reuse with another account/filter is rejected or safely restarted.

## 4. Authorization and privacy requirements

- Every read, mark-read and target resolution is scoped to authenticated account and current tenant/org access.
- Cross-account IDs return a non-enumerating not-found/forbidden response consistent with platform policy.
- Mark-read is idempotent and cannot mutate another user's notification.
- Opening a target requires a second authorization check against the target's current ACL. Notification existence does not grant target access.
- Deleted/archived/inaccessible targets return a safe unavailable state without leaking object metadata.
- Push payload remains minimal and must not contain private message bodies or sensitive target data.
- Logout/account switch clears client-side feed cache and pending requests.

## 5. Event production requirements

Backend must identify supported notification-producing domain events and define deduplication keys for each. Event insertion and domain mutation should be transactionally coupled where applicable, or use a durable outbox. Retries must not create duplicate feed records.

Initial event taxonomy must be approved explicitly. Suggested candidates for review only:
- task/deadline event (only if task/calendar backend is in active scope);
- message/room event (generic safe preview; no MLS plaintext);
- CRM mention (only if CRM is active and the mention recipient is explicit);
- security/account event.

Do not infer a task, CRM or calendar backend from UI preview classes.

## 6. Error model

Backend must publish canonical error codes and status mapping for:
- 401 unauthenticated;
- 403 action not permitted;
- 404 missing/inaccessible notification or target;
- 409 stale/invalid state where applicable;
- 429 rate limited with retry guidance;
- retryable 5xx/transient transport errors.

## 7. Required backend tests

- Account/tenant isolation for list, unread count and mark-read.
- Explicit mention correctness; CRM non-mention is excluded from mentions.
- Cursor stability under concurrent inserts and read-state changes.
- Duplicate event delivery is idempotent.
- Target ACL is rechecked at open time.
- Deleted and inaccessible target behavior does not leak metadata.
- Rate limit and transient error behavior.
- No sensitive content in push payload, feed DTO, logs or analytics.

## 8. Approval record and remaining verification gates

Owner approval recorded 2026-12-14 for the three operations, resource ownership by authenticated account, filter semantics, typed targets, explicit mention semantics, account-scoped ACL checks, cursor pagination and unread-count response. The canonical contract is updated in `mobile/API-CONTRACTS-BETA-1.md`.

Remaining implementation gates (not waived by route approval):
1. Confirm exact-SHA backend unit/integration and PostgreSQL migration/isolation tests pass.
2. Verify physical end-to-end room-target opening on Android/iOS with native MLS active; notification existence must not bypass target ACL.
3. Confirm retention policy and cleanup operation are documented before enabling long-term production accumulation.
4. Complete the remaining D06 row-forward action only after its intended product behavior is approved.

Until verification and target-open acceptance are complete, D06 must not be marked fully accepted. Registry actions remain blocked until each action has exact test evidence; row-forward is still undefined. UI-only tests validate widget behavior only; they do not establish backend or host integration.
