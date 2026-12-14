# PR #293 — SR-01 interaction test and registry repair

**Date:** 2026-12-14  
**Branch:** `qa/mobile-interaction-coverage-2026-12-13`  
**Code checkpoint:** `84211b3752b36cefe0b4af9337f0754041852627`  
**PR:** https://github.com/vahe210991-cloud/InOne-chat/pull/293  
**Status:** IN PROGRESS / NOT ACCEPTED

## Findings from exact-SHA CI

The previous head `eb167cd06e5207fb3c8b4a63dbbff69c641427fb` removed the duplicate repository method tail. Source re-fetch confirmed the 17 inspected methods occur once each. Repository integrity passed.

The subsequent exact-SHA run exposed three test failures in `sr01_people_search_interactions_test.dart`. The product screen and text field both correctly displayed the nickname, but tests used `find.text('mariam')`, which matched both the editable field and the result label. This was a test-finder ambiguity, not a search API or UI runtime failure.

The coverage audit also found two stale registry source patterns for SR-01:
- Back action was mapped to `onPressed`, while the active screen correctly wires `onMenu: widget.onBack`.
- Keyboard action expected `onSubmitted: (_) => _search()`, while the active screen correctly wires `onSubmitted: _search`.

## Changes committed

- Updated the three result-label assertions to select the actual `Text` widget rather than the editable text field.
- Corrected the two registry source patterns to match the actual callback wiring.
- No production search behavior, API contract, route, security control, or release scope changed.

Latest commit: `84211b3752b36cefe0b4af9337f0754041852627`.

## Verification evidence

On prior head `eb167cd06e5207fb3c8b4a63dbbff69c641427fb`:
- Repository change integrity: PASS.
- Recovered P0 source workflow: PASS, including Rust bridge/client checks, PostgreSQL integration, RustSec, SBOM, Node suite and P0 room-list regression.
- Flutter analyze: PASS.
- Flutter tests: FAIL, 251 passed / 3 failed; all three were the duplicate nickname finder described above.
- Interaction audit: FAIL because the three Flutter tests failed and the two SR-01 registry patterns were stale.
- FRB workflow: FAIL at `flutter test` for the same three test failures.
- Exact-SHA acceptance gate: FAIL as expected because applicable checks were not all green.
- iOS run had not reached a terminal result at last inspection; it is not evidence for the new head.

Fresh runs triggered for latest head `84211b3752b36cefe0b4af9337f0754041852627`:
- Flutter mobile: `49287495205` — queued at last poll.
- Flutter iOS: `49287495261` — queued at last poll.
- OpenMLS FRB: `49287495338` — queued at last poll.
- Exact-SHA gate and recovered P0 results for this head: not yet observed.

## Acceptance criteria

- Duplicate repository declarations removed: PASS (source re-fetch and occurrence scan).
- SR-01 behavior test assertions unambiguous: IMPLEMENTED; fresh execution pending.
- SR-01 callback registry mappings exact: IMPLEMENTED; fresh audit pending.
- All 39 required screen records retained: PASS (registry entries were not removed or waived).
- Full interaction audit: NOT RUN on latest head.
- Flutter Android/iOS, FRB, recovered P0 and exact-SHA gate: PENDING on latest head.
- Product acceptance: NOT ACCEPTED.

## Remaining work

1. Poll all latest-head workflows and inspect failure logs, not merely run summaries.
2. Download and inspect the regenerated interaction-coverage artifact; preserve all 39 required entries and report blockers honestly.
3. Fix remaining executable mapping/test failures and rerun all applicable checks on the new exact SHA.
4. Continue only contract-backed screen integration; do not invent D06, SC-05 or GR-01/02/04 routes, and keep SCREEN-195 fail-closed until durable multi-device purge is proven.
5. Keep PR #293 Draft/open/unmerged until all acceptance criteria pass and the owner separately authorizes merge.

No WBS v1.1 weights or percentages changed. No merge, deployment, branch deletion, or release-gate change was performed.
