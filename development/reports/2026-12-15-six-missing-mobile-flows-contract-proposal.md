# Beta 1.0 — six missing mobile flows: contract proposal checkpoint

**Date:** 2026-12-15
**Status:** BLOCKED / CONTRACT NOT APPROVED
**WBS:** Beta 1.0 Backend/API and data (25%); Flutter frontend (25%); API↔UI integration (15%); QA/CI/E2E (10%)
**Source PR reviewed:** #293, head `86e916c0ef82ec504ea104c32f93cee6e57308fa`
**Integration base:** live `main` `4cfea42b997424593972171d7c5dcc1434875360`
**Task branch:** `feat/beta1-six-missing-flows-2026-12-15`
**Contract proposal commit:** `117db5ae10b576b4480ac9e816a6a6d65028510b`

## Owner decision

The owner confirmed that all six flows belong to Beta 1.0:
1. CH-02 voice call.
2. CH-02 open linked project.
3. OR-01 edit organization cover.
4. PR-01 edit personal avatar.
5. SC-00 customize workspace modules.
6. SC-00 see all activity.

This confirms scope only. Endpoint shapes, data model, call mode, permissions and activity event taxonomy remain unapproved. The proposal is explicitly marked NOT APPROVED; no product source, schema or workflow has been changed.

## Source findings on live main

- Active Flutter chat-thread screen has optional `onCall` and `onViewProject` callbacks. Its header model contains project title/subtitle only; no stable project ID was found.
- Active organization profile screen has an `onEditCover` callback.
- Active profile screen has an `onEditAvatar` callback.
- Active Workspace screen has `onCustomize` and `onSeeAll` callbacks.
- Existing `POST /files` supports personal `avatar` uploads and room-scoped files; existing `/rooms/:id/appearance` and `/rooms/:id/assets` are group-only. No organization cover association API was found.
- Existing D06 notifications are separate from a general activity timeline. The D06 contract's initial producer scope is room-message activity only.
- No call-session/WebRTC signaling routes or project read domain/routes were found in the current canonical Engine B route source.

## Deliverable

Added `mobile/API-CONTRACT-PROPOSAL-SIX-FLOWS-BETA-1.md` with proposed behavior, route shapes, authorization boundaries, persistence/lifecycle notes, security requirements and test gates for all six flows.

## Acceptance criteria and status

| Criterion | Status |
|---|---|
| Owner confirms six features are Beta 1.0 scope | PASS |
| Existing Flutter entry points and canonical backend source inspected | PASS |
| Proposed API contract documented separately from approved contracts | PASS |
| Contract semantics approved by owner | BLOCKED |
| Backend routes/schema/migrations implemented | NOT RUN |
| Typed Flutter repositories and host navigation implemented | NOT RUN |
| Widget/backend/PostgreSQL/security tests executed | NOT RUN |
| Exact-SHA GitHub Actions executed | NOT RUN |
| Android/iOS runtime acceptance | NOT RUN |
| Product acceptance | NOT ACCEPTED |

## Decisions required

Please review section 8 of the proposal and approve or amend:
- Audio-only 1:1 WebRTC calls; no video/group calls.
- Read-only project overview with a new stable project entity and explicit room-project association; CRM remains Beta 2.0.
- Organization cover editable by owner/admin.
- Current account may set/remove its own avatar.
- Workspace module order/visibility persists across devices; Messages and Profile are mandatory.
- Activity is a separate timeline from Notifications with the proposed allowlisted event taxonomy.

No unapproved API route will be implemented. No infrastructure/paid TURN service will be provisioned. No server will be started or deployed.

## Five previous tasks

1. Reconcile mobile screen inventory and required actions.
2. Inspect current chat, organization, profile and Workspace widget entry points.
3. Verify current file upload pipeline and room-only appearance API.
4. Distinguish D06 notification inbox from the requested activity timeline.
5. Inspect current Engine B route source for call and project contracts.

## Five next tasks

1. Obtain owner approval/amendments for the six proposed API contracts.
2. If approved, create a sequenced implementation plan with schema migration ownership and exact backend/mobile file paths.
3. Implement backend data model, authorization and routes first, with PostgreSQL and in-memory parity.
4. Implement typed Flutter DTO/repositories and connect the existing callbacks without changing approved screen design.
5. Run backend, PostgreSQL, Flutter, Android/iOS and exact-SHA integrity workflows; keep Draft and NOT ACCEPTED until all gates pass.

## Links

- Repository: https://github.com/vahe210991-cloud/InOne-chat
- Base: https://github.com/vahe210991-cloud/InOne-chat/commit/4cfea42b997424593972171d7c5dcc1434875360
- Source PR #293: https://github.com/vahe210991-cloud/InOne-chat/pull/293
- Task branch: https://github.com/vahe210991-cloud/InOne-chat/tree/feat/beta1-six-missing-flows-2026-12-15
- Contract proposal: https://github.com/vahe210991-cloud/InOne-chat/blob/feat/beta1-six-missing-flows-2026-12-15/mobile/API-CONTRACT-PROPOSAL-SIX-FLOWS-BETA-1.md

## Exact-SHA CI checkpoint

- First PR-head run group: workflow run `49513187169` plus Flutter/iOS/FRB runs `49513187239`, `49513187164`, `49513187231`.
- Repository change integrity failed because the two newly added Markdown files contained trailing spaces used for hard line breaks. Exact log: https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49513187194/job/152432973539.
- Exact-SHA acceptance gate failed as a consequence of the integrity failure: https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49513187257/job/152432974297.
- P0 room-list regression completed SUCCESS; other applicable backend/Rust/PostgreSQL/Flutter/iOS/FRB/dependency jobs were still in progress at the time of inspection.
- Removed trailing whitespace from both affected Markdown files through GitHub App commits. This is a documentation-only repair. All checks must be re-run on the new final head; the first attempt is not acceptance evidence.
