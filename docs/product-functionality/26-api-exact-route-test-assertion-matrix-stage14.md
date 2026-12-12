# API exact route → test assertion matrix — stage 14

**Status:** IN PROGRESS — first exact assertion pass; not a coverage certification  
**Audit head at inspection:** `05c3687dfade0075f560df6a2cff4046f0e8ce2f`  
**Main baseline:** `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Canonical handler:** `inone-development-archive-0.6.0/engine/src/server.js` (3,738 lines)  
**Route source index:** [11-api-route-handler-inventory-stage?](11-api-route-handler-inventory.md)  
**Authorization markers:** [20-api-route-auth-marker-matrix-stage8.md](20-api-route-auth-marker-matrix-stage8.md)  
**Prior test-source inventory:** [13-api-route-test-coverage-map.md](13-api-route-test-coverage-map.md)  
**Validation assertions:** [24-validation-test-crosswalk-stage12.md](24-validation-test-crosswalk-stage12.md)

> This stage deliberately separates route existence, a test's source assertions, and evidence that the test executed. A matching test name alone is not sufficient. The table below records only associations for which the test body was inspected in this pass. Anything not explicitly mapped remains UNMAPPED or PARTIAL, even if a broad test suite happens to exercise related code.

## 1. Status semantics used in this matrix

| Status | Applied when |
|---|---|
| VERIFIED | Inspected test issues the exact route (or the directly corresponding API operation) and asserts the relevant expected result/denial. CI execution is separately recorded below. |
| PARTIAL | A test exercises the route or a meaningful sub-behavior, but not the complete request/auth/error/replay/expiry/ownership matrix. |
| UNMAPPED | No exact route-to-test assertion was established from inspected test bodies. |
| SKIPPED | The relevant test exists but its explicit skip condition was true in the CI environment. |
| NOT_EXECUTED | Test source exists, but the applicable CI invocation is not evidenced. |
| CONFLICT | Source behavior and the expected contract/test assertion disagree. |
| NEEDS_RUNTIME | Source and tests cannot establish deployed provider, ingress, device, or production behavior. |

A route may have several statuses for different assertions. The row status is the conservative aggregate, not a claim that every branch is covered.

## 2. CI execution facts for this audit head

The GitHub Actions API returned these completed runs for exact head SHA `05c3687dfade0075f560df6a2cff4046f0e8ce2f`:

- `Validate recovered InOne P0 source`, run `48918651313`: success, 10/10 jobs successful.
- `InOne exact-SHA acceptance gate`, run `48918651321`: success.

The workflow source `.github/workflows/validate-published-p0.yml` pins checkout to `github.event.pull_request.head.sha || github.sha`. Its `backend-node` job runs `npm test`; its `postgres-integration` job provisions PostgreSQL 16, exports `DATABASE_URL=postgresql://inone:inone@localhost:5432/inone_test`, and runs `npm run test:db`. Both upload retained text logs as artifacts.

The backend `package.json` defines:
- `npm test`: explicit Node test-file list, including `identity.test.js`, `providers.test.js`, `stepup.test.js`, `files.test.js`, `org-access-joins.test.js`, `org-links.test.js`, `org-management.test.js`, `room-permissions.test.js`, `invites.test.js`, `mls-*.test.js` and others.
- `npm run test:db`: explicit PostgreSQL test-file list, including `direct-conversation-db.test.js`, `org-links.test.js`, `org-access-joins.test.js`, organization isolation, MLS, files, sync, migration and delivery DB tests.

**Execution result (verified from decoded job logs):** backend Node suite: **489 tests, 477 pass, 0 fail, 12 skipped, 0 cancelled**. PostgreSQL integration suite: **243 tests, 243 pass, 0 fail, 0 skipped, 0 cancelled**. These are test-run counts from run 48918651313 on exact SHA `05c3687dfade0075f560df6a2cff4046f0e8ce2f`, not coverage percentages. The jobs also uploaded their retained logs as artifacts.

### PostgreSQL conditional cases

Inspected source confirms these cases are guarded by `{ skip: !process.env.DATABASE_URL }`:

