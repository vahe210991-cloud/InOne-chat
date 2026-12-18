# PR #299 current-head validation checkpoint — 2026-12-18

## Exact repository state before this checkpoint commit

- PR: #299, Draft / open / unmerged.
- Branch: `feat/beta1-six-missing-flows-2026-12-15`.
- Observed head before this checkpoint: `0f34df7891e2ad393ad085370a7fb41d4e7565fe`.
- Observed main: `f8cd2ce65995c89f2706441938e5582cdf996658`.
- Compare to main: 228 commits ahead / 2 behind. Synchronization is mandatory under `development/WORKING-RULES.md` §8.2 before acceptance.
- No Actions workflow runs were returned for the observed exact head. Prior successful runs on other SHAs are not current-head evidence.

## Required validation

This report-only commit intentionally triggers the PR path-based validation workflows. Verify that every required workflow runs against the resulting exact PR head SHA. Inspect failures and logs; do not infer success from previous SHAs.

After exact-head validation, synchronize with the latest main using the approved GitHub Actions runner workflow, resolve all conflicts, then rerun the full suite on the synchronized exact SHA. The current connector does not expose a branch-update/merge operation for performing that runner-based synchronization, so do not simulate it with a force update or hand-built merge commit.

## Product gates remain open

- Physical Android and iOS audio-call acceptance remains a release gate; CI/source inspection is not device acceptance.
- Preserve the integrated migration sequence: `0046-beta1-six-mobile-flows` and `0047-notifications-inbox`, both migration marker predicates, and `SCHEMA_VERSION = 0047-notifications-inbox` when integrating with PR #293.
- Validate the combined schema/migration runner and both PostgreSQL and in-memory storage parity after synchronization.
- Keep RustSec, `--locked`, MLS and exact-SHA checks intact. Resolve any Cargo lockfile/manifest drift only through pinned Cargo output and minimal reviewed lockfile changes.

## Disposition

Draft / NOT ACCEPTED. No merge, release acceptance, security-gate weakening, or reuse of stale CI results.
