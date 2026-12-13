# Feed.zip integration — blocked pending source archive

**Date:** 2026-12-13 (UTC+4)  
**Status:** BLOCKED / NOT ACCEPTED  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Base:** `main` at `8be933b0a364a97f5a56df1040187a97fd1b4c42`  
**Task branch:** `fix/feed-patch-integration`, created directly from the exact base SHA above  
**WBS:** `FEED-TESTS-001`, `FEED-ACCEPTANCE-001`; QA, CI and E2E (10%) and Backend/API and data (25%)  
**Screen ID:** N/A for this backend-only test/patch integration.  
**API contract mapping:** BLOCKED for patch-specific mapping until the archive manifest and changed paths are available. No route or contract is inferred.

## Result

The requested `Feed.zip` could not be located in the current conversation files, the available Library search, or the active `/mnt/data` runtime. A second search for ZIP files matching Feed also returned no archive. Therefore:

- Archive SHA-256: NOT COMPUTED; archive bytes unavailable.
- Patch manifest / expected base: NOT AVAILABLE.
- Patch compatibility against current `main`: NOT VERIFIED.
- Four reported failing tests: their names, failures and fixes cannot be independently identified.
- Thirteen reported unselected tests: their identities and whether they are already enabled cannot be matched to the archive.
- Patch application, duplicate/conflict analysis and source edits: NOT RUN.
- `npm test`, `npm run test:db`, migration execution and new-branch GitHub Actions: NOT RUN.
- Acceptance: NOT ACCEPTED.

## Current-main evidence already found

1. PR #273, [Integrate Feed upload intake on current main](https://github.com/vahe210991-cloud/InOne-chat/pull/273), is already merged. Its exact PR head was `29c8e70efb6dc7424d44d9c4291864fe7fb861c5`; merge commit is `da2a5b8970c63a96c540e25eef8b27c99c84d53b`.
2. GitHub compare confirms current `main` at `fdacee15fb45782c3c52f54854ad6b4775822552` is 229 commits ahead of that PR head and 0 behind. Thus the merged Feed implementation is in current main ancestry.
3. Nine workflow runs associated with PR #273's exact head were retrieved; all nine completed with conclusion `success`. They include Feed worker isolated Docker acceptance, Backend Docker Compose, Email/PostgreSQL validation, Dev Container Compose, Contact Card authorization, Native MLS, recovered P0 validation and two exact-SHA acceptance runs.
4. Current `inone-development-archive-0.6.0/engine/package.json` already registers Feed tests in both `npm test` and `npm run test:db`, including worker supervisor, cleanup worker, job orchestrator, upload intake/API, worker runner and PostgreSQL Feed job/lease store suites.
5. The older `docs/product-functionality/30-feed-beta1-runtime-integration-and-ci-evidence-stage17.md` describes an earlier main snapshot `63cc91c...` and predates PR #273. Its old test-selection counts must not be treated as the current test inventory.

These facts show substantial Feed integration and CI acceptance already exist. They do **not** prove that the unavailable `Feed.zip` contains no additional unique patch.

## Related PR lifecycle

- PR #273: merged; its current-main ancestry and exact-head Actions were checked.
- PR #254, #255, #259 and #272: left untouched. Their branches and PR states were not changed.
- PR #271: audit PR left untouched.
- No predecessor was closed, no branch was force-updated or deleted, and no merge was attempted.
- No new PR was opened: without the archive it is impossible to prove a distinct, non-duplicate change set; opening a speculative successor would violate the one-active-PR/supersession procedure.

## Verification matrix

| Check | Result |
|---|---|
| Read required agent and Git lifecycle policies | PASS |
| Resolve exact live main SHA | PASS |
| Create isolated branch from exact main SHA | PASS |
| Locate Feed.zip | BLOCKED |
| Verify archive checksum | BLOCKED |
| Inspect patch manifest and expected base | BLOCKED |
| Compare/apply patch | NOT RUN |
| Duplicate/conflict review of archive changes | BLOCKED |
| `npm test` on candidate SHA | NOT RUN |
| `npm run test:db` on candidate SHA | NOT RUN |
| Migration upgrade/fresh-schema tests on candidate SHA | NOT RUN |
| GitHub Actions on candidate SHA | NOT RUN |
| Draft PR | NOT OPENED |
| Acceptance | NOT ACCEPTED |

