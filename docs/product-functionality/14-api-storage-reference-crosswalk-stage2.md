# InOne API, storage reference and test crosswalk — stage 2

**Status:** IN PROGRESS — source-level crosswalk, not runtime certification  
**Source baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Working branch:** `audit/inone-functionality-catalog-2026-12-11`

## 1. Verified inventory counts

| Surface | Count | Interpretation |
|---|---:|---|
| Canonical HTTP handler source | 3,738 lines | `engine/src/server.js` |
| Route manifest rows | 126 | Handler declarations, including grouped methods |
| Normalized method/path pairs | 128 | A row with multiple methods contributes multiple pairs |
| Test-only route pairs | 1 | `GET /test-ui/*`; exclude from production product API |
| Health/readiness pairs | 2 | `GET /healthz`, `GET /readyz`; operational probes |
| Remaining production handler pairs | 125 | Mix of end-user, admin, integration and system APIs; not 125 user-facing features |
| Unique `storage.*` method references in server | 190 | Includes handler, startup, lifecycle and worker code, not just HTTP routes |
| Storage reference resolution | 190/190 in PostgreSQL and Memory | Every unique server storage method reference was matched to both store implementations |
| Backend JavaScript files in test directory | 102 | Includes 2 helper files; 100 `*.test.js` files |
| Flutter unit/widget test files | 24 | `mobile/test/**/*.dart` |
| Flutter integration test files | 1 | `mobile/integration_test/**/*.dart` |

The counts above are source-tree counts. No tests were executed in this stage.

## 2. Storage parity verification

The first automated method-name comparison initially reported missing Memory methods because it counted class-style declarations but omitted object properties implemented as arrow functions. This was a parser false positive and has been corrected.

A second check extracted all unique `storage.<method>(...)` references from the complete canonical `server.js` and checked for either method declarations or function-valued object properties in both storage implementations:

- PostgreSQL `store.js`: **190/190 resolved**.
- Memory `store-memory.js`: **190/190 resolved**.

No server-called storage method parity gap is established by this check.

Additional store-only methods are not automatically defects: some are implementation-specific helpers, legacy methods or test-only conveniences. A full semantic parity review still needs to compare return shapes, transaction/locking guarantees, persistence semantics and failure behavior, not merely method names.

## 3. Route normalization decisions carried forward

| Route / behavior | Normalized treatment | Product/API status |
|---|---|---|
| `GET /healthz` | Liveness probe | SYSTEM ONLY |
| `GET /readyz` | Persistence readiness probe | SYSTEM ONLY |
| `GET /test-ui/*` | Conditional allowlisted test UI | TEST ONLY; exclude from production API totals |
| `POST /register` | One endpoint with verified/open configuration branches | ONE API operation; two configuration paths |
| `GET /objects/:fileId` and `PUT /objects/:fileId` | Signed object transfer dispatch before JSON router | TWO transport operations |
| `POST /files` → `PUT /objects/:fileId` → `POST /files/:id/complete` | Multi-step upload protocol | Do not collapse into one upload action |
| `GET /files/:id/url` → `GET /objects/:fileId` | Signed download URL plus byte transfer | Two distinct operations |
| `POST /rooms/:id/events` | Authenticated compatibility branch returns 409 and directs callers to MLS message route | REJECTED transport; not a supported message-send feature |
| `PUT /sendToDevice/:eventType/:txnId` | Prefix-dispatched event/transaction path | Retain both dynamic path segments |
| Org/room/MLS regex routes | Preserve exact regex and decode rules in detailed contract | Do not infer a generic unrestricted `:id` route |

## 4. Candidate test crosswalk by API domain

These are source-level candidate test files to map to individual route rows. A file existing does not prove every route is covered, and a test name does not prove it passed. The next pass must capture exact test titles and assertions per route.

