# InOne API → UI first-pass coverage matrix

**Status:** IN PROGRESS — source-level first pass  
**Baseline:** `main` SHA `424a27479b575b9bd266c0a61fb1d151ea2f5f23`

This matrix connects the current API/backend capabilities to active Flutter UI, typed repositories and native bridges. It is not yet exhaustive at the individual route/action level. The complete API candidate list is in [01-api-functionality.md](01-api-functionality.md); function-level records are in [02-module-functionality.md](02-module-functionality.md).

## 1. Coverage definitions

- `WIRED`: active app control → client operation → backend/native implementation found.
- `PARTIAL`: some UI or integration exists, but a material state/action is missing.
- `API_ONLY`: backend operation exists without a reachable active user interface.
- `UI_ONLY`: screen/component exists but no live backend contract is confirmed.
- `SYSTEM`: background/protocol/operations behavior; no standalone end-user screen expected.
- `BLOCKED`: UI explicitly prevents the flow or required platform integration is missing.
- `PLANNED`: product/architecture document only.

## 2. First-pass matrix

| Function family | Backend/API evidence | Active client evidence | Active UI entry | Coverage |
|---|---|---|---|---|
| Email registration and password login | `/register/email*`, `/register`, `/login`, refresh/logout | `InOneSession`, app auth handlers | SC-01–SC-04, SC-12 | PARTIAL / WIRED |
| Google/Apple identity | provider nonce/verify/register routes | no native provider callback in app; explicit blocked message | Login shell only | BLOCKED |
| New-device login approval | `/approvals`, approve/deny/claim | repository `loginApprovals` exists but app shell does not call it; native connection path supports approval | SC-11 is waiting/new-device flow, not proven as existing-device approval inbox | API_ONLY / PARTIAL |
| Account recovery | start/confirm/cancel/complete routes | `InOneSession` recovery methods and deep-link handler | SC-07–SC-09, SC-10 | WIRED / PARTIAL |
| Backup email, phone, PIN, step-up | backend routes exist | no matching active app-shell calls or typed repository methods found in first pass | No active settings screen confirmed | API_ONLY |
| Own profile and locale | `GET /profile`, `PATCH /profile/locale` | repository methods `profile`, `updateLocale` | PR-01 profile menu / locale dialog | PARTIAL (read + locale only) |
| People search | `GET /users/search` | no active repository/app call found | SR-01 only in legacy HTML archive | API_ONLY |
| Room/chat list | `GET /rooms/mine` | repository `myRooms`, app `_loadMlsRooms` | Messages screen | WIRED |
| Public room search/join | `GET /rooms/search`, `POST /rooms/:id/join` | repository `searchPublicRooms`, `joinPublicRoom` | Messages Search callback opens public-room discovery | WIRED |
| Create room and invite one user | `POST /rooms`, MLS KeyPackage/Commit/Welcome routes | `InOneSession.createMlsRoom/inviteMlsMember`; native Rust MLS client | Messages Add action | WIRED (room-based, not DirectConversation) |
| DirectConversation | tables in migration 0039, DB locking test; no dedicated route/store API found | no dedicated typed repository/bridge operation | active Messages/Thread use room/MLS | UNVERIFIED / MODEL NOT WIRED |
| Encrypted text send/receive | MLS messages, commits, sync, room events/read marker | session + 40-method native bridge + Rust Engine B | Chat Thread | WIRED / acceptance gates separate |
| Message edit/redact | encrypted replacement and redaction handlers | client action mapping not fully confirmed | Chat Thread does not expose a verified edit/redact control in current source pass | API_ONLY / PARTIAL UI |
| Unread counts and notification center | delivery/read markers, push worker and device registration | push lifecycle/receive routing | active Messages sets `unreadCountsAvailable: false`; notification screen class not referenced by app shell | PARTIAL / NOT WIRED |
| Encrypted attachments | file reservation, signed object upload/download, MLS attachment | native Rust bridge attachment methods | Chat Thread attach/download callbacks | WIRED |
| Room/group settings and members | settings, roles, capabilities, member list, requests | repository methods and app dialogs | Chat Thread details dialog, group actions | PARTIAL / WIRED |
| Organization membership/settings/links | organization routes and audit logs | typed repositories | Workspace, Organizations, Org Profile and dialogs | WIRED / PARTIAL |
| Organization requests and review | org-request routes and document upload/download | repositories and app actions | RQ-01–RQ-04, PS-01–PS-03 | WIRED / PARTIAL |
| Device inventory/revocation | `GET /devices`, `DELETE /devices/:id` | repository methods, session cleanup | Profile device-management dialog | WIRED / PARTIAL |
| Device signing-key lifecycle | signing-key routes, purge challenges/acks | session/native bridge lifecycle | background security workflow | SYSTEM / PARTIAL |
| Organization purge and local erasure | purge ledger, cleanup challenge/list/fetch/ack, storage scope | purge coordinator + native control/session bridge | leave organization and lifecycle barriers | SYSTEM + UI / PARTIAL |
| Push notifications | push registration and encrypted delivery outbox | push lifecycle and receive lifecycle | foreground notice and route handling; no reachable notification center confirmed | SYSTEM / PARTIAL UI |
| Email/SMS delivery | SMTP/email outbox; phone/SMS rules and sender | backend worker/config | no separate UI; flows consume delivery | SYSTEM |
| Platform admin | platform role checks, queue, decision and audit log | repositories and app shell | PS-01–PS-03 | WIRED / PARTIAL |
| CRM Leads/Deals | no confirmed CRM backend API | screen files exist; no app-shell routing found | Leads/Deals screens not reachable from current app shell | UI ONLY / PLANNED Beta 2.0 |
| Feed/social publishing | no confirmed Feed/Post API in canonical source pass | no active feed client | no active Feed screen confirmed | NOT IMPLEMENTED / SCOPE DECISION |
| Calls | Calls ADRs and draft contracts; no current server API confirmed | no active WebRTC client integration confirmed | no active Calls screen | PLANNED / DEFINED |
| Calendar/Tasks | Beta 2.0 WBS; root-level calendar UI references | no active mobile app wiring confirmed | not in active app shell | PLANNED / UI REFERENCE |
| Cindy AI | Beta 2.0 WBS only | no active assistant integration confirmed | no active assistant screen | PLANNED |
| Web platform | owner target includes Web | current repository source reviewed is Flutter mobile; Web target capability matrix not yet confirmed | no verified complete Web experience | UNVERIFIED / REQUIREMENT |

