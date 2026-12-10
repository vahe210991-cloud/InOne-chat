# PR #63 security remediation audit — 2026-12-10

## Decision

Keep #63 open. Its security changes are continued in #257, the single active successor candidate. Do not merge #257 or close #63 until the successor's exact-head CI completes and current-main synchronization is resolved.

## Findings in #63

- The original PR changed eight files.
- The three duplicated biometric signature fixtures contained a test-only P-256 private JWK, including its private scalar.
- The three corresponding vector generators exported and serialized that private JWK into generated fixtures.
- The PR added broad local-secret and artifact ignore patterns.
- The PR hardened `.github/workflows/flutter-mobile.yml` by switching to read-only permissions and removing a push-back step from an untrusted pull-request workflow.

## Current-main disposition

The current main already contains the Flutter workflow hardening:
- `permissions: contents: read`
- no generated-asset commit/push step in the PR validation workflow.

The remaining seven-file remediation is not yet present in main and is carried by #257:
- root `.gitignore`;
- three generator files;
- three biometric vector fixtures.

All three fixture files in #257 remove `testOnlyPrivateKey`. All three generators retain the ephemeral `privateKey` only for signing in memory, and no longer export a private JWK or serialize a private scalar.

The original test-only scalar remains in historical Git objects. No history rewrite was performed. It must never be reused. This audit does not establish that a production credential was exposed and does not claim production key rotation.

## Successor status

- #257: open, draft; exact head `4cd1b22b98469e03dafe6d35318ec2b9d09cbe62`.
- #257 original base `81503baaa252022547f5b5242de411d09170ccd7`.
- Current main at audit `74b6abe3696505ce280818aeedf2ff7779fa5a38`.
- Compare: 8 commits ahead / 5 behind; GitHub reports mergeable. Recheck the seven changed paths and synchronize with current main before final acceptance if required.
- Exact-head CI run set: Native MLS client validation, exact-SHA acceptance gate and published-P0 validation were in progress; Backend Compose, Dev Container Compose and Email/PostgreSQL jobs had passed. No final all-green result is claimed.
- #63 predecessor CI passed Flutter mobile validation and recovered P0 validation on its own exact SHA. This is historical evidence only.

## Duplicate successor

A second, redundant successor #258 was opened during this work from a fresher main base. After discovering #257 already contained the same seven-file remediation and had its own CI in progress, #258 was closed without merge to avoid parallel competing successors.

- #258 retained head: `e56d17b6781b51e5613ca6a56a2c93521b4d5b84`.
- #258 closed without merge; branch retained.
- No branch, tag, commit or artifact was deleted.

## Lifecycle

- #63 remains open and its original branch is untouched.
- #257 is the sole successor candidate.
- #258 is closed as a duplicate.
- No product release, production deployment, merge, force-push or history rewrite occurred.
