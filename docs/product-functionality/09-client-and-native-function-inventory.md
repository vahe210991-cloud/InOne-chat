# InOne client, repository and native bridge function inventory

**Status:** IN PROGRESS  
**Source SHA:** `424a27479b575b9bd266c0a61fb1d151ea2f5f23`

This inventory captures public client-layer operations so backend APIs are not mistaken for the entire product surface. A method is not automatically a screen or a user feature: methods may be infrastructure, shared state, or protocol plumbing.

## 1. Typed Flutter repository layer

Source: `mobile/lib/core/data/inone_repositories.dart`

The current repository class exposes 40 methods:

| Group | Methods |
|---|---|
| Health/config | `health`, `readiness`, `publicConfig`, `get` |
| Profile/locale | `profile`, `updateLocale` |
| Organization membership | `myOrganizations`, `organizationMembers`, `addOrganizationMember`, `updateOrganizationMemberRole`, `leaveOrganization` |
| Organization purge | `initiatedOrganizationPurges`, `delegatedOrganizationPurges`, `pendingOrganizationPurges`, `confirmOrganizationPurgeMls`, `acknowledgeOrganizationPurge` |
| Organization settings/audit | `organizationSettings`, `updateOrganizationSetting`, `organizationSettingsLog`, `organizationAdminLog` |
| Organization links | `organizationLinks`, `proposeOrganizationLink`, `actOnOrganizationLink` |
| Devices | `myDevices`, `revokeDevice` |
| Rooms/groups | `myRooms`, `searchPublicRooms`, `joinPublicRoom`, `roomDetails`, `updateRoomSettings`, `updateRoomMemberCapabilities`, `updateRoomMemberRole`, `roomJoinRequests`, `rejectRoomJoinRequest`, `markRoomRead` |
| Login approvals | `loginApprovals` |
| Organization requests | `organizationRequests`, `organizationRequest`, `downloadOrganizationRequestDocument`, `decideOrganizationRequest` |

**Finding:** the typed repository has no corresponding methods for several backend capabilities, including general profile editing, user search, room creation, full invite management, message send/read transport, provider login callbacks, phone/backup email management, push registration and most key-management operations. Some of these are handled by `InOneSession`, the native bridge or UI-local flows; each must be mapped before classifying as missing.

## 2. Session and account orchestration layer

Source: `mobile/lib/core/session/inone_session.dart`

Public functional operations identified:

- Session lifecycle: `initialize`, `login`, `logout`, `adoptMlsSession`.
- Account and locale: `setLocale`, `startEmailRegistration`, `confirmEmailRegistration`, `registerAccount`.
- Recovery: `startRecovery`, `confirmRecoveryLink`, `cancelRecoveryByCode`, `completeRecovery`.
- Security identity: `cleanupSigningKeyIdForCurrentDevice`.
- HTTP transport: `request`, `download`.
- MLS session/recovery: `mlsRoomRecoveryStatus`, `syncMlsMessages`, `mlsMessagesForRoom`, `loadMlsRoomHistory`, `localMlsRoomIds`, `mlsUndecryptableEvents`.
- MLS room/key/member: `createMlsRoom`, `ensureMlsKeyPackages`, `inviteMlsMember`, `approveMlsJoinRequest`, `cancelMlsInvite`, `removeMlsMember`, `mlsLocalEpoch`, `mlsMembersOf`.
- MLS message/attachment: `sendMlsText`, `enqueueMlsText`, `sendMlsAttachment`, `downloadMlsAttachment`, `pendingMlsMessages`, `pendingMlsOutbox`, `acknowledgeMlsMessages`, `flushMlsOutbox`, `mlsOutboxLength`.
- MLS device revocation: `revokeMlsDevice`, `removeRevokedMlsDevices`, `mlsQuarantinedCommitReason`.
- Organization purge: `stagePendingOrganizationPurges`, `acknowledgeOrganizationPurges`, `stageRevokedDeviceOrganizationPurges`, `acknowledgeRevokedDeviceOrganizationPurges`.

Private helpers also implement serialized initialization/login/logout/refresh, token rotation, native session invalidation, session adoption, locale synchronization, and purge state persistence. These are system functions, not separate UI screens.

## 3. Native MLS bridge contract

Source: `mobile/lib/core/mls/mls_session_bridge.dart`

The bridge contract exposes 40 methods:

