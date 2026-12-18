# SR-01 People Search integration and repository repair — 2026-12-14

## Scope and source of truth

- Screen: SR-01 People Search; all 39 registry entries remain required.
- Contract: authenticated `GET /users/search?nickname=...` from `mobile/API-CONTRACTS-BETA-1.md` and the canonical Engine B server route.
- Server returns only `userId`, `nickname`, `verificationLevel`; invalid nickname is 400, rate limiting is 429, and 404 intentionally conceals both unknown users and users outside the shared-organization/active-link scope.
- No new route, response field, relationship policy or authorization behavior was introduced.

## Implemented on the branch

- Added typed `InOneUserSearchResult` parser and typed `InOneRepositories.searchUsers` method.
- Added the active Flutter People Search screen with nickname validation, loading, not-found, rate-limit, malformed-input and service/network error states.
- Connected the screen from Workspace.
- Result action forwards the exact server-returned user ID to the existing protected native MLS room creation/invite path. The action is disabled when a native MLS session is unavailable.
- Added repository tests and named SR-01 widget interaction tests for navigation, button/keyboard submission, result display, exact user-ID handoff, concealed 404, 429, validation and loading.

## CI failure diagnosis and repair

- Initial SR-01 integration head: `a4ed211ea1a02a5386d3214840e72f05d8822de7`.
- Exact-SHA Flutter analyze failed because `mobile/lib/core/data/inone_repositories.dart` contained a premature class-closing brace followed by a dangling duplicate tail of `searchUsers`. The valid `myRooms()` method and later repository methods were consequently parsed outside the class. This caused cascading type/undefined-method errors.
- Removed the stray class close and duplicate fragment; retained the canonical typed search method and restored `myRooms()` inside `InOneRepositories`.
- Repair commit: `0b5f11be1458679d8b48078a7721edb8f2213549`.
- No API, authorization, native MLS, or product behavior was weakened to satisfy analysis.

## Exact-SHA validation

- Repair head: `0b5f11be1458679d8b48078a7721edb8f2213549`.
- Branch comparison: 170 commits ahead / 0 behind `main` (`4cfea42b997424593972171d7c5dcc1434875360`).
- Repository change integrity run `49281129534`: SUCCESS, including exact-head and diff/workspace checks.
- Recovered P0 run `49281129624`: Backend Node suite, source SBOM, Rust format, P0 room-list regression, dependency lockfile generation and Rust bridge checks completed SUCCESS at last inspection; PostgreSQL, OpenMLS and RustSec jobs were still in progress.
- Flutter mobile run `49281129511`: in progress; analyze and widget tests not yet reached at last inspection.
- OpenMLS FRB run `49281129490`: in progress.
- iOS validation run `49281129679`: in progress.
- Exact-SHA acceptance gate run `49281129491`: in progress.
- No final CI pass is claimed. Results from `a4ed211` do not transfer to the repair SHA.

## Acceptance status and next work

- SR-01 implementation is source/contract-backed; exact-SHA execution remains pending.
- Overall mobile coverage remains NOT ACCEPTED until all 39 required entries have complete executable behavior coverage and all applicable exact-SHA workflows pass.
- PR #293 remains Draft, open and unmerged. No merge, deployment or WBS v1.1 percentage change.
- Next: finish exact-SHA CI, inspect the regenerated interaction-coverage artifact, then choose the next actionable required blocker without inventing missing API contracts or enabling unsafe organization purge.


## Approved UI alignment follow-up — 2026-12-14

- Reworked SR-01 from generic Material widgets to the shared InOne screen system: `InOneScreen.bar`, `InOneField`, `InOneButton`, and `InOneNote`.
- Preserved the approved HTML reference hierarchy and exact visible Russian labels: title, nickname field, Find action, matching user card with verification level and Write action, plus not-found state. Search errors are rendered through the shared screen banner.
- Added a named widget test proving the Write action remains disabled when the host does not provide an active native-MLS callback.
- Code commit: `d6ca310cf3478e9d3b0d4d907b49c7c3ee081673`. The repository repair remains in its parent commit `0b5f11be1458679d8b48078a7721edb8f2213549`.
- Exact-SHA workflows must be rechecked on the final documentation head; previous run results are not transferable.
