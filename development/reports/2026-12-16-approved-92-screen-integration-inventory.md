# Approved 92-screen integration inventory

**Date:** 2026-12-16
**Repository:** `vahe210991-cloud/InOne-chat`
**PR:** #300
**Source:** `InOne-approved-by-group.zip` (18 approved group archives)

## Import checkpoint

- 92 public `InOne*` screen widget classes in 91 screen Dart files.
- Shared models, state, theme, localization and widget support files are imported.
- Sources live under `mobile/lib/approved_ui/inone/`.
- Typed barrel and registry are generated at `mobile/lib/approved_ui/approved_screens.dart` and `approved_screen_registry.dart`.
- The extraction, analyzer and 92-entry registry test passed in the import workflow. This proves source integrity and compilability, not host routing or backend integration.

## Exact overlap with PR #293

The approved bundle contains 33 screens whose source filename matches a screen already registered by PR #293. These are not to be added as duplicate routes. Preserve the existing PR #293 behavior tests and host contracts while reconciling the approved widget implementation with the active host:

| PR #293 ID | Approved widget |
|---|---|
| PS-01 | InOneRequestsAdminScreen |
| PS-02 | InOneRequestAdminDetailsScreen |
| PS-03 | InOneRequestDecisionScreen |
| SC-01 | InOneLoginScreen |
| SC-02 | InOneRegisterEmailScreen |
| SC-03 | InOneEmailCodeScreen |
| SC-04 | InOneCreateAccountScreen |
| SC-06 | InOneProviderNicknameScreen |
| SC-07 | InOneRecoveryStartScreen |
| SC-08 | InOneRecoveryConfirmScreen |
| SC-09 | InOneNewPasswordScreen |
| SC-10 | InOneNotYouScreen |
| SC-11 | InOneLoginWaitingScreen |
| SC-12 | InOneLogoutScreen |
| CH-02 | InOneChatThreadScreen |
| B2-CRM-DEAL-DETAIL | InOneDealDetailScreen |
| B2-CRM-DEALS-BOARD | InOneDealsBoardScreen |
| SHARED-EMPTY-STATES | InOneEmptyStatesScreen |
| SHARED-LOADING-ERROR | InOneLoadingErrorScreen |
| SCREEN-190 | InOneMyOrganizationsScreen |
| D06 | InOneNotificationsScreen |
| OR-01 | InOneOrgProfileScreen |
| PR-01 | InOneProfileScreen |
| SC-00 | InOneWorkspaceScreen |
| CH-01 | InOneMessagesScreen |
| B2-CRM-LEADS | InOneLeadsScreen |
| RQ-01 | InOneNewRequestScreen |
| RQ-02 | InOneRequestDocumentsScreen |
| RQ-03 | InOneMyRequestsScreen |
| RQ-04 | InOneRequestDetailsScreen |
| ST-01 | InOneNotificationsSettingsScreen |
| ST-02 | InOneSystemStatusScreen |
| ST-03 | InOneBannersStatesScreen |

## PR #299 overlap

- `InOneWorkspaceScreen` is also modified by PR #299 and is already in the PR #293 overlap list. Its approved widget, PR #293 interaction contract and PR #299 workspace host changes must be reconciled into one route and one set of callbacks.
- PR #299 adds `InOneAudioCallScreen`, `InOneActivityScreen` and `InOneProjectOverviewScreen`. No widget with those exact class names exists in the approved 92-screen registry. Keep these as separate host-flow screens; do not replace them with a superficially similar approved Calls/Projects screen.

## Related screens requiring semantic review, not automatic deduplication

- PR #293 SCREEN-195 (organization leave) is related to approved `InOneLeaveOrgScreen`, but the filenames and current security/purge responsibilities differ. Keep the purge barrier and physical-device acceptance requirements.
- PR #293 SR-01 (People Search) is related to approved `InOneContactSearchScreen`, but their search scope and typed models differ. Reuse only the authenticated search contract where semantics and authorization match.
- PR #293 GR-01 / GR-02 / GR-04 are related to approved `InOneGroupsScreen`, `InOneNewGroupScreen`, `InOneGroupInfoScreen` and `InOneGroupMembersScreen`. Map each action and permission before selecting a canonical widget.
- PR #293 SC-05 is API-only and has no screen widget in the approved bundle.

