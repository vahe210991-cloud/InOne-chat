# Contact Card runtime, storage and CI evidence audit — stage 16

**Status:** IN PROGRESS — source/test-body review complete; exact-SHA Contact Card CI execution remains unproven  
**Audited source:** `main` / `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`  
**Audit branch HEAD at review:** `14bf36521c0b5d6262697f0c409023d09e1aaeb0`  
**Dedicated workflow:** `.github/workflows/contact-card-auth-validation.yml`  
**Scope:** Contact Card runtime composition, profile/share services, PostgreSQL stores, migrations, unit/HTTP/OpenAPI tests, workflow selection and execution evidence.

## 1. Executive finding

Contact Card is a real server-side foundation, not merely a Flutter screen or OpenAPI proposal. The current source contains:
- a canonical HTTP adapter mounted into the main server;
- profile and share services;
- PostgreSQL profile/share stores;
- canonical organization and share-context authorizers;
- opaque share-token and subject-reference handling;
- migrations 0041–0043;
- a dedicated PostgreSQL-backed GitHub Actions workflow.

However, three different kinds of evidence must not be conflated:
1. **Unit/adapter evidence:** the 73 tests in the ten `contact-card-*.test.js` files, most of which use injected fakes/mocks.
2. **Database migration evidence:** the separate `migrate.test.js` tests that use a real PostgreSQL connection when `DATABASE_URL` is set.
3. **Actual CI execution evidence:** a completed workflow run for the exact audited source SHA.

The source and workflow exist, but no completed Contact Card workflow run/check was found for current main, the selective port, PR #237 head, or the current PR #268 audit head. Therefore Contact Card CI is **NOT_EXECUTED / NOT_PROVEN** for the audited source snapshot.

## 2. Test inventory and assertions inspected

The dedicated workflow command `node --test test/contact-card-*.test.js` expands to ten files and 73 declared tests:

| Test file | Tests | Evidence type | Principal assertions |
|---|---:|---|---|
| `contact-card-runtime.test.js` | 4 | Runtime unit tests | Required canonical pool/store/secret; HMAC of trusted client identity; rate-limit before invalid-token lookup; invalid IP fails closed; organization card field projection. |
| `contact-card-profile-service.test.js` | 6 | Service unit tests | Opaque public IDs; authenticated actor scoping; publication opt-in; canonical owner/admin and approved-organization checks; no internal account IDs in public subject refs; members cannot publish. |
| `contact-card-profile-store.test.js` | 10 | SQL adapter tests with mocked `pool.query` | Allowlisted profile fields; boolean publication flags; private-by-default methods; public projections omit email/phone; organization publication requires approved status; actor metadata; owner-only private method listing; opaque subject refs. |
| `contact-card-share-service.test.js` | 13 | Service unit tests | 256-bit token generation; digest-only persistence; idempotency replay and conflict; exact organization subject binding; rate limit before lookup; safe projection; generic 404 for invalid/expired/revoked; owner-scoped revoke; cursor validation. |
| `contact-card-share-store.test.js` | 6 | SQL adapter tests with mocked `pool.query` | Digest-only values; only the idempotency unique constraint maps to replay; token-hash lookup; owner-scoped idempotent revoke; active/expiry/cursor SQL predicates. |
| `contact-card-organization-authorizer.test.js` | 4 | Authorization unit tests | Owner/admin role and real org status; member/missing account/missing org fail closed; malformed selectors rejected before store access; required dependencies. |
| `contact-card-share-context-authorizer.test.js` | 6 | Authorization unit tests | Personal shares bound to actor; business membership and approved org; organization shares require owner/admin, approved status and public profile; unknown account/context/control characters fail closed. |
| `contact-card-http-api.test.js` | 18 | HTTP adapter tests with injected dependencies | Public resolve without session; generic no-store 404; authenticated routes use session identity; idempotency header; pagination; owner-scoped revoke; feature flag; trusted client failure; owner settings and method creation/listing; organization settings/method paths. |
| `contact-card-server-integration.test.js` | 1 | In-process HTTP server test, fake pool | Canonical server dispatches public resolve; malformed token returns 404; no-store/nosniff headers; fake pool throws if invalid token reaches PostgreSQL. This does not prove a successful database-backed resolve. |
| `contact-card-openapi-contract.test.js` | 5 | Static contract tests | Public resolve overrides bearer security; reusable errors and successful responses declare no-store; owner/org settings and method routes documented; listing operations documented. |
| **Total** | **73** |  | **Declared tests, not evidence of execution.** |

Test bodies and assertions were inspected, not inferred from filenames. The count is a source inventory count, not a TAP run result.

## 3. What is genuinely PostgreSQL-backed

### 3.1 Store unit tests are not PostgreSQL integration tests

The profile-store and share-store tests inject an object whose `query(sql, values)` method captures SQL and returns fabricated rows. They verify SQL shape, bound arguments, mapping and selected branch behavior. They do **not** execute those SQL statements against PostgreSQL.

The server integration test also injects a fake pool whose query always throws. It proves the malformed-token path does not query PostgreSQL; it does not prove a successful resolve against persisted share/profile rows.

### 3.2 Migration tests do use PostgreSQL when configured

`test/migrate.test.js` imports `pg`, creates isolated schemas, runs migrations and inspects PostgreSQL catalogs/data. Its two database lifecycle tests are marked `skip: !DATABASE_URL`; the dedicated workflow sets `DATABASE_URL` and starts PostgreSQL 16, so those tests are eligible in that workflow.

