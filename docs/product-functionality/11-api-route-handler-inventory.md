# Canonical API route and handler inventory

**Status:** IN PROGRESS, source-normalization pass 1  
**Canonical source:** `inone-development-archive-0.6.0/engine/src/server.js`  
**Source baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Source size:** 3,738 lines  
**Generated from:** direct source conditions and route-regex declarations, then manually classified special handlers.

> This is a handler inventory, not yet a complete API contract. A route row proves that a matching branch exists in source. It does not by itself prove that the route is reachable in production, correctly wired to a client, tested, or safe for every caller. Query parameters, request/response schemas, status codes, capability gates and tests still need route-by-route mapping.

## 1. Route inventory

The following table records the HTTP method(s), normalized path template and source line where the route condition is declared. Dynamic identifiers are normalized to `:id`; action/resource alternatives are normalized to `:action` or `:resource`. Exact regex constraints remain in the source.

| Method | Path | Handler line | Source condition |
|---|---|---:|---|
| `GET, PUT` | `/objects/:fileId` | 543 | handleObjectRequest |
| `GET` | `/healthz` | 773 | static |
| `GET` | `/readyz` | 776 | static |
| `POST` | `/files` | 1488 | static |
| `POST` | `/auth/nonce` | 914 | static |
| `POST` | `/auth/provider/verify` | 922 | static |
| `POST` | `/register/provider` | 949 | static |
| `POST` | `/account/backup-email/start` | 987 | static |
| `POST` | `/account/backup-email/confirm` | 1008 | static |
| `POST` | `/account/backup-email/remove` | 1035 | static |
| `POST` | `/devices/signing-key` | 1049 | static |
| `POST` | `/devices/cleanup-signing-key` | 1068 | static |
| `POST` | `/devices/signing-key/remove` | 1102 | static |
| `POST` | `/stepup/biometric/challenge` | 1111 | static |
| `POST` | `/stepup/biometric/confirm` | 1125 | static |
| `POST` | `/stepup/email/start` | 1142 | static |
| `POST` | `/stepup/email/confirm` | 1162 | static |
| `POST` | `/account/providers` | 1183 | static |
| `POST` | `/account/providers/remove` | 1206 | static |
| `POST` | `/register/email` | 1221 | static |
| `POST` | `/register/email/confirm` | 1240 | static |
| `POST` | `/register` | 1261 | static |
| `GET` | `/test-ui/*` | 1309 | static |
| `GET` | `/users/search` | 1315 | static |
| `GET` | `/profile` | 1331 | static |
| `PATCH` | `/profile/locale` | 1345 | static |
| `POST` | `/account/phone` | 1393 | static |
| `POST` | `/account/phone/confirm` | 1417 | static |
| `POST` | `/admission/cancel` | 1446 | static |
| `POST` | `/token/refresh` | 1458 | static |
| `POST` | `/logout` | 1481 | static |
| `POST` | `/files/:id/complete` | 1534 | fileDone |
| `GET` | `/files/:id/url` | 1560 | fileLink |
| `GET` | `/devices/mine` | 1575 | static |
| `PUT, DELETE` | `/devices/me/push` | 1580 | static |
| `GET` | `/config` | 1598 | static |
| `GET` | `/config/public` | 1610 | static |
| `POST` | `/org-requests` | 1619 | static |
| `GET` | `/org-requests` | 1628 | static |
| `GET` | `/org-requests/:id` | 1634 | orgReqOne |
| `POST` | `/org-requests/:id/documents` | 1646 | orgReqDocs |
| `GET` | `/org-requests/:id/documents/:id` | 1681 | orgReqDoc |
| `POST` | `/org-requests/:id/decision` | 1699 | orgReqDecision |
| `GET` | `/orgs/:id/members` | 1722 | orgMembersRoute |
| `POST` | `/orgs/:id/members` | 1729 | orgMembersRoute |
| `POST` | `/orgs/:id/members/:id/role` | 1753 | orgRoleRoute |
| `DELETE` | `/orgs/:id/members/:id` | 1771 | orgMemberRoute |
| `POST` | `/orgs/:id/leave` | 1791 | orgLeaveRoute |
| `POST` | `/org-purges/:id/mls-complete` | 1811 | orgPurgeMlsRoute |
| `GET` | `/org-purges/initiated` | 1829 | static |
| `GET` | `/org-purges/delegated` | 1834 | static |
| `GET` | `/org-purges/pending` | 1839 | static |
| `POST` | `/org-purges/cleanup/challenge` | 1847 | static |
| `POST` | `/org-purges/cleanup/list` | 1871 | static |
| `POST` | `/org-purges/cleanup/fetch` | 1888 | static |
| `POST` | `/org-purges/cleanup/ack` | 1909 | static |
| `GET` | `/mls/groups/:id/storage-scope` | 1931 | mlsStorageScopeRoute |
| `POST` | `/org-purges/:id/ack` | 1955 | orgPurgeAckRoute |
| `GET` | `/orgs/:id/settings` | 1970 | orgSettingsRoute |
| `POST` | `/orgs/:id/settings` | 1977 | orgSettingsRoute |
| `GET` | `/orgs/:id/settings/log` | 2002 | orgSettingsLogRoute |
| `GET` | `/orgs/:id/links` | 2013 | orgLinksRoute |
| `POST` | `/orgs/:id/links` | 2021 | orgLinksRoute |
| `POST` | `/orgs/:id/links/:id/:action` | 2037 | orgLinkActRoute |
| `GET` | `/orgs/:id/admin-log` | 2065 | orgAdminLogRoute |
| `GET` | `/orgs/mine` | 2074 | static |
| `POST` | `/login` | 2085 | static |
| `GET` | `/approvals` | 2214 | static |
| `POST` | `/approvals/:id/:action` | 2225 | ap |
| `POST` | `/pin/set` | 2273 | static |
| `POST` | `/pin/remove` | 2288 | static |
| `GET` | `/devices` | 2299 | static |
| `DELETE` | `/devices/:id` | 2307 | dev |
| `POST` | `/keys/upload` | 2318 | static |
| `POST` | `/keys/query` | 2336 | static |
| `POST` | `/keys/claim` | 2353 | static |
| `PUT` | `/sendToDevice/:eventType/:txnId` | 2380 | static |
| `GET` | `/sync` | 2456 | static |
| `POST` | `/rooms` | 2515 | static |
| `PUT` | `/rooms/:id/name` | 2563 | nameRoute |
| `GET` | `/rooms/:id/members` | 2586 | memberRoute |
| `POST` | `/rooms/:id/members` | 2603 | memberRoute |
| `POST` | `/rooms/:id/roles` | 2632 | roleRoute |
| `POST` | `/rooms/:id/capabilities` | 2648 | capsRoute |
| `POST` | `/rooms/:id/owner` | 2667 | ownerRoute |
| `DELETE` | `/rooms/:id/members/:id` | 2687 | memberOne |
| `POST` | `/rooms/:id/settings` | 2719 | settingsRoute |
| `POST` | `/rooms/:id/read` | 2741 | readRoute |
| `GET` | `/rooms/mine` | 2757 | static |
| `GET` | `/rooms/search` | 2779 | static |
| `POST` | `/rooms/:id/join` | 2795 | joinRoute |
| `GET` | `/rooms/:id/requests` | 2828 | requestsRoute |
| `POST` | `/rooms/:id/requests/:id/:action` | 2838 | decideRoute |
| `POST` | `/rooms/:id/invites` | 2857 | invitesRoute |
| `GET` | `/rooms/:id/invites` | 2876 | invitesRoute |
| `POST` | `/rooms/:id/invites/:id/revoke` | 2887 | revokeRoute |
| `POST` | `/invites/join` | 2898 | static |
| `POST` | `/mls/groups/:id/commits` | 2927 | mlsCommitRoute |
| `POST` | `/mls/groups/:id/messages` | 3051 | mlsMessageRoute |
| `GET` | `/mls/removals` | 3115 | static |
| `GET` | `/mls/groups/:id/epoch` | 3121 | mlsEpochRoute |
| `GET` | `/mls/groups/:id/commits` | 3133 | mlsCommitsRoute |
| `GET` | `/mls/welcomes` | 3147 | static |
| `POST` | `/mls/welcomes/:id/ack` | 3180 | mlsAckRoute |
| `POST` | `/mls/key-packages` | 3214 | static |
| `GET` | `/mls/key-packages/count` | 3227 | static |
| `POST` | `/mls/key-packages/last-resort` | 3233 | static |
| `POST` | `/mls/key-packages/:id/claims` | 3243 | mlsClaims |
| `DELETE` | `/mls/key-packages/claims/:id` | 3282 | mlsReleaseClaim |
| `POST` | `/mls/key-packages/:id/claim` | 3292 | mlsClaim |
| `POST` | `/rooms/:id/appearance` | 3315 | appearanceRoute |
| `POST` | `/rooms/:id/assets` | 3338 | assetsRoute |
| `GET` | `/rooms/:id/assets/pending` | 3360 | pendingRoute |
| `GET` | `/rooms/:id/assets/:id` | 3373 | assetRoute |
| `PUT` | `/rooms/:id/assets/:id` | 3385 | assetRoute |
| `DELETE` | `/rooms/:id/assets/:id` | 3400 | assetRoute |
| `GET` | `/rooms/:id/stickers` | 3412 | stickersRoute |
| `POST` | `/rooms/:id/events/:id/:action` | 3422 | eventAction |
| `POST` | `/rooms/:id/events` | 3461 | roomRoute |
| `GET` | `/rooms/:id/events` | 3481 | roomRoute |
| `POST` | `/recovery/start` | 3494 | static |
| `GET` | `/recovery/confirm` | 3564 | static |
| `POST` | `/recovery/confirm` | 3579 | static |
| `POST` | `/recovery/cancel-by-code` | 3601 | static |
| `POST` | `/recovery/cancel` | 3627 | static |
| `POST` | `/recovery/complete` | 3647 | static |