These are not counted as exact duplicates until the host behavior and product semantics are reconciled.

## Remaining integration scope

- 59 approved widget classes do not have an exact screen-file match in PR #293.
- The 59 are not all ready for production routing. For each screen, record: route, constructor inputs, callbacks, data model, existing repository/API contract, authorization, loading/error states and named widget tests.
- Use only existing backend routes and typed repository methods. Missing API contracts remain blocked; do not create placeholder endpoints or local-only mutations that look like persisted behavior.
- The owner's instruction to integrate all 92 expands the UI integration backlog, but it does not by itself prove backend readiness for planned Beta 2 features.

## Integration sequence

1. Reconcile the 33 exact overlaps and the PR #299 workspace changes without creating duplicate routes or losing existing interaction tests.
2. Connect approved screens whose required data/actions already have verified typed repositories and backend contracts.
3. Add route/callback tests and named behavior tests with each batch.
4. Keep UI-only, future-scope and API-blocked screens imported but non-activated until their contracts and scope are approved.
5. Re-run the full mobile analyzer, widget suite, interaction coverage audit and exact-SHA CI after each integration batch.

## First host adapter started

- Added `ApprovedDevicesScreenAdapter` under `mobile/lib/approved_ui/host/`.
- It maps the existing authenticated `InOneDevice` DTO into the approved Devices screen model and forwards typed revoke callbacks to the host.
- It does not guess platform metadata. Revoked devices are filtered out because the approved screen currently exposes revoke actions but has no revoked-state representation.
- Added mapping tests for current-device identification, push-registration labels, unlabeled-device fallback and revoked-device exclusion.
- The adapter is deliberately separate from `inone_mobile_app.dart` for now: PR #293 and PR #299 both change that host file. The final route hook will be reconciled after those branches' current checks and integration changes are settled, rather than creating a duplicate/conflicting router edit.

## Second host adapter started: organization journal

- Added `ApprovedOrgJournalScreenAdapter`, which consumes the existing owner/admin-only typed `organizationAdminLog(orgId)` repository contract through an injected loader.
- Maps server audit records into the approved journal screen. Member add/remove/leave map to the Members filter; role changes map to Roles.
- Settings/link/future action types remain visible in All and are not incorrectly classified as Projects. The current API emits no project audit action.
- Loading, retry-on-error, chronological ordering and mapping tests added.
- This is read-only: no client-generated audit records or write actions.

## First route hookup

- Replaced the unused legacy organization-admin-log dialog action with a route to the approved journal screen.
- The route is gated to the selected organization and owner/admin roles; the adapter loads the existing authenticated `organizationAdminLog(orgId)` API.
- Back navigation returns to the organization profile. The existing API authorization remains authoritative.
- This is the first approved screen connected to the active host navigation. Devices remains an adapter-only integration until its confirmation and bulk-revocation contract are reconciled.

## Third host adapter started: organization members and roles

- Added `ApprovedOrgMembersRolesScreenAdapter` and mapper tests on branch `feat/approved-org-members-roles-adapter`.
- Uses the existing authenticated `organizationMembers(orgId)` read contract and maps only its validated `userId` and `role` fields.
- The roster endpoint currently returns no display name, email, invitation state or profile reference. The adapter therefore displays the opaque user ID as the member label and does not fabricate profile data or pending invitations.
- Role selection, search and invitation callbacks are injected by the host; the adapter does not claim those actions are connected.
- The current host role mutation is owner-only and the approved screen exposes role editing for every non-owner row. A route hookup is intentionally blocked until the UI enforces the same owner-only permission and provides a reliable success/failure result from the existing mutation.
- No member-removal API is present in the mobile repository contract inspected for this batch. Removal remains disabled/not implemented rather than being simulated.
- The adapter caches its initial request and provides a real retry action after read failure.

