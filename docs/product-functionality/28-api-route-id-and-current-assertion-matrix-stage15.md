# API route ID manifest and current-main assertion matrix — stage 15

**Status:** IN PROGRESS — normalized current-main route inventory and Contact Card assertion pass  
**Synchronized source baseline:** `main` / `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`  
**Audit branch merge commit:** `964e6372b3e60533ea177cad2201571d0abab994`  
**Canonical engine:** `inone-development-archive-0.6.0/engine/src/server.js`  
**Mounted subrouter:** `inone-development-archive-0.6.0/engine/src/contact-card/http-api.js`  
**Prior snapshot:** stage 14 at `05c3687dfade0075f560df6a2cff4046f0e8ce2f`

## 1. Synchronization and source delta

PR #268 was 105 commits behind current main. The branch was synchronized with main using a two-parent merge commit, preserving the current main tree and reapplying the audit catalog. The branch is now 195 commits ahead / 0 behind main; PR #268 remains open, Draft and unmerged.

The previous 128 HTTP method/path pairs are a historical baseline. The current-main selective Contact Card port adds a mounted adapter with 19 additional method/path pairs. Feed modules added to main are worker/storage services and do not register HTTP routes in the canonical server. The Contact Card port's server diff adds an adapter dispatch block but does not alter the pre-existing 64 literal `req.method && p ===` route conditions; dynamic base routes remain represented by the stage-7 handler inventory. The net current inventory is **147 method/path pairs**: 128 existing canonical-server operations plus 19 Contact Card adapter operations.

The 19 Contact Card operations are dispatched by the canonical server at `server.js:829-850` and implemented in `contact-card/http-api.js`. The adapter is instantiated only when `contactCardEnabled === true`; `main.js:83` passes `Boolean(pool) && process.env.INONE_CONTACT_CARD_ENABLED !== 'false'`, so a PostgreSQL pool enables it by default unless explicitly disabled.

## 2. Status rules and current tally

Statuses are conservative and describe assertion evidence, not product completeness. Legacy rows inherit the stage-14 mapping only where an exact method/path pair could be matched. Grouped legacy rows remain PARTIAL or UNMAPPED when stage 14 did not establish a distinct pair. The Contact Card rows were mapped against the actual adapter and test bodies in this pass.

| Status | Count |
|---|---:|
| VERIFIED | 15 |
| NEEDS_RUNTIME | 5 |
| PARTIAL | 42 |
| UNMAPPED | 84 |
| CONFLICT | 1 |
| **Total** | **147** |

This is not a percentage of code coverage. VERIFIED is not a route-wide security certification; it applies only to the specific assertions recorded in the referenced stage-14 rows. Contact Card rows are not promoted to VERIFIED because their assertions cover selected paths/branches only.

## 3. Normalized route ID manifest

IDs are stable within this inventory. API-001–API-128 retain the stage-7 handler order, expanded to one row per method/path pair. API-129–API-147 are the Contact Card adapter operations. Base server line ranges are shifted by +26 from the stage-7 extraction because the current main port inserted the Contact Card import/runtime and dispatch block; the original route conditions were checked unchanged in the selective-port diff. Contact Card ranges refer directly to the current adapter file.

