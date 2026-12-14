# GitHub App-only repository workflow update

**Date:** 2026-12-14
**Status:** MERGED INTO MAIN / POLICY EFFECTIVE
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
- GitHub compare at merge: 33 commits ahead / 0 behind; merge base equals the exact base SHA. Eleven changed paths cover the instruction files, handover checklist, integrity workflows, session/continuity records and this report.
- `git diff --check` and clean Actions workspace: PASS in repository-integrity run `49204494021` on PR head `894110e9eb51bcd7cae2b78717ab8ad4b6e0a0f2`. Exact-SHA acceptance gate run `49204494020`: SUCCESS on the same head. P0 validation run `49204494023`: SUCCESS on the same head. The exact-SHA acceptance gate now waits for repository integrity unconditionally.
- PR #298 merged into `main` by squash as `c68e22634096f9a56dc625cd956f7e56aa269577`. No product code, release gate, WBS weights or readiness percentages changed.

## 5. Five previous steps

1. Confirmed the canonical repository is `vahe210991-cloud/InOne-chat`.
2. Read the current root instructions, working rules, mandate and approved WBS baseline.
3. Confirmed live `main` SHA and reviewed the current workflow inventory.
4. Identified contradictory clone/Codespaces and repository-native instructions across root and development entry-point documents.
5. Created an isolated task branch from the exact live `main` SHA.

## 6. Five next steps

1. Keep the GitHub App-only rule effective and ensure all agents follow the updated root instructions.
2. Continue PR #293 from its synchronized exact head; verify all applicable workflows on that SHA.
3. Fix the remaining mobile interaction tests without weakening the audit.
4. Resolve the 9 blocked screens and 13 not-wired actions; keep all 39 required screens in scope.
5. Keep PR #293 Draft and NOT ACCEPTED until all 39 required screens have complete executable coverage and all exact-SHA checks pass.

## 7. Acceptance

The owner decision is published and effective on `main` through merged PR #298. The repository-integrity workflow and exact-SHA acceptance gate are now mandatory for every PR.