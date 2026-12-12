# Feed / main integration audit — 2026-12-12

## Decision

**DO NOT MERGE PR #259 or PR #254 into main yet. Do not rebase, force-push, or otherwise modify the active Feed branches as part of this audit.**

This is a read-only integration assessment. No application source, migrations, test files, active Feed branches, or existing PR states were changed.

## Exact refs inspected

- Current main at audit start: `73b7caf499012c6752f44e312f13623451bffb3a`
- Active Feed continuation / PR #254 head: `588babc579312a0023ecdde5231bc0a0df66b48c`
- PR #254 base branch head: `785cc41b64ceb5aa2cd51936e239b15e4192da5d`
- Merge base of current main and active Feed head: `2d4dfcf5a5bffc5e9111ac96576a7e91001b6a6b`

GitHub compare of current main to active Feed head reports **163 commits ahead on Feed and 132 behind** (diverged). A recursive Git tree comparison against their merge base found 95 main-changed blobs, 64 Feed-changed blobs, and **14 paths changed differently on both sides**.

The earlier audit snapshot (main `424a2747...`) reported only seven conflicting blobs. Main subsequently advanced, so that earlier count is stale. This document supersedes that count.

## Current overlapping paths requiring explicit reconciliation

### Documentation / continuity (6)
- `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md`
- `development/SESSION-LOG.md`
- `development/reports/2026-12-09-feed-postgres-lease-stage.md`
- `docs/continuity/CURRENT-STATE.md`
- `docs/continuity/NEXT-SESSION.md`
- `docs/continuity/SOURCE-OF-TRUTH.md`

### Engine package, schema, and runtime (5)
- `inone-development-archive-0.6.0/engine/package.json`
- `inone-development-archive-0.6.0/engine/src/feed-lease-fence.js`
- `inone-development-archive-0.6.0/engine/src/feed-worker-supervisor.js`
- `inone-development-archive-0.6.0/engine/src/migrate.js`
- `inone-development-archive-0.6.0/engine/src/schema.sql`
- `inone-development-archive-0.6.0/engine/src/server.js`

### Feed tests (2)
- `inone-development-archive-0.6.0/engine/test/feed-lease-fence.test.js`
- `inone-development-archive-0.6.0/engine/test/feed-postgres-lease-store.test.js`

Note: the engine/runtime category contains six paths, so the total is 6 + 6 + 2 = 14.

## Migration namespace collision

The earlier source inspection established a direct collision in migration numbering:

- Feed branch uses 0038 for media lease fencing and 0039 for Feed job intake.
- main uses 0038 for organization purge cleanup challenges and 0039 for DirectConversation.

The Feed 0039 SQL defect found on the old PR #259 base is already repaired on PR #254 head by commits:
- `526faeaf271cc315ef2094d878413abe1a943d79`
- `a65c5910747eed20e1c85acc5dac02d338089464`
- `0fde5f1e4011e923b50673e5958af045808fa2a0`

A future merge must preserve all four migration semantics, assign unique sequential migration versions, and update together:
- migration files and registration/order;
- migration integrity tests and expected version;
- canonical fresh-install `schema.sql`;
- package scripts/test registration;
- server route and worker lifecycle wiring.

Do not resolve the collision by blindly taking either side's `migrate.js`, `schema.sql`, or `package.json`.

## PR dependency and branch safety

- PR #254 is open Draft. It targets `work/feed-worker-shutdown-lifecycle-2026-12-09` and contains the active Feed continuation.
- PR #255 is merged into the #254 head branch only; it remains part of the Feed stack.
- PR #259 uses `work/feed-worker-shutdown-lifecycle-2026-12-09` as its head and targets `main`. That branch is also the base of PR #254.
- Therefore, merging #259 would advance a shared branch and alter the diff shown by #254. It must not be treated as an isolated PR merge.
- No changes were made to #254, #255, or #259 during this audit.

## Safe next execution plan

1. Create a dedicated integration candidate from the exact current main SHA, without moving existing refs.
2. Preserve the exact #254 head SHA as an immutable source input.
3. Reconcile the 14 overlapping paths individually, with special attention to Feed lease fencing, worker supervision, DirectConversation, organization purge routes, and docs continuity.
4. Resolve migration numbering and canonical schema in one atomic candidate commit.
5. Run migration integrity checks from an empty database and from the prior supported schema; then run PostgreSQL Feed lease/job tests.
6. Run all engine unit/integration tests and relevant Flutter/native CI.
7. Review the candidate diff against both parent snapshots to prove no Feed or main-only changes were dropped.
8. Only after independent review and green checks, open a non-draft integration PR. Do not merge automatically.

## Scope and limitations

This audit used GitHub refs, commit metadata, recursive Git trees, and file-level source inspection. It did **not** execute PostgreSQL, Docker, Rust, or Flutter tests locally. CI success on prior PRs is not evidence that the combined integration works.

The candidate branch for the next stage must be separate from all existing PR heads and must not be force-pushed.
