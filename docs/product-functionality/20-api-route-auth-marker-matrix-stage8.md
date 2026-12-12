# InOne API route authentication marker matrix — stage 8

**Status:** IN PROGRESS — source marker classification, not security certification  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Source:** `engine/src/server.js`  
**Route manifest:** [11-api-route-handler-inventory.md](11-api-route-handler-inventory.md)

## 1. Classification counts

The following counts classify 126 handler blocks by the access markers found inside each block. They are not a substitute for the full authorization predicate review.

| Provisional handler class | Rows | Meaning |
|---|---:|---|
| Authenticated | 103 | Handler explicitly calls `authed(req)`; resource/role/capability checks may also apply |
| Public / proof-gated / system | 19 | No handler-local `authed(req)` call; one-time proof, credential, rate limit, device proof or other special gate may apply |
| Signed / device-bound transfer | 1 | Special `/objects/:fileId` transfer dispatcher; GET/PUT use signed/owner/device and membership checks, not ordinary JSON route semantics |
| Operational | 2 | `/healthz`, `/readyz` |
| Test-only | 1 | `/test-ui/*`, gated by test configuration |
| **Total handler blocks** | **126** | **128 method/path pairs** because two handlers accept multiple HTTP methods |

**Important:** global middleware/barriers are separate from the handler-local markers. A route without `authed(req)` is not necessarily unrestricted. Public proof, one-time tokens, device-bound signatures, rate limits, recovery restrictions and purge barriers must be read in context.

## 2. Per-handler access marker map

Marker legend:
- `authed(req)`: account session check.
- `verifyStepUp`, `verifyPin`: action-specific proof or PIN checks.
- `platformRoleOf`, `orgRoleOf`: platform/organization role lookup.
- `hasCapability`, `capabilities`: room capability checks.
- `sharesOrgOrLink`: shared organization/link visibility check.
- `consumeAuthToken`, `consumeRefreshToken`: one-time proof/session token consumption.
- `deviceId`, `signed`: device-scoped or signed proof indicators.
- `checkRate`: rate/abuse limit.
- `purge`: organization purge barrier/state check.
- `testUi`: test-only configuration gate.