## 2. Special transport and dispatch behavior

- **Object storage:** `GET /objects/:fileId` and `PUT /objects/:fileId` are dispatched before the JSON API router by `handleObjectRequest` (source line 543). Upload uses a signed, expiring URL bound to the owner device, exact declared size and SHA-256; download requires a live authenticated session and a signature bound to the requesting account/device. Room membership and organization access are rechecked.
- **Health/readiness:** `GET /healthz` is a process liveness response. `GET /readyz` calls `storage.ping()` and returns 503 if persistence is unavailable. Neither is an authenticated product operation.
- **Test UI:** `GET /test-ui/*` exists only when the server is created with `testUi: true`; the allowlisted files are served from test/legacy directories. Do not classify it as a production UI/API feature.
- **To-device delivery:** `PUT /sendToDevice/:eventType/:txnId` is a prefix-dispatched route. It is not captured by a simple exact-path parser. The event type and transaction ID are parsed from the remaining path and must be included in the normalized route manifest.
- **File transfer:** `POST /files` reserves an upload; `PUT /objects/:fileId` transfers bytes; `POST /files/:id/complete` finalizes; `GET /files/:id/url` returns a device-bound download URL; `GET /objects/:fileId` streams the bytes. These are separate operations, not one upload endpoint.
- **Registration:** `POST /register` has distinct branches for `registrationMode === 'verified'` (source line 1261) and `registrationMode === 'open'` (source line 1354). They are mutually exclusive configuration modes, not two distinct public API operations.
- **Room events:** `POST /rooms/:id/events` remains a compatibility-shaped route that authenticates and then returns 409, directing the caller to `POST /mls/groups/:id/messages`. It must be recorded as intentionally rejected, not as a supported message-send operation.
- **Organization purge guard:** before normal route handling, room/MLS paths, file operations and KeyPackage claims are checked against pending organization purge state. This is a cross-cutting barrier, not a separate endpoint.

