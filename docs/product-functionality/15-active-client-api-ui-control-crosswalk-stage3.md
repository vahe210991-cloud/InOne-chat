# InOne active Flutter API-to-UI control crosswalk — stage 3

**Status:** IN PROGRESS — source-level active navigation/callback trace  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Primary source:** `mobile/lib/app/inone_mobile_app.dart`

This pass traces the active app shell, its screen constructors, callback wiring and typed repository usage. A callback being present proves a path is wired in source, not that the flow passed runtime/device acceptance.

## 1. Active screen reachability

The active app shell constructs 21 distinct screen classes in its `_buildScreen()` switch (including the shared loading/error screen). The current screen source tree contains 34 screen files. The difference must not be treated as 13 defects automatically: some files are supporting, nested, obsolete or intentionally not routed. Each needs an explicit classification.

Active screen classes found in the app-shell switch:

- Login, login waiting, email registration, email code, create account.
- Recovery start, new password, not-you/recovery cancellation.
- Logout.
- Platform request list, request details, request decision.
- Organization list, leave organization, organization profile.
- Workspace, system status.
- Messages, chat thread, profile.
- Shared loading/error.

The active shell source is `mobile/lib/app/inone_mobile_app.dart`, `_buildScreen()` beginning around line 3188.

## 2. Screen → callback → domain operation

| Active screen | Reachable control/callback | App-shell operation | API/repository/native mapping | Audit result |
|---|---|---|---|---|
| Login | Submit | `_login` | `POST /login` through `InOneSession`; session adoption then native bridge | WIRED |
| Login | Google / Apple | `onProvider` returns explicit blocked failure | Backend provider routes exist; native proof callback is not wired | BLOCKED |
| Login | Forgot password | switches to `recoveryStart` | Recovery screens and session methods below | WIRED |
| Login | Register | switches to `registerEmail` | `POST /register/email` | WIRED |
| Login waiting | Recheck / Not me | `_recheckWaitingLogin` / `notYou` | Existing-device approval polling and recovery cancellation; exact endpoint/control submap still required | PARTIAL |
| Recovery start | Submit | `_startRecovery` | `POST /recovery/start` | WIRED |
| Recovery password | Submit | `_completeRecovery` | `POST /recovery/complete` | WIRED |
| Not-you | Submit | `_cancelRecoveryByCode` | `POST /recovery/cancel-by-code` | WIRED |
| Email registration | Submit | `_startEmailRegistration` | `POST /register/email` | WIRED |
| Email code | Confirm / resend | `_confirmEmailRegistration` / registration resend | `POST /register/email/confirm` | WIRED |
| Create account | Submit | `_createAccount` | `POST /register`; session is adopted after registration | WIRED |
| Platform request list | Open request | `_openAdminRequest` | `GET /org-requests/:id` | WIRED |
| Platform request details | Open document / decide | `_openAdminDocument` / decision screen | `GET /org-requests/:id/documents/:id`, `POST /org-requests/:id/decision` | WIRED |
| Workspace | Messages tile | switch to messages | loads MLS room list | WIRED |
| Workspace | Organization tile | `_openOrganization` | `GET /orgs/mine`, member/profile data | WIRED |
| Workspace | Profile tile | switch to profile | profile already loaded | WIRED |
| Workspace | System status tile | `_loadSystemStatus` | `GET /config/public` through `publicConfig` | PARTIAL |
| Workspace | Notifications / Customize / See all / Add | callbacks are `null` | no active operation | NOT WIRED |
| Organization profile | Add member / change role | callbacks are conditionally wired | `POST /orgs/:id/members`, `POST /orgs/:id/members/:id/role` | PARTIAL |
| Organization profile | Edit cover / Add shortcut / Remove member | callbacks are `null` | Backend has broader organization/asset operations | NOT WIRED |
| Messages | Open chat | `_openMlsChat` | MLS history/sync/local persistence | WIRED |
| Messages | Search | `_discoverPublicRooms` | `GET /rooms/search`, `POST /rooms/:id/join`; this is public-room discovery, not people search | WIRED, DIFFERENT SEARCH DOMAIN |
| Messages | Add | `_createMlsRoomAndInvite` when native MLS session exists | `POST /rooms` plus MLS Commit/KeyPackage/Welcome flow | WIRED, ROOM-BASED |
| Messages | Unread counts | `unreadCountsAvailable: false` | unread indicator path disabled | UI PARTIAL |
| Chat thread | Send | `_sendMlsMessage` | MLS encrypted message transport | WIRED |
| Chat thread | Attach / download | `_pickAndSendMlsAttachment` / `_downloadMlsAttachment` | file reservation, signed object transfer and MLS attachment manifest | WIRED |
| Chat thread | More | `_showMlsRoomDetails` | room details/member/settings repositories and MLS membership | PARTIAL; sub-action map needed |
| Profile | Locale | `_chooseLocale` | `PATCH /profile/locale` | WIRED |
| Profile | Devices and security | `_showDeviceManagement` | `GET /devices/mine`, `DELETE /devices/:id` | WIRED |
| Profile | Platform requests | `_openAdminRequests` when role permits | `GET /org-requests` | WIRED |
| Profile | Edit avatar | callback is `null` | no active profile/avatar edit path | NOT WIRED |
| Profile | Logout | logout screen / `_logout` | `POST /logout` and native session cleanup | WIRED |

