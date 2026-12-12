# InOne API and backend operation inventory

**Status:** IN PROGRESS — source-derived route families and first-pass operations  
**Source SHA:** `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Canonical handler:** `inone-development-archive-0.6.0/engine/src/server.js`

> The table below is a product-oriented API family summary. The canonical method/path handler pass is tracked separately in [11-api-route-handler-inventory.md](11-api-route-handler-inventory.md). That route manifest is source-derived but remains IN PROGRESS until every route has exact auth, schema, store, test and client mapping. Do not use either document as a final completeness claim.

## 1. Health and service configuration

| Operation | Function | Classification |
|---|---|---|
| GET `/healthz` | Process liveness | SYSTEM_ONLY |
| GET `/readyz` | Database/readiness probe | SYSTEM_ONLY |
| GET `/config` | Authenticated feature/config snapshot with ETag | SYSTEM_ONLY / ADMIN SUPPORT |
| GET `/config/public` | Public feature/config subset | SYSTEM_ONLY |
| GET `/test-ui/*` | Optional test UI, gated by test configuration | SYSTEM_ONLY / TEST ONLY |

## 2. Registration, identity and login

| Operation | Function |
|---|---|
| POST `/auth/nonce` | Issue one-use provider-auth nonce |
| POST `/auth/provider/verify` | Verify Google/Apple provider proof |
| POST `/register/provider` | Complete provider-based registration using one-use ticket |
| POST `/register/email` | Start email-code registration (verified mode) |
| POST `/register/email/confirm` | Confirm registration email code and issue ticket |
| POST `/register` | Create account (verified-ticket or open mode, configuration-dependent) |
| POST `/login` | Password login and device/session issuance |
| POST `/token/refresh` | Rotate refresh token |
| POST `/logout` | Revoke current device session |
| GET `/approvals` | List pending new-device login approvals |
| POST `/approvals/:id/approve` | Approve pending device login |
| POST `/approvals/:id/deny` | Deny pending device login |
| POST `/approvals/:id/claim` | Claim one-time approval result on new device |

## 3. Recovery and account admission

| Operation | Function |
|---|---|
| POST `/recovery/start` | Start account recovery and deliver email/SMS according to account state |
| GET `/recovery/confirm` | Non-mutating browser confirmation preview |
| POST `/recovery/confirm` | Confirm recovery link |
| POST `/recovery/cancel-by-code` | Cancel recovery using email cancellation code |
| POST `/recovery/cancel` | Cancel recovery from an eligible pre-existing device |
| POST `/recovery/complete` | Complete recovery with code, optional required PIN and new password |
| POST `/admission/cancel` | Cancel device/account admission flow |

## 4. Account security and profile

| Operation | Function |
|---|---|
| GET `/profile` | Read authenticated account profile and security hints |
| PATCH `/profile/locale` | Update account locale |
| POST `/account/backup-email/start` | Start backup email change/verification |
| POST `/account/backup-email/confirm` | Confirm backup email |
| POST `/account/backup-email/remove` | Remove backup email |
| POST `/account/phone` | Start phone association/verification |
| POST `/account/phone/confirm` | Confirm phone |
| POST `/account/providers` | Add/link identity provider |
| POST `/account/providers/remove` | Remove identity provider |
| POST `/pin/set` | Set account PIN |
| POST `/pin/remove` | Remove account PIN |
| POST `/stepup/biometric/challenge` | Issue biometric step-up challenge |
| POST `/stepup/biometric/confirm` | Verify biometric step-up proof |
| POST `/stepup/email/start` | Start email step-up verification |
| POST `/stepup/email/confirm` | Confirm email step-up verification |

## 5. Device inventory and device cryptographic identity

| Operation | Function |
|---|---|
| GET `/devices` | List account devices |
| GET `/devices/mine` | List current user's devices |
| DELETE `/devices/:deviceId` | Revoke/remove a device |
| POST `/devices/signing-key` | Register/update device signing key |
| POST `/devices/cleanup-signing-key` | Register organization cleanup signing key |
| POST `/devices/signing-key/remove` | Remove device signing key |
| PUT `/devices/me/push` | Register current-device push identity |
| DELETE `/devices/me/push` | Remove current-device push identity |

## 6. Privacy-limited user search

| Operation | Function |
|---|---|
| GET `/users/search?nickname=...` | Search users under relationship/privacy gate; response is intentionally field-limited |

## 7. Files and object storage

| Operation | Function |
|---|---|
| POST `/files` | Create authenticated file upload reservation |
| PUT `/objects/:fileId?expires=...&sig=...` | Upload bytes to signed object URL |
| POST `/files/:fileId/complete` | Complete/validate upload and mark file ready |
| GET `/files/:fileId/url` | Resolve authorized signed download URL |
| GET `/objects/:fileId?expires=...&sig=...` | Download signed object (device/user/room authorization is checked) |
| POST `/org-requests/:id/documents` | Upload organization-request document (separate validated flow) |
| GET `/org-requests/:id/documents/:docId` | Download/view authorized organization-request document |

## 8. Organization requests and platform review

| Operation | Function |
|---|---|
| POST `/org-requests` | Submit organization creation request |
| GET `/org-requests` | List applicant's requests or platform review queue by role |
| GET `/org-requests/:id` | Read request details |
| POST `/org-requests/:id/documents` | Upload request documents |
| GET `/org-requests/:id/documents/:docId` | Read authorized document |
| POST `/org-requests/:id/decision` | Platform-owner decision (approve/reject); admin is not platform owner |

## 9. Organization membership, settings, links and audit

| Operation | Function |
|---|---|
| GET `/orgs/mine` | List current user's organizations |
| GET `/orgs/:orgId/members` | List organization members |
| POST `/orgs/:orgId/members` | Add organization member |
| POST `/orgs/:orgId/members/:userId/role` | Change member role |
| DELETE `/orgs/:orgId/members/:userId` | Remove organization member |
| POST `/orgs/:orgId/leave` | Leave organization |
| GET `/orgs/:orgId/settings` | Read organization settings |
| POST `/orgs/:orgId/settings` | Update organization settings |
| GET `/orgs/:orgId/settings/log` | Read settings change history |
| GET `/orgs/:orgId/links` | List organization links |
| POST `/orgs/:orgId/links` | Propose organization link |
| POST `/orgs/:orgId/links/:linkId/accept` | Accept organization link |
| POST `/orgs/:orgId/links/:linkId/revoke` | Revoke organization link |
| GET `/orgs/:orgId/admin-log` | Read organization admin action log |

## 10. Organization purge and secure device cleanup

| Operation | Function |
|---|---|
| POST `/orgs/:orgId/leave` | Initiate leave lifecycle (also represented above) |
| POST `/org-purges/:operationId/mls-complete` | Submit MLS removal completion |
| GET `/org-purges/initiated` | List purge operations initiated by current user/device |
| GET `/org-purges/delegated` | List delegated purge work |
| GET `/org-purges/pending` | Discover pending device cleanup assignments |
| POST `/org-purges/cleanup/challenge` | Issue signed cleanup challenge |
| POST `/org-purges/cleanup/list` | List signed cleanup assignments |
| POST `/org-purges/cleanup/fetch` | Fetch authorized cleanup payload |
| POST `/org-purges/cleanup/ack` | Acknowledge device cleanup |
| GET `/mls/groups/:roomId/storage-scope` | Resolve server-authoritative storage scope |
| POST `/org-purges/:operationId/ack` | Submit purge acknowledgement |

## 11. Synchronization, rooms, groups and channels

| Operation | Function |
|---|---|
| GET `/sync?since=...` | Fetch to-device/signal synchronization and bounded acknowledgements |
| PUT `/sendToDevice/:eventType/:txnId` | Send device-scoped event with transaction ID |
| POST `/rooms` | Create room/group/channel |
| GET `/rooms/mine` | List current user's rooms |
| GET `/rooms/search?q=...` | Search public rooms |
| PUT `/rooms/:roomId/name` | Rename room |
| GET `/rooms/:roomId/members` | List room members |
| POST `/rooms/:roomId/members` | Add room member (legacy/guarded by MLS state) |
| POST `/rooms/:roomId/roles` | Change room member role |
| POST `/rooms/:roomId/capabilities` | Change member capabilities |
| POST `/rooms/:roomId/owner` | Transfer room ownership |
| DELETE `/rooms/:roomId/members/:userId` | Remove room member (legacy/guarded by MLS state) |
| POST `/rooms/:roomId/settings` | Update room settings and policy |
| POST `/rooms/:roomId/read` | Advance room read marker |
| POST `/rooms/:roomId/join` | Join open room or create join request |
| GET `/rooms/:roomId/requests` | List join requests |
| POST `/rooms/:roomId/requests/:userId/approve` | Approve join request (MLS commit path required; legacy route fail-closed) |
| POST `/rooms/:roomId/requests/:userId/reject` | Reject join request |
| POST `/rooms/:roomId/invites` | Create invite |
| GET `/rooms/:roomId/invites` | List invites |
| POST `/rooms/:roomId/invites/:inviteId/revoke` | Revoke invite |
| POST `/invites/join` | Join via invite |
| GET `/rooms/:roomId/events` | Read room event history (ciphertext for MLS message path) |
| POST `/rooms/:roomId/events` | Legacy encrypted event write; current handler returns HTTP 409 and directs all message sends to the MLS route |
| POST `/rooms/:roomId/events/:eventId/edit` | Create encrypted replacement event subject to author, capability, time-window and current MLS epoch checks |
| POST `/rooms/:roomId/events/:eventId/redact` | Redact/delete event where authorized |
| POST `/rooms/:roomId/appearance` | Update group/room appearance |
| POST `/rooms/:roomId/assets` | Upload room asset |
| GET `/rooms/:roomId/assets/pending` | List pending room assets |
| GET `/rooms/:roomId/assets/:assetId` | Read room asset metadata/content route |
| PUT `/rooms/:roomId/assets/:assetId` | Update/replace room asset |
| DELETE `/rooms/:roomId/assets/:assetId` | Delete room asset |
| GET `/rooms/:roomId/stickers` | List sticker assets |

## 12. MLS key management and encrypted messaging

| Operation | Function |
|---|---|
| POST `/keys/upload` | Upload to-device key material |
| POST `/keys/query` | Query key material |
| POST `/keys/claim` | Claim key material |
| POST `/mls/key-packages` | Upload MLS KeyPackages |
| GET `/mls/key-packages/count` | Count available KeyPackages for current device |
| POST `/mls/key-packages/last-resort` | Upload last-resort KeyPackage |
| POST `/mls/key-packages/:userId/claims` | Reserve/claim per-device KeyPackages for a room membership operation using body `claimId` and `roomId` |
| POST `/mls/key-packages/:userId/claim` | Claim per-device KeyPackages through the shared-organization/link compatibility flow |
| DELETE `/mls/key-packages/claims/:claimId` | Release a device-bound KeyPackage claim reservation |
| POST `/mls/groups/:roomId/commits` | Submit MLS membership/epoch Commit |
| POST `/mls/groups/:roomId/messages` | Submit encrypted MLS application message |
| GET `/mls/removals` | Read pending MLS device removals |
| GET `/mls/groups/:roomId/epoch` | Read MLS group epoch |
| GET `/mls/groups/:roomId/commits?since=...` | Read MLS commits since epoch |
| GET `/mls/welcomes?scope=...` | Read pending Welcome messages for validated scope |
| POST `/mls/welcomes/:welcomeId/ack` | Acknowledge accepted Welcome |
| GET `/rooms/:roomId/events` | Read encrypted room history; separate from MLS commit/message transport |

## 13. Email, push and background delivery services

These are backend capabilities, not all exposed as standalone public endpoints:

- Email templates and locale selection (hy/ru/en).
- SMTP transport adapter.
- Encrypted PostgreSQL email-delivery outbox.
- Email delivery worker with retry/lease/expiry behavior.
- FCM sender adapter and Firebase Admin initialization.
- Encrypted PostgreSQL push-delivery outbox and worker.
- Device-scoped push registration, token refresh and unregister.
- Generic notification payload construction and delivery lifecycle.
- Recovery, login security, organization request and device-security notification events.

## 14. Contact and first-contact workflow status

No contact-list, contact-acceptance or user-blocking API route was found in the canonical server handler during this pass. The owner-defined requirement is to deliver a first message from a non-contact, then show Accept and Block controls beside the sender. This must be implemented as a complete server authorization/state model plus recipient UI; do not treat ordinary room messaging as equivalent.

## 15. DirectConversation route status

The current canonical server source has no dedicated `/direct-conversations` route family. Migration 0039 defines `direct_conversations`, `direct_conversation_members` and `direct_conversation_backings`, plus three PostgreSQL guard triggers that enforce private non-organization backing rooms and preserve active owner membership. `direct-conversation-db.test.js` contains one PostgreSQL concurrency/integrity test, skipped unless `DATABASE_URL` is configured. However, no DirectConversation handler or table reference was found in canonical `server.js`, `store.js` or `store-memory.js`. Active mobile chat creation uses room/MLS backing, not this aggregate. Classify this as DB MODEL + GUARDS + CONDITIONAL DB TEST / NO SERVICE API OR ACTIVE UI MAPPING, not a complete DirectConversation feature. See [17 — SQL schema and migration-to-feature inventory](17-sql-schema-migration-feature-map-stage5.md).

## 16. Explicitly excluded from the existing API list

- Calls REST/WebSocket routes in `development/architecture/calls/CALLS-API-CONTRACTS-DRAFT.md` are drafts, not existing server routes.
- Propo integration brief is not evidence of a live external API.
- CRM, Tasks/Calendar and Cindy are Beta 2.0 plans/placeholders, not confirmed backend endpoints.
- Feed/post routes were not found in the prior canonical source audit; current full-source recheck remains open.
- The historical `inone-engine-poc-0.6.0` routes are not counted as current production routes.

## 17. Required normalization pass

- Enumerate each concrete method/path pair from the complete handler source, including signed object URLs and test-only paths.
- Distinguish route aliases and overlapping methods.
- Verify all dynamic regexes and early request guards.
- Compare the normalized list with `mobile/API-CONTRACTS-BETA-1.md`, `scripts/audit-screen-api-contracts.mjs`, route tests and actual Flutter repository calls.
- Assign stable `API-###` IDs only after the route denominator is stable.

## Stage 9 request/response field cross-reference

The first static field extraction for all 126 handler blocks is recorded in [21-api-request-response-field-inventory-stage9.md](21-api-request-response-field-inventory-stage9.md). Direct body fields, query keys, status codes and inline response keys are candidates only; full validation and DTO schemas remain IN PROGRESS.
