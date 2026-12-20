# InOne Calls — next execution handoff

Date: 2026-12-20
Current main: `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`

## Mandatory operating rules
- Read root `AGENTS.md`, `development/AI-AGENT-MANDATE.md`, `development/WORKING-RULES.md`, `development/AI-AGENT-GIT-INTEGRATION-POLICY.md`, `development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md`, `development/PROGRESS-BASELINE.md`, and Calls architecture before changes.
- GitHub App only for repository operations; GitHub Actions only for Git/build/test/security execution. No local clone/CLI/Codespaces.
- Main-first unique branch from exact current main SHA. Never write directly to main.
- Exact-SHA green checks required. Never merge without explicit owner authorization.
- Keep UI/call controls visible; fail closed only for the exact unverified identity/device/call. Do not introduce blanket feature-off.
- Do not raise WBS progress without accepted implementation and verification evidence.

## Current PR state
- PR #305 merged into main at `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`; 20/20 exact-head checks passed.
- PR #304 Draft/open, head `0af6713e07b142e318fbcde0c707b18ddb962541`, 66 ahead / 1 behind main. At last check OpenAPI, Backend Node, PostgreSQL, Rust bridge/format, RustSec, SBOM, lockfile generation, P0 regression and integrity passed. OpenMLS test and exact-SHA acceptance gate were still in progress. Recheck these exact runs: OpenMLS/acceptance workflow IDs `50641438289` and `50641438317`; OpenAPI `50641438271`; integrity `50641438299`.
- PR #303 Draft/open, head `39eed0f9bf5a9f17bfdbe01205348d21d2c727aa`, 62 ahead / 1 behind main. Exact-head `iOS native assets compile` failed and `Exact-SHA required workflow acceptance` failed. Inspect logs before any correction. Do not merge.
- No PR #304 or #303 merge authorization is implied by the PR #305 approval.

## F-01 current boundary
- AIRK + separate RAK + per-device DIK is the selected architecture proposal, design only.
- Independent cryptographic review has NOT been received. No signature suite, canonical encoding, recovery KDF/mnemonic, QR wire format or transparency witness quorum is approved.
- No F-01 routes, DDL/migration, native provider or runtime cryptographic protocol is implemented.
- Do not implement those cryptographic choices before independent review and approved byte-level test vectors.
- Calls media remains fail-closed for an unverified peer/device. Existing login/chat and legacy devices must continue; do not auto-enroll from MLS/biometric/cleanup keys.

## Latest deliverable
- Branch: `calls/f01-security-acceptance-matrix-2026-12-20`, based on main SHA above.
- Matrix: `development/architecture/calls/F-01-SECURITY-ACCEPTANCE-MATRIX-v1.md`.
- Report: `development/reports/2026-12-20-f01-security-acceptance-matrix.md`.
- Session log and CURRENT-STATE updated on this branch.
- All matrix cases are NOT RUN. This is test design, not security acceptance.

## Next actions
1. Recheck PR #304 exact-SHA OpenMLS and acceptance results. If pending, wait/recheck; if failed, inspect exact logs and repair only evidence-backed causes.
2. Reconcile PR #304 with main's PR #305 merge commit. Preserve the entire design diff; use a main-based integration branch/PR if needed and rerun exact-SHA CI.
3. Inspect PR #303 failed iOS native-assets compile logs and acceptance gate logs. Fix only confirmed causes on a fresh main-based branch; preserve its unique implementation and documentation.
4. Obtain an independent cryptographic reviewer and complete review of AIRK/RAK/DIK, recovery, transparency, enrollment/revocation, QR/safety-number and Calls DTLS transcript. Until then, crypto implementation is BLOCKED.
5. After review, publish approved algorithms/encoding and cross-platform vectors, then implement native provider/backend persistence/routes and execute the acceptance matrix incrementally.

## Previous five tasks
1. Device-scoped Calls backend control and signaling.
2. AIRK/RAK/DIK architecture and Engine B source audit.
3. F-01 API/SQL logical contract.
4. OpenAPI contract hardening and enrollment lifecycle review.
5. PR #305 exact-SHA validation and merge.

## Next five tasks
1. Complete PR #304 exact-SHA checks and reconcile its branch with main.
2. Repair PR #303 iOS native assets failure and reconcile the branch with main.
3. Obtain independent cryptographic review.
4. Freeze reviewed protocol choices and publish byte-level test vectors.
5. Implement and verify F-01/B1-CALL-05 in bounded stages.

## WBS
B1-CALL-05 remains NOT ACCEPTED. No progress percentage changes. Approved Calls weights remain 18/14/20/10/18/10/10.
