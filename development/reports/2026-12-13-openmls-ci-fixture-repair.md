# OpenMLS client CI fixture provisioning repair

**Date:** 2026-12-13 (UTC+4)  
**Status:** IN PROGRESS / NOT ACCEPTED  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Base:** `main` at `8be933b0a364a97f5a56df1040187a97fd1b4c42`  
**Branch:** `fix/openmls-client-fixture-2026-12-13`  
**Code commit:** `cbdbb9511aaccd4a944477e345d6384c776c71e8`  
**Draft PR:** [#292](https://github.com/vahe210991-cloud/InOne-chat/pull/292)  
**WBS:** Beta 1.0 MLS/mobile security/storage (20%); QA/CI/E2E (10%).  
**Screen/API contract:** N/A, CI workflow-only repair; no app endpoint or screen behavior changed.

## Confirmed failure and root cause

Main SHA `8be933b0a364a97f5a56df1040187a97fd1b4c42` failed in [OpenMLS client validation run #49124638845](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49124638845). The Rust job executed 65 tests: **61 passed, 4 failed**. The four failures all panic at the explicit requirement for `INONE_OPENMLS_LEGACY_FIXTURE`:

- `legacy_migration::tests::migrates_openmls_0_8_1_sqlcipher_fixture_to_fresh_0_9_2_store`
- `legacy_migration::tests::migration_transaction_rolls_back_or_commits_after_real_process_termination`
- `legacy_migration::tests::openmls_group_and_room_application_rows_share_one_atomic_transaction`
- `legacy_migration::tests::refuses_unowned_destination_keys_and_orphaned_key_ownership_rows`

The job log confirms the panic message: `CI must provide an isolated OpenMLS 0.8.1 fixture`. The workflow did not generate a fixture or set the variable. This is a CI setup failure; the log does not establish four defects in migration logic.

The repository already contains `development/openmls-legacy-fixture` and a working fixture-generation pattern in `.github/workflows/mls-native-validation.yml`. That existing implementation was reused, not duplicated.

## Repair applied

Only `.github/workflows/openmls-client.yml` changed:

1. Added a pull-request trigger with relevant path filters.
2. Added fixture-generator path to push and PR filters.
3. Added a locked `cargo run` of the existing fixture generator to create `$RUNNER_TEMP/openmls-0.8.1-legacy.sqlcipher`.
4. Added a non-empty-file assertion before testing.
5. Exported `INONE_OPENMLS_LEGACY_FIXTURE` to the full Rust client test process.
6. Added the fixture generator to the Rust cache workspace.

No Rust source, cryptographic parameters, SQLCipher keys, database schema, migration logic, production behavior, or release gates changed.

## Verification matrix

| Check | Result |
|---|---|
| Exact live main SHA and branch base verified | PASS |
| Required agent mandate / Git / PR lifecycle rules reviewed | PASS |
| Existing fixture generator and successful workflow pattern inspected | PASS |
| Original failing job log localized | PASS |
| Workflow repair reviewed against existing implementation | PASS |
| Branch diff scope (one workflow file) | PASS |
| Draft PR #292 opened | PASS |
| OpenMLS client validation on PR head | IN PROGRESS / QUEUED, run [#49125356101](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49125356101) |
| Recovered P0 validation on PR head | IN PROGRESS / QUEUED, run [#49125356114](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49125356114) |
| Exact-SHA acceptance gate on PR head | IN PROGRESS / QUEUED, run [#49125356139](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49125356139) |
| Local Cargo execution | NOT RUN; no local clone/toolchain execution used |
| Acceptance | NOT ACCEPTED pending exact-head CI |

The queued PR runs have not yet produced test output. No PASS is claimed for the repaired Rust suite until run #49125356101 completes on the exact PR head.

## Five previous related work items

1. OpenMLS 0.8.1 isolated SQLCipher fixture generator package: `development/openmls-legacy-fixture`.
2. Native MLS validation workflow already generating the fixture and exporting the required environment variable.
3. OpenMLS legacy migration transaction and process-termination regression coverage in `mls-client/src/legacy_migration.rs`.
4. Destination-state fingerprint and durable migration receipt implementation.
5. Organization migration crash-recovery and source-key ownership hardening, recorded in the 2026-12-06 migration audit.

## Five next tasks

1. Confirm the fixture-generation step succeeds and produces a non-empty SQLCipher database on PR #292.
2. Confirm all four previously failing legacy migration tests pass on the same exact PR head.
3. Review any remaining failures in the full OpenMLS client suite and repair only demonstrated defects.
4. Confirm the recovered-P0 Rust bridge, formatting, PostgreSQL and Node checks and exact-SHA acceptance gate complete successfully.
5. Update this report with terminal run IDs/results, verify final branch SHA and PR checks, then request owner review; do not merge without explicit authorization.

## Repository state and limits

- No direct commit to `main`; no force-push, merge, deployment, or paid Codespace.
- No existing PR was closed or modified. PR #249 is a separate documentation reconciliation and remains untouched.
- The Feed.zip integration task on `fix/feed-patch-integration` remains separately BLOCKED because the archive was unavailable; this CI repair does not resolve or accept that task.
- WBS percentages and Beta release boundaries remain unchanged.
