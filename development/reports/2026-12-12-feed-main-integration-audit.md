# Feed / main integration audit — 2026-12-12

## Current decision

**PR #254 and PR #259 remain untouched. PR #272 is a separate Draft integration candidate and is not merge-ready.**

The candidate is based on the exact current `main` SHA and consumes PR #254 head as an immutable source snapshot. It does not move or rewrite any existing Feed branch.

## Exact refs

- `main`: `73b7caf499012c6752f44e312f13623451bffb3a`
- PR #254 head: `588babc579312a0023ecdde5231bc0a0df66b48c`
- PR #254 base branch head at inspection: `785cc41b64ceb5aa2cd51936e239b15e4192da5d`
- GitHub merge base: `2d4dfcf5a5bffc5e9111ac96576a7e91001b6a6b`

GitHub compare reports 163 commits ahead on Feed and 132 behind. Recursive tree comparison against the exact merge base found 72 main-changed blobs, 39 Feed-changed blobs, and 10 paths changed differently on both sides. This replaces the earlier 14-path snapshot.

## Ten original overlaps and their disposition

1. `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md` — pending documentation reconciliation.
2. `development/SESSION-LOG.md` — pending documentation reconciliation.
3. `docs/continuity/CURRENT-STATE.md` — pending documentation reconciliation.
4. `docs/continuity/NEXT-SESSION.md` — pending documentation reconciliation.
5. `engine/package.json` — reconciled in candidate: Feed unit suites and PostgreSQL job-store suite registered without dropping main test coverage.
6. `engine/src/feed-worker-supervisor.js` — reconciled in candidate: Feed process-group/CLI termination confirmation retained; main's dedicated tmpfs scratch-root requirement and digest-pinned image requirement restored.
7. `engine/src/migrate.js` — reconciled in candidate: main's 0038 organization-purge, 0039 DirectConversation and 0040 Feed lease-fencing markers retained; new 0041 Feed job-intake marker added.
8. `engine/src/schema.sql` — reconciled in candidate: main schema retained; Feed source receipt columns, check constraint and dispatch index included in canonical schema.
9. `engine/src/server.js` — reconciled in candidate: authenticated owner/device-bound POST /feed/media route added while retaining main's server routes.
10. `engine/test/feed-postgres-lease-store.test.js` — reconciled in candidate to use the integrated canonical schema from testDatabase.

The Feed lease-fence source/test paths are not among the current ten overlaps. No main-only DirectConversation or organization-purge source was replaced.

## Migration sequence reconciliation

Main already owns:
- 0038 organization-purge cleanup challenges;
- 0039 DirectConversation;
- 0040 Feed media lease/fencing.

PR #254's Feed job-intake migration was numbered 0039 on its source branch. The candidate does **not** copy that conflicting migration. It creates `0041-feed-job-intake.sql`, registers the 0041 marker, advances `SCHEMA_VERSION` to 0041, and adds the receipt columns/check constraint/dispatch index to fresh-install `schema.sql`.

The PostgreSQL lease-store test now uses the canonical test schema, which includes both 0040 and 0041 semantics. Migration integrity tests require contiguous numbering, unique markers, and schema version equal to the latest migration.

## Candidate branch and PR

