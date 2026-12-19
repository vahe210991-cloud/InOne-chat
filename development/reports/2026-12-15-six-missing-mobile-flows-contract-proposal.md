# Beta 1.0 — six missing mobile flows: contract proposal checkpoint

**Date:** 2026-12-15
**Status:** CONTRACT APPROVED / IMPLEMENTATION IN PROGRESS
**WBS:** Beta 1.0 Backend/API and data (25%); Flutter frontend (25%); API↔UI integration (15%); QA/CI/E2E (10%)
**Source PR reviewed:** #293, head `86e916c0ef82ec504ea104c32f93cee6e57308fa`
**Integration base:** live `main` `4cfea42b997424593972171d7c5dcc1434875360`
**Task branch:** `feat/beta1-six-missing-flows-2026-12-15`
**Contract proposal commit:** `117db5ae10b576b4480ac9e816a6a6d65028510b`

## Owner decision

The owner confirmed that all six flows belong to Beta 1.0 and explicitly approved all six proposed defaults in section 8 of the contract proposal:
1. CH-02 voice call.
2. CH-02 open linked project.
3. OR-01 edit organization cover.
4. PR-01 edit personal avatar.
5. SC-00 customize workspace modules.
6. SC-00 see all activity.

The approval covers the proposal-level endpoint shapes, project model, audio-only call scope, role permissions and activity taxonomy. Technical implementation and security/CI validation remain outstanding.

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
| Contract semantics approved by owner | PASS |
| Backend routes/schema/migrations implemented | IMPLEMENTED IN BRANCH; CI PENDING |
| Typed Flutter repositories and host navigation implemented | IMPLEMENTED IN BRANCH; FLUTTER CI PENDING |
| Widget/backend/PostgreSQL/security tests executed | TESTS ADDED; CI QUEUED |
| Exact-SHA GitHub Actions executed | QUEUED ON CURRENT HEAD |
| Android/iOS runtime acceptance | NOT RUN |
| Product acceptance | NOT ACCEPTED |

## Approved decisions

Owner approved section 8 on 2026-12-15:
- Audio-only 1:1 WebRTC calls; no video/group calls.
- Read-only project overview with a new stable project entity and explicit room-project association; CRM remains Beta 2.0.
- Organization cover editable by owner/admin.
- Current account may set/remove its own avatar.
- Workspace module order/visibility persists across devices; Messages and Profile are mandatory.
- Activity is a separate timeline from Notifications with the proposed allowlisted event taxonomy.

Implementation proceeds against the approved baseline. Any material contract change requires renewed owner approval. No infrastructure/paid TURN service will be provisioned and no server will be started or deployed without separate authorization.

## Five previous tasks

1. Reconcile mobile screen inventory and required actions.
2. Inspect current chat, organization, profile and Workspace widget entry points.
3. Verify current file upload pipeline and room-only appearance API.
4. Distinguish D06 notification inbox from the requested activity timeline.
5. Inspect current Engine B route source for call and project contracts.

## Five next tasks

1. Poll the current exact-SHA GitHub Actions runs and resolve every backend, migration, lockfile, Flutter and iOS failure.
2. Verify PostgreSQL/in-memory parity for image uploads, workspace preferences, project linking, activity pagination and audio-call concurrency.
3. Run Flutter analyze and widget tests; resolve any native WebRTC plugin or scaffold permission issues.
4. Perform physical Android and iOS audio-call acceptance, including microphone permission, incoming call, network negotiation, mute and hang-up.
5. Keep Draft / NOT ACCEPTED until all exact-head checks, device acceptance and the owner's final product acceptance pass.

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

## Current implementation checkpoint — 2026-12-15

- PR #299 title: `feat(beta1): implement six missing mobile flows`; Draft remains true.
- Current PR head at checkpoint: `79a683ce0f664290e0959846aa96f43d21980495`.
- Migration 0046 and PostgreSQL/in-memory storage methods cover profile avatar, organization cover, Workspace preferences, project persistence/room links, activity events and audio call sessions/signals.
- Backend routes added for the six flows. Call signaling is bounded, rate-limited, role-checked and ephemeral; image uploads enforce JPEG/PNG/WebP signatures and owner/device binding.
- Flutter integration added: image pickers/rendering, Workspace customization dialog, activity timeline with target navigation, read-only project overview, and audio-only WebRTC screen with incoming-call polling.
- Backend tests added in `test/beta1-six-flows.test.js`; route evidence added to `test/api-contract.test.js`. Existing avatar upload fixtures were updated for signature validation.
- Added `flutter_webrtc 1.8.0` and locked the runtime dependency set. Native scaffold generation now adds Android microphone/audio settings permissions and iOS microphone usage text only.
- Latest exact-SHA workflow group is queued on head `79a683ce0f664290e0959846aa96f43d21980495`: run IDs `49522285851`, `49522285853`, `49522285860`, `49522285864`, `49522285865`, `49522285875`, `49522285891`, `49522285940`, `49522285951`, `49522285966`, `49522286019`, `49522286022`. No check is claimed passed at this checkpoint.
- Physical device testing has not been performed. No deployment, server start, TURN provisioning or merge was performed.

## Additional security and persistence review — 2026-12-15

- Activity timeline authorization was tightened in both PostgreSQL and in-memory stores. Historical events are filtered against current room membership, organization membership/status and pending organization-purge barriers before pagination. Added regression coverage for membership revocation in memory and on real PostgreSQL.
- Added PostgreSQL migration assertions for migration 0046 tables/columns, mandatory Workspace modules, module allowlist and organization-only `org_cover` file scope. Corrected the migration's dollar-quoted PL/pgSQL block; canonical schema and migration are aligned.
- Retrieved the earlier RustSec audit artifact from P0 run `49513325612`. The active mobile/MLS lockfiles contain `ecdsa 0.17.0`, flagged by `RUSTSEC-2026-0675` (patched in `0.17.1`). The P-521-specific legacy-fixture findings remain covered by the repository's exact, temporary allowlist; the active lockfiles are not allowlisted.
- Updated `.github/workflows/validate-published-p0.yml` to generate and verify `ecdsa 0.17.1` in all three active Cargo lockfiles, alongside the existing curve25519 remediation. This change only prepares an artifact; the generated lockfiles must still be inspected and committed, and the audit must pass on the resulting exact SHA.
- Current branch head before this report update: `76e98074c72c7134a4e41e019a757997a81fcd8f`. Latest checks were not yet returned for that head. No CI pass is claimed. Android/iOS physical call acceptance and owner product acceptance remain outstanding.

## Revised next actions

1. Poll exact-SHA workflows after the migration/test/security-workflow changes; inspect failures and artifact outputs.
2. Commit verified Cargo.lock upgrades from the P0 remediation artifact and rerun RustSec audit on all active lockfiles.
3. Confirm PostgreSQL migration and activity authorization integration tests pass, then resolve any SQL/runtime regressions.
4. Resolve Flutter analyze/widget/build and iOS build issues; perform physical Android/iOS call acceptance before release-ready status.
5. Keep PR Draft / NOT ACCEPTED until all required exact-head checks pass and the owner completes final acceptance.