| API domain | Candidate backend test files |
|---|---|
| Registration, identity, login and sessions | `identity.test.js`, `backend-identity.test.js`, `identity-db.test.js`, `sessions.test.js`, `server-db.test.js`, `e2e.test.js` |
| Provider identity | `providers.test.js`, `providers-db.test.js`, `provider-auth-hardening.test.js` |
| Backup email, phone and step-up | `backup-email.test.js`, `phone-international.test.js`, `biometric.test.js`, `stepup.test.js` |
| New-device approval and throttling | `security.test.js`, `delayed-login.test.js`, `bruteforce.test.js`, `hardening.test.js` |
| Recovery and account restoration | `recovery.test.js`, `recovery-email.test.js`, `expired-cleanup.test.js` |
| Devices, signing keys and to-device delivery | `to-device-security.test.js`, `signals.test.js`, `security-matrix.test.js`, `mls-device-removal.test.js` |
| File and object transfer | `files.test.js`, `files-disk.test.js`, `backup-files.test.js` |
| Organizations, membership and access | `org-management.test.js`, `org-access.test.js`, `org-access-joins.test.js`, `org-isolation-matrix.test.js`, `organizations-model.test.js`, `default-org.test.js` |
| Organization requests, documents and decisions | `org-requests.test.js`, `org-requests-staging-script.test.js`, `org-docs-protection.test.js`, `org-error-codes.test.js` |
| Organization settings, links and audit | `org-settings.test.js`, `org-links.test.js`, `admin-journal.test.js`, `platform-role-operator.test.js` |
| Organization purge and lifecycle | `org-management.test.js`, `org-access.test.js`, `mls-device-removal.test.js`, `mls-hygiene.test.js`, `expired-cleanup.test.js` |
| Rooms, groups, roles, invites and appearance | `groups.test.js`, `public-groups.test.js`, `invites.test.js`, `room-permissions.test.js`, `room-owner.test.js`, `room-edit-delete.test.js`, `room-rules.test.js`, `rooms-mine.test.js`, `appearance.test.js` |
| MLS commits, welcomes, KeyPackages and messages | `mls-groups.test.js`, `mls-keys.test.js`, `mls-last-resort.test.js`, `mls-membership.test.js`, `mls-messages.test.js`, `mls-idempotency.test.js`, `mls-wire.test.js`, `mls-offline.test.js`, `mls-sizes.test.js`, `mls-expiry.test.js`, `mls-group-limit.test.js`, `mls-reference.test.js` |
| Push registration, delivery and cryptography | `push.test.js`, `push-sender.test.js`, `push-delivery-db.test.js`, `push-crypto.test.js`, `delivery.test.js` |
| Config, flags and operational endpoints | `config.test.js`, `remote-config.test.js`, `flags-operator.test.js`, `server-ops.test.js`, `test-ui.test.js` |
| API/contract and screen inventory | `api-contract.test.js`, `screen-api-inventory.test.js`, `screen-api-runtime-smoke.test.js` |

## 5. Cross-platform client test surface

Flutter test files found in the current tree:

- 24 files under `mobile/test/`.
- 1 integration test under `mobile/integration_test/`.

Coverage areas include API environment/client, typed repositories and models, session lifecycle, locale, recovery/deep links, registration tickets, push registration/receive lifecycle, encrypted document storage, organization screens and platform request screens.

The next route-level crosswalk must link each client test to the exact repository/session method, screen control and backend operation. No claim is made that every endpoint has a Flutter test or a visible UI.

## 6. What remains to complete the API audit

1. For every one of the 128 method/path pairs, capture exact source range, route branch, authentication state, device binding, role/capability gate and global pre-handler restrictions.
2. Record request fields, validation rules, response fields, success statuses, error statuses and idempotency behavior.
3. Map each route to the exact storage method(s), table(s), migration(s) and transaction/locking boundary.
4. Map each route to exact backend test title(s) and assertions; identify routes with no test.
5. Map each route to the exact Flutter repository/session/native bridge call and active screen control; explicitly record no caller/no UI.
6. Inspect all migration files and reconcile actual schema with the current `schema.sql`.
7. Compare canonical routes against API contract documents, Dart client code and native bridge code.
8. Run backend, Flutter and Rust tests in an executable checkout; record exact commands, environment, counts and failures. GitHub source reads alone do not establish test results.

## 7. Acceptance rule

Do not mark an API operation complete merely because a handler and a test file exist. For user-facing functions, completion requires a traceable chain:

`API route → validation/authz → service/store → schema → client method → reachable UI control → loading/empty/error/success states → tests`.

For system-only operations, document why no user-facing control is appropriate and identify the operator/worker/monitoring surface instead.

**Stage 2 result:** route and storage reference counts are reconciled at source level; route-level auth/schema/store/test/UI crosswalk remains IN PROGRESS.