The historical green Actions on PR #273 are evidence for that exact PR head only. No current-main run was returned for `fdacee15fb45782c3c52f54854ad6b4775822552`, and no test result is transferred to a future candidate SHA.

## Five previous Feed work items

1. PR #246 — PostgreSQL lease/fencing persistence and migration 0040; merged to main.
2. PR #247 — durable job intake and orchestration; retained as historical Feed stack work.
3. PR #248 — authenticated streaming media intake; selectively integrated through the later Feed candidate.
4. PR #251 — heartbeat drain and worker shutdown lifecycle; included in the Feed integration lineage.
5. PR #254 — Docker worker cleanup hardening; its changes were consumed selectively by the merged Feed integration candidate. Original PR remains untouched.

## Five next tasks

1. Owner reattaches `Feed.zip` to this conversation or places it at a retrievable repository/Library location.
2. Compute SHA-256, inspect archive entries, patch headers, expected base SHA and any supplied manifest; record all values in this report.
3. Compare each changed path against current `main` and merged PR #273; classify every hunk as already present, unique and required, conflicting, or intentionally omitted.
4. Apply only verified missing hunks on this branch. Reconcile migrations and scripts against the actual current-main schema; do not assume old migration numbers or test counts.
5. Run `npm test`, `npm run test:db`, fresh-schema and upgrade migration tests, then all applicable GitHub Actions on the exact final branch SHA. Open a Draft PR only after the complete diff and predecessor/supersession disposition are verified.

## Files and repository state

- Report: `development/reports/2026-12-13-feed-zip-integration.md`
- Session log: `development/SESSION-LOG.md`
- Continuity: `docs/continuity/CURRENT-STATE.md`, `docs/continuity/NEXT-SESSION.md`
- No application source, test, migration, package script, API contract or workflow was changed.
- WBS weights and percentages were not changed.
- Candidate branch contains documentation only and is not accepted.

## Main synchronization and CI status

## 2026-12-13 — Feed branch main sync and CI review

- Synchronized documentation checkpoint onto live main `8be933b0a364a97f5a56df1040187a97fd1b4c42` (PR #275); original branch was 1 ahead / 10 behind. No application files changed.
- Backend Docker Compose runtime acceptance passed on exact main SHA, including migrations/schema and API smoke.
- Six other workflows were in progress at inspection: Flutter mobile/iOS, OpenMLS client, FFI generation, Native MLS, recovered P0. No final result yet.
- `npm test` and `npm run test:db` were not evidenced for this SHA. Feed.zip still unavailable; patch remains BLOCKED / NOT ACCEPTED.


## OpenMLS CI failure analysis — exact main SHA `8be933b0a364a97f5a56df1040187a97fd1b4c42`

Workflow run [49124638845](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49124638845) failed in job `Rust client + real engine integration tests`. Rust test result: **61 passed, 4 failed**. All four failures are in `legacy_migration` and panic because `INONE_OPENMLS_LEGACY_FIXTURE` is not set:

- `migrates_openmls_0_8_1_sqlcipher_fixture_to_fresh_0_9_2_store`
- `migration_transaction_rolls_back_or_commits_after_real_process_termination`
- `openmls_group_and_room_application_rows_share_one_atomic_transaction`
- `refuses_unowned_destination_keys_and_orphaned_key_ownership_rows`

The current `.github/workflows/openmls-client.yml` installs Node/Rust and invokes `cargo test`, but does not provision or export `INONE_OPENMLS_LEGACY_FIXTURE`. The immediate observed failure is therefore missing CI fixture setup, not a demonstrated Feed regression. No fixture file was created and no workflow/source change was made, because this is outside the requested Feed patch and the source archive is still unavailable.

Other exact-main-SHA push workflows at last poll remained IN_PROGRESS: Flutter mobile, Flutter iOS, Native MLS, OpenMLS Flutter Rust Bridge generation, and recovered P0 validation. Backend Docker Compose passed. No `npm test` or `npm run test:db` run is evidenced. Overall task remains **BLOCKED / NOT ACCEPTED**.