| Route ID | Method | Full path pattern | Handler source | Status | Test file / test case | Assertions / evidence boundary |
|---|---|---|---|---|---|---|
| API-001 | `GET` | `/objects/:fileId` | `server.js:569-703` | VERIFIED | `files.test.js`: “full path: upload by signed URL, complete, download by link”; “signature protects size/checksum”; “upload link expires after 15 minutes”; “completion bound to reserving device”; “revocation invalidates upload link”; “download link bound to active device/current room membership” | Direct HTTP requests across reservation, signed PUT, completion, link issue and download. Asserts status, exact bytes, content-disposition/nosniff, signature/expiry tamper denial, cross-device denial, device revocation and membership revocation. |
| API-002 | `PUT` | `/objects/:fileId` | `server.js:569-703` | VERIFIED | `files.test.js`: “full path: upload by signed URL, complete, download by link”; “signature protects size/checksum”; “upload link expires after 15 minutes”; “completion bound to reserving device”; “revocation invalidates upload link”; “download link bound to active device/current room membership” | Direct HTTP requests across reservation, signed PUT, completion, link issue and download. Asserts status, exact bytes, content-disposition/nosniff, signature/expiry tamper denial, cross-device denial, device revocation and membership revocation. |
| API-003 | `GET` | `/healthz` | `server.js:799` | NEEDS_RUNTIME | `server-ops.test.js`, `test-ui.test.js` | Operational health/readiness and test UI source tests exist. Deployed ingress policy and production testUi configuration remain outside this route test evidence. |
| API-004 | `GET` | `/readyz` | `server.js:802-809` | NEEDS_RUNTIME | `server-ops.test.js`, `test-ui.test.js` | Operational health/readiness and test UI source tests exist. Deployed ingress policy and production testUi configuration remain outside this route test evidence. |
| API-005 | `POST` | `/auth/nonce` | `server.js:940-946` | PARTIAL | `providers.test.js`, helper `nonceOf` used by provider-flow tests | Calls route and consumes returned nonce in subsequent provider verification. The nonce helper alone does not assert replay/expiry. |
| API-006 | `POST` | `/auth/provider/verify` | `server.js:948-973` | PARTIAL | `providers.test.js` provider verification cases (from stage 12: around 130, 168, 321) | Signed Google/Apple claims, issuer/audience/time/algorithm/nonce/email checks; JWKS failure asserts generic 503. |
| API-007 | `POST` | `/register/provider` | `server.js:975-1009` | PARTIAL | `providers.test.js`, `newGoogleAccount` helper and provider registration cases | Uses one-time provider ticket to create account; associated cases exercise provider identity and proof flow. Complete duplicate/replay branch mapping remains open. |
| API-008 | `POST` | `/account/backup-email/start` | `server.js:1013-1032` | PARTIAL | `backup-email.test.js` around 108, 132, 160, 193 | Verification code, one-time token, uniqueness/one-backup rules and rate limit assertions. |
| API-009 | `POST` | `/account/backup-email/confirm` | `server.js:1034-1059` | PARTIAL | `backup-email.test.js` around 108 | Confirmation and one-time verification flow asserted. |
| API-010 | `POST` | `/account/backup-email/remove` | `server.js:1061-1072` | PARTIAL | `backup-email.test.js` around 175 | Removal without proof denied; proof-authorized removal path. |
| API-011 | `POST` | `/devices/signing-key` | `server.js:1075-1091` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-012 | `POST` | `/devices/cleanup-signing-key` | `server.js:1094-1126` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-013 | `POST` | `/devices/signing-key/remove` | `server.js:1128-1135` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-014 | `POST` | `/stepup/biometric/challenge` | `server.js:1137-1149` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-015 | `POST` | `/stepup/biometric/confirm` | `server.js:1151-1166` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-016 | `POST` | `/stepup/email/start` | `server.js:1168-1186` | VERIFIED | `stepup.test.js` S1, S2, S3, S4, S5 | Password-vs-email-code behavior, action binding, expiry, failed-attempt lock and 5/hour limit. |
| API-017 | `POST` | `/stepup/email/confirm` | `server.js:1188-1208` | VERIFIED | `stepup.test.js` S2–S5 | Wrong action denied (403), valid action succeeds (200), same proof replay denied (403), expired code returns 410, five wrong attempts invalidate the correct code, rate limit asserted. |
| API-018 | `POST` | `/account/providers` | `server.js:1209-1230` | PARTIAL | `stepup.test.js` S3 | Sends route with step-up token and provider nonce; asserts success; action-mismatched token denied. |
| API-019 | `POST` | `/account/providers/remove` | `server.js:1232-1244` | VERIFIED | `stepup.test.js` S3 | Valid action-specific token succeeds; replay of same token denied 403. |
| API-020 | `POST` | `/register/email` | `server.js:1247-1264` | PARTIAL | `identity.test.js` I1, I2, I6, I8 | Starts email registration, wrong code, rate limit, one-time code/token and expiry flow. |
| API-021 | `POST` | `/register/email/confirm` | `server.js:1266-1285` | VERIFIED | `identity.test.js` I1, I2, I8 | Wrong code denied; correct code yields registration token; expiry and one-time use asserted. |
| API-022 | `POST` | `/register` | `server.js:1287-1332` | PARTIAL | `identity.test.js` I1, I3, I4, I8 | Account creation, duplicate email privacy, nickname format/uniqueness, one-time registration token. Open-mode and verified-mode full branch parity remain open. |
| API-023 | `GET` | `/test-ui/*` | `server.js:1335-1340` | NEEDS_RUNTIME | `server-ops.test.js`, `test-ui.test.js` | Operational health/readiness and test UI source tests exist. Deployed ingress policy and production testUi configuration remain outside this route test evidence. |
| API-024 | `GET` | `/users/search` | `server.js:1341-1355` | VERIFIED | `identity.test.js` I5 | Exact/case-insensitive match, no email disclosure, partial match returns 404, rate limit returns 429. |
| API-025 | `GET` | `/profile` | `server.js:1357-1369` | PARTIAL | `security-matrix.test.js` response-secret test | Fetches profile and asserts response has no secret/hash/password/PIN/token-hash/salt fields. Profile visibility and all account isolation cases remain open. |
| API-026 | `PATCH` | `/profile/locale` | `server.js:1371-1378` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-027 | `POST` | `/account/phone` | `server.js:1419-1441` | NEEDS_RUNTIME | `phone-international.test.js` around 37, 53, 62, 87, 98, 110, 121 | Normalization, non-mobile/invalid values, country allow/block, duplicate phone and explicit unavailable SMS behavior. |
| API-028 | `POST` | `/account/phone/confirm` | `server.js:1443-1469` | NEEDS_RUNTIME | `phone-international.test.js` around 37, 53, 62, 87, 98, 110, 121 | Normalization, non-mobile/invalid values, country allow/block, duplicate phone and explicit unavailable SMS behavior. |
| API-029 | `POST` | `/admission/cancel` | `server.js:1472-1483` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-030 | `POST` | `/token/refresh` | `server.js:1484-1506` | PARTIAL | `sessions.test.js` | Session lifecycle test family exists; exact per-route assertion extraction remains to be recorded. |
| API-031 | `POST` | `/logout` | `server.js:1507-1513` | PARTIAL | `sessions.test.js` | Session lifecycle test family exists; exact per-route assertion extraction remains to be recorded. |
| API-032 | `POST` | `/files` | `server.js:1514-1558` | VERIFIED | `files.test.js`: “full path: upload by signed URL, complete, download by link”; “signature protects size/checksum”; “upload link expires after 15 minutes”; “completion bound to reserving device”; “revocation invalidates upload link”; “download link bound to active device/current room membership” | Direct HTTP requests across reservation, signed PUT, completion, link issue and download. Asserts status, exact bytes, content-disposition/nosniff, signature/expiry tamper denial, cross-device denial, device revocation and membership revocation. |
| API-033 | `POST` | `/files/:id/complete` | `server.js:1560-1584` | VERIFIED | `files.test.js`: “full path: upload by signed URL, complete, download by link”; “signature protects size/checksum”; “upload link expires after 15 minutes”; “completion bound to reserving device”; “revocation invalidates upload link”; “download link bound to active device/current room membership” | Direct HTTP requests across reservation, signed PUT, completion, link issue and download. Asserts status, exact bytes, content-disposition/nosniff, signature/expiry tamper denial, cross-device denial, device revocation and membership revocation. |
| API-034 | `GET` | `/files/:id/url` | `server.js:1586-1600` | VERIFIED | `files.test.js`: “full path: upload by signed URL, complete, download by link”; “signature protects size/checksum”; “upload link expires after 15 minutes”; “completion bound to reserving device”; “revocation invalidates upload link”; “download link bound to active device/current room membership” | Direct HTTP requests across reservation, signed PUT, completion, link issue and download. Asserts status, exact bytes, content-disposition/nosniff, signature/expiry tamper denial, cross-device denial, device revocation and membership revocation. |
| API-035 | `GET` | `/devices/mine` | `server.js:1601-1605` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-036 | `PUT` | `/devices/me/push` | `server.js:1606-1623` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-037 | `DELETE` | `/devices/me/push` | `server.js:1606-1623` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-038 | `GET` | `/config` | `server.js:1624-1635` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-039 | `GET` | `/config/public` | `server.js:1636-1638` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-040 | `POST` | `/org-requests` | `server.js:1645-1653` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-041 | `GET` | `/org-requests` | `server.js:1654-1659` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-042 | `GET` | `/org-requests/:id` | `server.js:1660-1671` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-043 | `POST` | `/org-requests/:id/documents` | `server.js:1672-1706` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-044 | `GET` | `/org-requests/:id/documents/:id` | `server.js:1707-1724` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-045 | `POST` | `/org-requests/:id/decision` | `server.js:1725-1741` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-046 | `GET` | `/orgs/:id/members` | `server.js:1748-1754` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-047 | `POST` | `/orgs/:id/members` | `server.js:1755-1778` | PARTIAL | `org-management.test.js` cases around 46, 65, 84, 101, 141, 220, 253, 309, 373 | Owner/admin membership constraints, owner-only role changes, last-owner invariant, audit rollback, purge lifecycle, KeyPackage barrier, post-purge room/join barrier, stale link access and tombstone assertions. |
| API-048 | `POST` | `/orgs/:id/members/:id/role` | `server.js:1779-1796` | PARTIAL | `org-management.test.js` cases around 46, 65, 84, 101, 141, 220, 253, 309, 373 | Owner/admin membership constraints, owner-only role changes, last-owner invariant, audit rollback, purge lifecycle, KeyPackage barrier, post-purge room/join barrier, stale link access and tombstone assertions. |
| API-049 | `DELETE` | `/orgs/:id/members/:id` | `server.js:1797-1816` | PARTIAL | `org-management.test.js` cases around 46, 65, 84, 101, 141, 220, 253, 309, 373 | Owner/admin membership constraints, owner-only role changes, last-owner invariant, audit rollback, purge lifecycle, KeyPackage barrier, post-purge room/join barrier, stale link access and tombstone assertions. |
| API-050 | `POST` | `/orgs/:id/leave` | `server.js:1817-1832` | PARTIAL | `org-management.test.js` cases around 46, 65, 84, 101, 141, 220, 253, 309, 373 | Owner/admin membership constraints, owner-only role changes, last-owner invariant, audit rollback, purge lifecycle, KeyPackage barrier, post-purge room/join barrier, stale link access and tombstone assertions. |
| API-051 | `POST` | `/org-purges/:id/mls-complete` | `server.js:1837-1854` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-052 | `GET` | `/org-purges/initiated` | `server.js:1855-1859` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-053 | `GET` | `/org-purges/delegated` | `server.js:1860-1864` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-054 | `GET` | `/org-purges/pending` | `server.js:1865-1870` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-055 | `POST` | `/org-purges/cleanup/challenge` | `server.js:1873-1896` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-056 | `POST` | `/org-purges/cleanup/list` | `server.js:1897-1913` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-057 | `POST` | `/org-purges/cleanup/fetch` | `server.js:1914-1934` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-058 | `POST` | `/org-purges/cleanup/ack` | `server.js:1935-1955` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-059 | `GET` | `/mls/groups/:id/storage-scope` | `server.js:1957-1980` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-060 | `POST` | `/org-purges/:id/ack` | `server.js:1981-1991` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-061 | `GET` | `/orgs/:id/settings` | `server.js:1996-2002` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-062 | `POST` | `/orgs/:id/settings` | `server.js:2003-2027` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-063 | `GET` | `/orgs/:id/settings/log` | `server.js:2028-2035` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-064 | `GET` | `/orgs/:id/links` | `server.js:2039-2046` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-065 | `POST` | `/orgs/:id/links` | `server.js:2047-2062` | VERIFIED | `org-links.test.js`: proposal/accept/revoke; wrong-side accept 403 + `link_own_side`; ordinary member accept 403; duplicate link 409; cross-org member invitation; revoke removes membership; PostgreSQL race/rollback cases | Exact HTTP route calls and status/code assertions; stale transition and DB race/rollback cases are in same file. |
| API-066 | `POST` | `/orgs/:id/links/:id/:action` | `server.js:2063-2088` | VERIFIED | `org-links.test.js`: proposal/accept/revoke; wrong-side accept 403 + `link_own_side`; ordinary member accept 403; duplicate link 409; cross-org member invitation; revoke removes membership; PostgreSQL race/rollback cases | Exact HTTP route calls and status/code assertions; stale transition and DB race/rollback cases are in same file. |
| API-067 | `GET` | `/orgs/:id/admin-log` | `server.js:2091-2098` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-068 | `GET` | `/orgs/mine` | `server.js:2100-2110` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-069 | `POST` | `/login` | `server.js:2111-2237` | PARTIAL | `identity.test.js` I1; `bruteforce.test.js` cases around 31, 44, 57; `sessions.test.js` | Successful credential flow, generic known/unknown-account response and increasing delay. Full device approval/provider/revoked-device branches remain open. |
| API-070 | `GET` | `/approvals` | `server.js:2240-2248` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-071 | `POST` | `/approvals/:id/:action` | `server.js:2251-2296` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-072 | `POST` | `/pin/set` | `server.js:2299-2312` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-073 | `POST` | `/pin/remove` | `server.js:2314-2322` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-074 | `GET` | `/devices` | `server.js:2325-2330` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-075 | `DELETE` | `/devices/:id` | `server.js:2333-2341` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-076 | `POST` | `/keys/upload` | `server.js:2344-2360` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-077 | `POST` | `/keys/query` | `server.js:2362-2377` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-078 | `POST` | `/keys/claim` | `server.js:2379-2404` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-079 | `PUT` | `/sendToDevice/:eventType/:txnId` | `server.js:2406-2480` | PARTIAL | `sync-ack.test.js`, `to-device-security.test.js`, `delivery.test.js` | Delivery/read/ack and device security test clusters exist. Exact request-path, event-type and recipient-device assertions need per-case extraction. |
| API-080 | `GET` | `/sync` | `server.js:2482-2538` | PARTIAL | `sync-ack.test.js`, `to-device-security.test.js`, `delivery.test.js` | Delivery/read/ack and device security test clusters exist. Exact request-path, event-type and recipient-device assertions need per-case extraction. |
| API-081 | `POST` | `/rooms` | `server.js:2541-2585` | PARTIAL | `org-access-joins.test.js`: open group outsider denied 403 + `org_not_member`, organization member succeeds; legacy direct approval denied 409 + `mls_approval_required`; invite join tests; race cases | Tests call exact paths and assert HTTP status, stable error code, membership unchanged/pending request retained, and allowed join outcome. PostgreSQL race is conditional and covered separately above. |
| API-082 | `PUT` | `/rooms/:id/name` | `server.js:2589-2609` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-083 | `GET` | `/rooms/:id/members` | `server.js:2612-2628` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-084 | `POST` | `/rooms/:id/members` | `server.js:2629-2655` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-085 | `POST` | `/rooms/:id/roles` | `server.js:2658-2671` | PARTIAL | `room-permissions.test.js` around 47, 60, 74, 85, 97, 109, 125, 150; `room-rules.test.js` around 66, 80, 94, 106, 151, 169 | Default member capabilities, invite/send/forward/sticker permissions, owner-only grants, unknown capability rejection, admin promotion/demotion, edit/delete windows and invalid settings. |
| API-086 | `POST` | `/rooms/:id/capabilities` | `server.js:2674-2688` | PARTIAL | `room-permissions.test.js` around 47, 60, 74, 85, 97, 109, 125, 150; `room-rules.test.js` around 66, 80, 94, 106, 151, 169 | Default member capabilities, invite/send/forward/sticker permissions, owner-only grants, unknown capability rejection, admin promotion/demotion, edit/delete windows and invalid settings. |
| API-087 | `POST` | `/rooms/:id/owner` | `server.js:2693-2712` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-088 | `DELETE` | `/rooms/:id/members/:id` | `server.js:2713-2740` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-089 | `POST` | `/rooms/:id/settings` | `server.js:2745-2763` | PARTIAL | `room-permissions.test.js` around 47, 60, 74, 85, 97, 109, 125, 150; `room-rules.test.js` around 66, 80, 94, 106, 151, 169 | Default member capabilities, invite/send/forward/sticker permissions, owner-only grants, unknown capability rejection, admin promotion/demotion, edit/delete windows and invalid settings. |
| API-090 | `POST` | `/rooms/:id/read` | `server.js:2767-2779` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-091 | `GET` | `/rooms/mine` | `server.js:2783-2804` | PARTIAL | `rooms-mine.test.js`; dedicated P0 room-list job | Dedicated test file is run in CI by `node --test test/rooms-mine.test.js`; exact case assertions and log totals remain to be transcribed. |
| API-092 | `GET` | `/rooms/search` | `server.js:2805-2817` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-093 | `POST` | `/rooms/:id/join` | `server.js:2821-2850` | VERIFIED | `org-access-joins.test.js`: open group outsider denied 403 + `org_not_member`, organization member succeeds; legacy direct approval denied 409 + `mls_approval_required`; invite join tests; race cases | Tests call exact paths and assert HTTP status, stable error code, membership unchanged/pending request retained, and allowed join outcome. PostgreSQL race is conditional and covered separately above. |
| API-094 | `GET` | `/rooms/:id/requests` | `server.js:2854-2861` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-095 | `POST` | `/rooms/:id/requests/:id/:action` | `server.js:2864-2879` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-096 | `POST` | `/rooms/:id/invites` | `server.js:2883-2901` | PARTIAL | `invites.test.js` around 78, 131, 143, 157, 223, 236; `org-access-joins.test.js` invite join case | Permission, QR/token, max uses, expiry, revoke, invalid parameters, concurrent max-use; organization outsider denied and member allowed. |
| API-097 | `GET` | `/rooms/:id/invites` | `server.js:2902-2910` | PARTIAL | `invites.test.js` around 78, 131, 143, 157, 223, 236; `org-access-joins.test.js` invite join case | Permission, QR/token, max uses, expiry, revoke, invalid parameters, concurrent max-use; organization outsider denied and member allowed. |
| API-098 | `POST` | `/rooms/:id/invites/:id/revoke` | `server.js:2913-2921` | PARTIAL | `invites.test.js` around 78, 131, 143, 157, 223, 236; `org-access-joins.test.js` invite join case | Permission, QR/token, max uses, expiry, revoke, invalid parameters, concurrent max-use; organization outsider denied and member allowed. |
| API-099 | `POST` | `/invites/join` | `server.js:2924-2949` | PARTIAL | `invites.test.js` around 78, 131, 143, 157, 223, 236; `org-access-joins.test.js` invite join case | Permission, QR/token, max uses, expiry, revoke, invalid parameters, concurrent max-use; organization outsider denied and member allowed. |
| API-100 | `POST` | `/mls/groups/:id/commits` | `server.js:2953-3074` | PARTIAL | `mls-groups.test.js`, `mls-membership.test.js`, `mls-messages.test.js`, `mls-keys.test.js`, `mls-idempotency.test.js`, `mls-expiry.test.js`, `mls-device-removal.test.js`, `mls-sizes.test.js`; `api-contract.test.js` CH-02 | Source tests cover commit/message membership/epoch, key package validation/claim, idempotency, expiry/device removal and size rules. CH-02 is a static source-contract assertion, not a runtime endpoint test. Exact route-to-test assertions for each MLS operation remain to be enumerated. |
| API-101 | `POST` | `/mls/groups/:id/messages` | `server.js:3077-3140` | PARTIAL | `mls-groups.test.js`, `mls-membership.test.js`, `mls-messages.test.js`, `mls-keys.test.js`, `mls-idempotency.test.js`, `mls-expiry.test.js`, `mls-device-removal.test.js`, `mls-sizes.test.js`; `api-contract.test.js` CH-02 | Source tests cover commit/message membership/epoch, key package validation/claim, idempotency, expiry/device removal and size rules. CH-02 is a static source-contract assertion, not a runtime endpoint test. Exact route-to-test assertions for each MLS operation remain to be enumerated. |
| API-102 | `GET` | `/mls/removals` | `server.js:3141-3145` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-103 | `GET` | `/mls/groups/:id/epoch` | `server.js:3147-3157` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-104 | `GET` | `/mls/groups/:id/commits` | `server.js:3159-3172` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-105 | `GET` | `/mls/welcomes` | `server.js:3173-3204` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-106 | `POST` | `/mls/welcomes/:id/ack` | `server.js:3206-3238` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-107 | `POST` | `/mls/key-packages` | `server.js:3240-3252` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-108 | `GET` | `/mls/key-packages/count` | `server.js:3253-3257` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-109 | `POST` | `/mls/key-packages/last-resort` | `server.js:3259-3267` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-110 | `POST` | `/mls/key-packages/:id/claims` | `server.js:3269-3306` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-111 | `DELETE` | `/mls/key-packages/claims/:id` | `server.js:3308-3316` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-112 | `POST` | `/mls/key-packages/:id/claim` | `server.js:3318-3337` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-113 | `POST` | `/rooms/:id/appearance` | `server.js:3341-3360` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-114 | `POST` | `/rooms/:id/assets` | `server.js:3364-3382` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-115 | `GET` | `/rooms/:id/assets/pending` | `server.js:3386-3394` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-116 | `GET` | `/rooms/:id/assets/:id` | `server.js:3399-3409` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-117 | `PUT` | `/rooms/:id/assets/:id` | `server.js:3411-3425` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-118 | `DELETE` | `/rooms/:id/assets/:id` | `server.js:3426-3434` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-119 | `GET` | `/rooms/:id/stickers` | `server.js:3438-3445` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-120 | `POST` | `/rooms/:id/events/:id/:action` | `server.js:3448-3484` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-121 | `POST` | `/rooms/:id/events` | `server.js:3487-3506` | VERIFIED | `api-contract.test.js` CH-02; room/MLS tests | Static contract test asserts legacy POST returns 409 and messages are routed through MLS; GET event retrieval is checked structurally but not proven by that test as a live route assertion. |
| API-122 | `GET` | `/rooms/:id/events` | `server.js:3507-3517` | VERIFIED | `api-contract.test.js` CH-02; room/MLS tests | Static contract test asserts legacy POST returns 409 and messages are routed through MLS; GET event retrieval is checked structurally but not proven by that test as a live route assertion. |
| API-123 | `POST` | `/recovery/start` | `server.js:3520-3588` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-124 | `GET` | `/recovery/confirm` | `server.js:3590-3603` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-125 | `POST` | `/recovery/confirm` | `server.js:3605-3625` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-126 | `POST` | `/recovery/cancel-by-code` | `server.js:3627-3652` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-127 | `POST` | `/recovery/cancel` | `server.js:3653-3671` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-128 | `POST` | `/recovery/complete` | `server.js:3673-3722` | UNMAPPED | No exact route-level test mapping in stage 14 | No route-specific assertion evidence established in stage 14. |
| API-129 | `GET` | `/contact-cards/me` | `http-api.js:163-173` | PARTIAL | contact-card-http-api.test.js:65 | 401 without session; 200 with canonical session identity; no caller-supplied identity accepted. Owner card projection and actor identity are checked; all contexts/visibility branches not covered. |
| API-130 | `GET` | `/contact-cards/me/settings` | `http-api.js:175-191` | PARTIAL | contact-card-http-api.test.js:209 | 503 when profile service is not wired; no successful GET assertion identified. Negative wiring branch only; successful read and malformed/missing profile behavior need assertions. |
| API-131 | `PATCH` | `/contact-cards/me/settings` | `http-api.js:193-212` | PARTIAL | contact-card-http-api.test.js:171 | 200; setting update returned; response omits internal userId; actor comes from session. No full field-validation, forbidden field, boundary, persistence or cross-account assertions. |
| API-132 | `GET` | `/contact-cards/me/methods` | `http-api.js:214-219` | PARTIAL | contact-card-http-api.test.js:230 | 200; unpublished method remains visible to owner; response omits internal userId; actor scoped. No empty/pagination/error and cross-account cases. |
| API-133 | `POST` | `/contact-cards/me/methods` | `http-api.js:220-232` | PARTIAL | contact-card-http-api.test.js:180,217 | 201; defaults isPublished=false; actor is session user; caller methodId/userId ignored. No complete method type/value/label/sort-order validation boundary matrix. |
| API-134 | `PUT` | `/contact-cards/me/methods/:methodId` | `http-api.js:233-254` | UNMAPPED | No exact test found | No request/assertion pair found in inspected HTTP adapter test. Route code accepts PUT and upserts method; ownership/invalid ID/body/404/replay not tested at HTTP adapter level. |
| API-135 | `DELETE` | `/contact-cards/me/methods/:methodId` | `http-api.js:233-254` | UNMAPPED | No exact test found | No request/assertion pair found in inspected HTTP adapter test. Route code deletes by session actor and method ID; owner mismatch and absent method cases need HTTP assertions. |
| API-136 | `GET` | `/contact-cards/organizations/:organizationId/settings` | `http-api.js:255-282` | UNMAPPED | No exact test found | No successful GET assertion found. Organization authorization is delegated to profile service; GET response mapping and denial need exact route tests. |
| API-137 | `PATCH` | `/contact-cards/organizations/:organizationId/settings` | `http-api.js:255-282` | PARTIAL | contact-card-http-api.test.js:189 | 200; authenticated actor and organization ID passed to profile service; patch and explicit publish choice asserted. Owner/admin/other-member denial and malformed publish/field boundaries not fully tested. |
| API-138 | `GET` | `/contact-cards/organizations/:organizationId/methods` | `http-api.js:285-294` | PARTIAL | contact-card-http-api.test.js:239 | 200; session actor and organization selector passed to canonical authorization service. No unauthorized organization role, not-found or malformed ID cases. |
| API-139 | `POST` | `/contact-cards/organizations/:organizationId/methods` | `http-api.js:295-311` | PARTIAL | contact-card-http-api.test.js:201 | 201; organization method management uses session actor; internal organizationId omitted from response. No complete field validation or cross-org denial assertions. |
| API-140 | `PUT` | `/contact-cards/organizations/:organizationId/methods/:methodId` | `http-api.js:312-334` | UNMAPPED | No exact test found | No request/assertion pair found. Update path delegates actor/org/method IDs to profile service; role boundary and ownership failures not covered. |
| API-141 | `DELETE` | `/contact-cards/organizations/:organizationId/methods/:methodId` | `http-api.js:312-334` | UNMAPPED | No exact test found | No request/assertion pair found. Delete path delegates actor/org/method IDs; role boundary and missing method failures not covered. |
| API-142 | `POST` | `/contact-cards/shares` | `http-api.js:335-346` | PARTIAL | contact-card-http-api.test.js:79 | 201; session owner and Idempotency-Key passed to service; no-store response asserted. Does not cover idempotency conflict/replay/expiry, context authorization or persistence at HTTP layer. |
| API-143 | `GET` | `/contact-cards/shares` | `http-api.js:347-362` | PARTIAL | contact-card-http-api.test.js:94 | 200; default personal context and cursor/limit passed through. No organization-scope denial, cursor validation, bounds and pagination edge assertions. |
| API-144 | `DELETE` | `/contact-cards/shares/:shareId` | `http-api.js:362-369` | PARTIAL | contact-card-http-api.test.js:111 | 204/no body; actor-scoped revoke call and no-store response. No wrong-owner, unknown ID, already revoked and expired share cases at HTTP layer. |
| API-145 | `POST` | `/contact-cards/resolve` | `http-api.js:146,370-381` | PARTIAL | contact-card-http-api.test.js:38,53,157; contact-card-server-integration.test.js:8-34 | Public request without session; trusted server-derived client identity; invalid share normalized to no-store 404; trusted identity failure returns 503; canonical HTTP server test asserts 404 and security headers. No executed CI evidence on current main SHA; token expiry/revocation/rate-limit thresholds require exact route-to-service integration assertions. |
| API-146 | `GET` | `/contact-cards/subjects/:subjectType/:subjectId` | `http-api.js:382-398` | UNMAPPED | No exact test found | No HTTP request/assertion test identified. Production runtime buildSubjectCard returns null for every non-self subject, so this route returns 404 for other users/orgs; only self personal card is delegated to buildMyCard. |
| API-147 | `PUT` | `/contacts/:subjectType/:subjectId` | `http-api.js:399-429` | CONFLICT | contact-card-http-api.test.js:124 | Adapter test uses a mocked addToContacts and asserts 200 plus no canMessage permission. Production runtime addToContacts always throws 503 CONTACTS_UNAVAILABLE. Adapter mock success does not prove production route works; contacts persistence/service is explicitly unavailable. |

