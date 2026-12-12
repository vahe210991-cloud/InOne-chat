# InOne module and function inventory

**Status:** IN PROGRESS — first-pass domain map  
**Source SHA:** `424a27479b575b9bd266c0a61fb1d151ea2f5f23`

This document enumerates functional capabilities by product domain. The stable function IDs below are provisional audit IDs. IDs must remain stable once linked to API, UI and QA evidence; do not renumber them when a module expands.

## Identity and account

| ID | Function | Evidence / status |
|---|---|---|
| IDN-001 | Register account using verified email | Backend routes and auth screens; PARTIAL |
| IDN-002 | Confirm email registration code | Backend route; PARTIAL |
| IDN-003 | Create account using one-use registration ticket | Backend route; PARTIAL |
| IDN-004 | Register using Google/Apple proof | API_ONLY / UI BLOCKED: backend provider routes exist, but current app shell explicitly tells users Google/Apple login is blocked because native provider verification is not connected (app shell line 3195) |
| IDN-005 | Log in with password and device identity | Backend + Flutter session; PARTIAL |
| IDN-006 | Rotate refresh token | Backend route + session/native ownership lifecycle; PARTIAL |
| IDN-007 | Log out and revoke current session | Backend + Flutter; PARTIAL |
| IDN-008 | Approve sign-in from a new device | Backend approval routes; host polling/claim UI requires reconciliation |
| IDN-009 | Deny pending device sign-in | Backend route; UI status to reconcile |
| IDN-010 | Claim approved sign-in result on new device | Backend route; native/session flow to reconcile |

## Recovery and admission

| ID | Function | Evidence / status |
|---|---|---|
| REC-001 | Start account recovery | Backend; email/SMS paths vary by account; PARTIAL |
| REC-002 | Confirm recovery link in browser | Backend GET preview + POST confirmation; UI/deep-link partial |
| REC-003 | Complete recovery with code/new password | Backend; PIN may be required; PARTIAL |
| REC-004 | Cancel recovery by email code | Backend; UI mapping to verify |
| REC-005 | Cancel recovery from eligible pre-existing device | Backend; UI mapping to verify |
| REC-006 | Cancel admission/device wait | Backend `/admission/cancel`; UI mapping to verify |
| REC-007 | Send recovery/security notifications | Email/push/SMS services; SYSTEM_ONLY + notification UI |

## Account security and identity methods

| ID | Function | Evidence / status |
|---|---|---|
| SEC-001 | Set/remove account PIN | Backend routes; settings UI to verify |
| SEC-002 | Perform biometric step-up challenge/confirmation | Backend routes; platform biometric binding requires verification |
| SEC-003 | Perform email step-up challenge/confirmation | Backend routes; UI mapping to verify |
| SEC-004 | Add/confirm/remove backup email | Backend routes; UI mapping to verify |
| SEC-005 | Add/confirm phone number | Backend routes; SMS provider/locale behavior to verify |
| SEC-006 | Link/unlink Google or Apple identity provider | Backend routes; native provider UI pending per contract |
| SEC-007 | Register/remove device signing key | Backend routes; UI and Rust ownership mapping to verify |
| SEC-008 | Register organization cleanup signing key | Backend route; system/security workflow |
| SEC-009 | Enforce login throttling, rate limits and recovery windows | Backend service; SYSTEM_ONLY |

## Profile, locale and people search

| ID | Function | Evidence / status |
|---|---|---|
| PRF-001 | Read own profile and security hints | `GET /profile`; IMPLEMENTED in source |
| PRF-002 | Update account locale (hy/ru/en) | `PATCH /profile/locale`; IMPLEMENTED in source |
| PRF-003 | Edit general profile fields | No current contract confirmed in prior audit; UNVERIFIED / not found |
| PRF-004 | Change avatar/cover and profile media | Not established by current profile contract; UNVERIFIED |
| SRH-001 | Search people by nickname under relationship/privacy gate | `GET /users/search`; API_ONLY / PARTIAL |
| SRH-002 | Display limited search result fields | Backend response is field-limited; UI flow requires verification |

## Direct and group messaging

