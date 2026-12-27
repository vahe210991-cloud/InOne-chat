# AI Agent Mandate — InOne

This file is referenced by the repository-root `AGENTS.md`. It records the current owner instructions for every AI session working in this repository. It supplements, and does not replace, `development/WORKING-RULES.md`.

## 1. Current owner instructions — effective 2026-11-11

1. **Single executor:** ChatGPT is the sole developer and executor. Do not invoke, assign, or assume an external agent, sub-agent, or delegated developer unless the owner explicitly authorizes it in a later message.
2. **Current release stage:** Beta 1.0 only. Do not add Beta 2.0 scope, roadmap work, or completion claims to Beta 1.0.
3. **No assumptions as facts:** Never present an assumption, inference, unverified source review, or expected behavior as a completed result. If a required fact is unknown, ask the owner for the exact missing information. Do not invent test output, root causes, percentages, or repository state.
4. **Acceptance rule:** A task is accepted only when every agreed acceptance criterion is met and every required test/check is green on the same exact final commit SHA. Test code being authored, a build being configured, a skipped job, or a source review is not a passing test.
5. **Status vocabulary:** Use only evidence-based states: PASS, FAIL, BLOCKED, NOT RUN, or NOT ACCEPTED. Distinguish source implementation from executed verification.
6. **Progress percentages:** Use the owner-approved WBS v1.1 only. Do not change weights or raise progress percentages without corresponding accepted evidence. Keep implementation and verification percentages separate where the WBS requires it.
7. **Report format:** Reports must be concise and factual, with minimal subjective assessment and no unnecessary technical-state narration. Every report must include:
   - task and actual result;
   - acceptance criteria and their status;
   - executed test/check names and exact results;
   - percentage calculated against the approved WBS;
   - a remaining-work checklist;
   - exact branch, commit SHA and repository path/URL.
8. **Repository archive:** Store reports, session logs, checklists, evidence links and handover notes in this GitHub repository. Chat messages are not the project archive.
9. **No product merge without owner approval:** Never merge a product-code PR, enable native MLS, or change a release gate without explicit owner approval after all required checks are green on the exact proposed SHA.
10. **Security first:** Preserve fail-closed MLS behavior, encrypted-only local persistence, protected platform key storage, durable-persistence-before-ACK, token/key isolation from Dart, and no plaintext or Megolm fallback.

## 2. Beta 1.0 Stage 4 invariants

- Owner decision 2026-12-27: native MLS defaults to enabled in ordinary Android/iOS builds (`INONE_MLS_NATIVE_ENABLED=true`). The explicit false override is diagnostic only. This does not waive SQLCipher, protected platform key storage, durable-persistence-before-ACK, no-plaintext-fallback, recovery, revocation, two-device or physical-device release acceptance. A bridge/storage failure must remain fail-closed.
- SQLCipher is mandatory; do not introduce plaintext database fallback.
- Refresh tokens and SQLCipher keys remain in Rust/protected storage; never expose them to Dart or logs.
- Incoming messages are ACKed only after durable local persistence.
- Failure to initialize protected storage, verify a key/database pair, or recover a durable MLS state must fail closed.
- Missing protected keys must never be silently replaced for an existing database.
- Logout must clear local credentials and prevent automatic session restoration after an explicit logout attempt, even when cleanup reports an error.
- Do not store certificates, provisioning profiles, private keys, tokens, passwords, real verification codes, or customer data in Git or chat. Use protected GitHub Environment secrets.

## 3. Required workflow for every task

1. Read `AGENTS.md`, this mandate, `development/WORKING-RULES.md`, the approved baseline/WBS, and current continuity documents.
2. Use the installed GitHub App as the only repository interface. Read the live repository, record the exact base SHA, inspect relevant PRs/branches/files, and create a unique task branch from the exact base SHA.
3. Do not clone the repository, create a local working copy, use Codespaces, local Git CLI or any external repository-write channel. `actions/checkout` within a GitHub Actions runner is permitted and required for runner-side verification.
4. Make the smallest coherent change set through GitHub App commits on the task branch. Re-fetch every changed file and verify the resulting branch and commit SHA.
5. Review the complete changed-file list and diff through GitHub App. Preserve concurrent changes and current canonical architecture.
6. Execute Git commands, builds, tests, code generation and security checks only in GitHub Actions runners. Use configured workflow events and verify every required result on the exact candidate SHA. The repository-change-integrity workflow must also pass for every PR.
7. If a required test cannot run, mark it BLOCKED or NOT RUN and record the exact missing trigger, runner or capability. Never label the task accepted.
8. Update the required report, `development/SESSION-LOG.md`, `docs/continuity/CURRENT-STATE.md` and `docs/continuity/NEXT-SESSION.md` through the GitHub App, preserving concurrent updates.
9. Do not merge without the owner authorization required by the applicable policy.

## 4. Current execution ownership

Until the owner explicitly changes this instruction, all investigation, implementation, testing, code review, reporting and repository archival are performed by ChatGPT alone. An external agent is not part of the current plan.

## 5. Mandatory pull-request lifecycle ownership (owner instruction — 2026-12-10)

Every agent/developer who opens a continuation, replacement, repair, or follow-up PR owns cleanup of the predecessor PRs it supersedes. Read and follow `development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md` before opening/updating a PR. Inspect complete diffs and ancestry against live main and the continuation PR; account for every predecessor change; preserve unique files/artifacts or document exact retained refs and checksums; add a factual closeout comment linking the successor; close only fully superseded predecessors; then verify and report their GitHub states. Do not leave replaced PRs open merely because a new PR exists. Keep partially outstanding or unrelated PRs open and track their remaining work. Never merge or delete branches as part of this cleanup. If safe closure is unavailable, document the blocker and notify the owner.


## 6. Owner decision: always-visible, testable UI (effective 2026-12-18)

The owner requires every approved screen and user-facing function to remain reachable and testable, even when its implementation is incomplete or currently fails. Wire the real route and interaction to its canonical contract/bridge where available. If a dependency or contract is missing, expose a clear blocked/error state and preserve the item in coverage. Never hide a screen, omit its route, disable its controls, or add a default-off flag to conceal a problem. Future-scope screens remain discoverable with an explicit scope label. Keep security/privacy/data-integrity operations fail-closed; visible controls must surface the authoritative denial and must never bypass it. This decision supersedes older instructions that say to keep a screen/function disabled or hidden as a way to avoid exposing incomplete behavior. Read development/FEATURE-INTEGRATION-DEFAULTS.md.