## 3. Cross-cutting request gates observed in source

These checks execute before many individual handlers and must be mapped separately from route-level authorization:

1. Maintenance mode rejects non-GET requests except logout and token refresh, returning 503.
2. Expired bearer access tokens are rejected with 401 before handler execution.
3. Recovery-window restrictions reject most non-GET requests; only the explicit allowlist and route-specific cancellation checks are permitted.
4. Organization-purge state restricts room-scoped access and allows only the narrowly defined membership-read/self-removal MLS flow while purge is pending.
5. Individual handlers still call `authed(req)` and apply ownership, membership, organization-gate, role, capability, rate-limit and state-transition checks.
6. Object transfer routes use signed URLs and device binding in addition to their own live session/access checks.

**Important:** the existence of a global pre-handler check does not imply every endpoint is authenticated. Public registration, login, provider verification, recovery and health/readiness routes have distinct access semantics. Each row requires an explicit auth classification.

## 4. Reconciliation findings from the first normalization pass

- The first-pass API catalog is not yet a canonical count. It mixes endpoint families, route aliases and product capabilities; this inventory separates handler branches and special dispatch paths.
- `POST /register` must be represented once with configuration-dependent behavior.
- The object-storage transfer endpoints must be represented as a multi-step protocol with signed upload/download operations.
- `POST /rooms/:id/events` must be marked **REJECTED / 409**, not supported message transport.
- `/test-ui/*` is test-only and must be excluded from production product counts.
- `/healthz` and `/readyz` are operational probes and should be kept outside end-user functionality totals.
- `PUT /sendToDevice/:eventType/:txnId` and `/objects/:fileId` are special dispatch paths that a parser limited to `p === '/literal'` will miss.
- Route patterns under organization, room, MLS and approval families are regex-dispatched and must retain the exact source regex in the final evidence ledger.