- Open/resume/close native session.
- Access-token snapshot and native refresh.
- Device cleanup public key and challenge signing.
- Ensure KeyPackages.
- Create room, invite, approve join request and cancel invite.
- Read room recovery status, undecryptable events and quarantined Commit reason.
- Send text and idempotent text; enqueue text.
- Send and download attachments, including idempotent attachment send.
- Sync incoming messages; list pending incoming; list room messages and local room IDs.
- Acknowledge incoming events.
- Read/flush outbox and get outbox length.
- Read local epoch and member list.
- Remove member and revoke device.
- Stage/acknowledge normal organization purges.
- Stage/acknowledge revoked-device organization purges.
- Remove revoked devices.
- Purge local session, logout and close.

Implementation adapter: `mobile/lib/core/mls/rust_mls_session_bridge.dart`. Native implementation is backed by the canonical Engine B Rust crate declared in `mobile/rust/Cargo.toml`.

## 4. Active app-shell orchestration

Source: `mobile/lib/app/inone_mobile_app.dart` (3,543 lines at the audit SHA).

The app shell contains flows for:

- Startup, secure session restoration and pre-login document cleanup.
- Login, email registration, recovery and logout.
- New-device approval waiting/polling.
- Authenticated data loading and role-aware platform request queue.
- Organization request details, document viewing and owner decisions.
- Push registration/receive/open routing.
- Public-room search, join, room creation and invitee selection.
- MLS room list, history sync, durable persistence/read-marker coordination, text send, attachment send/download.
- Room member role/capability management, join-request moderation and member removal.
- Organization selection, members, role changes, settings, links, logs and leave/purge.
- Device inventory and revocation.
- Locale selection and recovery deep links.
- Startup/resume/push organization-purge lifecycle barrier.

This is an orchestration map, not a confirmation that every action is reachable, visually complete, localized or accepted on device. Each action must be mapped to a specific widget/control and the related API/bridge method.

## 5. Legacy screen bridge and inventory tooling

The current tree contains a legacy HTML-first UI archive at `мусорный ящик/HTML-архив/`, including a 24-screen manifest and legacy Flutter host/bridge files under `mobile-legacy-host/lib/`.

The current `scripts/audit-screen-api-contracts.mjs` still reads old paths:
- `mobile/assets/ui-approval/screen-manifest.json`
- `mobile/lib/claude_screen_catalog.dart`
- `mobile/lib/claude_ui_bridge.dart`

Those paths are not present in the current `main` tree; the corresponding legacy artifacts are under `мусорный ящик/HTML-архив/`. The script's route-evidence map is also a limited allowlist, not a complete backend route parser. Its generated output file is not present on current main.

**Conclusion:** the old generator must not be treated as a current complete API/UI coverage report. It needs a separately reviewed migration or replacement after the function inventory is stable. Do not silently move or reactivate legacy WebView UI.

## 6. Stage 3 active app-shell reconciliation

See [15 — Active client API/UI control crosswalk](15-active-client-api-ui-control-crosswalk-stage3.md) for the active screen and callback map. The current app shell constructs 21 distinct screen classes and directly calls 31 of the 40 typed repository methods. Nine repository methods have no direct app-shell call and require alternate-caller/lifecycle or unused-method disposition. This is not proof of dead code.

## 7. Stage 4 Rust bridge cross-reference

The 40-method Dart interface to Rust export map, FRB generation/contract checks, internal control-store API and Rust test inventory are recorded in [16 — Flutter/Rust MLS bridge crosswalk](16-flutter-rust-bridge-crosswalk-stage4.md). All 40 interface methods have a source-level adapter and Rust API target. Exact-SHA generated binding/build/test/runtime proof remains outstanding.

## 8. Reconciliation required

- Map all 40 typed repository methods to exact API operations and screen IDs.
- Map each public `InOneSession` operation to UI action, repository, API or native bridge.
- Verify all 40 bridge mappings against generated FRB exports; map each method to exact Rust/Flutter tests and exact-SHA runtime results.
- Map app-shell callbacks to actual widget/control entry points.
- Identify API routes with no client caller and client operations with no current backend route.
- Identify client methods with no reachable UI and UI actions that call generic `request` without a typed repository.
- Confirm iOS, Android and Web capability differences.
- Preserve the legacy archive as reference-only unless owner explicitly approves a migration.
