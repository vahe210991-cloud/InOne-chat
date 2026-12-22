# Feed comments and likes — API contract stage (2026-12-23)

## Task and status

- Canonical task: `FEED-INTERACTION-001`.
- Product scope: owner-approved Beta 1.0 under roadmap §11.2–11.3, dated 2026-12-22.
- Stage result: **BLOCKED** pending owner approval of the detailed API contract. This stage updates the canonical plan and publishes a DRAFT contract; it does not implement runtime routes or schema.
- WBS v1.1 weights and historical progress baseline remain unchanged (42% implementation / 31% verification baseline).

## Exact repository state

- Repository: `vahe210991-cloud/InOne-chat`.
- Base: `main` at `8de7802c400235534d80d7edc065ae3c5ce50d1f`.
- Task branch: `docs/feed-comments-likes-api-contract-2026-12-23`.
- Source candidate: PR [#346](https://github.com/vahe210991-cloud/InOne-chat/pull/346), branch `feat/feed-comments-beta1-2026-12-22-v2`, head `766a111ffe170b86f158b3a2b89d45125f88d1c4`.
- Draft contract: `development/architecture/FEED-COMMENTS-LIKES-API-CONTRACT-PROPOSAL-v1.md`.

## Changes in this stage

- Promoted FEED-INTERACTION-001 to P1 / Beta 1.0 based on the explicit 2026-12-22 owner-approved comments/likes policy. No WBS weights changed.
- Updated the roadmap status: post lifecycle and audience ACL are merged; comments/likes remain pending a detailed API contract.
- Clarified the older Feed API proposal: comments/likes are now approved product scope, but their detailed routes/schema/limits remain unapproved.
- Published a versioned API contract proposal covering routes, DTOs, ACL, idempotency, pagination, transaction ordering, notifications, errors and open owner decisions.
- Updated continuity and session records.

## PR #346 source audit

Comparison against live main `8de7802c400235534d80d7edc065ae3c5ce50d1f`:

- Status: diverged.
- Ahead: 35 commits.
- Behind: 1 commit.
- Merge base: `fc8dcbdda1d93316edb5eb959cc5ee9899b85c3c`.
- PR is Draft/open/unmerged and not mergeable.

Exact-head workflows for `766a111ffe170b86f158b3a2b89d45125f88d1c4`:

- PASS: Feed worker isolated Docker acceptance; OpenMLS client validation; Dev Container Compose runtime validation; Repository change integrity; Contact Card canonical authorization; Backend Docker Compose runtime acceptance.
- FAIL: Email delivery and PostgreSQL validation (comment pagination DB test); Validate recovered InOne P0 source (same DB test failure); Native MLS client validation (iOS Keychain build job cancelled on the stale branch); InOne exact-SHA acceptance gate.
- Backend Node suite passed; PostgreSQL integration did not. No result from this SHA is transferred to the new documentation branch.

### Findings requiring repair before code can be reused

1. `feed-comments.test.js:78`: the second comment page returns two rows instead of one. The source cursor serializes PostgreSQL timestamp values through JavaScript Date, losing sub-millisecond precision; preserve the exact database timestamp representation.
2. The signed cursor payload contains a base64-decodable `viewerId`; remove internal account IDs from cursor payloads and bind the signature to the viewer instead.
3. Comment edit/delete need a parent-post row lock and current ACL recheck in the same transaction to serialize against post deletion.
4. The stale branch has `cancel-in-progress: true` for Native MLS; current main has `false`, and the stale run's iOS Keychain job was cancelled.
5. PR #346 implements comments only; likes are absent.

## Acceptance matrix

| Criterion | Status |
|---|---|
| Owner-approved comments/likes product scope reflected in canonical plan | PASS |
| Proposed API routes and DTOs documented | PASS, DRAFT only |
| Exact routes/limits/notification/liker-list contract approved | BLOCKED |
| Runtime comments/likes schema and routes | NOT STARTED |
| Flutter comments/likes integration | NOT STARTED |
| Exact-SHA CI for this documentation branch | NOT RUN at report authoring |
| Feed comments/likes security and E2E acceptance | NOT RUN |

## Five previous tasks

1. Feed post lifecycle — PR #343, merged before this stage.
2. Feed audience ACL — PR #345, merge commit `8de7802c400235534d80d7edc065ae3c5ce50d1f`.
3. Server-side post visibility checks for list/detail/media.
4. Feed-specific encrypted storage and cleanup lifecycle.
5. Owner approval of social Feed policy, 2026-12-22.

## Five next tasks

1. Obtain owner approval or corrections for the DRAFT API contract and its six open decisions.
2. Implement comments schema/store/routes and privacy-safe notifications on a fresh branch from live main.
3. Fix cursor precision, remove account IDs from cursors, and add concurrency/deletion regression tests.
4. Implement likes with a unique `(post_id, user_id)` constraint, idempotent add/remove and count consistency.
5. Integrate typed Flutter comments/likes UI and run the full multi-account/device security matrix.

## Repository artifacts

- Canonical plan: `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md`.
- Roadmap: `development/roadmaps/2026-12-22-feed-product-roadmap.md`.
- API contract: `development/architecture/FEED-COMMENTS-LIKES-API-CONTRACT-PROPOSAL-v1.md`.
- Source candidate: [PR #346](https://github.com/vahe210991-cloud/InOne-chat/pull/346).
- No runtime code, production feature gates, WBS weights or main-branch files were changed.