| File / test case | Assertion in body | CI execution determination |
|---|---|---|
| `org-access-joins.test.js` — “F-02 PostgreSQL: revocation waits for an in-flight open join and removes its room membership” (around line 182) | Holds a real PostgreSQL membership `FOR SHARE` lock, issues revocation `FOR UPDATE`, then asserts the in-flight join resolves before revocation and the final room membership is removed. | Skipped in Node job (test 253); **passed** in PostgreSQL job (test 112) with DATABASE_URL. |
| `org-links.test.js` — F-04 PostgreSQL invitation/link-revocation race (around line 162) | Pauses invitation after active-link share lock; revocation follows; asserts revoked link and removal of the invited member. | Skipped in Node job (test 276); **passed** in PostgreSQL job (test 133). |
| `org-links.test.js` — F-05 PostgreSQL room-message/link-revocation race (around line 216) | Serializes message write against revocation; asserts write committed before linearization point and post-revocation write returns `org_not_member`. | Skipped in Node job (test 277); **passed** in PostgreSQL job (test 134). |
| `org-links.test.js` — F-03 PostgreSQL audit-failure rollback (around line 270) | Injects failure at `INSERT INTO admin_action_log`; asserts 500, rollback of link/membership/audit state, then successful retry. | Skipped in Node job (test 278); **passed** in PostgreSQL job (test 135). |
| `org-links.test.js` — F-02 PostgreSQL cross-org link/open-join race (around line 320) | Exercises lock ordering between open join and cross-org link revocation; asserts final membership is removed. | Skipped in Node job (test 279); **passed** in PostgreSQL job (test 136). |

The CI job steps show PostgreSQL 16 service initialization, `pg_isready` health checks, client installation, `npm ci`, and execution of the DB script. Decoded logs confirm all five named conditional race/rollback cases above passed in the DB suite. The Node suite skipped those five cases, as expected without DATABASE_URL.

## 3. Exact route assertions established in inspected test bodies

Source line references below point to the canonical server handler blocks listed in document 19. Test line numbers are from the named test files at the audit head. “VERIFIED” is limited to the specific assertion stated, not the entire route contract.