| Method(s) | Path pattern | Handler line | Provisional class | Observed local markers |
|---|---|---:|---|---|
| `GET, PUT` | `/objects/:fileId` | 543 | SIGNED / DEVICE-BOUND TRANSFER | `authed(req)`, `hasCapability`, `deviceId` |
| `GET` | `/healthz` | 773 | OPERATIONAL | — |
| `GET` | `/readyz` | 776 | OPERATIONAL | — |
| `POST` | `/auth/nonce` | 914 | PUBLIC / PROOF-GATED / SYSTEM | `checkRate` |
| `POST` | `/auth/provider/verify` | 922 | PUBLIC / PROOF-GATED / SYSTEM | `consumeAuthToken`, `checkRate` |
| `POST` | `/register/provider` | 949 | PUBLIC / PROOF-GATED / SYSTEM | `consumeAuthToken`, `checkRate` |
| `POST` | `/account/backup-email/start` | 987 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `deviceId`, `checkRate` |
| `POST` | `/account/backup-email/confirm` | 1008 | AUTHENTICATED | `authed(req)` |
| `POST` | `/account/backup-email/remove` | 1035 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `deviceId` |
| `POST` | `/devices/signing-key` | 1049 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `deviceId` |
| `POST` | `/devices/cleanup-signing-key` | 1068 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `deviceId` |
| `POST` | `/devices/signing-key/remove` | 1102 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `deviceId` |
| `POST` | `/stepup/biometric/challenge` | 1111 | AUTHENTICATED | `authed(req)`, `deviceId`, `checkRate` |
| `POST` | `/stepup/biometric/confirm` | 1125 | AUTHENTICATED | `authed(req)`, `consumeAuthToken`, `deviceId`, `signed` |
| `POST` | `/stepup/email/start` | 1142 | AUTHENTICATED | `authed(req)`, `checkRate` |
| `POST` | `/stepup/email/confirm` | 1162 | AUTHENTICATED | `authed(req)` |
| `POST` | `/account/providers` | 1183 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `consumeAuthToken`, `deviceId` |
| `POST` | `/account/providers/remove` | 1206 | AUTHENTICATED | `authed(req)`, `verifyStepUp`, `deviceId` |
| `POST` | `/register/email` | 1221 | PUBLIC / PROOF-GATED / SYSTEM | `checkRate` |
| `POST` | `/register/email/confirm` | 1240 | PUBLIC / PROOF-GATED / SYSTEM | — |
| `POST` | `/register` | 1261 | PUBLIC / PROOF-GATED / SYSTEM | `checkRate` |
| `GET` | `/test-ui/*` | 1309 | TEST-ONLY | `testUi` |
| `GET` | `/users/search` | 1315 | AUTHENTICATED | `authed(req)`, `sharesOrgOrLink`, `checkRate` |
| `GET` | `/profile` | 1331 | AUTHENTICATED | `authed(req)`, `platformRoleOf`, `deviceId` |
| `PATCH` | `/profile/locale` | 1345 | AUTHENTICATED | `authed(req)` |
| `POST` | `/account/phone` | 1393 | AUTHENTICATED | `authed(req)`, `checkRate` |
| `POST` | `/account/phone/confirm` | 1417 | AUTHENTICATED | `authed(req)` |
| `POST` | `/admission/cancel` | 1446 | PUBLIC / PROOF-GATED / SYSTEM | `deviceId`, `checkRate` |
| `POST` | `/token/refresh` | 1458 | PUBLIC / PROOF-GATED / SYSTEM | `consumeRefreshToken`, `deviceId` |
| `POST` | `/logout` | 1481 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/files` | 1488 | AUTHENTICATED | `authed(req)`, `hasCapability`, `deviceId` |
| `POST` | `/files/:id/complete` | 1534 | AUTHENTICATED | `authed(req)`, `hasCapability`, `deviceId` |
| `GET` | `/files/:id/url` | 1560 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `GET` | `/devices/mine` | 1575 | AUTHENTICATED | `authed(req)` |
| `PUT, DELETE` | `/devices/me/push` | 1580 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `GET` | `/config` | 1598 | AUTHENTICATED | `authed(req)` |
| `GET` | `/config/public` | 1610 | PUBLIC / PROOF-GATED / SYSTEM | — |
| `POST` | `/org-requests` | 1619 | AUTHENTICATED | `authed(req)` |
| `GET` | `/org-requests` | 1628 | AUTHENTICATED | `authed(req)`, `platformRoleOf` |
| `GET` | `/org-requests/:id` | 1634 | AUTHENTICATED | `authed(req)`, `platformRoleOf` |
| `POST` | `/org-requests/:id/documents` | 1646 | AUTHENTICATED | `authed(req)` |
| `GET` | `/org-requests/:id/documents/:id` | 1681 | AUTHENTICATED | `authed(req)`, `platformRoleOf` |
| `POST` | `/org-requests/:id/decision` | 1699 | AUTHENTICATED | `authed(req)`, `platformRoleOf` |
| `GET` | `/orgs/:id/members` | 1722 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `POST` | `/orgs/:id/members` | 1729 | AUTHENTICATED | `authed(req)`, `orgRoleOf`, `purge` |
| `POST` | `/orgs/:id/members/:id/role` | 1753 | AUTHENTICATED | `authed(req)`, `orgRoleOf`, `purge` |
| `DELETE` | `/orgs/:id/members/:id` | 1771 | AUTHENTICATED | `authed(req)`, `purge` |
| `POST` | `/orgs/:id/leave` | 1791 | AUTHENTICATED | `authed(req)`, `purge` |
| `POST` | `/org-purges/:id/mls-complete` | 1811 | AUTHENTICATED | `authed(req)`, `purge` |
| `GET` | `/org-purges/initiated` | 1829 | AUTHENTICATED | `authed(req)`, `purge` |
| `GET` | `/org-purges/delegated` | 1834 | AUTHENTICATED | `authed(req)`, `purge` |
| `GET` | `/org-purges/pending` | 1839 | AUTHENTICATED | `authed(req)`, `deviceId`, `purge` |
| `POST` | `/org-purges/cleanup/challenge` | 1847 | PUBLIC / PROOF-GATED / SYSTEM | `purge` |
| `POST` | `/org-purges/cleanup/list` | 1871 | PUBLIC / PROOF-GATED / SYSTEM | `purge` |
| `POST` | `/org-purges/cleanup/fetch` | 1888 | PUBLIC / PROOF-GATED / SYSTEM | `purge` |
| `POST` | `/org-purges/cleanup/ack` | 1909 | PUBLIC / PROOF-GATED / SYSTEM | `purge` |
| `GET` | `/mls/groups/:id/storage-scope` | 1931 | AUTHENTICATED | `authed(req)` |
| `POST` | `/org-purges/:id/ack` | 1955 | AUTHENTICATED | `authed(req)`, `deviceId`, `signed`, `purge` |
| `GET` | `/orgs/:id/settings` | 1970 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `POST` | `/orgs/:id/settings` | 1977 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `GET` | `/orgs/:id/settings/log` | 2002 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `GET` | `/orgs/:id/links` | 2013 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `POST` | `/orgs/:id/links` | 2021 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `POST` | `/orgs/:id/links/:id/:action` | 2037 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `GET` | `/orgs/:id/admin-log` | 2065 | AUTHENTICATED | `authed(req)`, `orgRoleOf` |
| `GET` | `/orgs/mine` | 2074 | AUTHENTICATED | `authed(req)` |
| `POST` | `/login` | 2085 | PUBLIC / PROOF-GATED / SYSTEM | `consumeAuthToken`, `deviceId` |
| `GET` | `/approvals` | 2214 | AUTHENTICATED | `authed(req)` |
| `POST` | `/approvals/:id/:action` | 2225 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/pin/set` | 2273 | AUTHENTICATED | `authed(req)`, `verifyPin` |
| `POST` | `/pin/remove` | 2288 | AUTHENTICATED | `authed(req)`, `verifyPin` |
| `GET` | `/devices` | 2299 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `DELETE` | `/devices/:id` | 2307 | AUTHENTICATED | `authed(req)` |
| `POST` | `/keys/upload` | 2318 | AUTHENTICATED | `authed(req)`, `deviceId`, `signed` |
| `POST` | `/keys/query` | 2336 | AUTHENTICATED | `authed(req)` |
| `POST` | `/keys/claim` | 2353 | AUTHENTICATED | `authed(req)` |
| `PUT` | `/sendToDevice/:eventType/:txnId` | 2380 | AUTHENTICATED | `authed(req)`, `sharesOrgOrLink`, `deviceId`, `checkRate`, `purge` |
| `GET` | `/sync` | 2456 | AUTHENTICATED | `authed(req)`, `deviceId`, `signed`, `purge` |
| `POST` | `/rooms` | 2515 | AUTHENTICATED | `authed(req)`, `purge` |
| `PUT` | `/rooms/:id/name` | 2563 | AUTHENTICATED | `authed(req)` |
| `GET` | `/rooms/:id/members` | 2586 | AUTHENTICATED | `authed(req)`, `capabilities` |
| `POST` | `/rooms/:id/members` | 2603 | AUTHENTICATED | `authed(req)`, `hasCapability`, `purge` |
| `POST` | `/rooms/:id/roles` | 2632 | AUTHENTICATED | `authed(req)` |
| `POST` | `/rooms/:id/capabilities` | 2648 | AUTHENTICATED | `authed(req)`, `capabilities` |
| `POST` | `/rooms/:id/owner` | 2667 | AUTHENTICATED | `authed(req)`, `purge` |
| `DELETE` | `/rooms/:id/members/:id` | 2687 | AUTHENTICATED | `authed(req)`, `hasCapability`, `purge` |
| `POST` | `/rooms/:id/settings` | 2719 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/rooms/:id/read` | 2741 | AUTHENTICATED | `authed(req)` |
| `GET` | `/rooms/mine` | 2757 | AUTHENTICATED | `authed(req)` |
| `GET` | `/rooms/search` | 2779 | AUTHENTICATED | `authed(req)` |
| `POST` | `/rooms/:id/join` | 2795 | AUTHENTICATED | `authed(req)`, `purge` |
| `GET` | `/rooms/:id/requests` | 2828 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/rooms/:id/requests/:id/:action` | 2838 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/rooms/:id/invites` | 2857 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `GET` | `/rooms/:id/invites` | 2876 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/rooms/:id/invites/:id/revoke` | 2887 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/invites/join` | 2898 | AUTHENTICATED | `authed(req)` |
| `POST` | `/mls/groups/:id/commits` | 2927 | AUTHENTICATED | `authed(req)`, `hasCapability`, `deviceId`, `purge` |
| `POST` | `/mls/groups/:id/messages` | 3051 | AUTHENTICATED | `authed(req)`, `hasCapability`, `deviceId` |
| `GET` | `/mls/removals` | 3115 | AUTHENTICATED | `authed(req)` |
| `GET` | `/mls/groups/:id/epoch` | 3121 | AUTHENTICATED | `authed(req)`, `purge` |
| `GET` | `/mls/groups/:id/commits` | 3133 | AUTHENTICATED | `authed(req)`, `purge` |
| `GET` | `/mls/welcomes` | 3147 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/mls/welcomes/:id/ack` | 3180 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/mls/key-packages` | 3214 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `GET` | `/mls/key-packages/count` | 3227 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/mls/key-packages/last-resort` | 3233 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/mls/key-packages/:id/claims` | 3243 | AUTHENTICATED | `authed(req)`, `hasCapability`, `deviceId`, `checkRate` |
| `DELETE` | `/mls/key-packages/claims/:id` | 3282 | AUTHENTICATED | `authed(req)`, `deviceId` |
| `POST` | `/mls/key-packages/:id/claim` | 3292 | AUTHENTICATED | `authed(req)`, `sharesOrgOrLink`, `deviceId`, `checkRate` |
| `POST` | `/rooms/:id/appearance` | 3315 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/rooms/:id/assets` | 3338 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `GET` | `/rooms/:id/assets/pending` | 3360 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `GET` | `/rooms/:id/assets/:id` | 3373 | AUTHENTICATED | `authed(req)` |
| `PUT` | `/rooms/:id/assets/:id` | 3385 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `DELETE` | `/rooms/:id/assets/:id` | 3400 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `GET` | `/rooms/:id/stickers` | 3412 | AUTHENTICATED | `authed(req)` |
| `POST` | `/rooms/:id/events/:id/:action` | 3422 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `POST` | `/rooms/:id/events` | 3461 | AUTHENTICATED | `authed(req)`, `hasCapability` |
| `GET` | `/rooms/:id/events` | 3481 | AUTHENTICATED | `authed(req)` |
| `POST` | `/recovery/start` | 3494 | PUBLIC / PROOF-GATED / SYSTEM | `checkRate` |
| `GET` | `/recovery/confirm` | 3564 | PUBLIC / PROOF-GATED / SYSTEM | — |
| `POST` | `/recovery/confirm` | 3579 | PUBLIC / PROOF-GATED / SYSTEM | — |
| `POST` | `/recovery/cancel-by-code` | 3601 | PUBLIC / PROOF-GATED / SYSTEM | `checkRate` |
| `POST` | `/recovery/cancel` | 3627 | AUTHENTICATED | `authed(req)` |
| `POST` | `/recovery/complete` | 3647 | PUBLIC / PROOF-GATED / SYSTEM | `verifyPin` |

