# Free GitHub-only development paths for organization purge P0

**Date:** 2026-11-30  
**Target:** PR #207, organization data erasure  
**Constraint:** GitHub repository and GitHub Actions only; no local machine, paid cloud workspace, external service, or owner participation.

## Available paths

| Path | Cost | Use | Decision |
|---|---:|---|---|
| A. GitHub Contents/Git Data API + isolated PRs + GitHub-hosted Actions | $0 for standard Actions on this public repository | Author small, reviewed source patches; compile and test each exact SHA on hosted runners | **Primary path** |
| B. Actions as an ephemeral Linux/macOS/Windows build workspace | $0 within public-repository standard runner availability | Run Node/PostgreSQL/Rust/Flutter/Android emulator jobs; upload logs, SBOMs and test artifacts | **Use with A** |
| C. One large integration branch / wholesale PR #207 merge | $0 | Faster initial integration but high conflict and regression risk across active PRs | **Reject** |
| D. GitHub Copilot coding agent / external hosted coding workspace | May require paid entitlement, feature enablement, or owner configuration | Delegate code generation | **Do not depend on it** |

## Execution model

1. Keep `main` and PR #207 Draft. Never merge automatically.
2. Work on a clean branch based on the latest `main`; one P0 slice per commit, with a Draft PR for each coherent slice.
3. Use GitHub-hosted Actions as the only execution environment. The repository is public; standard public-repository runner use does not require paid Codespaces or a self-hosted runner.
4. Every code patch must be followed by focused tests, then the existing exact-SHA acceptance workflows. Do not reuse evidence from a previous SHA.
5. Promote reviewed commits into PR #207 only after the slice passes and its conflicts with active PRs have been reconciled.
6. No secrets, repository settings, deployment, merge, or release-gate changes.

## P0 implementation sequence

1. **Authorization:** enumerate every route and alternate read/write path for organization data; implement purge-state and membership barriers; add unauthorized, non-member, removed-member, revoked-device and pending-purge negative tests.
2. **MLS:** implement a durable per-room coordinator election/assignment and recovery protocol; only a real authorized MLS member may submit a valid OpenMLS Commit; persist proof before finalizing membership.
3. **Target-device purge:** implement authenticated polling and tombstone-first execution; close scoped sessions; remove organization database, key, files and caches; verify absence; ACK only after verified deletion.
4. **Storage isolation:** introduce explicit `(account, device, organization)` scope, independent random SQLCipher database keys protected by platform keystores, scoped provider/session ownership, and crash-safe migration/re-provisioning.

## Current Actions workbench

- Draft PR: [#209 — CI workbench for organization purge P0](https://github.com/vahe210991-cloud/InOne-chat/pull/209)
- Workflow: `.github/workflows/organization-purge-p0.yml`
- Focused jobs: backend organization/membership, PostgreSQL organization regressions, Rust secure storage and canonical MLS provider tests.
- The first push run was superseded by the pull-request run for the same SHA because concurrency cancels duplicate runs. The PR run is the active validation attempt.

## Guardrails

- No product source is modified by the workbench PR.
- No database/key migration is attempted until the full OpenMLS provider state and crash recovery contract are documented.
- No server-generated MLS Commit, optimistic purge ACK, account-wide database deletion, or fail-open fallback is allowed.
- A green CI run is necessary but does not substitute for physical Android/iOS acceptance.