- Branch: `integration/feed-main-candidate-2026-12-12`
- Draft PR: [#272](https://github.com/vahe210991-cloud/InOne-chat/pull/272)
- Candidate head at PR creation: `cd8d21b6cd558b47e0033728fc2b949a81188d5e`
- Base: `main` at `73b7caf499012c6752f44e312f13623451bffb3a`
- 28 Feed-only non-overlapping file changes staged from #254, plus reconciled source/migration/test files; PR reports 35 changed files.
- Four documentation overlaps remain intentionally on main pending evidence-based updates.

## CI state at latest inspection

The initial candidate Compose attempt failed because a string-based schema edit truncated the SHA-256 CHECK expression. The failure was inspected in the Actions log; the canonical schema was rebuilt from current main and patched with a function replacement, removing the malformed duplicate tail. The corrected candidate head is `03fa84171c003c043c25e8221f7016e73f06851c`; its Compose, engine and Exact-SHA workflows are running. Earlier exact-head attempts are not evidence for this corrected SHA. No check has yet been claimed as passed. PR #272 remains Draft and mergeable, with merge state unstable while checks run.

No local PostgreSQL, Docker daemon, Rust, Flutter or native-device test was executed. No production worker/decoder activation is claimed. Existing PR #254, #255 and #259 and their branch refs were not changed.

## Next gates

1. Wait for the corrected exact-SHA workflows and investigate every failure.
2. Reconcile the four remaining documentation/continuity overlaps using current candidate evidence, without copying stale status text.
3. Verify migration 0041 against both fresh schema and upgrade-from-0040 behavior, including marker detection and idempotency.
4. Review server route authorization and device revocation behavior alongside Feed upload intake tests.
5. Review the combined supervisor diff to confirm tmpfs, digest pinning, process-group drain, artifact-copy ordering and fail-closed cleanup are all retained.
6. Re-run exact-SHA checks after every candidate update.
7. Keep PR #272 Draft until all source, test and documentation gates are satisfied; do not merge automatically.

## Follow-up verification — 2026-12-12 (latest)

- Candidate branch latest head: `ab50d400f4f5a0b3afecf0e7551fe3734766b878`.
- PR #272 still targets the historical base SHA `73b7caf499012c6752f44e312f13623451bffb3a`; current `main` is `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`. The candidate is therefore stale and is not merge-ready.
- Main advanced by 8 commits. Comparing the old base to current main shows 89 changed paths; the candidate has four direct path overlaps: `engine/src/main.js`, `engine/src/migrate.js`, `engine/src/schema.sql`, and `engine/src/server.js`.
- Main now owns Contact Card migrations `0041`, `0042`, and `0043`. Feed job-intake migration `0041-feed-job-intake.sql` collides by version and must be renumbered to `0044-feed-job-intake.sql`, with its marker, schema version, canonical schema, migration registration, and integrity tests updated consistently. Preserve main's Contact Card migrations and schema.
- The exact-SHA run on the previous candidate head `627cd71d0758481b9da3ff3ecdb4790e95fbaebc` had 19 checks: 16 successful and 3 failed. The Node and engine failures were caused by the supervisor test fake not emulating the current `docker exec` artifact stream; Exact-SHA acceptance failed downstream because the email/PostgreSQL workflow failed.
- Test-only correction committed to the candidate branch as `ab50d400f4f5a0b3afecf0e7551fe3734766b878`: the fake now closes stdout and streams the expected artifact bytes for the supervisor's `docker exec cat` path. This has not yet been validated by a new exact-SHA Actions run; no passing result is claimed.
- PR #272 remains Draft and blocked. Do not merge. Existing PRs #254, #255, and #259 were not modified. No changes were made to `main`.
- Next safe step: construct a fresh integration candidate from the current `main` SHA, preserve Contact Card/DirectConversation/org-purge changes, port Feed-only files, merge the four overlapping source files, and move Feed job-intake migration to `0044`. Then rerun exact-SHA CI and review the combined diff before any merge decision.

## Current-main candidate v2 — 2026-12-12

- Fresh branch: `integration/feed-main-candidate-v2-2026-12-12`.
- Base: current `main` SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27` (the Contact Card integration merge).
- Candidate head at PR creation: `5aa1caa41f3a897ccbf1d0e44438cc70f4e053a5`.
- Draft PR #273: https://github.com/vahe210991-cloud/InOne-chat/pull/273
- Compare against main: 29 commits ahead, 0 behind, 28 changed paths. The candidate starts from the exact current-main commit; no main-side commits are missing.
- The Feed-only runtime, worker acceptance harness, tests, and audit reports were ported. Four overlapping server files were reconciled on the current-main base:
  - `engine/src/main.js`: Feed PostgreSQL job store wired while preserving Contact Card pool/feature configuration.
  - `engine/src/server.js`: authenticated Feed upload route and intake are merged with Contact Card server behavior.
  - `engine/src/migrate.js`: retained Contact Card markers 0041–0043 and added Feed job-intake marker 0044.
  - `engine/src/schema.sql`: retained Contact Card schema and added Feed source receipt fields/check plus dispatch index.
- Feed job-intake migration is now `0044-feed-job-intake.sql`; sequence is 0040 Feed media lease fencing, 0041–0043 Contact Card, 0044 Feed job intake.
- Added `feedUploadsPerAccount` rate limit (20/hour, 100/day) because the authenticated upload route checks that key.
- Added Feed unit tests and PostgreSQL job-store tests to the npm test scripts.
- Static reconciliation confirms the migration filenames are contiguous through 0044, `SCHEMA_VERSION` is 0044, and the 0044 marker exists. This is a source-level consistency check, not a substitute for the database migration tests.
- Exact-SHA Actions on candidate head `5aa1caa41f3a897ccbf1d0e44438cc70f4e053a5`: 16 checks discovered; at last refresh 13 were in progress and 3 queued. No result is yet claimed.
- PR #273 remains Draft. Do not merge until all 16 checks complete successfully, failed logs (if any) are corrected, and final review confirms both Contact Card and Feed routes/migrations. Existing PR #254/#255/#259 remain untouched; `main` has not been modified.
