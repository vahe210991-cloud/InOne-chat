# GitHub App-only repository workflow update

**Date:** 2026-12-14
**Status:** IMPLEMENTED ON TASK BRANCH / PR AND EXACT-SHA CHECKS PENDING
**Repository:** `vahe210991-cloud/InOne-chat`
**Owner decision:** the installed GitHub App is the only authorized interface for repository work.
**Base:** `main` / `ddd9005cf7e9df3034928270129fcefbe54a25af`
**Branch:** `docs/github-app-only-workflow-2026-12-14`

## 1. Change

Replaced the contradictory clone/Codespaces/repository-native guidance with one consistent rule:

- GitHub App is the only channel for repository reads, branch creation, file writes, commits, PRs and inspection of Actions evidence.
- Full clone, local worktree, Codespaces, local Git CLI and external repository-write channels are prohibited.
- GitHub Actions runners are the only execution environment for Git commands, builds, tests, code generation and security checks. The no-clone rule applies to agent-managed environments; `actions/checkout` inside Actions runners is explicitly permitted.
- Writes are made on a unique task branch from the exact live base SHA and verified by re-fetching the resulting content and commit.
- Workflow execution uses configured GitHub events; no unavailable dispatch capability or alternate channel may be assumed.
- Missing capabilities are reported as `BLOCKED`, with the exact operation identified.

## 2. Updated paths

- `development/WORKING-RULES.md` — sections 2, 3 and 8.1 updated; synchronization thresholds in 8.2 retained.
- `AGENTS.md` — removed the obsolete repository-native/clone preference and made the GitHub App-only rule mandatory for all agents.
- `development/README.md` — replaced the old repository-native workflow guidance.
- `development/AI-AGENT-MANDATE.md` — updated the mandatory execution sequence.
- `development/HANDOVER-CHECKLIST.md` — replaced the complete-clone prerequisite with GitHub App/Actions checks.
- `.github/workflows/repository-change-integrity.yml` — added an automatic PR check for exact head/base SHAs, `git status`, `git log`, `git diff --stat`, `git diff --name-status`, `git diff --check` and a clean Actions workspace.
- `.github/workflows/inone-acceptance.yml` — made `Repository change integrity` a mandatory exact-SHA workflow for every PR, regardless of changed paths.

## 3. GitHub evidence

- Base SHA: `ddd9005cf7e9df3034928270129fcefbe54a25af`.
- Working branch: `docs/github-app-only-workflow-2026-12-14`.
- `WORKING-RULES.md` first update: `7d3aa123b338544eae0b6760575d5c59f21d59ec`.
- `WORKING-RULES.md` section 8.1 update: `4b844847e1dcef5b931f18cd314ea27e9aa03350`.
- `AGENTS.md`: `da0f83004c7a7462ca19050b8893dd6d500213ab`.
- `development/README.md`: `c93f7667fb36977b56243744ecb774e313a4bc8c`.
- `development/AI-AGENT-MANDATE.md`: `466c14016e5cda8986a7db4ab1a974c758b8b9d4`.

## 4. Verification

- GitHub App branch creation: PASS.
- GitHub App file updates: PASS; each write returned a commit SHA.
- Full re-fetch of all eleven changed paths: PASS; each file is retrievable from the task branch and its returned blob SHA was recorded.
- GitHub compare against base: 15 commits ahead / 0 behind; merge base equals the exact base SHA. Nine changed paths are limited to instruction files, handover checklist, session log, continuity records and this report.
- `git diff --check` is not independently exposed by the documentation PR's workflow. GitHub Actions exact-SHA acceptance gate run `49202564700` completed SUCCESS on `018cc13cd1dc7019a8c90cfa00a69d415d5a18e2`. P0 validation run `49202564710` also completed SUCCESS on the same SHA. A later workflow/documentation commit requires fresh exact-SHA verification. The new repository-integrity workflow must pass on the latest PR head, and the exact-SHA acceptance gate now waits for it unconditionally.
- Merge: not performed. No product code, release gate, WBS weights or readiness percentages changed.

## 5. Five previous steps

1. Confirmed the canonical repository is `vahe210991-cloud/InOne-chat`.
2. Read the current root instructions, working rules, mandate and approved WBS baseline.
3. Confirmed live `main` SHA and reviewed the current workflow inventory.
4. Identified contradictory clone/Codespaces and repository-native instructions across root and development entry-point documents.
5. Created an isolated task branch from the exact live `main` SHA.

## 6. Five next steps

1. Re-fetch every changed file and verify the resulting branch head and full diff.
2. Open a Draft PR and inspect all applicable exact-SHA GitHub Actions checks.
3. Resolve any documentation/workflow validation failures without using local or alternate repository channels.
4. Reconcile this policy update into active task branches, especially PR #293, without overwriting their newer session/continuity records.
5. Continue PR #293 mobile interaction test diagnosis and required-screen integration work; keep it Draft and NOT ACCEPTED until its gates pass.

## 7. Acceptance

The owner decision is recorded on the task branch, but the policy update is not merged or considered published to `main`. Exact-SHA Actions validation and owner-controlled PR lifecycle remain pending.