# InOne HTTP request/response field inventory — stage 9

**Status:** IN PROGRESS — static source field extraction  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Canonical handler:** `engine/src/server.js`  
**Route source map:** [11-api-route-handler-inventory.md](11-api-route-handler-inventory.md)

## 1. What this inventory captures

For each of the 126 route-handler blocks, this pass extracts:
- direct `body.<field>` references in the handler;
- URL query keys read through `searchParams.get(...)`;
- explicit `send(res, status, ...)` status codes;
- response object keys visible in inline `send()` object literals within the handler.

This is a static source aid, not a complete OpenAPI schema. It does not fully infer TypeScript types, destructured body properties, nested DTOs, schema validation, dynamic object spreads, delegated store return types, headers, binary bodies, or error semantics inherited from helpers. An em dash means the extraction found no direct field/key, not necessarily that the request or response has no payload.

## 2. Per-handler request/response candidates

| Method(s) | Path pattern | Handler line | Direct body fields | Query fields | Observed statuses | Inline response keys |
|---|---|---:|---|---|---|---|
| `GET, PUT` | `/objects/:fileId` | 543 | — | `expires`, `sig` | 200, 400, 401, 403, 404, 405, 409, 413, 422 | code, error, uploaded |
| `GET` | `/healthz` | 773 | — | — | 200 | status |
| `GET` | `/readyz` | 776 | — | — | 200, 503 | status |
| `POST` | `/auth/nonce` | 914 | — | — | 200, 429 | error |
| `POST` | `/auth/provider/verify` | 922 | `idToken`, `nonce`, `provider` | — | 200, 400, 401, 429, 503 | email, error, relay, status, userId |
| `POST` | `/register/provider` | 949 | `locale`, `nickname`, `ticket` | — | 200, 400, 403, 409, 429 | error, nickname, retryAt, verificationLevel |
| `POST` | `/account/backup-email/start` | 987 | `email` | — | 202, 400, 401, 429 | error, ok |
| `POST` | `/account/backup-email/confirm` | 1008 | `code`, `email` | — | 200, 400, 401, 403, 404, 409, 410 | backupEmail, error, verified |
| `POST` | `/account/backup-email/remove` | 1035 | — | — | 200, 401, 404 | error |
| `POST` | `/devices/signing-key` | 1049 | `publicKey` | — | 200, 400, 401 | error, ok |
| `POST` | `/devices/cleanup-signing-key` | 1068 | `publicKey` | — | 200, 400, 401, 409 | code, created, error, keyId, ok |
| `POST` | `/devices/signing-key/remove` | 1102 | — | — | 200, 401, 404 | error, ok |
| `POST` | `/stepup/biometric/challenge` | 1111 | `action` | — | 200, 400, 401, 429 | action, error, expiresAt |
| `POST` | `/stepup/biometric/confirm` | 1125 | `challengeId`, `signature` | — | 200, 401, 403 | action, error, expiresInSeconds |
| `POST` | `/stepup/email/start` | 1142 | `action` | — | 202, 400, 401, 429 | error, ok |
| `POST` | `/stepup/email/confirm` | 1162 | `action`, `code` | — | 200, 400, 401, 403, 404, 410 | error |
| `POST` | `/account/providers` | 1183 | `idToken`, `nonce`, `provider` | — | 200, 400, 401, 409 | error |
| `POST` | `/account/providers/remove` | 1206 | `provider` | — | 200, 400, 401, 404, 409 | error |
| `POST` | `/register/email` | 1221 | `email`, `locale` | — | 202, 400, 429 | error, ok |
| `POST` | `/register/email/confirm` | 1240 | `code`, `email` | — | 200, 400, 403, 404, 409, 410 | error, registrationToken |
| `POST` | `/register` | 1261 | `email`, `nickname`, `password`, `phone`, `registrationToken` | — | 200, 400, 403, 409, 410, 429 | error, nickname, retryAt, verificationLevel |
| `GET` | `/test-ui/*` | 1309 | — | — | 404 | error |
| `GET` | `/users/search` | 1315 | — | `nickname` | 200, 400, 401, 404, 429 | error, nickname, userId, verificationLevel |
| `GET` | `/profile` | 1331 | — | — | 200, 401 | error |
| `PATCH` | `/profile/locale` | 1345 | `locale` | — | 200, 400, 401, 404 | error |
| `POST` | `/account/phone` | 1393 | `password`, `phone` | — | 202, 400, 401, 403, 409, 429, 503 | error, ok, retryAt |
| `POST` | `/account/phone/confirm` | 1417 | `code` | — | 200, 401, 403, 404, 409, 410, 503 | error, ok |
| `POST` | `/admission/cancel` | 1446 | `code`, `email` | — | 200, 403, 429 | deviceId, error, ok |
| `POST` | `/token/refresh` | 1458 | `refreshToken` | — | 200, 401 | code, error |
| `POST` | `/logout` | 1481 | — | — | 200, 401 | error, ok |
| `POST` | `/files` | 1488 | — | — | 200, 400, 401, 403, 404, 413, 429 | code, error, headers, method, uploadUrl |
| `POST` | `/files/:id/complete` | 1534 | — | — | 200, 401, 403, 404, 409 | error, status |
| `GET` | `/files/:id/url` | 1560 | — | — | 200, 401, 403, 404, 409 | downloadUrl, error |
| `GET` | `/devices/mine` | 1575 | — | — | 200, 401 | devices, error |
| `PUT, DELETE` | `/devices/me/push` | 1580 | — | — | 200, 400, 401, 403 | code, error, registered |
| `GET` | `/config` | 1598 | — | — | 200, 401 | error, flags |
| `GET` | `/config/public` | 1610 | — | — | 200 | flags, version |
| `POST` | `/org-requests` | 1619 | `name` | — | 200, 400, 401 | error, status |
| `GET` | `/org-requests` | 1628 | — | — | 200, 401 | all, error, requests |
| `GET` | `/org-requests/:id` | 1634 | — | — | 200, 401, 404 | documents, error, request |
| `POST` | `/org-requests/:id/documents` | 1646 | `contentBase64`, `filename`, `kind`, `mimeType` | — | 200, 400, 401, 404, 409, 413, 503 | error, size |
| `GET` | `/org-requests/:id/documents/:id` | 1681 | — | — | 401, 404 | error |
| `POST` | `/org-requests/:id/decision` | 1699 | `decision` | — | 200, 400, 401, 403, 404, 409 | code, error, status |
| `GET` | `/orgs/:id/members` | 1722 | — | — | 200, 401, 404 | error, members |
| `POST` | `/orgs/:id/members` | 1729 | `role`, `userId` | — | 200, 400, 401, 403, 404, 409 | code, error |
| `POST` | `/orgs/:id/members/:id/role` | 1753 | `role` | — | 200, 400, 401, 403, 404, 409 | code, error |
| `DELETE` | `/orgs/:id/members/:id` | 1771 | `operationId` | — | 202, 400, 401, 403, 404, 409 | code, deviceCount, error, removed, roomIds, state |
| `POST` | `/orgs/:id/leave` | 1791 | `operationId` | — | 202, 401, 404, 409 | code, deviceCount, error, left, roomIds, state |
| `POST` | `/org-purges/:id/mls-complete` | 1811 | — | — | 200, 401, 403, 404, 409 | code, error, mlsVerified, pendingDevices, state |
| `GET` | `/org-purges/initiated` | 1829 | — | — | 200, 401 | error, operations |
| `GET` | `/org-purges/delegated` | 1834 | — | — | 200, 401 | error, operations |
| `GET` | `/org-purges/pending` | 1839 | — | — | 200, 401 | error, operations |
| `POST` | `/org-purges/cleanup/challenge` | 1847 | `operationId` | — | 200, 400, 404, 429 | audience, error, retryAt |
| `POST` | `/org-purges/cleanup/list` | 1871 | `challengeId`, `signature` | — | 200, 403, 404, 429 | error, retryAt |
| `POST` | `/org-purges/cleanup/fetch` | 1888 | `challengeId`, `signature` | — | 200, 403, 404, 429 | error, retryAt |
| `POST` | `/org-purges/cleanup/ack` | 1909 | `challengeId`, `signature` | — | 200, 403, 404, 429 | acknowledged, duplicate, error, operationCompleted, operationId, retryAt |
| `GET` | `/mls/groups/:id/storage-scope` | 1931 | — | — | 200, 401, 404, 409 | code, error, scope |
| `POST` | `/org-purges/:id/ack` | 1955 | — | — | 200, 401, 404, 409 | acknowledged, code, duplicate, error, operationCompleted |
| `GET` | `/orgs/:id/settings` | 1970 | — | — | 200, 401, 404 | error, settings |
| `POST` | `/orgs/:id/settings` | 1977 | `field`, `value` | — | 200, 400, 401, 403, 404 | code, error, settings |
| `GET` | `/orgs/:id/settings/log` | 2002 | — | — | 200, 401, 403 | code, error, log |
| `GET` | `/orgs/:id/links` | 2013 | — | — | 200, 401, 403 | code, error, links |
| `POST` | `/orgs/:id/links` | 2021 | `targetOrgId` | — | 200, 400, 401, 403, 409 | code, error, status |
| `POST` | `/orgs/:id/links/:id/:action` | 2037 | — | — | 200, 401, 403, 404, 409 | code, error, status |
| `GET` | `/orgs/:id/admin-log` | 2065 | — | — | 200, 401, 403 | actions, code, error |
| `GET` | `/orgs/mine` | 2074 | — | — | 200, 401 | error, orgs |
| `POST` | `/login` | 2085 | `email`, `locale`, `userId` | — | 200, 202, 400, 401, 403, 429 | activateAt, approvalId, error, retryAt, status |
| `GET` | `/approvals` | 2214 | — | — | 200, 401 | approvals, error |
| `POST` | `/approvals/:id/:action` | 2225 | `bioGrant`, `code`, `pollSecret` | — | 200, 401, 403, 404 | error, ok, status |
| `POST` | `/pin/set` | 2273 | `currentPin`, `pin` | — | 200, 400, 401 | error, ok |
| `POST` | `/pin/remove` | 2288 | `currentPin` | — | 200, 401 | error, ok |
| `GET` | `/devices` | 2299 | — | — | 200, 401 | devices, error |
| `DELETE` | `/devices/:id` | 2307 | — | — | 200, 401, 404 | error, ok |
| `POST` | `/keys/upload` | 2318 | `device_keys`, `one_time_keys` | — | 200, 401, 403 | error, one_time_key_counts |
| `POST` | `/keys/query` | 2336 | — | — | 200, 400, 401, 413 | device_keys, error, failures |
| `POST` | `/keys/claim` | 2353 | — | — | 200, 400, 401, 413 | error, failures, one_time_keys |
| `PUT` | `/sendToDevice/:eventType/:txnId` | 2380 | — | — | 200, 400, 401, 403, 413, 429 | code, error |
| `GET` | `/sync` | 2456 | — | — | 200, 400, 401 | error, events, to_device |
| `POST` | `/rooms` | 2515 | `kind`, `members`, `name`, `orgId`, `roomId` | — | 200, 400, 401, 403, 404, 409 | code, error |
| `PUT` | `/rooms/:id/name` | 2563 | `name` | — | 200, 400, 401, 403, 404, 409 | error, name |
| `GET` | `/rooms/:id/members` | 2586 | — | — | 200, 401, 403 | admins, error, join_policy, members, name, owner, read_upto, visibility |
| `POST` | `/rooms/:id/members` | 2603 | `userId` | — | 200, 401, 403, 404, 409 | code, error, ok |
| `POST` | `/rooms/:id/roles` | 2632 | `role`, `userId` | — | 200, 400, 401, 403, 404, 409 | error, ok |
| `POST` | `/rooms/:id/capabilities` | 2648 | `capabilities`, `userId` | — | 200, 400, 401, 403, 404, 409 | capabilities, error, ok |
| `POST` | `/rooms/:id/owner` | 2667 | `userId` | — | 200, 400, 401, 403, 404, 409 | code, error, owner |
| `DELETE` | `/rooms/:id/members/:id` | 2687 | — | — | 200, 401, 403, 404, 409 | code, error, ok |
| `POST` | `/rooms/:id/settings` | 2719 | — | — | 200, 400, 401, 403 | error, ok |
| `POST` | `/rooms/:id/read` | 2741 | `upTo` | — | 200, 400, 401, 403 | error, ok |
| `GET` | `/rooms/mine` | 2757 | — | — | 200, 401 | error, kind, name, orgId, role, roomId, rooms |
| `GET` | `/rooms/search` | 2779 | — | `q` | 200, 400, 401 | error, rooms |
| `POST` | `/rooms/:id/join` | 2795 | — | — | 200, 401, 403, 404, 409 | code, error, status |
| `GET` | `/rooms/:id/requests` | 2828 | — | — | 200, 401, 403 | error, requests |
| `POST` | `/rooms/:id/requests/:id/:action` | 2838 | — | — | 200, 401, 403, 404, 409 | code, error, status |
| `POST` | `/rooms/:id/invites` | 2857 | — | — | 200, 400, 401, 403 | error, expiresAt, inviteId, maxUses, requiresApproval |
| `GET` | `/rooms/:id/invites` | 2876 | — | — | 200, 401, 403 | error, invites |
| `POST` | `/rooms/:id/invites/:id/revoke` | 2887 | — | — | 200, 401, 403, 404 | error, ok |
| `POST` | `/invites/join` | 2898 | `token` | — | 200, 400, 401, 404, 409 | error, roomId, status |
| `POST` | `/mls/groups/:id/commits` | 2927 | — | — | 200, 400, 401, 403, 404, 409 | code, currentEpoch, epoch, error, limit, replayed |
| `POST` | `/mls/groups/:id/messages` | 3051 | `clientMessageId`, `fileId`, `forwarded`, `kind`, `message` | — | 200, 400, 401, 403, 404, 409 | code, currentEpoch, error, event_id |
| `GET` | `/mls/removals` | 3115 | — | — | 200, 401 | error, removals |
| `GET` | `/mls/groups/:id/epoch` | 3121 | — | — | 200, 401, 403, 404 | epoch, error |
| `GET` | `/mls/groups/:id/commits` | 3133 | — | `since` | 200, 400, 401, 403, 404 | changes, commit, commits, error, sender, welcomeRecipients |
| `GET` | `/mls/welcomes` | 3147 | — | `orgId`, `scope` | 200, 400, 401 | epoch, error, roomId, welcome, welcomes |
| `POST` | `/mls/welcomes/:id/ack` | 3180 | — | — | 200, 400, 401, 404 | error, ok |
| `POST` | `/mls/key-packages` | 3214 | — | — | 200, 400, 401, 409 | error, stored |
| `GET` | `/mls/key-packages/count` | 3227 | — | — | 200, 401 | available, error |
| `POST` | `/mls/key-packages/last-resort` | 3233 | — | — | 200, 400, 401 | error, stored |
| `POST` | `/mls/key-packages/:id/claims` | 3243 | — | — | 200, 400, 401, 403, 404, 409, 429 | code, error, package, packages |
| `DELETE` | `/mls/key-packages/claims/:id` | 3282 | — | — | 200, 400, 401, 409 | code, error, released |
| `POST` | `/mls/key-packages/:id/claim` | 3292 | — | — | 200, 400, 401, 403, 409, 429 | code, error, package, packages |
| `POST` | `/rooms/:id/appearance` | 3315 | — | — | 200, 400, 401, 403 | error, ok |
| `POST` | `/rooms/:id/assets` | 3338 | — | — | 200, 401, 403, 409 | error, kind, size |
| `GET` | `/rooms/:id/assets/pending` | 3360 | — | — | 200, 401, 403 | assets, error |
| `GET` | `/rooms/:id/assets/:id` | 3373 | — | — | 200, 401, 404, 409 | assetId, contentType, dataBase64, encrypted, error, kind |
| `PUT` | `/rooms/:id/assets/:id` | 3385 | — | — | 200, 400, 401, 403, 404 | encrypted, error, size |
| `DELETE` | `/rooms/:id/assets/:id` | 3400 | — | — | 200, 401, 403, 404 | error, ok |
| `GET` | `/rooms/:id/stickers` | 3412 | — | — | 200, 401, 403 | error, stickers |
| `POST` | `/rooms/:id/events/:id/:action` | 3422 | `message`, `type` | — | 200, 400, 401, 403, 404, 409 | currentEpoch, error, event_id, ok |
| `POST` | `/rooms/:id/events` | 3461 | `content`, `forwarded`, `kind`, `type` | — | 200, 400, 401, 403, 409 | error, event_id |
| `GET` | `/rooms/:id/events` | 3481 | — | — | 200, 401, 403 | error, events |
| `POST` | `/recovery/start` | 3494 | `email`, `locale`, `userId` | — | 202, 400, 429 | error, ok, retryAt |
| `GET` | `/recovery/confirm` | 3564 | — | `token`, `user` | 400 | error |
| `POST` | `/recovery/confirm` | 3579 | `token`, `user` | — | — | not statically extracted |
| `POST` | `/recovery/cancel-by-code` | 3601 | `code`, `email`, `locale` | — | 200, 400, 403, 429 | error, ok |
| `POST` | `/recovery/cancel` | 3627 | — | — | 200, 401, 403, 404 | error, ok |
| `POST` | `/recovery/complete` | 3647 | `email`, `locale`, `userId` | — | 200, 400, 403, 404, 409, 410 | error, keyResetAt, ok |