| HTTP route | Handler source lines | Test / exact case | Actual assertions inspected | Status |
|---|---:|---|---|---|
| `POST /auth/nonce` | 914–920 | `providers.test.js`, helper `nonceOf` used by provider-flow tests | Calls route and consumes returned nonce in subsequent provider verification. The nonce helper alone does not assert replay/expiry. | PARTIAL |
| `POST /auth/provider/verify` | 922–947 | `providers.test.js` provider verification cases (from stage 12: around 130, 168, 321) | Signed Google/Apple claims, issuer/audience/time/algorithm/nonce/email checks; JWKS failure asserts generic 503. | PARTIAL |
| `POST /register/provider` | 949–983 | `providers.test.js`, `newGoogleAccount` helper and provider registration cases | Uses one-time provider ticket to create account; associated cases exercise provider identity and proof flow. Complete duplicate/replay branch mapping remains open. | PARTIAL |
| `POST /account/backup-email/start` | 987–1006 | `backup-email.test.js` around 108, 132, 160, 193 | Verification code, one-time token, uniqueness/one-backup rules and rate limit assertions. | PARTIAL |
| `POST /account/backup-email/confirm` | 1008–1033 | `backup-email.test.js` around 108 | Confirmation and one-time verification flow asserted. | PARTIAL |
| `POST /account/backup-email/remove` | 1035–1046 | `backup-email.test.js` around 175 | Removal without proof denied; proof-authorized removal path. | PARTIAL |
| `POST /stepup/email/start` | 1142–1160 | `stepup.test.js` S1, S2, S3, S4, S5 | Password-vs-email-code behavior, action binding, expiry, failed-attempt lock and 5/hour limit. | VERIFIED for these step-up assertions |
| `POST /stepup/email/confirm` | 1162–1182 | `stepup.test.js` S2–S5 | Wrong action denied (403), valid action succeeds (200), same proof replay denied (403), expired code returns 410, five wrong attempts invalidate the correct code, rate limit asserted. | VERIFIED for action/replay/expiry/attempt assertions |
| `POST /account/providers` | 1183–1204 | `stepup.test.js` S3 | Sends route with step-up token and provider nonce; asserts success; action-mismatched token denied. | PARTIAL |
| `POST /account/providers/remove` | 1206–1218 | `stepup.test.js` S3 | Valid action-specific token succeeds; replay of same token denied 403. | VERIFIED for action binding and replay |
| `POST /register/email` | 1221–1238 | `identity.test.js` I1, I2, I6, I8 | Starts email registration, wrong code, rate limit, one-time code/token and expiry flow. | PARTIAL |
| `POST /register/email/confirm` | 1240–1259 | `identity.test.js` I1, I2, I8 | Wrong code denied; correct code yields registration token; expiry and one-time use asserted. | VERIFIED for code/token lifecycle |
| `POST /register` | 1261–1306 | `identity.test.js` I1, I3, I4, I8 | Account creation, duplicate email privacy, nickname format/uniqueness, one-time registration token. Open-mode and verified-mode full branch parity remain open. | PARTIAL |
| `GET /users/search` | 1315–1329 | `identity.test.js` I5 | Exact/case-insensitive match, no email disclosure, partial match returns 404, rate limit returns 429. | VERIFIED for tested search/privacy assertions |
| `GET /profile` | 1331–1343 | `security-matrix.test.js` response-secret test | Fetches profile and asserts response has no secret/hash/password/PIN/token-hash/salt fields. Profile visibility and all account isolation cases remain open. | PARTIAL |
| `POST /account/phone`, `POST /account/phone/confirm` | 1393–1443 | `phone-international.test.js` around 37, 53, 62, 87, 98, 110, 121 | Normalization, non-mobile/invalid values, country allow/block, duplicate phone and explicit unavailable SMS behavior. | PARTIAL; live SMS NEEDS_RUNTIME |
| `POST /login` | 2085–2211 | `identity.test.js` I1; `bruteforce.test.js` cases around 31, 44, 57; `sessions.test.js` | Successful credential flow, generic known/unknown-account response and increasing delay. Full device approval/provider/revoked-device branches remain open. | PARTIAL |
| `POST /token/refresh`, `POST /logout` | 1458–1487 | `sessions.test.js` | Session lifecycle test family exists; exact per-route assertion extraction remains to be recorded. | PARTIAL |
| `POST /files`, `PUT /objects/:fileId`, `POST /files/:id/complete`, `GET /files/:id/url`, `GET /objects/:fileId` | 543–677; 1488–1574 | `files.test.js`: “full path: upload by signed URL, complete, download by link”; “signature protects size/checksum”; “upload link expires after 15 minutes”; “completion bound to reserving device”; “revocation invalidates upload link”; “download link bound to active device/current room membership” | Direct HTTP requests across reservation, signed PUT, completion, link issue and download. Asserts status, exact bytes, content-disposition/nosniff, signature/expiry tamper denial, cross-device denial, device revocation and membership revocation. | VERIFIED for the asserted transfer lifecycle |
| `POST /rooms`, `POST /rooms/:id/settings`, `POST /rooms/:id/join` | 2515–2559; 2719–2737; 2795–2824 | `org-access-joins.test.js`: open group outsider denied 403 + `org_not_member`, organization member succeeds; legacy direct approval denied 409 + `mls_approval_required`; invite join tests; race cases | Tests call exact paths and assert HTTP status, stable error code, membership unchanged/pending request retained, and allowed join outcome. PostgreSQL race is conditional and covered separately above. | VERIFIED for organization-gated join and fail-closed legacy approval assertions |
| `POST /orgs/:id/links`, `POST /orgs/:id/links/:id/:action` | 2021–2062 | `org-links.test.js`: proposal/accept/revoke; wrong-side accept 403 + `link_own_side`; ordinary member accept 403; duplicate link 409; cross-org member invitation; revoke removes membership; PostgreSQL race/rollback cases | Exact HTTP route calls and status/code assertions; stale transition and DB race/rollback cases are in same file. | VERIFIED for listed link lifecycle and authorization assertions; DB-specific cases eligible in test:db |
| `POST /orgs/:id/members`, `POST /orgs/:id/members/:id/role`, `DELETE /orgs/:id/members/:id`, `POST /orgs/:id/leave` | 1729–1806 | `org-management.test.js` cases around 46, 65, 84, 101, 141, 220, 253, 309, 373 | Owner/admin membership constraints, owner-only role changes, last-owner invariant, audit rollback, purge lifecycle, KeyPackage barrier, post-purge room/join barrier, stale link access and tombstone assertions. | PARTIAL: route families share tests; each method/target/negative branch still needs individual row closure |
| `POST /rooms/:id/roles`, `POST /rooms/:id/capabilities`, `POST /rooms/:id/members/:id`, `POST /rooms/:id/settings` | 2632–2737 | `room-permissions.test.js` around 47, 60, 74, 85, 97, 109, 125, 150; `room-rules.test.js` around 66, 80, 94, 106, 151, 169 | Default member capabilities, invite/send/forward/sticker permissions, owner-only grants, unknown capability rejection, admin promotion/demotion, edit/delete windows and invalid settings. | PARTIAL |
| `POST /rooms/:id/invites`, `GET /rooms/:id/invites`, `POST /rooms/:id/invites/:id/revoke`, `POST /invites/join` | 2857–2923 | `invites.test.js` around 78, 131, 143, 157, 223, 236; `org-access-joins.test.js` invite join case | Permission, QR/token, max uses, expiry, revoke, invalid parameters, concurrent max-use; organization outsider denied and member allowed. | PARTIAL |
| `POST /mls/groups/:id/commits`, `POST /mls/groups/:id/messages`, MLS welcomes/key-package routes | 2927–3311 | `mls-groups.test.js`, `mls-membership.test.js`, `mls-messages.test.js`, `mls-keys.test.js`, `mls-idempotency.test.js`, `mls-expiry.test.js`, `mls-device-removal.test.js`, `mls-sizes.test.js`; `api-contract.test.js` CH-02 | Source tests cover commit/message membership/epoch, key package validation/claim, idempotency, expiry/device removal and size rules. CH-02 is a static source-contract assertion, not a runtime endpoint test. Exact route-to-test assertions for each MLS operation remain to be enumerated. | PARTIAL |
| `GET /sync`, `PUT /sendToDevice/:eventType/:txnId` | 2380–2512 | `sync-ack.test.js`, `to-device-security.test.js`, `delivery.test.js` | Delivery/read/ack and device security test clusters exist. Exact request-path, event-type and recipient-device assertions need per-case extraction. | PARTIAL |
| `GET /rooms/mine` | 2757–2778 | `rooms-mine.test.js`; dedicated P0 room-list job | Dedicated test file is run in CI by `node --test test/rooms-mine.test.js`; exact case assertions and log totals remain to be transcribed. | PARTIAL |
| `GET /rooms/:id/events`, `POST /rooms/:id/events` | 3422–3490 | `api-contract.test.js` CH-02; room/MLS tests | Static contract test asserts legacy POST returns 409 and messages are routed through MLS; GET event retrieval is checked structurally but not proven by that test as a live route assertion. | PARTIAL for GET; VERIFIED for intentional legacy POST rejection assertion |
| `GET /healthz`, `GET /readyz`, `GET /test-ui/*` | 773–783; 1309–1314 | `server-ops.test.js`, `test-ui.test.js` | Operational health/readiness and test UI source tests exist. Deployed ingress policy and production testUi configuration remain outside this route test evidence. | NEEDS_RUNTIME |
| Remaining routes in documents 11/19/20/21 | See route inventory and handler source ranges | No exact request + assertion pair inspected in this pass | No assertion-level mapping is claimed. This includes unenumerated approval/device/key, purge cleanup, organization request/document/admin-log, appearance/assets/stickers, and recovery route branches. | UNMAPPED |

