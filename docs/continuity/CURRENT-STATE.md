

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## iOS FRB artifact validation repair — 2026-12-20

- PR #303 exact-head run `50495673496`, job `155827590306` failed at artifact copy because generated `pubspec.lock` differed from the exact source Git blob at line 950.
- Main-based fix branch: `ci/fix-ios-frb-lockfile-artifact-2026-12-20`, base SHA `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`.
- Workflow now packages `mobile/pubspec.lock` from the validated exact SHA instead of a mutable runner working-tree file after Android build.
- Fix commit: `8eaddf9eb243cc65f69114a3425de93717ce07ea`; report: `development/reports/2026-12-20-ios-frb-lockfile-artifact-fix.md`.
- Exact-SHA CI pending; do not call the fix accepted until the iOS job and all applicable checks pass on its final SHA.
- This is isolated CI repair only. PR #303 remains Draft/open/unmerged. No WBS change and no merge.


## Calls idempotency tests on current main — 2026-12-20

- New branch `calls/f01-idempotency-current-main-2026-12-20` is based on current main `f436510200c1936b2272938be19ae6f276ebd51d` and ports the HTTP idempotency test source previously developed in PR #310.
- Coverage: exact retries return the same call ID; cross-room key reuse is rejected; a second device cannot replay the originating device's idempotency key.
- Test is registered in backend Node and PostgreSQL suites. Fresh exact-SHA Actions are pending; no pass is claimed.
- PR #310 remains open and unmerged but stale/diverged after #308. Its test source was ported into this current-main branch; PR #310 itself is not synchronized or merge-ready.
- Report: `development/reports/2026-12-20-f01-call-idempotency-current-main.md`.