## 3. Contract rules for the next pass

For every row, turn these candidates into a complete API contract:
1. Required/optional request properties, exact JSON types, format, min/max length, enum, normalization and default.
2. Path/query parameter type and validation.
3. Every success response schema, including nested objects, arrays, nullable values and pagination.
4. Every error response code, stable `error` and `code` values, retry semantics and privacy-preserving 404 behavior.
5. Authentication, device binding, role/capability and global barrier requirements from documents 12 and 20.
6. Persistence and side effects from documents 18 and 19, including email/push enqueue and object-store operations.
7. Exact test name and assertion from document 13.
8. Active client method and reachable UI control from documents 15 and 16, or a reasoned SYSTEM/API_ONLY classification.

## 4. UX/UI implications

- Do not design form controls from a field name alone. Confirm validation, format, conditional requiredness and server error codes.
- Do not display raw backend error strings by default. Map stable error codes to localized user-facing messages in Russian, English and Armenian.
- Preserve retry timing for 429/503 responses and durable pending states for queued email, push, MLS outbox and purge workflows.
- Treat signed object transfer as a separate binary protocol with upload/download progress, expiry, retry and membership/revocation failure states.
- Keep security/cryptographic implementation details out of ordinary UI; expose only safe status and actionable recovery guidance.
- The three DirectConversation tables do not imply a DirectConversation request/response contract; no current route is present.

## 5. Next pass

- [ ] Inspect all request validation helpers and record exact constraints.
- [ ] Expand response keys into full success/error DTO schemas.
- [ ] Map exact status/error code to localized UX states.
- [ ] Compare with Dart request/response models and API contract documents.
- [ ] Add route-to-test exact assertions and confirm which tests are conditional/skipped.
- [ ] Generate OpenAPI only after source reconciliation; do not hand-author a speculative contract.
- [ ] Confirm Web/iOS/Android client parity and binary transfer behavior.

**Conclusion:** all 126 handler blocks now have candidate request fields, query keys, status codes and inline response-key extraction. Complete request/response schemas and UX error-state mapping remain IN PROGRESS; no tests or endpoint calls were executed.

## Stage 10 error-state cross-reference

The literal error and stable code inventory for all 126 handler blocks is in [22-api-error-ux-state-inventory-stage10.md](22-api-error-ux-state-inventory-stage10.md). Use it to complete the response DTO, status and localized UX-state contract; do not expose raw English server messages as UI copy.