## 4. Route families still UNMAPPED or only PARTIAL

The following route groups must not be promoted to VERIFIED from the evidence above:

- **Approvals and device management:** `GET /approvals`, `POST /approvals/:id/:action`, `GET /devices`, `DELETE /devices/:id`, `GET /devices/mine`, signing-key routes, push-token routes, and device cleanup routes. Session/step-up/security tests provide adjacent evidence, but each exact route assertion, cross-account device denial and revoked-device behavior must be mapped.
- **PIN and account security:** `POST /pin/set`, `POST /pin/remove`, biometric challenge/confirm, account backup-email secondary branches, account provider unlink/link sub-branches. Need exact request/status/replay/expiry assertions for each.
- **Organization requests/admin:** all `/org-requests` create/list/detail/document/decision routes, organization settings/log/admin-log, purge initiation/delegation/cleanup challenge/list/fetch/ack, and MLS completion. Existing org tests are not a substitute for exact per-route request/assertion mapping.
- **Rooms and assets:** room name, members list/add/remove, owner transfer, read marker, public room search, join request list/decision, appearance, asset create/list/get/replace/delete, pending assets and stickers. Permission/rule/appearance test families are relevant but individual endpoint calls/assertions are not yet transcribed.
- **MLS transport:** commit, message, epoch, commits retrieval, welcomes list/ack, removals, key package upload/count/last-resort/claim/release. Existing tests are grouped evidence only until each exact route and assertion is paired.
- **Recovery:** `POST /recovery/start`, `GET /recovery/confirm`, `POST /recovery/confirm`, `POST /recovery/cancel-by-code`, `POST /recovery/cancel`, `POST /recovery/complete`. The recovery suite verifies code/window/channel rules, but exact route branch pairing and link replay/expiry response assertions remain open.
- **Configuration and operations:** `GET /config`, `GET /config/public`, liveness/readiness and test UI. Static security-matrix checks assert configuration is not writable and secret fields are not exposed; not all routes have dedicated runtime assertions.
- **Special object transfer:** mapped above for the core transfer path, but all failure cases (missing file, owner mismatch, room membership change, content-type/size limits, storage backend failure) still need an endpoint-by-endpoint closure table.

