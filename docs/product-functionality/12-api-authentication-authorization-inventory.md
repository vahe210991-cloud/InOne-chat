# API authentication and authorization inventory — pass 1

**Status:** IN PROGRESS — source-backed classification pass 1  
**Canonical source:** `inone-development-archive-0.6.0/engine/src/server.js`  
**Source baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Source blob inspected:** `0f6da329c427ac0cdca3c009cde3b40f03b75c0c`  
**Related route manifest:** [11-api-route-handler-inventory.md](11-api-route-handler-inventory.md)

> This document records observed source-level access controls. It is not a security certification. It does not claim that all 126 route/handler rows have been individually audited, that every negative case is tested, or that runtime behavior has been exercised.

## 1. Classification model

Every operation must ultimately receive all applicable labels, not just one:

- **Public / proof-gated:** no bearer session is required, but a one-time token, verified identity proof, recovery code, or equivalent proof gates the action.
- **Authenticated account:** `authed(req)` establishes an account session.
- **Device-bound:** authorization is additionally scoped to the session's `deviceId`, device status, device signing key, or a signed URL bound to that device.
- **Resource-scoped:** owner, room membership, organization membership, link/invite, or target-user relationship is checked for the referenced resource.
- **Role/capability-gated:** owner/admin/platform role or a room/organization capability is required.
- **System/operational:** health/readiness, internal worker or protocol operations; not a user-facing feature.
- **Test-only/config-gated:** reachable only under explicit test configuration.
- **Rejected/compatibility:** route intentionally fails closed and must not be counted as a supported product operation.

A route can have several labels. Global middleware/barriers and handler-local checks are recorded separately.

## 2. Cross-cutting gates confirmed in source

The request pipeline contains checks before normal route dispatch:

1. Maintenance mode rejects non-GET requests except the explicit logout/token-refresh exceptions, with 503.
2. Expired bearer access tokens are rejected before route handling.
3. Recovery-window restrictions reject most write operations except the explicit allowlist and route-specific cancellation behavior.
4. Organization purge barriers restrict room-scoped operations, file transfers and KeyPackage claims; organization-scoped paths also check pending purge membership.
5. Object storage uses signed, expiring transfer proofs, owner/device binding, device-revocation checks, live membership/organization checks and file-state checks.
6. Individual handlers still enforce authentication, ownership, membership, role, capability, step-up, rate-limit and state-transition conditions.

**Interpretation:** a global middleware check does not make every route authenticated. Public auth/recovery routes and operational probes intentionally have different access semantics.

## 3. Source-confirmed route examples

| Route family / operation | Observed access model | Source evidence | Remaining verification |
|---|---|---|---|
| `POST /auth/nonce` | Public, rate-limited; issues short-lived one-time nonce | Handler issues nonce token with no user ID | Negative/replay tests and exact test names |
| `POST /auth/provider/verify` | Public, rate-limited; consumes nonce and verifies Google/Apple token; returns short-lived proof/ticket | Nonce consumption, provider allowlist/config and token verification | Provider-specific test mapping and live-provider configuration |
| `POST /register/provider` | Public, rate-limited; requires single-use provider ticket; creates verified account | Ticket consumption and duplicate identity checks | Registration test mapping |
| `POST /register/email`, `POST /register/email/confirm`, `POST /register` | Public, configuration-gated verified registration; email proof and registration token; open registration is a separate configured branch | Explicit `registrationMode === 'verified'` branch and token validation | Confirm open-mode branch, test coverage and contract parity |
| `POST /login` | Public credential/proof exchange; rate/abuse controls and device/session creation | Login handler resolves account, validates password or provider proof and issues session | Device approval/revocation negative tests and full branch map |
| `GET /healthz`, `GET /readyz` | Operational probes; no product-user authorization | Liveness response; readiness checks persistence | Confirm deployment ingress/network policy outside application handler |
| `GET /test-ui/*` | Test-only; enabled only with `testUi: true` | Explicit test UI configuration gate | Ensure excluded from production route counts and deployment config |
| `POST /account/backup-email/start`, `/remove` | Authenticated account + device-bound step-up for sensitive change | `authed(req)`, `verifyStepUp` with action and device ID | Confirm/other mutation route mapping and tests |
| `POST /devices/signing-key`, `/cleanup-signing-key`, `/signing-key/remove` | Authenticated account + current-device key namespace + action-specific step-up | Key stored under `key(userId, deviceId)`; `verifyStepUp` | Revoked-device and cross-device negative test mapping |
| `POST /stepup/biometric/challenge`, `/confirm` | Authenticated account; challenge bound to account/device/action; signed response required | Challenge payload includes device ID/action/nonce; confirm checks account, device and signature | Replay, expiry and cross-device test mapping |
| `POST /stepup/email/start`, `/confirm` | Authenticated account; action allowlist, account rate limit and one-time email code | `STEPUP_ACTIONS`, `passwordSignInAllowed`, code verification | Exact allowed actions and tests |
| `GET /users/search` | Authenticated account; rate-limited; result visibility constrained by shared organization/link | `authed(req)`, `searchPerAccount`, `sharesOrgOrLink`; non-visible target returns 404 | Privacy enumeration tests and UI caller |
| `GET /devices`, `DELETE /devices/:id` | Authenticated account; device inventory/deletion scoped to current account | Device lookup uses `key(me.userId, targetDeviceId)` | Self-revocation semantics and test mapping |
| `POST /keys/upload` | Authenticated and device-bound; submitted key owner/device must match session | Explicit user/device equality check | Test exact mismatch and revoked-device cases |
| `POST /sendToDevice/:eventType/:txnId`, `GET /sync` | Authenticated account; active purge restrictions; delivery/session data scoped to current account/device | `authed(req)`, purge checks, device-scoped storage key | Per-event authorization and recipient-device validation |
| `POST /rooms` | Authenticated account; channel creation also checks organization setting and feature flag; membership/owner assignment is server-derived | `authed(req)`, channel setting/flag checks, member construction | Full owner/admin/capability rules and tests |
| Room membership, roles, settings, requests, invites | Authenticated plus route-specific room membership, ownership/admin role, capability, invite and organization gate | Handler-specific checks across room route blocks | Individualize every method/path row and verify negative cases |
| Organization settings, links and admin log | Authenticated plus organization membership/role; pending purge barrier | Organization route handlers and pre-dispatch purge guard; admin-log denial text explicitly names owner/admin | Exact role predicates and test names |
| MLS group commits/messages, welcomes and key packages | Authenticated; device-bound key-package state; room membership and organization/purge access gates | `authed(req)`, device-scoped storage, membership and org-gate checks | Full per-route MLS authorization matrix and tests |
| File reservation/completion/download | Authenticated reservation/completion; signed upload URL bound to owner device; download signature bound to requester account/device; live room membership/ownership rechecked | `handleObjectRequest`, room membership and signature checks | Expiry/replay/tamper tests and all file route branches |
| Recovery start/confirm/cancel-by-code/complete | Public proof-gated recovery operations using email/code/link tokens; `/recovery/cancel` additionally requires authenticated pre-existing device | One-time recovery link/code checks; authenticated cancel checks device creation time | Enumeration resistance, rate limiting, recovery-window negative tests |
| `POST /rooms/:id/events` | Authenticated compatibility route intentionally returns 409; not a supported message-send endpoint | Handler is fail-closed; supported transport is MLS messages | Ensure clients/tests do not treat it as active send API |

