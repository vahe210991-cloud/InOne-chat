# InOne UI and screen inventory

**Status:** IN PROGRESS  
**Primary sources:** `mobile/lib/ui_dart_source/`, `mobile/lib/app/inone_mobile_app.dart`, `mobile/API-CONTRACTS-BETA-1.md`

## Current Flutter UI source paths

The source tree contains 46 Dart files under `mobile/lib/ui_dart_source/`: 35 screen files and 11 shared model/theme/widget/entry-point files. The active app shell/wiring is in `mobile/lib/app/inone_mobile_app.dart`.

### Stable screen groups from the current API contract

| Screen group | IDs | Declared purpose | Initial status |
|---|---|---|---|
| Main/navigation | SC-00 | Menu/navigation and role-gated entries | PARTIAL |
| Authentication | SC-01–SC-12 | Login, registration, provider identity, recovery, new-device approval, logout | PARTIAL |
| Organization requests | RQ-01–RQ-04 | Submit request, upload docs, list/details | PARTIAL |
| Platform administration | PS-01–PS-03 | Review queue, request details, owner decision | PARTIAL |
| People search | SR-01 | Search users by nickname | ACTIVE Flutter screen; typed API integration connected |
| Notifications/system | ST-01–ST-03 | Push settings, system status, global banners/states | PARTIAL |
| Chats | CH-01–CH-02 | Room/chat list, conversation history and encrypted messaging | PARTIAL / MLS gated |
| Groups | GR-01, GR-02, GR-04 | Search/join/create/manage group and permissions | PARTIAL |
| Organizations | OR-01 | Members, roles, settings, links and logs | PARTIAL |
| Profile/devices | PR-01 | Profile, locale and device management | PARTIAL |

The API contract also contains screen-specific operation matrices and explicit client-only/blocked/future notes. This inventory must be reconciled against the current actual widget/screen files, not assumed from the contract alone.

## Screen files discovered in current mobile UI tree

- Admin: `ps01_requests_admin_screen.dart`, `ps02_request_admin_details_screen.dart`, `ps03_request_decision_screen.dart`
- Auth: `sc01_login_screen.dart`, `sc02_register_email_screen.dart`, `sc03_email_code_screen.dart`, `sc04_create_account_screen.dart`, `sc06_provider_nickname_screen.dart`, `sc07_recovery_start_screen.dart`, `sc08_recovery_confirm_screen.dart`, `sc09_new_password_screen.dart`, `sc10_not_you_screen.dart`, `sc11_login_waiting_screen.dart`, `sc12_logout_screen.dart`
- Main: `inone_people_search_screen.dart`, `inone_chat_thread_screen.dart`, `inone_deal_detail_screen.dart`, `inone_deals_board_screen.dart`, `inone_empty_states_screen.dart`, `inone_leads_screen.dart`, `inone_leave_organization_screen.dart`, `inone_loading_error_screen.dart`, `inone_messages_screen.dart`, `inone_my_organizations_screen.dart`, `inone_notifications_screen.dart`, `inone_org_profile_screen.dart`, `inone_profile_screen.dart`, `inone_workspace_screen.dart`
- Organization requests: `rq01_new_request_screen.dart`, `rq02_request_documents_screen.dart`, `rq03_my_requests_screen.dart`, `rq04_request_details_screen.dart`
- Settings: `st01_notifications_settings_screen.dart`, `st02_system_status_screen.dart`, `st03_banners_states_screen.dart`

## Active UI gaps confirmed in the current source pass