## 4. Contact Card exact findings

### Production composition boundaries

- The HTTP adapter receives the canonical session resolved by `authed(req)`; it does not trust user identity from body/query/header. Public `POST /contact-cards/resolve` is the sole unauthenticated exception.
- Responses are forced to `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer` by both adapter and server wrapper.
- Contact Card feature activation is PostgreSQL-pool-dependent and enabled by default unless `INONE_CONTACT_CARD_ENABLED=false`.
- The canonical runtime explicitly documents that contacts persistence is not wired. `addToContacts` throws `503 CONTACTS_UNAVAILABLE` (`runtime.js:150`).
- The runtime's `buildSubjectCard` returns the owner's own personal card only; all other subject lookups return `null` (`runtime.js:143`).

### Confirmed route/contract gaps

1. **CONFLICT — PUT /contacts/{subjectType}/{subjectId}.** The adapter unit test returns 200 because it injects a successful mock `addToContacts`; the production composition always throws 503 `CONTACTS_UNAVAILABLE`. This is a concrete mismatch between adapter-level test and production runtime behavior. The test does not prove production contact creation.
2. **UNMAPPED / unavailable — GET /contact-cards/subjects/{subjectType}/{subjectId}.** No HTTP test was found; production runtime fails closed for every non-self subject, returning 404. Public share resolution is a separate route and does not implement this subject lookup.
3. Four method mutation operations lack direct HTTP adapter assertions: user method PUT/DELETE and organization method PUT/DELETE.
4. Organization settings GET has no successful HTTP assertion; only PATCH publication is covered.
5. The adapter test suite contains 18 named tests, but it does not cover all 19 method/path pairs. It is dependency-injected: it proves adapter behavior with mocks, not PostgreSQL/service behavior unless a separate integration test exercises the composition.

