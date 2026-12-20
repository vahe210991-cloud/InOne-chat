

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


## Calls concurrency race tests — 2026-12-20

- New PR branch `calls/f01-concurrency-race-tests-2026-12-20` adds executable HTTP/PostgreSQL race tests for simultaneous retries using one `clientCallId` and simultaneous answers from two callee devices.
- The intended invariants are one persisted call and one shared call ID for concurrent retries, plus exactly one winning answer device; the losing device must receive `call_answered_elsewhere` and observe `deviceStatus=answered_elsewhere`.
- Tests are included in backend Node and PostgreSQL test scripts. Exact-SHA Actions have not yet completed; no pass or security approval is claimed.
- PR #310 remains open and unmerged. Its exact head `16be586795171335600845d43e67664c261a4c0c` has 19/19 checks green but is one commit behind/diverged from current main after PR #308 merged. GitHub App exposes no safe branch rebase/merge operation here; do not merge the stale branch or synthesize a merge tree.


## Calls idempotency follow-up — 2026-12-20

- PR #311 was merged after all 19/19 exact-SHA checks passed. Current-main follow-up branch `calls/f01-idempotency-after-concurrency-2026-12-20` is based on merge commit `eeb316b6753831f7cf7a025b43eab86e7c4d3003`.
- Adds HTTP tests for exact call retry replay, cross-room idempotency-key conflict, and originating-device binding. Registers them in backend Node and PostgreSQL suites alongside the concurrency race tests already merged in #311.
- Fresh exact-SHA Actions are required for this follow-up; no pass is claimed yet.
- Report: `development/reports/2026-12-20-f01-call-idempotency-after-concurrency.md`.


- Follow-up PR #313 adds the idempotency suite on top of the merged concurrency tests; its own exact-SHA Actions remain pending until all checks finish.


## Calls signaling reconnect cursor test stage — 2026-12-21

- Current main at stage start: `6453d05a02203a05813e4c7f7b51ec1f6f920ec7` (after PR #313).
- New branch: `calls/signaling-reconnect-cursor-tests-2026-12-21`.
- Added PostgreSQL-backed HTTP tests for signaling cursor resume after a simulated disconnect, non-destructive repeated polling, caught-up cursor behavior, answered-device binding, and invalid cursor rejection.
- Registered suite in backend Node and PostgreSQL test scripts.
- Report: `development/reports/2026-12-21-calls-signaling-reconnect-cursor-tests.md`.
- Exact-SHA CI pending; no pass or merge readiness claimed.
- This validates the existing HTTP sequence-cursor contract only. It does not implement WebSocket reconnect, ICE restart, native WebRTC media recovery, push wake-up, or cryptographic peer identity.