## 5. Remaining work before this inventory can be marked complete

- [ ] Verify each normalized route against the exact handler block and capture its full source line range.
- [ ] Record public/authenticated/device-bound/system/test-only classification for every row.
- [ ] Record owner/member/admin/platform-owner and capability requirements, including negative cases.
- [ ] Record request schema, response shape, error/status behavior and query parameters.
- [ ] Map every route to store methods, tables/migrations and transaction boundaries.
- [ ] Map every route to backend test files and exact test names; distinguish source presence from executed pass.
- [ ] Map active Flutter repository/session/native bridge callers and UI controls, including no-caller/API-only routes.
- [ ] Compare with `mobile/API-CONTRACTS-BETA-1.md`, API integration docs and all contract tests; resolve stale, missing, duplicate and intentionally blocked declarations.
- [ ] Reconcile the legacy API/screen generator without reactivating archived HTML/WebView surfaces.
- [ ] Independently review the completed route manifest and its count before updating the master catalog.

## 6. Evidence and limitations

This pass inspected the complete canonical `server.js` text returned by GitHub (3,738 lines). The route table is source-derived. It did not execute the backend, run tests, inspect live production traffic or certify provider configuration. The route inventory is deliberately marked IN PROGRESS until the route-level authorization, schemas, store mapping, tests and client wiring are reconciled.

## 7. Stage 2 source normalization results (2026-12-12)

- Recounted the 126 handler rows as 128 normalized HTTP method/path pairs.
- Classified one pair as test-only (`GET /test-ui/*`) and two as operational probes (`GET /healthz`, `GET /readyz`). The remaining 125 pairs still include end-user, admin, integration and system operations; they are not a count of user-facing features.
- Extracted 190 unique `storage.*` references from the full server source. All 190 names resolve in both PostgreSQL and Memory store implementations. An initial declaration-only parser omitted Memory arrow-function properties and produced a false positive; the result was corrected by checking method declarations and function-valued properties.
- The full route-to-auth matrix is tracked in [12-api-authentication-authorization-inventory.md](12-api-authentication-authorization-inventory.md); route-to-test evidence is tracked in [13-api-route-test-coverage-map.md](13-api-route-test-coverage-map.md); combined storage/reference/count notes are in [14-api-storage-reference-crosswalk-stage2.md](14-api-storage-reference-crosswalk-stage2.md).
- No tests were executed. Source-level method resolution does not establish semantic parity, test pass status or runtime behavior.


## Stage 7 route-to-storage cross-reference

All 126 handler blocks now have a source-line and direct storage-call disposition in [19-api-route-storage-call-crosswalk-stage7.md](19-api-route-storage-call-crosswalk-stage7.md). This does not yet prove exact tables/transaction boundaries or route-to-test/UI coverage.

## Stage 9 request/response field cross-reference

All 126 handler blocks have candidate request/query fields, status codes and inline response keys in [21-api-request-response-field-inventory-stage9.md](21-api-request-response-field-inventory-stage9.md). This is not yet a complete OpenAPI contract.

## Current-main API route inventory note — stage 15

- The stage-7 inventory's 126 handler blocks / 128 method-path pairs remains the pre-Contact-Card baseline.
- Current main adds the mounted Contact Card HTTP adapter at `server.js:829-850`, implemented in `contact-card/http-api.js`; stage 15 adds 19 method/path pairs and stable IDs API-129–API-147.
- Current normalized total: 147 method/path pairs. See `28-api-route-id-and-current-assertion-matrix-stage15.md` for the full per-operation list, source ranges and inherited status.
- Feed modules are worker/storage functionality and do not add HTTP routes to the canonical server in this source snapshot.