| ID | Function | Evidence / status |
|---|---|---|
| MSG-001 | List/open personal direct conversations | Migration 0039 provides aggregate/member/backing tables and three PostgreSQL integrity guards plus one conditional DB race test; no dedicated server route or store method exists in the inspected canonical source. Active chat creation uses room/MLS backing, not the DirectConversation aggregate | DB MODEL + GUARDS / SERVICE API + UI NOT WIRED |
| MSG-002 | Open conversation and read encrypted history | Room event history + direct conversation backing; PARTIAL |
| MSG-003 | Send encrypted MLS text message | `POST /mls/groups/:id/messages`; gated by native MLS readiness |
| MSG-004 | Receive/synchronize messages and commits | `GET /sync`, room events, MLS commits; PARTIAL |
| MSG-005 | Persist incoming messages before ACK | Engine B SQLCipher inbox/journal; acceptance remains gated |
| MSG-006 | Queue and retry outgoing messages | Native durable outbox and stable IDs; acceptance remains gated |
| MSG-007 | Deduplicate repeated sends by stable client operation ID | Backend/native idempotency mechanisms; tests/source evidence to reconcile |
| MSG-008 | Advance room read marker | `POST /rooms/:id/read`; UI display to verify |
| MSG-009 | Send device-scoped events | `PUT /sendToDevice/:eventType`; primarily system protocol |
| MSG-010 | Edit/redact messages | Backend edit route creates an encrypted replacement event with author/capability/time-window/current-epoch checks; redact has separate capability/read-window checks. UI integration and exact product semantics require verification |
| MSG-011 | Receive first message from a non-contact and show Accept/Block controls beside sender | MISSING API + UI: owner requires delivery without gating, then Accept and Block when sender is not in contacts. No contact/block route or corresponding control was found in current server/store, app shell or chat/messages screen source pass |
| MSG-012 | Display message delivery/read state | Delivery marks and read marker data exist; exact UX state semantics require verification |

## Rooms, groups and channels

| ID | Function | Evidence / status |
|---|---|---|
| ROM-001 | Create room/group/channel | `POST /rooms`; type and gates to verify |
| ROM-002 | List current user's rooms | `GET /rooms/mine`; typed repository |
| ROM-003 | Search public rooms | `GET /rooms/search`; UI contract exists |
| ROM-004 | Join open room or request approval | `POST /rooms/:id/join`; organization/capacity gates |
| ROM-005 | Read room details and member list | Backend + typed repositories/UI |
| ROM-006 | Invite members and join via invite | Invite routes; UI partial |
| ROM-007 | Manage join requests | List/reject/approve paths; approval requires MLS commit path |
| ROM-008 | Change room name/settings/appearance | Routes exist; UI partial |
| ROM-009 | Manage member roles/capabilities | Routes exist; UI partial |
| ROM-010 | Transfer room ownership | Backend route; UI mapping to verify |
| ROM-011 | Remove members or self-leave | Legacy removal guarded; MLS membership commit required where active |
| ROM-012 | Manage room assets and stickers | Asset/sticker routes; UI integration to verify |
| ROM-013 | Redact room events | Backend event action; UI mapping to verify |
| ROM-014 | Edit room events | Legacy-only semantics; MLS edits unsupported |
| ROM-015 | Enforce group capacity and join policy | Backend; SYSTEM_ONLY behavior surfaced in UI errors |

## End-to-end encryption and native session

| ID | Function | Evidence / status |
|---|---|---|
| MLS-001 | Upload/query/claim device key material | `/keys/*`; source and client use to-device keys |
| MLS-002 | Upload and count MLS KeyPackages | `/mls/key-packages*` |
| MLS-003 | Claim KeyPackages for room membership operation | Backend claim reservation and native operation |
| MLS-004 | Submit MLS Add/Remove/Update Commit | `POST /mls/groups/:id/commits` |
| MLS-005 | Deliver and ACK per-device Welcome | `GET /mls/welcomes`, POST ACK |
| MLS-006 | Send encrypted MLS application messages | `POST /mls/groups/:id/messages` |
| MLS-007 | Read epoch and ordered commits | GET epoch/commits |
| MLS-008 | Process device removals | `GET /mls/removals`; native client |
| MLS-009 | Persist MLS state in SQLCipher | Engine B native client |
| MLS-010 | Maintain durable encrypted inbox/outbox | Engine B native client |
| MLS-011 | Resume/reconcile interrupted membership/send operations | Native journal and idempotency receipts |
| MLS-012 | Store keys in protected Android/iOS storage | Rust/platform secure-storage integration; physical-device acceptance pending |
| MLS-013 | Maintain personal vs organization storage scope | Server scope manifest and isolated SQLCipher architecture; partial migration/purge lifecycle |

## Files and attachments

| ID | Function | Evidence / status |
|---|---|---|
| ATT-001 | Reserve/upload file object | `POST /files` + signed object PUT |
| ATT-002 | Complete upload and mark ready | `POST /files/:id/complete` |
| ATT-003 | Resolve/download authorized file | `GET /files/:id/url` + signed object GET |
| ATT-004 | Enforce owner/device/room membership on file access | Backend |
| ATT-005 | Send encrypted MLS attachment manifest/payload | Engine B attachment crypto and native FFI; acceptance gated |
| ATT-006 | Download/decrypt MLS attachment | Native client + Flutter handoff; file/export lifecycle gaps remain |
| ATT-007 | Upload and preview organization-request documents | Backend + encrypted local Flutter document store; PARTIAL |
| ATT-008 | Purge document previews and owner-scoped encrypted local cache | Flutter purge lifecycle; residual gaps documented in 2026-12-11 report |

