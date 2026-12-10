# Contact Card main-first integration audit — 2026-12-10

## Result

The existing Contact Card source PR is not safe to integrate wholesale. Its branch is substantially diverged from live main, and its migration numbering collides with accepted main migrations. The source PR remains untouched and Draft.

## Exact refs and CI

- Repository: `vahe210991-cloud/InOne-chat`
- Base main SHA: `802ada9325a0fd39a0d309747ad419ef9f10c671`
- Source PR: [#237](https://github.com/vahe210991-cloud/InOne-chat/pull/237)
- PR head: `426b419ed8ab54c11d511869c8944f63ffc3c26a`
- Merge base: `334068b5f4078f1a41f887ce343e337593679f22`
- Compare: 73 commits ahead / 44 behind; 88 changed paths reported.
- PR state: OPEN, Draft, unmerged.
- Exact-head pull_request workflow runs: none returned.
- Combined status contexts: none returned.
- Acceptance: NOT ACCEPTED.

## Migration collision

Live main contains:
- `0038-org-purge-cleanup-challenges.sql`
- `0039-direct-conversations.sql`
- `SCHEMA_VERSION = 0039-direct-conversations`
- migration markers for both 0038 cleanup and 0039 DirectConversation.

PR #237 assigns Contact Card migrations to 0038, 0039 and 0040, and moves cleanup to 0041. A safe continuation must retain main's accepted 0038 and 0039 migrations and markers, then place Contact Card migrations sequentially after 0039. The exact final names/order must be checked against the complete branch source before editing.

## Scope disposition

- No source files changed.
- No changes to main, PR #237, or its source branch.
- No PR closed, merged, or deleted.
- Related open PR inventory inspected; unrelated DirectConversation, Feed and security PRs left untouched.
- No WBS percentage changed.

## Blocker

A broad multi-file source port, migration reconciliation, complete diff review and tests require a complete working copy and authorized runner. Neither is currently available. No paid Vercel sandbox was created. GitHub repository-native access was used only for source inspection and durable documentation.

## Five previous tasks

1. Establish live main SHA and inspect PR #237 head.
2. Recheck exact-head Actions and combined status.
3. Compare ancestry, changed paths, and migration history.
4. Read current integration and PR lifecycle policies.
5. Inspect current main migration/schema integration points.

## Five next tasks

1. Obtain an authorized complete clone/Codespace/runner.
2. Classify every PR #237 patch against live main and related PRs.
3. Port missing Contact Card backend/runtime/API contract behavior onto a fresh main-based branch.
4. Reconcile migrations after 0039 and preserve DirectConversation schema/markers.
5. Port Flutter/package changes selectively and run exact-SHA acceptance checks.

## Acceptance matrix

| Criterion | Status |
|---|---|
| Main-first source audit | PASS |
| Migration collision identified | PASS |
| Code integration | BLOCKED |
| Tests on proposed final SHA | NOT RUN |
| Exact-SHA CI acceptance | NOT RUN |
| Merge approval | Not requested; no merge performed |

Branch: `docs/contact-card-main-sync-audit-2026-12-10`