- **People search:** SR-01 is now an active Flutter screen reachable from the Workspace module grid. It uses the typed `GET /users/search?nickname=...` contract, validates the exact public result fields, and renders loading/found/not-found/rate-limit/error states. The result action reuses the existing native MLS room/invite flow and is disabled when native MLS is unavailable. The Messages search callback remains public-room discovery.
- **First-contact Accept/Block:** no contact acceptance or user-block controls were found in the active messages screen, chat-thread screen or app shell. The owner-defined behavior remains a missing API + UI workflow.
- **Google/Apple login:** backend provider-auth routes exist, but the active app shell explicitly displays that Google/Apple login is blocked because native provider verification is not connected.
- **DirectConversation:** the active chat UI is backed by rooms/MLS in the current app flow; the Add action creates a server room and invites a user through native MLS. The dedicated DirectConversation schema has no confirmed active service/API integration in the first pass.
- **Notification center:** a notification screen file exists but is not referenced by the active app shell. Push registration/receive/open routing exists, but a reachable in-app notification center is not confirmed.
- **Unread indicators:** the active Messages screen is constructed with `unreadCountsAvailable: false`; the UI does not currently expose unread-count indicators through this path.
- **CRM screens:** Leads, Deals Board and Deal Detail Dart screen files exist, but the active app shell does not reference these screen classes. Beta 2.0 WBS classifies CRM as planned; no live CRM API integration is confirmed.
- **Workspace shortcuts:** the active workspace exposes Messages, Organization, Profile and System status only. Notification/customize/add callbacks are passed as `null`; do not count those actions as available.
- **Profile editing:** current profile screen is a menu and not a verified general profile-edit workflow.
- **Profile:** current profile screen is present, but a complete profile-edit workflow is not established by the active app/API contract.

## Legacy HTML/UI reference inventory

- The retained HTML-first UI archive under `мусорный ящик/HTML-архив/mobile-assets/ui-approval/` contains a 24-screen manifest, platform screenshots, loading/error/empty states, design token CSS and WOFF2 fonts including Armenian glyph coverage.
- The legacy Flutter host/bridge and screen catalog are under `мусорный ящик/HTML-архив/mobile-legacy-host/lib/`, not the current production `mobile/lib/` tree.
- This archive is reference/provenance material. It must not be treated as the current production UI or reactivated as WebView without explicit approval.
- Existing `scripts/audit-screen-api-contracts.mjs` points to obsolete locations for these files and has only a limited hard-coded route-evidence map. See [client/native inventory](09-client-and-native-function-inventory.md).

## Cross-platform evidence still required

- The canonical production source is Flutter mobile; current iOS and Android platform folders exist.
- A Web target must be verified independently: Flutter Web build configuration, browser-specific storage/auth constraints, file picker, push support, WebRTC support, and routing/deep-link behavior.
- Root-level calendar screen files exist but are not in the listed mobile production screen groups. Their provenance, product ownership and Beta 2.0 boundary must be reconciled.
- The historical HTML/Ui.zip material must not be treated as active production UI without asset-bundle and runtime evidence.
- For every screen, record entry points, controls, API calls, callbacks, states, errors, role visibility, localization and test coverage.

## Automated interaction registry and coverage gate (2026-12-13)

- Machine-readable screen inventory: [mobile/interaction_coverage/screen-registry.json](../../mobile/interaction_coverage/screen-registry.json).
- The registry lists all 35 current Flutter screen-source files and four remaining contract-only screen/flow entries. It separates required Beta 1.0 screens, shared state components, Beta 2.0 CRM placeholders and explicit no-source blockers. Unknown or unconfirmed stable IDs are not fabricated.
- `mobile/tool/audit_interaction_coverage.mjs` discovers callback-bearing source lines, checks each mapped action's expected behavior and named executable test, and emits JSON + Markdown coverage reports.
- `flutter-mobile.yml` runs the audit with `--enforce` and uploads the report even when the gate fails. A required screen cannot be marked covered if an actionable callback is unmapped or has no named behavior test.
- Current registry has 39 records: 34 source files plus five contract-only entries. It has 34 required Beta 1.0 screen/flow entries (29 required source files plus five no-source blockers) and five out-of-scope shared/Beta 2.0 source entries. It maps 119 callback occurrences across the 29 required source files to 119 action contracts and 74 widget behavior tests across five test files. This is static mapping evidence only; execution remains pending.
- The report is expected to remain INCOMPLETE until all required screens and actions have executable behavior coverage. A test that only finds a button is not accepted as behavior coverage.


### Interaction coverage checkpoint (2026-12-13, continued)