The Contact Card-specific database assertions verify:
- `contact_card_shares` contains owner, token digest and expiry columns, and has no `raw_token` column;
- the owner/idempotency unique index exists and duplicate owner/idempotency use is rejected;
- invalid business-share rows without an organization context violate a database check;
- user publication flags default to false;
- user and organization profiles have independent opaque `subject_ref` columns;
- contact method publication defaults to false;
- unsupported method types are rejected by a database check;
- a new profile is not publicly visible by default.

The migration test therefore supplies real PostgreSQL evidence for schema creation, constraints, defaults and migration replay **when it actually runs**. It does not supply end-to-end database-backed HTTP/service assertions for share issue/resolve/revoke or profile mutations.

## 4. CI command and current exact-SHA evidence

Dedicated workflow `.github/workflows/contact-card-auth-validation.yml`:
- pull_request trigger is path-filtered to Contact Card source, canonical server/main/config, Contact Card tests, migrations 0041–0043, migration source/tests and the workflow itself;
- push trigger is restricted to `integration/contact-card-main-first-2026-12-10` and the same relevant paths;
- starts PostgreSQL 16 and sets `DATABASE_URL`;
- checks out exactly `github.event.pull_request.head.sha || github.sha` and asserts `git rev-parse HEAD` equals that SHA;
- runs `npm ci`;
- runs `node --test test/contact-card-*.test.js`;
- runs `node --test test/migration-integrity.test.js`;
- runs `node --test test/migrate.test.js`.

The engine package scripts do not include the Contact Card tests:
- `npm test` runs the standard backend suite and does not include `contact-card-*.test.js`;
- `npm run test:db` runs the normal DB suite and does not include `contact-card-*.test.js`.

Exact-SHA execution audit:
- Current `main` SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`: no Contact Card workflow run was returned.
- Selective Contact Card port commit `771fb41eab7cad125efda0a764f37d3d35739ecb`: no Contact Card workflow run/check evidence was returned.
- PR #237 head `426b419ed8ab54c11d511869c8944f63ffc3c26a`: no Contact Card workflow run/check evidence was returned.
- PR #268 current audit head `14bf36521c0b5d6262697f0c409023d09e1aaeb0`: P0 validation and exact-SHA acceptance workflows are running, but neither workflow invokes the dedicated Contact Card test command. PR #268 is documentation-only for these paths and does not trigger the Contact Card path-filtered workflow.

**Execution status:** 73 Contact Card tests and the migration tests are present; their exact-SHA execution on the audited main source is **NOT_EXECUTED / NOT_PROVEN**. Do not count the current P0 Backend Node Suite success as Contact Card test execution.

## 5. Production behavior and test gaps confirmed

| Area | Production behavior / test evidence | Classification |
|---|---|---|
| Add contact | Runtime `addToContacts` always throws `503 CONTACTS_UNAVAILABLE`; adapter test injects a successful mock and asserts `200`. | **CONFLICT** between adapter mock and production composition. |
| Other-user / organization subject lookup | Runtime `buildSubjectCard` returns a card only for the authenticated user's own personal subject; all other subjects return `null`. Adapter route therefore fails closed for other subjects. | **PARTIAL / NEEDS_PRODUCT_DECISION**; public share resolution is a separate supported path. |
| Profile/share SQL | Store tests assert SQL and mapping with fake pools. | **PARTIAL**; no live DB execution of store operations shown by these tests. |
| Share lifecycle | Service tests cover token entropy/digest, idempotency, expiry/revocation and generic unavailable response. | **PARTIAL**; service logic unit evidence only, no end-to-end persisted lifecycle run. |
| Organization authorization | Unit tests cover owner/admin/member/pending/approved combinations using fake canonical-store responses. | **PARTIAL**; no DB-backed role-race or concurrent revocation integration case established here. |
| HTTP adapter | 18 tests cover selected routes using injected service mocks. Four method mutation routes and successful org-settings GET remain unmapped as stage 15 recorded. | **PARTIAL / UNMAPPED** per individual route. |
| Schema constraints | Migration test asserts database defaults, indexes, constraints and opaque refs. | **NOT_EXECUTED / NOT_PROVEN** until exact workflow logs are available. |

## 6. Priority and next actions

1. **P0 — Close the test/production conflict:** keep `PUT /contacts/{subjectType}/{subjectId}` classified as unavailable until a canonical contacts service is integrated. Do not change the test to assert a mock-only success as product evidence. A product decision is required before implementation.
2. **P1 — Add live PostgreSQL store tests:** exercise real profile/share store SQL, owner isolation, idempotency uniqueness, expiry/revocation and cursor ordering against PostgreSQL, not only mocked `pool.query`.
3. **P1 — Add server-composition integration tests:** successful authenticated profile mutation, share creation, persisted resolve, revoke and cross-owner denial using the actual runtime and a PostgreSQL test database.
4. **P1 — Close route assertions:** add adapter-level request/response assertions for user method PUT/DELETE, organization method PUT/DELETE and successful organization-settings GET, plus denial and malformed-input branches.
5. **P1 — Prove CI:** obtain a completed dedicated workflow run whose checked-out SHA exactly matches the audited Contact Card source. Do not manufacture a commit or dispatch a workflow without authorization.
6. **P2 — Resolve non-self subject behavior:** decide whether generic subject lookup is intentionally deferred in favor of public share links or whether canonical contacts/visibility authorization must be implemented.

No production code, tests, workflows, schema or migrations were changed in this stage. No implementation PR was created. PR #268 remains Draft/open/unmerged.