## 4. Important distinctions

- **Authentication is not authorization.** An `authed(req)` call proves an active session, not permission to access an arbitrary room, organization, device or file.
- **Account scope differs from device scope.** Signing keys, MLS key packages, sync cursors and some transfers are explicitly device-bound.
- **Role checks are not interchangeable.** Organization owner/admin, room owner/admin, platform admin and ordinary member must be documented independently.
- **404 can be a privacy control.** For user search, a target outside the shared organization/link visibility rule is returned as not found rather than disclosed as forbidden.
- **Recovery is not a normal authenticated flow.** Several recovery operations are intentionally public but require unguessable, expiring proof material.
- **Global purge and recovery barriers are stateful authorization controls.** Their behavior must be included in negative-case coverage, not treated as incidental middleware.

## 5. Findings and audit risks to carry forward

1. The route manifest's 126 rows are handler branches, not a count of production endpoints. This authorization pass must retain test-only, operational, special-dispatch and intentionally rejected classifications.
2. The current pass confirms representative controls and several complete security patterns, but it does **not** yet classify every route row individually.
3. The API contract, handler source and backend tests have not yet been reconciled route-by-route. No test name is marked PASS in this document because the exact test-to-route mapping was not completed in this pass.
4. The source-level review does not prove production ingress restrictions for `/healthz`, `/readyz` or test UI. Deployment configuration must be checked separately.
5. Provider verification behavior depends on provider configuration and external identity-provider availability; source presence is not live-provider acceptance.
6. No runtime authorization tests, fuzzing, penetration test or physical-device validation were executed for this documentation pass.

## 6. Stage 2 reconciliation update (2026-12-12)

The route manifest currently contains 126 handler rows / 128 normalized method-path pairs. One pair is test-only and two are operational probes. This document still does not classify every pair individually. The detailed route/store/test source counts and corrected storage-reference check are recorded in [14-api-storage-reference-crosswalk-stage2.md](14-api-storage-reference-crosswalk-stage2.md). The 190 unique server `storage.*` references resolve by name in both store implementations; this is not semantic parity certification.

## 7. Required next pass

- [ ] Expand the table to one row per normalized method/path branch from document 11.
- [ ] Capture exact handler source line ranges and exact predicate names for every row.
- [ ] Record public/authenticated/device-bound/resource-scoped/role/capability labels independently.
- [ ] Map every row to exact backend test file and test name, including expected 401/403/404/409/503 cases.
- [ ] Identify missing negative tests for cross-account, cross-device, non-member, wrong-role, revoked-device, pending-purge and recovery-window cases.
- [ ] Reconcile request/response contract and Flutter/Rust callers for every route.
- [ ] Review deployment ingress for operational/test-only paths.
- [ ] Obtain independent review before changing audit status or treating any gap as closed.

## 8. Evidence boundary

Source inspected: canonical `server.js` at 3,738 lines, blob SHA above. The route-handler inventory is linked for the complete first-pass method/path list. This document is source inspection only. No application code, schema, feature flag, deployment setting, workflow, release gate or `main` branch was changed. PR #268 remains Draft and unmerged.

## Stage 8 handler marker cross-reference

The provisional local access-marker classification for all 126 handler blocks is in [20-api-route-auth-marker-matrix-stage8.md](20-api-route-auth-marker-matrix-stage8.md). The 103 authenticated / 19 public-proof-system / 1 signed-transfer / 2 operational / 1 test-only counts are handler-block classifications, not security certification. Each route still requires exact predicate, global gate and negative-test review.

## Stage 9 request/response cross-reference

Use [21-api-request-response-field-inventory-stage9.md](21-api-request-response-field-inventory-stage9.md) alongside this document. The field inventory does not replace auth, device, resource, role, capability or global barrier requirements.
