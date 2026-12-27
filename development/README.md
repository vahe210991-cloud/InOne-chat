

## Mandatory pull-request lifecycle policy

Every contributor must read [PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md](PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md) before creating/updating PRs. The author of a continuation PR is responsible for evidence-based closeout of fully superseded predecessors. Publication record: [2026-12-10 report](reports/2026-12-10-pr-lifecycle-policy.md).
# InOne development workspace


> **FINAL STATUS — 2026-11-08:** P0 backend/Rust/OpenMLS acceptance is CLOSED. PR [#25](https://github.com/vahe210991-cloud/InOne-chat/pull/25) was merged into `main` as `97024ab03ce9583e298ee946f3679565007405ca`. All six required CI jobs passed on PR head `addd47da245b6452c9f700c7e10b8d0585aad295` in [workflow run #124](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42496739362), and all six passed again on merged `main` in [post-merge run #134](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42503694744). The owner bundle is permanently retained on `artifacts/p0-bundles`; see [ARTIFACT-RETENTION](ARTIFACT-RETENTION.md) and [P0 closure report](recovered-source/P0-CLOSURE-2026-11-08.md). Historical status below is retained for chronology and is superseded by this final record. Native Flutter Beta 1.0 work is a separate scope.


**Mandatory entry point for every developer, AI agent, or follow-up ChatGPT session.**

This folder defines the working protocol and the current verified development baseline. Read this file first, then read every linked instruction before touching source code.

## Required reading order

1. [WORKING-RULES.md](WORKING-RULES.md) — mandatory repository handling and hand-back rules.
2. [BASELINE-2026-11-08.md](BASELINE-2026-11-08.md) — what has actually been recovered, where it lives in GitHub, and what is still missing.
3. [HANDOVER-CHECKLIST.md](HANDOVER-CHECKLIST.md) — start/end-of-session checklist.
4. [SESSION-LOG.md](SESSION-LOG.md) — durable chronological record. Add a short entry after every substantial session.

Project-wide approved decisions and continuity documents remain in [docs/continuity/README.md](../docs/continuity/README.md). If any document conflicts, do not guess: follow the newest explicit owner decision, record the conflict in SESSION-LOG.md, and update the affected documents.

## Mandatory main-first integration policy

Every AI agent and automation must follow [AI-AGENT-GIT-INTEGRATION-POLICY.md](AI-AGENT-GIT-INTEGRATION-POLICY.md), regardless of the assigned task. It defines the main-first isolated branch workflow, selective behavior porting, architecture safeguards, exact-SHA GitHub Actions acceptance, and owner-controlled PR lifecycle. The root `AGENTS.md` also makes this policy mandatory.

## GitHub App-only and concurrent-agent workflow

Owner decision (2026-12-14): the installed GitHub App is the only authorized interface for repository work. Agents use it to inspect files/history/branches/PRs, create isolated task branches, commit changes, open PRs and inspect Actions results.

- Full clones, local working copies, Codespaces, local Git CLI and external repository-write channels are prohibited. This ban applies to agent-managed environments; `actions/checkout` inside GitHub Actions runners is permitted.
- GitHub Actions runners are the only execution environment for Git commands, builds, tests, code generation and security checks.
- Every PR also runs `.github/workflows/repository-change-integrity.yml` to verify exact SHAs, clean runner state, changed files and `git diff --check`.
- Every task uses a unique branch from the exact live base SHA; file writes use current blob SHAs and are verified by fetching the result again.
- Use configured GitHub workflow events to trigger checks. Verify every applicable run/job on the exact candidate SHA; an absent or queued check is not PASS.
- If a required operation is unavailable through the App or configured Actions, mark it BLOCKED and state the exact missing capability. Do not use an alternate channel.
- See section 8 of [WORKING-RULES.md](WORKING-RULES.md) for the complete protocol, concurrency safeguards and integration thresholds.
## One source of truth

The GitHub repository `vahe210991-cloud/InOne-chat` is the only authoritative project workspace. No important source, patch, decision, test result, design asset, or handover instruction may exist only in a model's memory, a chat transcript, a private local folder, or an untracked working directory.

**A conversation's memory is not project storage.** Persist useful facts and deliverables in GitHub before ending the session.

## Repository audit

- [Repository / Flutter source audit](REPO-AUDIT-2026-11-08.md) — exact main and branch tree inspection; confirms no full Flutter app source is present in the audited GitHub branches.

## Recovered source references

- [Latest P0 GitHub recovery status](recovered-source/P0-GITHUB-RECOVERY-STATUS-2026-11-08.md) — exact published branch/SHA, CI results, source-integrity blockers and next P0 actions.

- [Recovered source index](recovered-source/README.md)
- [Architecture map](recovered-source/ARCHITECTURE-MAP-2026-11-06.md)
- [Bundle verification report](recovered-source/BUNDLE-VERIFICATION.txt)
- [Initial CI failure and correction](recovered-source/CI-RESULT-42453233555.md)
- [P0 base-tree restoration record](recovered-source/BASE-TREE-RESTORATION.md)
- [Latest Node/PostgreSQL CI outcome](recovered-source/CI-RESULT-42457297299.md)
- Exact biometric fixture recovery: documented in [current state](../docs/continuity/CURRENT-STATE.md#15-biometric-vector-fixture-gap-and-corrective-validation--2026-11-08) and in PR [#18](https://github.com/vahe210991-cloud/InOne-chat/pull/18).

## Integration briefs

- [InOne ↔ Propo authentication integration brief](integrations/INONE-PROPO-AUTH-INTEGRATION-BRIEF.md). This is a planned contract, not an implemented feature; open security/product decisions remain unresolved.

## Current status at a glance

- P0 Wave 3 recovery bundle: verified locally from the owner-provided archive; details and checksum in [BASELINE-2026-11-08.md](BASELINE-2026-11-08.md).
- P0 backend/MLS source is published on `recovery/p0-wave3-applied` at `7ebdeac8b322d7a1fe0b26add039f48b5f9f776f`; draft PR [#22](https://github.com/vahe210991-cloud/InOne-chat/pull/22). Functional Node/room/PostgreSQL/OpenMLS/Rust bridge checks pass on that exact SHA; overall CI remains red only at `cargo fmt -- --check` (12 Rust files). Source-integrity review remains open. See the [latest P0 recovery status](recovered-source/P0-GITHUB-RECOVERY-STATUS-2026-11-08.md).
- Reference-only P0/Flutter/Beta documents: PR [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17); not product implementation.
- Product Flutter Beta 1.0 source: not present in the recovered P0 bundle; do not claim there is a runnable mobile app until its actual source is located and built.
- Beta 1.0 uses an independent InOne backend/database. Shared operational database with Propo is deferred to a later beta.

This is a handover area, not a substitute for source code. Work in Git branches and return every change to GitHub under the rules below.


## Owner-approved progress baseline — mandatory for every agent

Read [PROGRESS-BASELINE.md](PROGRESS-BASELINE.md) in full before every implementation task. The owner approved WBS v1.1 on 2026-11-09: Beta 1.0 = 42% implementation / 31% verification; Beta 2.0 = 2% / 0%. Weights, release boundaries and baseline are fixed unless the owner explicitly approves a versioned change. Every report and implementation task must map to this WBS. The root [AGENTS.md](../AGENTS.md) and Copilot instructions require it.

## Current product work — FEED / PROFILE audit (2026-11-26)

- [FEED / PROFILE Beta 1.0 implementation plan](FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md) — source audit, findings, task register, dependencies and acceptance criteria. Owner-approved privacy variant В: preserve existing privacy behavior without introducing new visibility rules.
- [FEED / PROFILE audit report](reports/2026-11-26-feed-profile-beta1-audit.md) — exact source/publication SHAs, priorities, verification limits and next actions.
- Feed Beta 1.0 scope remains an owner decision; WBS v1.1 is unchanged. Do not treat the presence of the plan as implementation or test acceptance.

## Current product work — Beta 1.0 / A2 FRB reconciliation

- [A2 FRB reconciliation audit — 2026-11-19](reports/2026-11-19-A2-frb-reconciliation-audit.md). Initial source inventory is complete; generated-binding verification and the full platform matrix remain pending.

## Historical UI integration work

- [Full Beta 1.0 / 2.0 audit](reports/2026-11-09-0935-full-beta-audit.md)
- [UI source import and integration stage](reports/2026-11-09-1015-ui-integration-start.md)


## CTO Beta 1.0 security remediation — Stage 5

- Active Draft PR: [#159 — supply-chain and production hardening](https://github.com/vahe210991-cloud/InOne-chat/pull/159), based directly on main.
- Audit: [Stage 5 supply-chain audit](reports/2026-11-25-beta1-stage5-supply-chain-audit.md).
- Operations: [Beta 1.0 production operations runbook](runbooks/beta1-production-operations-runbook.md).
- Current status: NOT ACCEPTED pending exact-head CI, RustSec advisory triage, SBOM review and production-platform evidence. WBS v1.1 baseline unchanged.


## Calls architecture archive (2026-12-01)

- [InOne Calls architecture index](architecture/calls/README.md) — approved release boundaries, codec/adaptive quality baseline, E2EE, APNs/FCM wake-up, conference recording, threat model, role workstreams, draft contracts and Beta 1.0/2.0/3.0 roadmap.
- [Calls architecture archive report](reports/2026-12-01-calls-architecture-archive.md) — source baseline, scope, publication and verification status.

## Visual project branch tree

[PROJECT-BRANCH-TREE.md](PROJECT-BRANCH-TREE.md) is the repository's visual PR branch map. It records GitHub base/head relationships and labels every captured PR as merged, open, or closed without merge. Refresh it after substantial PR lifecycle changes.


## GitHub branch/PR consolidation — 2026-12-26

- Initial inventory and SHA evidence: [branch/PR consolidation audit](reports/2026-12-26-github-branches-consolidation-audit.md).
- Working branch: `maintenance/branch-pr-consolidation-2026-12-26`; audit/report PR: [#357](https://github.com/vahe210991-cloud/InOne-chat/pull/357) (Draft/open).
- Snapshot: 309 branch refs, 58 open PRs, 264 closed PRs. Do not delete branches or close old PRs until unique diff and destination-main presence are verified.


### Clean integrations opened — 2026-12-26

- [#358 behavioral coverage audit](https://github.com/vahe210991-cloud/InOne-chat/pull/358): exact-SHA gate PASS; P0 source validation still running.
- [#359 firebase-admin 14.7.0](https://github.com/vahe210991-cloud/InOne-chat/pull/359): repository integrity and Backend Compose PASS; remaining checks pending.
- [#360 Flutter action v2.24.0](https://github.com/vahe210991-cloud/InOne-chat/pull/360): repository integrity PASS; remaining checks pending.
- Keep all replacement PRs open until all exact-head checks pass; source PRs remain open until successful replacement merge.


### Consolidation status — 2026-12-26 23:31 +04

- First successful merge: [PR #358](https://github.com/vahe210991-cloud/InOne-chat/pull/358), main SHA `39b25b84333dea7a3d5c75fee2d2e134d5c3e1a0`.
- Source #355 closed after confirmed replacement merge.
- #359 blocked by Android Keystore/SQLCipher smoke failure and cancelled iOS Keychain validation. #360 blocked by iOS WebRTC SDP fingerprint smoke failure.
- Refreshed inventory: 312 branches, 60 open PRs. No branch deletion. See [audit report](reports/2026-12-26-github-branches-consolidation-audit.md).


### Authoritative consolidation status — 2026-12-27 08:00 +04

- PR [#359](https://github.com/vahe210991-cloud/InOne-chat/pull/359) was merged on 2026-12-27 at 03:42:37 UTC. The resulting live `main` SHA is `7cae043ad278508c20c312b0ece30158a6b06a75`. All 11 workflows returned for exact PR head `a8f4c4f46f5d648f337e27242b5159ac7522a2c2` completed successfully.
- Source PR [#323](https://github.com/vahe210991-cloud/InOne-chat/pull/323) is closed with `merged=false`; its only two changed files were the archived Engine `package.json` and `package-lock.json` dependency update now included in #359. Its source branch is retained. This is the one confirmed predecessor replaced by #359.
- PR [#360](https://github.com/vahe210991-cloud/InOne-chat/pull/360) remains open and separate: it pins `subosito/flutter-action` v2.24.0 across five workflows. Its seven returned exact-head workflows passed on `e3f466692b063f56f0d18ede9e1ca73a60da1785`. It shares two changed smoke-script paths with #359, but that file overlap does not make its Flutter Action update a duplicate. Its branch is two commits behind current main and must be synchronized before merge; do not close it.
- PR [#357](https://github.com/vahe210991-cloud/InOne-chat/pull/357) remains Draft/open. This documentation refresh is being committed to its existing maintenance branch; it is not an approval or merge of #357.
- Targeted searches for archived Engine firebase-admin bumps and runtime-smoke PR titles found #323 as the direct dependency predecessor; no other direct duplicate of #359 was confirmed. This is not a completed exhaustive diff classification of all repository PRs.
- No other PRs were closed, no branch refs were deleted, and no unrelated PRs were modified. Full branch-by-branch classification remains incomplete.
