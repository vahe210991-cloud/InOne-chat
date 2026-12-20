

## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.


## 2026-12-20 — iOS FRB artifact lockfile mismatch repair

- Inspected PR #303 exact-head iOS job failure in run `50495673496`, job `155827590306`.
- Confirmed failure at `Copy generated bridge files without committing`: generated artifact `pubspec.lock` differed from exact source SHA lockfile at line 950 (char 27797).
- Corrected `.github/workflows/openmls-frb-codegen.yml` to package `mobile/pubspec.lock` from the exact validated Git blob via `git show "$EXPECTED_SHA:mobile/pubspec.lock"`, rather than copying a mutable runner working-tree lockfile after Android build.
- Fix commit: `8eaddf9eb243cc65f69114a3425de93717ce07ea`; report: `development/reports/2026-12-20-ios-frb-lockfile-artifact-fix.md`.
- Branch `ci/fix-ios-frb-lockfile-artifact-2026-12-20` is based on live main `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`. Exact-SHA validation pending.
- This fixes the artifact lockfile mismatch only; it does not establish iOS compilation or full PR #303 acceptance. No WBS change and no merge.


## 2026-12-20 — Calls concurrency race test stage

- Created branch `calls/f01-concurrency-race-tests-2026-12-20` from main `f436510200c1936b2272938be19ae6f276ebd51d`.
- Added `calls-concurrency-race-db.test.js`: concurrent duplicate call creation must converge to one call ID and one incoming call; simultaneous answers from two callee devices must bind the call to exactly one device, with the losing device receiving `call_answered_elsewhere`.
- Registered the new suite in both backend Node and PostgreSQL test scripts.
- Exact-SHA CI is pending. No test result or security approval is claimed until Actions complete on the final head.
- PR #310 is 19/19 green on exact SHA `16be586795171335600845d43e67664c261a4c0c`, but after PR #308 merged, its branch is one commit behind and diverged. GitHub App does not expose a safe rebase/merge-branch action; no synthetic merge tree or stale-branch merge was attempted.


## 2026-12-20 — Idempotency tests after concurrency merge

- PR #311 merged as `eeb316b6753831f7cf7a025b43eab86e7c4d3003` after 19/19 exact-SHA checks passed.
- Created `calls/f01-idempotency-after-concurrency-2026-12-20` from that new main and ported the HTTP idempotency test source from stale PR #310.
- Registered idempotency suite in backend Node and PostgreSQL scripts alongside the concurrency suite. Added report `development/reports/2026-12-20-f01-call-idempotency-after-concurrency.md`.
- Exact-SHA CI for this follow-up is pending; no pass or merge readiness is claimed.


## 2026-12-21 — Calls signaling reconnect cursor tests

- Started from main `6453d05a02203a05813e4c7f7b51ec1f6f920ec7` after PR #313 merged.
- Created `calls/signaling-reconnect-cursor-tests-2026-12-21`.
- Added PostgreSQL-backed HTTP regression coverage for monotonic signaling sequence, cursor resume after simulated disconnect, repeated polling without consuming events, caught-up cursor, device-bound signaling read, and malformed/unsafe cursor rejection.
- Registered the test in backend `test` and `test:db` scripts.
- Report: `development/reports/2026-12-21-calls-signaling-reconnect-cursor-tests.md`.
- Exact-SHA Actions must pass before this PR can be considered merge-ready. This test stage is not proof of native WebRTC reconnect or E2EE.