## 3. Explicit API-only or blocked flows to carry into the backlog

1. People search (`GET /users/search`) has no active Flutter screen/call.
2. Backup email, phone association, PIN and step-up endpoints have no active app-shell/repository wiring in the first pass.
3. Google/Apple provider login is explicitly blocked in the app shell.
4. Existing-device approval inbox is not exposed by the active app shell even though a repository method and API exist.
5. DirectConversation has persistence schema/test evidence but no dedicated current API/store/client feature path.
6. First-contact Accept/Block has neither a discovered server route nor active UI controls.
7. In-app notification center screen is not referenced by the active app shell; unread counts are explicitly disabled.
8. Message edit/redact backend paths require UI/control mapping.
9. CRM screen files are not wired to app navigation or confirmed live backend APIs.

## 4. Next mapping pass

For each row, split family-level entries into individual function IDs and endpoint method/path pairs. Add exact file/line references, permission requirements, success/error/empty/loading states, tests and platform differences. Any `API_ONLY`, `BLOCKED`, `UI_ONLY` or `UNVERIFIED` row must remain open until evidence closes it.

## Stage 2 cross-reference

The route manifest currently contains 126 handler rows / 128 normalized method-path pairs. See [11-api-route-handler-inventory.md](11-api-route-handler-inventory.md), [12-api-authentication-authorization-inventory.md](12-api-authentication-authorization-inventory.md), [13-api-route-test-coverage-map.md](13-api-route-test-coverage-map.md) and [14-api-storage-reference-crosswalk-stage2.md](14-api-storage-reference-crosswalk-stage2.md) for the deeper route, access, test and storage evidence. The per-route API → UI control mapping remains IN PROGRESS.

## Stage 3 active control cross-reference

The current active app-shell navigation and callback map is in [15-active-client-api-ui-control-crosswalk-stage3.md](15-active-client-api-ui-control-crosswalk-stage3.md). It records reachable screens, callback-to-domain actions, API/native mapping and explicitly disabled controls. The route-by-route control map remains IN PROGRESS.

## Stage 4 native bridge cross-reference

The 40-method Flutter/Rust bridge and internal organization control-store functions are inventoried in [16-flutter-rust-bridge-crosswalk-stage4.md](16-flutter-rust-bridge-crosswalk-stage4.md). The API-to-UI matrix must continue to distinguish direct user actions from headless MLS session, sync, outbox, purge and secure-storage lifecycle operations.

## Stage 5 schema cross-reference

The current base schema contains 62 table definitions and the engine has 38 migrations (0002–0039). See [17-sql-schema-migration-feature-map-stage5.md](17-sql-schema-migration-feature-map-stage5.md) for the migration-to-feature map and DirectConversation V2 DB-only status. Route/store/table ownership mapping remains IN PROGRESS.

## Stage 6 store/table ownership cross-reference

The static SQL table reference map is in [18-store-table-access-map-stage6.md](18-store-table-access-map-stage6.md). It distinguishes PostgreSQL store methods from email/push worker ownership and DirectConversation DB-only tables. Route-to-table ownership remains IN PROGRESS.

## Stage 7 route-to-storage cross-reference

See [19-api-route-storage-call-crosswalk-stage7.md](19-api-route-storage-call-crosswalk-stage7.md) for all 126 route-handler blocks and direct storage calls. This is an intermediate source map; exact transaction/table and API-to-UI closure remain open.

## Stage 8 authorization cross-reference

See [20-api-route-auth-marker-matrix-stage8.md](20-api-route-auth-marker-matrix-stage8.md) for provisional local access markers across all 126 handler blocks. Full per-route predicates, global gates and negative-test coverage remain open.

## Stage 9 UX contract cross-reference

Use [21-api-request-response-field-inventory-stage9.md](21-api-request-response-field-inventory-stage9.md) to build complete form validation, localized errors, retry states and success DTOs. Its static field extraction is preliminary and must be reconciled before UX/UI handoff.

## Stage 10 localized error-state cross-reference

Use [22-api-error-ux-state-inventory-stage10.md](22-api-error-ux-state-inventory-stage10.md) to define localized user-visible errors, retry states and security-safe responses. Raw backend English strings must not be copied directly into the UX/UI specification.

## Stage 11 validation cross-reference

Form constraints and server validation rules are inventoried in [23-validation-and-form-constraints-stage11.md](23-validation-and-form-constraints-stage11.md). Resolve GAP-028 (64 vs 100 character room-name limit and whitespace normalization) before the designer receives final field specs.

## Stage 12 validation test cross-reference

Use [24-validation-test-crosswalk-stage12.md](24-validation-test-crosswalk-stage12.md) to align form validation and UX error states with exact backend test assertions and missing boundary cases.

## Stage 13 platform support cross-reference

See [25-platform-support-runtime-matrix-stage13.md](25-platform-support-runtime-matrix-stage13.md) for Android/iOS build evidence and the Web architecture gap. The owner requirement includes Web, but current repository support is not established.
