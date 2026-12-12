# API route-to-test coverage map — pass 1

**Status:** IN PROGRESS — source/test-name mapping, not a test execution report  
**Canonical source baseline:** `main` at `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Server source:** `inone-development-archive-0.6.0/engine/src/server.js`  
**Test root:** `inone-development-archive-0.6.0/engine/test/`  
**Related documents:** [11 API route-handler inventory](11-api-route-handler-inventory.md), [12 API authentication/authorization inventory](12-api-authentication-authorization-inventory.md)

> The entries below prove that named test cases exist in the inspected source tree. They do not prove that tests were executed in this audit, that every branch of a route is covered, or that every test asserts the exact route/status claimed. Test-to-route associations are based on test names and source-level review and must be validated against each test body before being upgraded to complete coverage.

## 1. Evidence vocabulary

- **TEST SOURCE FOUND:** a named test case exists and appears relevant from its name/body.
- **PARTIAL:** relevant security behavior is tested, but the full route family, negative matrix, or backend mode is not covered by the evidence inspected.
- **GAP / UNMAPPED:** no exact test-to-route mapping was established in this pass.
- **NOT RUN HERE:** this documentation pass did not execute the test.

A test file may exercise multiple routes. A test count is not an endpoint coverage percentage.

## 2. Confirmed test-source clusters

### 2.1 Organization membership and room creation

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Organization-scoped room creation; non-member denied | `org-access.test.js:40` — «создать комнату в организации может только её участник; в неодобренной организации — никто» | TEST SOURCE FOUND |
| Prevent adding outsiders to organization room | `org-access.test.js:60` — «в комнату организации нельзя добавить постороннего; участник организации — можно» | TEST SOURCE FOUND |
| Storage scope derived from persisted room record; hidden from non-members | `org-access.test.js:79` — `storage scope comes only from the persisted room record and is hidden from non-members` | TEST SOURCE FOUND |
| Open join and organization membership | `org-access-joins.test.js:48`, `:90`, `:112`, `:151` | TEST SOURCE FOUND; concurrency cases are separate |
| PostgreSQL open-join/revocation race | `org-access-joins.test.js:182` | CONDITIONAL: skipped unless `DATABASE_URL` is set |

### 2.2 Organization roles, membership, settings and purge barrier

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Add members: owner/admin only; admin may add ordinary members only | `org-management.test.js:46` | TEST SOURCE FOUND |
| Change roles: owner only; last owner cannot be demoted | `org-management.test.js:65` | TEST SOURCE FOUND |
| Concurrent owner demotion invariant | `org-management.test.js:84` | TEST SOURCE FOUND |
| Audit write failure rolls back role/removal mutation | `org-management.test.js:101` | TEST SOURCE FOUND |
| Leave/remove creates purge operation; no premature completion before MLS Commit and device ACK | `org-management.test.js:141` | TEST SOURCE FOUND |
| KeyPackage claims blocked during organization purge | `org-management.test.js:220` | TEST SOURCE FOUND |
| Room creation/open join blocked after purge starts | `org-management.test.js:253` | TEST SOURCE FOUND |
| Stale room access through organization link revoked | `org-management.test.js:309` | TEST SOURCE FOUND |
| Revoked-device tombstone retained in purge ledger | `org-management.test.js:373` | TEST SOURCE FOUND |
| Server-derived MLS scope and membership check | `org-management.test.js:398` | TEST SOURCE FOUND |
| Organization-level membership/settings/list routes blocked | `org-management.test.js:456` | TEST SOURCE FOUND |
| Room metadata and previously issued file URLs blocked through alternate routes | `org-management.test.js:481` | TEST SOURCE FOUND |
| Authorized purge coordinator selection/delegation | `org-management.test.js:552`, `:582`, `:844` | TEST SOURCE FOUND |
| Durable purge ledger, assigned device and ACK completion | `org-management.test.js:689` | TEST SOURCE FOUND |
| Public room search, ownership transfer and sync privacy during purge | `org-management.test.js:728`, `:753`, `:799` | TEST SOURCE FOUND |
| Opaque to-device traffic blocked and queued payload hidden during purge | `org-management.test.js:918` | TEST SOURCE FOUND |
| Signed cleanup challenges do not restore ordinary access | `org-management.test.js:971` | TEST SOURCE FOUND |
| Organization settings: owner/admin only; validation, audit and rollback | `org-settings.test.js:46`, `:116` | TEST SOURCE FOUND |
| Organization quota and channel feature setting | `org-settings.test.js:66`, `:85`, `:100` | TEST SOURCE FOUND |

### 2.3 Room capabilities, role and message mutation

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Default member permissions and invite capability | `room-permissions.test.js:47`, `:60` | TEST SOURCE FOUND |
| Only owner grants capabilities/roles | `room-permissions.test.js:74`, `:85` | TEST SOURCE FOUND |
| send_messages, stickers/GIF and forward_messages capabilities | `room-permissions.test.js:97`, `:109`, `:125` | TEST SOURCE FOUND |
| Admin role grants invite/delete and demotion removes them | `room-permissions.test.js:150` | TEST SOURCE FOUND |
| Message edit/delete ownership and outsider denial | `room-edit-delete.test.js:64`, `:79`, `:91`, `:107`, `:150` | TEST SOURCE FOUND |
| Edit/delete timing and read-state constraints | `room-rules.test.js:66`, `:80`, `:94`, `:106`, `:122`, `:136` | TEST SOURCE FOUND |
| Room ownership transfer restricted to current owner and member | `room-owner.test.js:38`, `:51`, `:62` | TEST SOURCE FOUND |
| Room visibility and invite/link policy | `room-rules.test.js:151`, `org-links.test.js:59`, `:71`, `:96` | TEST SOURCE FOUND |

### 2.4 Device sessions, step-up and account security

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Access/refresh token lifecycle, expiry, rotation and logout | `sessions.test.js:36`, `:47`, `:63`, `:79`, `:91` | TEST SOURCE FOUND |
| New-device approval, wrong-device request and bounded pending logins | `security.test.js:42`, `:61`, `:94`, `:106`, `:119` | TEST SOURCE FOUND |
| PIN strength, brute-force lockout, parallel attempts and recovery requirement | `security.test.js:133`, `:150`, `:166`, `:183` | TEST SOURCE FOUND |
| Step-up bound to action, single use, expiry, attempt and rate limits | `stepup.test.js:103`, `:119`, `:143`, `:164` | TEST SOURCE FOUND |
| Last sign-in method cannot be detached without confirmation | `stepup.test.js:179` | TEST SOURCE FOUND |
| Passwordless provider account email step-up for cleanup-key enrollment | `stepup.test.js:211` | TEST SOURCE FOUND |
| Device-bound file download/upload confirmation and revocation | `files.test.js:76`, `:161`, `:177` | TEST SOURCE FOUND |

### 2.5 File transfer, signed URLs and membership revocation

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Download link bound to active device and current room membership | `files.test.js:76` | TEST SOURCE FOUND |
| Upload reservation, signed URL, completion and download lifecycle | `files.test.js:108` | TEST SOURCE FOUND |
| Signed upload integrity, expiry and device binding | `files.test.js:129`, `:146`, `:161` | TEST SOURCE FOUND |
| Revoked device invalidates pending upload | `files.test.js:177` | TEST SOURCE FOUND |
| Room membership required for file access and attachment | `files.test.js:218`, `:230` | TEST SOURCE FOUND |
| Upload/download fails closed after membership revoked | `files.test.js:365` | TEST SOURCE FOUND |
| Send capability revocation discards ciphertext | `files.test.js:458` | TEST SOURCE FOUND |
| Quota, concurrency, tombstone and cleanup behavior | `files.test.js:251`, `:261`, `:318`, `:332`, `:406`, `:427`, `:440` | TEST SOURCE FOUND |

### 2.6 Operational and API contract guards

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Health/readiness are unauthenticated; readiness fails closed when storage unavailable | `server-ops.test.js:20`, `:33`, `:131` | TEST SOURCE FOUND |
| Request size, security headers, safe errors and logging privacy | `server-ops.test.js:43`, `:57`, `:69`, `:91`, `:143`, `:206` | TEST SOURCE FOUND |
| Trusted proxy chain for forwarded client IP | `server-ops.test.js:165` | TEST SOURCE FOUND |
| API operation manifest must have backend handlers | `api-contract.test.js:50` | TEST SOURCE FOUND; this is a static contract assertion |
| MLS message transport rejects legacy room-event POST | `api-contract.test.js:78` | TEST SOURCE FOUND |
| Organization/room role gates remain backend-owned | `api-contract.test.js:94` | TEST SOURCE FOUND |
| Login/device security and recovery cases | `security.test.js`, `sessions.test.js`, `stepup.test.js` | PARTIAL: no complete route-by-route mapping in this pass |

### 2.7 Organization links and concurrency

| API/behavior | Test source and exact case | Assessment |
|---|---|---|
| Cross-organization membership blocked by default; bilateral admin approval for links | `org-links.test.js:59`, `:71` | TEST SOURCE FOUND |
| Either side can revoke link and remove cross-room memberships | `org-links.test.js:96` | TEST SOURCE FOUND |
| Stale accept after concurrent revoke rejected | `org-links.test.js:117` | TEST SOURCE FOUND |
| PostgreSQL invitation/link-revocation, message/revocation and audit rollback races | `org-links.test.js:162`, `:216`, `:270`, `:320` | CONDITIONAL: skipped unless `DATABASE_URL` is set |

## 3. Explicit gaps and unmapped route families

The following are **not declared untested**; they are simply not mapped to exact test cases in this pass. Search results or broad suite names are insufficient evidence to mark them covered.

1. **Registration and provider verification:** map `/auth/nonce`, `/auth/provider/verify`, `/register/provider`, `/register/email*`, `/register`, `/login` to exact positive, replay, expiry, duplicate-identity, provider mismatch and rate-limit cases.
2. **Recovery:** map every recovery start/confirm/cancel/complete branch to exact tests for enumeration resistance, expiry, one-time use, invalidation and recovery-window barriers.
3. **User search and profile:** verify cross-account visibility, privacy-preserving 404 behavior, rate limit and profile mutation scope.
4. **Device inventory/revocation:** map list/delete/signing-key routes, cross-account device IDs, self-revocation, revoked-device behavior and step-up.
5. **Direct messages and sync:** map `/sync`, `/sendToDevice/*`, delivery ACK, recipient/device validation, queue privacy and cross-account isolation.
6. **MLS:** map every group, commit, message, welcome, key-package upload/claim and cleanup route to exact tests for room membership, device binding, epoch/state and replay.
7. **Invites and requests:** exact mapping for create/accept/revoke/expire, wrong-organization, wrong-role, replay and concurrent revocation.
8. **Organization requests, admin journal, platform roles:** exact route-level tests for owner/admin/platform-admin distinctions and audit rollback.
9. **Backup email and sensitive account operations:** exact route-level mapping beyond the step-up helper tests.
10. **Operational/test-only routes:** verify deployment ingress policy for health/readiness and ensure test UI cannot be enabled in production; source tests alone do not prove deployed ingress.

## 4. Conditional test execution risk

Several PostgreSQL race tests are explicitly guarded by `skip: !process.env.DATABASE_URL`. A green generic test command does not prove those cases ran unless the CI job supplies a PostgreSQL URL and reports the cases as executed. Preserve the distinction between:
- test exists;
- test executed;
- test skipped;
- assertion passed.

Relevant conditional cases include `org-access-joins.test.js:182` and `org-links.test.js:162,216,270,320`. The organization-management suite also contains database-dependent setup and must be inspected for skip behavior in the CI environment.

## 5. Audit conclusion for this pass

- Strong, concrete source-level test clusters exist for room capability/role enforcement, organization membership/roles, purge barriers, device-bound file transfer, session lifecycle and step-up.
- The test suite includes meaningful negative and concurrency scenarios, including explicit PostgreSQL-conditional race cases.
- **No global coverage percentage is supportable yet.** The 126 route-handler inventory rows have not been normalized and matched one-by-one to test assertions.
- No test command was executed during this documentation pass. All rows above mean test source was found, not that the test passed in the current run.
- No application code or test code was changed.

## 6. Stage 2 inventory count update (2026-12-12)

The route-handler manifest contains 126 handler rows / 128 normalized method-path pairs. The test directory contains 100 `*.test.js` files and 2 helper JavaScript files. Flutter contains 24 test files and 1 integration test file. These are source-tree counts only; no test command was executed in this audit. Combined source-count and storage crosswalk notes: [14-api-storage-reference-crosswalk-stage2.md](14-api-storage-reference-crosswalk-stage2.md). The route-by-route test assertions still require completion.

## 7. Required next pass

- [ ] Parse all 126 method/path rows into canonical route IDs, including duplicate handler branches and aliases.
- [ ] Read full test bodies for every proposed mapping and record exact request method/path plus asserted status/result.
- [ ] Capture exact test command, workflow run, job and executed/skipped counts for each suite.
- [ ] Map all route rows to positive and negative test cases or mark a concrete gap.
- [ ] Add explicit coverage for cross-account, cross-device, non-member, wrong-role, revoked-device, replay, expired-proof and pending-purge cases where absent.
- [ ] Review PostgreSQL CI setup to prove conditional concurrency tests actually execute.
- [ ] Reconcile route schemas and client callers.
- [ ] Independent review before declaring route coverage complete.

## 8. Evidence boundary

Inspected test sources at the canonical main baseline. Representative blob SHAs: `org-access.test.js` `93edcfb7e31414bb4eb44c9464fb4948c6620a7d`; `org-management.test.js` `5a4328544aae4ab9e893ed138c1c3d72346b21c9`; `stepup.test.js` `ce1322370ac4f4f63f7593a1549d9f8bcc23080a`; `files.test.js` `8d0fa39f1da2cc1c42e282c897b1383556e3eb26`; `room-permissions.test.js` `c3e9f9510feb4548d18034bb40318200bbe21fe2`; `server-ops.test.js` `7d1e32ad59fe29abe628f047d40737db13d4a67b`.

This is a documentation-only test-source inventory. It is not a test execution, penetration test, runtime verification or security certification.

## Stage 7–8 cross-reference

Use [19-api-route-storage-call-crosswalk-stage7.md](19-api-route-storage-call-crosswalk-stage7.md) for per-handler storage calls and [20-api-route-auth-marker-matrix-stage8.md](20-api-route-auth-marker-matrix-stage8.md) for provisional local access markers. Neither document proves test execution or complete route assertion coverage.

## Stage 9 contract cross-reference

The candidate body/query fields, status codes and inline response keys for each handler are in [21-api-request-response-field-inventory-stage9.md](21-api-request-response-field-inventory-stage9.md). Exact tests must assert the corresponding request and status/error branches.

## Stage 10 error-assertion cross-reference

See [22-api-error-ux-state-inventory-stage10.md](22-api-error-ux-state-inventory-stage10.md) for literal error variants and stable codes by route. The next test pass must assert code/status stability and retry/privacy behavior.

## Stage 12 validation test cross-reference

See [24-validation-test-crosswalk-stage12.md](24-validation-test-crosswalk-stage12.md) for exact test names/line numbers for identity, phone, recovery, room, invite, appearance, MLS and file validation rules, plus unverified boundaries.

## Current-main test mapping note — stage 15

- Contact Card routes are implemented by a mounted subrouter, not individual `server.js` route branches. Exact route IDs API-129–API-147 and adapter assertions are recorded in `28-api-route-id-and-current-assertion-matrix-stage15.md`.
- `contact-card-http-api.test.js` contains 18 adapter tests, but those tests use injected mocks. The production runtime intentionally leaves `addToContacts` unavailable and returns null for non-self subject projection.
- Dedicated Contact Card workflow exists but no exact-SHA run was found for the current-main port; the main `npm test` and `test:db` scripts omit the Contact Card test glob.