- **Contract-only blockers:** SC-05 native provider verification, SR-01 people search, GR-01 group search/join, GR-02 group create/manage and GR-04 group permissions have no current Flutter screen source. They remain required and BLOCKED; do not add speculative routes.
- **Host integration blockers:** D06 has no approved notification-feed API contract; ST-01 push settings and ST-03 banner catalog are not routed from the active app shell; OR-01 leave remains disabled because full multi-device purge is not ready. These states are explicit in the registry and prevent full acceptance.
- Optional callbacks passed as null by the active host are recorded as not wired and do not count as available features.


- Registry contains 39 entries: 34 Flutter source files plus five API-only screen groups; 34 are required Beta 1.0 entries and five are shared/Beta 2.0 exclusions.
- 119 callback occurrences across 29 required source files have explicit dispositions: 94 tested, 13 not wired and 12 blocked. The 74 widget tests are authored behavior tests; execution remains pending.
- `inone_notifications_screen.dart` identifies itself as Screen 06 / D06 but has no matching notification-feed screen/API mapping in `mobile/API-CONTRACTS-BETA-1.md`. It is kept visible as **BLOCKED**, not incorrectly assigned ST-01 (device push settings). Owner must confirm whether D06 is in Beta 1.0 scope and provide its approved screen/API contract or explicitly exclude it.
- The fail-closed audit treats required screens with blocked integrations, API-only contracts, not-wired actions or blocked routes as incomplete even when their visible callbacks have tests.
- Exact-SHA Flutter/Node/Engine CI and actual widget-test execution are still pending; static source/test-name preflight is not acceptance.


- Audit integrity follow-up: duplicate screen IDs are now flagged by the Node audit; callback coverage rows use exact callback occurrence offsets. The redundant duplicate interaction test file was removed; the canonical suite remains 74 tests across five files.
- Exact-head CI checkpoint SHA `124fe344e3c7bb4546247147f59ac5819fbee97b`: Flutter mobile, iOS and FRB workflows queued; exact-SHA gate and P0 validation cancelled before steps. No green CI or test execution is claimed. D06 remains BLOCKED.


- Latest interaction registry status: 39 entries / 34 required / 5 shared or Beta 2.0 exclusions; 119 callback dispositions (94 tested, 13 not wired, 12 blocked); 74 authored widget tests. Exact-head CI at code SHA `a9347602aa8dc2c6a012364b18f411f3e4343ad0` is queued (Flutter mobile #49140030232, iOS #49140030126, FRB #49140030099, P0 #49140030087; exact gate #49140030100). No green result or runtime acceptance is claimed.


### Active-host reachability and API-only blockers (2026-12-13)

- Registry now has 39 entries: 34 current Flutter source files plus 5 required API-only screen groups. Required Beta 1.0 entries total 34: 29 source-backed screens and 5 API-only groups. Five shared/Beta 2.0/reference files are non-required.
- 119 callback occurrences have 119 action contracts: 94 tested, 13 not wired in the active host, 3 blocked by the organization purge gate, and 9 blocked by missing host route/API contract. 74 widget behavior tests exist; every referenced named test is present.
- API-only blockers: SC-05 native provider verification; SR-01 people search; GR-01 group search/join; GR-02 group create/manage; GR-04 group permissions. These require implementation or explicit owner-approved exclusion; no route is invented.
- D06 notification feed is BLOCKED_NO_API_CONTRACT. SCREEN-195 leave organization is BLOCKED_PURGE_GATE. ST-01 and ST-03 are BLOCKED_NOT_ROUTED. Thirteen callbacks are not wired in InOneMobileApp. These dispositions fail full-screen readiness.
- Source callback mapping preflight is 119/119 with zero unmapped occurrences; this is not executed test evidence. Exact-SHA CI and test execution remain pending.

## Release scope clarification — owner decision (2026-12-13)

**All screens in this inventory are included in the release.** This includes CRM screens, shared/empty/loading/error states and API-only screen/flow requirements. Labels such as Beta 2.0, shared or API-only describe implementation grouping only; they are not release exclusions. Every registry entry must remain `required: true` until its real behavior is implemented and verified. Missing source files, routes, host wiring or API contracts are release blockers, not grounds to mark the screen out of scope.

Machine-readable release registry: `mobile/interaction_coverage/screen-registry.json` (39 entries; all 39 required).