## 3. Typed repository call-site audit

Source: `mobile/lib/core/data/inone_repositories.dart`.

The repository contains 40 functional methods (excluding its constructor). The active app shell directly references 31 of them. The following repository methods were not found as direct `_repositories.<method>()` calls in the current app-shell source:

- `acknowledgeOrganizationPurge`
- `confirmOrganizationPurgeMls`
- `delegatedOrganizationPurges`
- `get`
- `health`
- `initiatedOrganizationPurges`
- `loginApprovals`
- `pendingOrganizationPurges`
- `readiness`

These are **not automatically dead code**: some lifecycle operations are orchestrated through `InOneSession`, the native bridge or another service; some are generic/system helpers. The next pass must prove each alternate caller or mark it unused/unreachable. Do not create duplicate UI merely to consume a helper method.

## 4. Backend API operations with no active app-shell caller established

The current active app-shell/repository/session source pass does not establish an active UI caller for:

- `GET /users/search` — active Messages Search opens public-room discovery, not people search.
- Backup email start/confirm/remove.
- Phone association/confirmation.
- PIN set/remove.
- Email/biometric step-up challenge/confirmation.
- Provider linking/unlinking and Google/Apple sign-in callback.
- General profile editing (beyond profile read and locale update).
- DirectConversation API (no dedicated current route/store operation established).
- In-app notification center (screen file exists but not in active screen switch).
- Message edit/redact as a reachable chat-thread control.
- Full invite creation/list/revoke and some room moderation actions; distinguish actions reachable through the More dialog from actions with no visible control.
- Several account/device signing-key and cleanup APIs, which may be native lifecycle operations rather than ordinary user screens.

This is a no-caller finding for the active source paths inspected, not proof that no call exists anywhere in native Rust, test harnesses or legacy code. Each route requires a repository-wide/native cross-check.

## 5. UI affordances that are explicitly disabled in the active shell

| UI affordance | Active shell evidence | Consequence |
|---|---|---|
| Google / Apple login | provider callback returns blocked failure message | Backend capability cannot be used from current login UI |
| Workspace notifications | `onNotifications: null` | No workspace notification-center entry |
| Workspace customization | `onCustomize: null` | No active customization action |
| Workspace See All | `onSeeAll: null` | No active activity-list entry |
| Workspace Add | `onAdd: null` | No workspace-level add action |
| Organization cover edit | `onEditCover: null` | No cover-edit action |
| Organization add shortcut | `onAdd: null` | No generic add shortcut |
| Organization remove member | `onRemoveMember: null` | Removal not exposed from this screen |
| Profile avatar edit | `onEditAvatar: null` | No avatar-edit action |
| Messages unread counts | `unreadCountsAvailable: false` | No unread-count indicators on this path |

## 6. Important distinctions for UX/UI requirements

1. **A screen file is not a reachable screen.** Only constructors reachable from the active shell count as current navigation.
2. **A backend endpoint is not a user-facing feature.** System, protocol, worker and security operations may be intentionally headless; document their operator/system surface.
3. **A callback is not a complete UX flow.** For every active callback, still specify loading, empty, success, retry, validation, permission-denied and offline states.
4. **Search is domain-specific.** Public-room discovery must not be documented as people/contact search.
5. **Room-based MLS messaging is not DirectConversation.** Keep the architecture distinction until a dedicated service/backing model is proven.
6. **Disabled callbacks are not implemented controls.** Record them as not wired even if the widget supports a slot for the action.
7. **Platform parity remains unverified.** This source pass primarily traces the current Flutter host; iOS, Android and Web behavior must be validated independently.

## 7. Next pass

- [ ] Trace all 40 repository methods to exact app-shell or lifecycle caller, screen/control and endpoint.
- [ ] Trace all 40 native bridge methods to Rust exported functions, API transport, tests and user/system trigger.
- [ ] Trace all 128 backend method/path pairs to client callers or an explicit SYSTEM/API_ONLY classification.
- [ ] Read each screen widget's full callback and state model; specify loading/empty/error/success/disabled states.
- [ ] Verify notification, profile edit, people search, first-contact Accept/Block, account security settings and CRM navigation gaps.
- [ ] Audit Web build target and platform-specific capability differences.
- [ ] Run Flutter analyze/tests and native bridge tests at the exact PR SHA; no test result is claimed here.

**Conclusion:** this pass has traced the active app-shell navigation and major callback chains. It is a source-level UI wiring audit, not a final UX/UI specification or runtime acceptance.

## Stage 4 native bridge cross-reference

The 40-method Flutter-to-Rust MLS bridge and its lifecycle/system operations are mapped in [16-flutter-rust-bridge-crosswalk-stage4.md](16-flutter-rust-bridge-crosswalk-stage4.md). Active UI triggers remain in this document; the bridge crosswalk distinguishes user-triggered message/room/attachment actions from headless session, outbox, sync and purge operations.

## Stage 13 platform parity cross-reference

The platform/runtime matrix is in [25-platform-support-runtime-matrix-stage13.md](25-platform-support-runtime-matrix-stage13.md). Android and iOS have native build pipelines; Web lacks a generator target and native MLS bridge implementation, so controls must be marked platform-unavailable until GAP-030 is resolved.
