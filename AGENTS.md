# InOne repository instructions for all AI agents

**Mandatory first read:** `development/AI-AGENT-MANDATE.md`, then `development/PROGRESS-BASELINE.md` in full.

Before any work, read the mandate in full, then follow its required reading list and start-of-session checklist. The owner-approved Beta 1.0/Beta 2.0 WBS is the immutable planning baseline. Every task must map to a WBS row, stable screen ID, API contract, or acceptance criterion.

Non-negotiable requirements:
- GitHub is the only durable source of truth; do not leave project files or the only copy in local/temp/chat/model memory.
- Inspect and preserve every file/attachment received from the owner; classify it, store it in the correct project branch/path, commit, push, and verify remote SHA/checksum.
- Create a timestamped report under `development/reports/` after every completed stage and every substantial session; update `development/SESSION-LOG.md`.
- Every report carries five previous and five next tasks; cross out only evidenced completed tasks; preserve cumulative readiness using `development/PROGRESS-BASELINE.md`.
- Treat the owner-approved WBS weights, scope, Beta 1.0/Beta 2.0 boundary and baseline percentages as fixed. Change them only after explicit owner approval and version the history.
- Do not implement unverified endpoints. Missing contract = BLOCKED and ask owner; never invent routes or silently mock production behavior.
- Never use chat text as a substitute for GitHub reporting.
- Never merge until all required checks are green on the exact proposed SHA and the owner explicitly authorizes merge.
- Never start any server, deploy, expose a backend/database, or create paid Codespaces resources without explicit owner permission.
- Use GitHub Actions and Codespaces where available and authorized; report what was actually used.
- Commit and push every completed deliverable; verify it is retrievable from GitHub.

UI integration rules:
- Preserve owner-approved HTML/CSS/JS/fonts and stable screen IDs; do not redesign them.
- Flutter production screens must be connected only to verified API contracts through typed Flutter repositories.
- HTML must not make direct network requests or receive access/refresh tokens.
- Keep Beta 2.0 CRM screens as placeholders and out of Beta 1.0 flows.
- Do not claim UI import or rendering complete until exact assets are in GitHub, Flutter asset bundle is configured, and Android/iOS tests plus visual parity checks pass.

If you cannot comply, stop and record the exact blocker. Do not claim completion without evidence.


## Mandatory main-first integration policy (owner decision 2026-11-22)

Every agent and automation must follow `development/AI-AGENT-GIT-INTEGRATION-POLICY.md`, regardless of assigned task. Read it before creating branches or integrating work. The required default is: start a unique task branch from the exact live `main` SHA; inspect PR ancestry and complete patches; port only still-missing behavior; preserve canonical architecture and existing lifecycle; validate all applicable GitHub Actions on the exact proposed SHA; keep PRs Draft until accepted; never merge product code without explicit owner authorization. Do not wholesale-copy stale/diverged branches or fabricate merge trees.

For G2/PR #90, preserve Engine B, Firebase Push, stable-ID messaging/attachment retries, authorization, SQLCipher, and native MLS disabled-by-default. PR #90 must remain open and unmerged unless the owner explicitly changes that instruction. The policy document contains the complete procedure and safeguards.

## Owner-approved repository-native workflow (2026-11-11)

The repository is the shared source of truth so that every agent can retrieve the latest files and concurrent work does not overwrite another agent.

- Read `development/WORKING-RULES.md` for the full workflow. Its repository-native mode is explicitly allowed when the available GitHub interface can safely inspect and update the exact files involved.
- A complete clone/Codespace remains preferred for broad code changes, builds, tests, binaries, Git history, submodules, and LFS. It is not a blanket prerequisite for focused documentation or other safely reviewable repository-native edits.
- Do not stop merely because a local clone is unavailable. Assess whether the task can be completed safely through GitHub in an isolated task branch. If not, state the exact missing capability and leave risky files untouched.
- Each concurrent agent uses a unique task branch/worktree. Check the latest branch/file SHA before editing; never have agents write to the same branch concurrently. Resolve SHA conflicts by re-fetching and reviewing, never by overwriting.
- Keep all required/current files in GitHub. Local copies are temporary; publish complete coherent changes and verify remote SHA before hand-back.
- Direct commits to `main` remain limited to narrowly scoped documentation/rule corrections explicitly authorized by the owner. This owner authorization covers the 2026-11-11 workflow-rule clarification only; it does not authorize direct product-code changes, PR merges, force updates, or branch deletion.

## Mandatory pull-request lifecycle and supersession rule (owner instruction 2026-12-10)

Every agent, developer and automation must follow [development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md](development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md). When opening a continuation/replacement PR, its author must inspect related open PRs, preserve or explicitly disposition every predecessor change and unique artifact, comment with evidence and close only predecessors that are fully superseded. Do not leave replaced PRs open by default. Do not close partially outstanding or unrelated PRs. PR closure never authorizes merge or branch deletion. Verify and report final GitHub states. Read the full policy before creating or updating PRs.


## Owner decision: enabled-by-default feature integration (2026-12-09)

Every in-scope InOne feature must be wired end-to-end and enabled in development/CI by default. Do not silently hide incomplete functionality behind default-off flags. Any intentional opt-out must be explicit, documented, and have an owner-approved reason and re-enable/acceptance condition. Security/privacy/legal/release-gated capabilities must still be fully wired and exercised in CI while their production gate remains in place. Read and follow development/FEATURE-INTEGRATION-DEFAULTS.md for the complete rule and Contact Card settings.