## Organization and platform administration

| ID | Function | Evidence / status |
|---|---|---|
| ORG-001 | List user's organizations | `GET /orgs/mine` |
| ORG-002 | View organization members and roles | `GET /orgs/:id/members` |
| ORG-003 | Add/remove members and change roles | Organization routes; role-gated UI |
| ORG-004 | Leave organization | `POST /orgs/:id/leave` |
| ORG-005 | Read/update organization settings | GET/POST settings |
| ORG-006 | View settings history | Settings log |
| ORG-007 | Propose/accept/revoke organization links | Link routes |
| ORG-008 | View organization admin action log | Admin log route |
| ORQ-001 | Submit organization creation request | `POST /org-requests` |
| ORQ-002 | Upload supporting documents | Document upload route |
| ORQ-003 | View own request list/details | GET list/detail |
| ORQ-004 | Review platform request queue | Role-filtered GET list |
| ORQ-005 | View applicant documents | Authorized/audited GET |
| ORQ-006 | Approve/reject request as platform owner | Decision route |
| ADM-001 | Enforce platform roles distinct from organization roles | Backend platform role checks |
| ADM-002 | Record admin actions and document views | Audit log tables/services |

## Push, notification and synchronization

| ID | Function | Evidence / status |
|---|---|---|
| NTF-001 | Register/unregister device push identity | PUT/DELETE `/devices/me/push` |
| NTF-002 | Refresh push registration lifecycle in mobile | Flutter Firebase lifecycle |
| NTF-003 | Receive foreground push | Flutter push receive lifecycle |
| NTF-004 | Route push-open to a room/event | Flutter route queue; barrier coordination |
| NTF-005 | Queue/retry push delivery | Encrypted PostgreSQL outbox + worker |
| SYNC-001 | Read incremental sync feed | `GET /sync` |
| SYNC-002 | Acknowledge delivered to-device/signal sequences | Server-bounded sync ACK |
| SYNC-003 | Advance room read marker | `POST /rooms/:id/read` |
| SYNC-004 | Recover/replay pending inbox/outbox operations | Native durable journal |

## Internal operations and services

| ID | Function | Evidence / status |
|---|---|---|
| OPS-001 | Feature flag storage/versioning/public subset | `feature_flags`, config routes |
| OPS-002 | Maintenance mode and minimum-version controls | Flag/config behavior |
| OPS-003 | Expired state cleanup/sweeper | server startup interval and storage cleanup |
| OPS-004 | SMTP email queue and worker retries | email delivery module |
| OPS-005 | FCM push queue and worker retries | push delivery module |
| OPS-006 | Object storage adapter (memory/filesystem) | object-store module |
| OPS-007 | Database migration lifecycle | migrate module and SQL migrations |
| OPS-008 | Backup/restore operations | scripts/runbook; production rehearsal not proven |
| OPS-009 | Logging and secret redaction | logger and tests |
| OPS-010 | Rate limiting/login throttling | server modules/store |
| OPS-011 | Health/readiness probes | routes |

## Planned or not confirmed as implemented

| ID | Capability | Classification |
|---|---|---|
| CALL-001 | Personal 1:1 voice/video calling | DEFINED; architecture only in audited main |
| CALL-002 | InOne Conference, SFU, screen sharing, recording | PLANNED Beta 2.0 |
| FEED-001 | Feed timeline and publication CRUD | Not present in prior canonical audit; scope decision unresolved |
| FEED-002 | Comments, reactions, sharing and moderation | Not confirmed in source |
| CRM-001 | Leads, deals, pipeline/Kanban | Beta 2.0 placeholder/planned |
| CAL-001 | Tasks and calendar workflows | Beta 2.0 plan; root Flutter files require provenance check |
| AI-001 | Cindy assistant, model selection, files and finance workflows | Beta 2.0 planned |
| COM-001 | Free-first monetization and creator economy | Strategy/ADR; implementation not established |
| INT-001 | Propo authentication/account integration | Brief only; live integration unverified |

## Important owner-provided behavior to verify

- MSG-011 first-contact behavior is an owner requirement: deliver the first message from a non-contact, then show Accept and Block actions beside the sender. The current source pass found no backend contact/block route or active UI controls; this is recorded as a functional gap, not an implemented feature.

## Validation discrepancy requiring resolution

Room name validation is inconsistent across operations: create/rename uses `normalizeRoomName` (1–64 characters, collapses whitespace), while the settings endpoint uses `validateRoomSettings` (1–100 characters, trims only). See GAP-028 and [23 — Validation and form constraints](23-validation-and-form-constraints-stage11.md). Do not finalize the room-name input limit until this is resolved.