## 3. Cross-cutting security controls

Document 12 describes global pre-dispatch checks: maintenance mode, bearer token expiry, recovery-window restrictions, organization purge barriers, signed object-transfer proof, device revocation and live membership checks. Those controls are not repeated in every row above.

## 4. Manual verification still required

For each row, confirm:
1. Whether the route is public, authenticated, device-bound or proof-gated, using exact control flow rather than marker presence alone.
2. Whether resource ownership/membership is checked before and after sensitive state changes.
3. Which exact role/capability predicate applies and whether it is owner-only, admin-only, platform-admin or member-level.
4. Which global middleware/barriers apply and all explicit exceptions.
5. Which tests assert allowed and denied cases, including 401/403/404/409/429/503 behavior.
6. Whether API contract and active Flutter/Rust client use the same path, method and payload.

## 5. Special cases not to misclassify

- `/objects/:fileId`: a dedicated signed transfer dispatcher, not a plain public endpoint. GET and PUT have different proofs and device/membership rules.
- `/token/refresh`: no ordinary bearer session is required, but a refresh token is consumed and device/session binding applies.
- `/login`, registration and recovery routes: public credential/proof exchanges, not anonymous unrestricted operations.
- `/org-purges/cleanup/*`: cleanup operations use dedicated signed cleanup proof and purge state, not ordinary end-user authorization.
- `/healthz`, `/readyz`: operational probes, not product features.
- `/test-ui/*`: test-only and must remain excluded from production capability counts.
- `POST /rooms/:id/events`: authenticated but intentionally rejected with 409; do not count as a supported send operation.

**Conclusion:** all 126 handler blocks now have a provisional local access-marker classification. This is a source-navigation aid only; full predicate, negative-test, ingress and runtime review remains IN PROGRESS.
