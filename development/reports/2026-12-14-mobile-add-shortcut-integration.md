# Mobile interaction coverage — shared add-action integration

**Date:** 2026-12-14  
**Task:** OR-01 member-removal CI repair and shared protected chat-creation shortcut integration.  
**WBS:** Beta 1.0 Frontend Flutter/UI and API ↔ UI integration. WBS v1.1 weights and percentages unchanged.  
**Branch:** `qa/mobile-interaction-coverage-2026-12-13`  
**Starting SHA:** `445eea91ca3455315fc02b93d1d270f57faad33e`  
**PR:** [#293](https://github.com/vahe210991-cloud/InOne-chat/pull/293), Draft/open/unmerged.  
**Live main at start:** `4cfea42b997424593972171d7c5dcc1434875360`; branch was 163 ahead / 0 behind before this stage.

## Actual changes

1. Fixed the nullable authenticated session identity in the OR-01 member-removal path. The handler now exits before creating a purge request if the actor identity is absent and passes a promoted non-null ID to the existing MLS purge coordinator.
2. Added one shared host callback, `_createMlsRoomAction`, guarded by `hasNativeMlsSession`. It dispatches to the already existing `_createMlsRoomAndInvite()` flow.
3. Connected the bottom-navigation add shortcut on Workspace (SC-00), Organization Profile (OR-01), and Profile (PR-01). Messages uses the same shared callback. If native MLS is unavailable, the shortcut remains hidden.
4. Updated the three registry action dispositions from `not_wired` to `tested`, with existing named widget callback-dispatch tests. No endpoint, API contract, room-creation implementation, or visual design was invented or changed.

## Acceptance criteria

- [x] OR-01 handler fails closed when session user ID is unavailable.
- [x] Shared add callback uses the existing native MLS creation/invite flow and is gated by native MLS readiness.
- [x] SC-00, OR-01 and PR-01 host callbacks are connected to the same action.
- [x] Existing named widget tests are mapped in the required screen registry.
- [ ] `flutter analyze`, `flutter test`, Engine B `npm test`, Android/iOS validation, OpenMLS FRB and exact-SHA acceptance gate: **pending on final commit SHA**.
- [ ] Product coverage for all 39 required screen/contract records: **NOT ACCEPTED** until the final artifact is reviewed and every record is complete.

## CI findings that prompted the repair

On prior exact SHA `05495c5068331c77263cb717e76cf2d631d4cd64`, repository integrity and recovered P0 validation passed. Flutter mobile and iOS analysis failed on the same nullable `_session.userId` argument in the new OR-01 purge handler; downstream widget tests/builds were skipped. OpenMLS client validation passed all 64 tests; PostgreSQL integration, Rust bridge tests, Rust formatting, RustSec, SBOM, P0 room-list regression and Engine B Node suite passed. These results are prior-SHA evidence only and do not transfer to the final commit.

## Verification status

- Source edits and registry changes prepared through the GitHub App.
- Exact final SHA and Actions runs must be fetched after commit; no final-SHA test result is claimed in this report.
- PR #293 remains Draft/open/unmerged. No merge, deployment, server start, or infrastructure creation.
- WBS v1.1 baseline and weights remain unchanged.

## Five previous tasks

1. Preserve all 39 required mobile screen and API-contract entries.
2. Wire OR-01 member removal through the typed server endpoint and durable MLS purge coordinator.
3. Correct the OR-01 session-identity nullability failure found by Flutter analysis.
4. Reconcile SC-00, OR-01 and PR-01 add-shortcut registry entries against the active host.
5. Reuse the established native MLS room creation/invite path rather than inventing a new API.

## Five next tasks

1. Verify every required GitHub Actions workflow on the exact final SHA, including repository integrity, Flutter mobile, iOS, OpenMLS FRB, recovered P0 and acceptance gate.
2. Download and inspect the final interaction-coverage artifact; reconcile every remaining blocked, incomplete and excluded action without weakening the 39-screen gate.
3. Add an authenticated host-level test for the shared add action if the existing app test harness can initialize real session dependencies safely.
4. Continue with the next source/contract-backed required screen blocker; do not invent D06 notification, SC-05 provider verification, SR-01 search or group routes.
5. Keep PR #293 Draft and unmerged until all 39 required entries and exact-SHA checks are accepted; obtain separate owner instruction before merge.

## Repository paths

- `mobile/lib/app/inone_mobile_app.dart`
- `mobile/interaction_coverage/screen-registry.json`
- `development/reports/2026-12-14-mobile-add-shortcut-integration.md`
- `development/SESSION-LOG.md`
- `docs/continuity/CURRENT-STATE.md`
- `docs/continuity/NEXT-SESSION.md`