## 5. CI execution and test selection

Current engine `package.json` scripts:
- `npm test` lists the main backend Node tests but does **not** include `contact-card-*.test.js`.
- `npm run test:db` lists PostgreSQL tests but does **not** include `contact-card-*.test.js`.

The dedicated workflow `.github/workflows/contact-card-auth-validation.yml` provisions PostgreSQL 16, pins checkout to the exact PR/push SHA, runs `npm ci`, then executes `node --test test/contact-card-*.test.js`, `node --test test/migration-integrity.test.js`, and `node --test test/migrate.test.js`. Its `pull_request` trigger is path-filtered to Contact Card/server/schema/test/workflow paths; its `push` trigger is restricted to branch `integration/contact-card-main-first-2026-12-10`.

Execution evidence check:
- The current main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27` has no Contact Card workflow run in the returned push/pull_request run inventory.
- The selective-port commit `771fb41eab7cad125efda0a764f37d3d35739ecb` has no returned workflow run or check-run evidence.
- PR #237 head `426b419ed8ab54c11d511869c8944f63ffc3c26a` has no returned workflow run/check-run evidence.
- PR #268 changes only audit/continuity documentation after synchronization, so its path-filtered Contact Card workflow is not expected to trigger.
- The new synchronized audit head has P0 validation and exact-SHA acceptance runs in progress; those workflows do not substitute for the dedicated Contact Card test suite.

Therefore Contact Card test execution on the current-main port is **NOT_EXECUTED / NOT_PROVEN** from available exact-SHA CI evidence. Do not infer that 18 unit tests or the PostgreSQL suite passed merely because test files and a workflow exist.

## 6. Stage-14 mapping correction

The stage-14 grouped row listed `POST /rooms/:id/members/:id` under room permissions. The canonical route inventory contains `POST /rooms/:id/members` and `DELETE /rooms/:id/members/:id`; it does not contain a POST route with the extra member-ID segment. Accordingly:
- `POST /rooms/:id/members` remains UNMAPPED in this normalized manifest.
- The nonexistent POST path is not counted among the 147 current operations.
- The stage-14 group must not be used to claim that the actual add-member POST route is covered.

## 7. Remaining closure work

1. Complete exact request/status/body/assertion mapping for the 79 legacy UNMAPPED and 29 legacy PARTIAL rows; stage 15 does not re-audit all legacy test bodies.
2. Inspect Contact Card runtime/service and PostgreSQL tests for token idempotency, expiry/revocation, cross-owner access, org-role denial, rate limits and DB isolation.
3. Add HTTP adapter tests for user/org method PUT/DELETE and organization settings GET.
4. Decide whether contact creation and subject lookup are intentionally deferred or must be implemented before Beta 1.0; do not silently count them as functional.
5. Obtain exact-SHA execution evidence for the dedicated Contact Card workflow. If it cannot be triggered on a docs-only PR, use the originating implementation PR/run evidence or add an owner-approved workflow_dispatch path in a separate implementation change; do not fake commits to trigger it.
6. Continue with route-specific test body inspection and platform/client linkage after this inventory is accepted.

No application code, migrations, workflows or production settings were changed by this stage. PR #268 remains Draft and unmerged.

## 8. CI checkpoint after synchronization

- On intermediate code-identical head `14bf36521c0b5d6262697f0c409023d09e1aaeb0`, P0 validation run `49017193506` executed the Backend Node suite successfully: **493 tests, 481 pass, 0 fail, 12 skipped**. Source SBOM, dependency lockfile generation, Rust format, Rust bridge, P0 room-list regression and PIN/recovery concurrency jobs also completed successfully.
- PostgreSQL integration, OpenMLS and RustSec jobs were cancelled; exact-SHA acceptance gate run `49017193474` was also cancelled after the PR branch/base synchronization changed. Therefore this was not a full P0 success.
- The final docs-only branch head after the continuity correction is `f657cdd9dcefa9b2453e776a36cfa3ee67d3944b`; no workflow run/check-run was returned for that exact SHA. The source tree is unchanged from `14bf...`, but do not describe the final head as fully CI-validated.
- The dedicated Contact Card workflow was not triggered and has no exact-main evidence as recorded in section 5.