## 5. Source/contract conflicts and confirmed gaps carried forward

1. **GAP-028 — room name validation mismatch:** create/rename and settings paths differ in max length and whitespace normalization. The validation crosswalk reports no test asserting the 64/100 boundary or normalization parity. Status: CONFLICT / missing boundary assertions.
2. **GAP-029 — validation boundary assertions:** password minimum, email maximum, accepted nickname boundaries, login throttle ceiling, invite maxima, per-kind asset limits and MLS application payload require explicit tests as listed in stage 12.
3. **DirectConversation V2:** schema/trigger/conditional DB test exists, but no current service/API route mapping exists. This is not an API route coverage success.
4. **SMS:** phone tests explicitly confirm SMS is unavailable until a provider is connected. Live phone verification/recovery delivery remains NEEDS_RUNTIME.
5. **Provider sign-in:** provider verification tests use controlled keys/claims. They do not prove live Google/Apple configuration or active Flutter sign-in UI.
6. **Operational ingress:** application-level health/readiness tests do not establish network policy; test UI is configuration-gated in source but production deployment configuration still needs proof.

## 6. Current tally and limitations

This is a first assertion-level pass, not a final 128-row closure. The existing inventory counts **126 handler blocks / 128 normalized method-path pairs**. The two CI suites executed **732 tests in aggregate** (489 Node + 243 PostgreSQL), with 720 passes, 0 failures and 12 Node-suite skips; the five identified PostgreSQL-conditional cases were skipped in Node and passed in PostgreSQL. These are execution counts, not route coverage counts. This document has established exact request/assertion evidence for selected route families and explicitly listed unmapped families. It intentionally does **not** publish a VERIFIED/PARTIAL/UNMAPPED percentage or invented row count while route aliases and multi-method handlers still need one-row-per-pair normalization.

No application code, tests, migrations, workflows or production configuration were changed. No local test command, endpoint probe, migration, build, emulator, simulator or physical-device test was run by this documentation pass.

## 7. Next actions

1. Normalize all 128 method/path pairs to stable route IDs and assign one row per pair, including the two multi-method handlers and special object/to-device dispatch.
2. For every PARTIAL/UNMAPPED row, inspect the complete test body and capture exact HTTP method/path, request body, setup identity, expected status/body/code and every relevant assertion.
3. Inspect the retained backend and PostgreSQL TAP artifacts to record tests, pass/fail/skip counts and prove conditional PostgreSQL cases executed.
4. Add an explicit negative-case matrix for cross-account, cross-device, non-member, wrong-role, revoked-device, replay, expiry, pending purge and invalid payload.
5. Update master catalog, evidence ledger and session log only after route IDs and status tally are reproducible.
6. Keep PR #268 Draft and unmerged until owner approval.
