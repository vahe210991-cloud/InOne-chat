# Feed Beta 1.0 implementation, runtime wiring and CI evidence — stage 17

**Status:** IN PROGRESS — foundation/source/test audit complete; production integration and full CI selection remain open  
**Source baseline:** `main` / `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`  
**Exact-main CI run:** `49006145482`  
**Scope authority:** owner-approved SCOPE-001, Feed included in Beta 1.0  
**Scope record:** `development/decisions/FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md`

## 1. Executive result

Feed now has meaningful backend foundation code: encrypted object stores, key provider, media validation policy, quarantine writer, processor adapter, supervised processor, Docker worker supervisor, lease/fencing contract, PostgreSQL lease store, media/job schema and focused tests.

This foundation is **not yet a connected Feed product**. The current canonical `main.js` does not import or initialize Feed components; `server.js` has no Feed HTTP route; no Feed post/publish/list/media-delivery API or post persistence/association schema was found; no native Flutter Feed path or package exists in the current tree. The source search shows the main Feed runtime/lease/supervisor/processor factories are referenced by their module and tests, not by production startup or a Feed orchestrator.

Because SCOPE-001 explicitly includes Feed in Beta 1.0, these are in-scope implementation gaps, not an unresolved release-scope question. This audit does not imply a security vulnerability or authorize changes to privacy semantics.

## 2. Current implementation map

| Layer | Source evidence | Actual status |
|---|---|---|
| Feed domain rules | `src/feed-rules.js` | Foundation only: caption normalization, media ownership/readiness rule helpers, idempotency hash and signed cursor logic. No post repository or API caller. |
| Media policy | `src/feed-media-policy.js` | Foundation: bounded upload/job metadata, state graph, image/video metadata limits and artifact manifest validation. No production upload endpoint. |
| Quarantine writer | `src/feed-quarantine-writer.js` | Streaming helper with checksum/size checks and read-back verification. Not wired to an API. |
| Encrypted storage | `src/feed-object-store.js`, `feed-encrypted-object-store.js`, `feed-key-provider.js`, `feed-runtime.js` | Feed-specific encrypted filesystem primitives, private directory permissions, key separation and disposal. Runtime factories are not wired into server startup. |
| Processor adapter | `src/feed-media-processor-adapter.js`, `feed-supervised-media-processor.js` | Validates candidate artifacts, checksums, output bounds, cancellation and cleanup. No production caller/orchestrator. |
| Worker isolation | `src/feed-worker-supervisor.js` | Docker supervisor primitive with digest-pinned image, resource limits, cgroup v2 checks, tmpfs scratch, bounded manifest/output. Not started by `main.js`. Unit tests inject fake `spawn`; they do not launch a real Docker worker. |
| Durable leases | `src/feed-postgres-lease-store.js`, `src/feed-lease-fence.js` | PostgreSQL lease acquisition/renewal/release/current-token and transactional READY finalizer exist. No production Feed job dispatcher or worker orchestration calls the store. |
| Persistence | migration `0040-feed-media-lease-fencing.sql`, `schema.sql` | Feed media and media-job/lease rows exist. No Feed posts table or post-media association table was found in this migration/schema snapshot. |
| HTTP API | canonical `src/server.js` | No Feed routes found. No production upload, publish, list, pagination, media delivery or deletion endpoints. |
| Startup | canonical `src/main.js` | No Feed imports, keyring config, Feed runtime creation, worker start/stop or lease heartbeat lifecycle. |
| Native client | `mobile/`, `packages/` | No Feed-specific mobile screen, typed repository/package or test path found in current tree. |
| CI | engine `package.json` | Only 4 worker-supervisor tests are in `npm test`; only 6 PostgreSQL lease tests are in `npm run test:db`. No Feed-specific workflow exists. |

## 3. Test inventory and actual CI selection

The current tree contains 12 Feed test files with **81 declared tests**:

| Test file | Declared tests | Included in standard CI scripts? |
|---|---:|---|
| `feed-encrypted-object-store.test.js` | 7 | No |
| `feed-key-provider.test.js` | 2 | No |
| `feed-lease-fence.test.js` | 7 | No |
| `feed-media-policy.test.js` | 7 | No |
| `feed-media-processor-adapter.test.js` | 16 | No |
| `feed-object-store.test.js` | 4 | No |
| `feed-postgres-lease-store.test.js` | 6 | Yes, `npm run test:db` |
| `feed-quarantine-writer.test.js` | 9 | No |
| `feed-rules.test.js` | 9 | No |
| `feed-runtime.test.js` | 6 | No |
| `feed-supervised-media-processor.test.js` | 4 | No |
| `feed-worker-supervisor.test.js` | 4 | Yes, `npm test` |
| **Total** | **81** | **10 selected; 71 not selected** |

No workflow under `.github/workflows/` is Feed-specific. The main P0 workflow's standard backend and PostgreSQL jobs execute the two package scripts above.

### 3.1 Exact-main CI evidence

The current main SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27` has completed CI evidence from run `49006145482`:

- Backend Node suite job `150734089733`: **493 tests, 481 passed, 0 failed, 12 skipped**. Feed worker supervisor tests appear as TAP tests 111–114 and all four are `ok`.
- PostgreSQL integration job `150734089674`: **249 tests, 249 passed, 0 failed, 0 skipped**. Feed PostgreSQL lease tests appear as TAP tests 35–40 and all six are `ok`.
- PostgreSQL job logs confirm checkout of exact SHA `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`, a healthy PostgreSQL 16 service, and `DATABASE_URL` set for the test command.

Links:
- [Exact-main Actions run #49006145482](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49006145482)
- [Backend Node job](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49006145482/job/150734089733)
- [PostgreSQL job](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49006145482/job/150734089674)

This establishes actual execution of 10 Feed tests on exact current-main SHA, not all 81. The PostgreSQL suite is genuine PostgreSQL integration for the six lease tests: `feed-postgres-lease-store.test.js` calls `testDatabase()`, creates an isolated PostgreSQL schema, seeds real account/device/media/job rows and exercises concurrent claims, lease expiry/reclaim, stale-token rejection and atomic READY finalization.

### 3.2 What the other tests do not prove

- The four `feed-worker-supervisor` tests inject a fake `spawn` implementation and synthetic cgroup-controller file. They verify generated Docker arguments, validation and fail-closed preconditions, not real Docker/cgroup execution.
- The seven encryption/store, policy, adapter, rules and runtime test files exercise source primitives but are not in `npm test` or `npm run test:db`.
- The processor adapter and supervised-processor tests do not prove a real image/video decoder or production worker image exists. The worker ADR explicitly leaves decoder integration and deployment out of scope.
- No current exact-SHA CI evidence exercises the Feed end-to-end path because no production orchestration/API path exists.

## 4. Priority gaps against approved Beta 1.0 scope

| Priority | Gap | Evidence / impact | Required next work |
|---|---|---|---|
| P1 | No production startup integration | `main.js` has no Feed initialization or shutdown path. Object stores, worker and lease adapter are dormant primitives. | Define and implement an owner-reviewed Feed orchestration entry point with safe lifecycle and config. |
| P1 | No Feed API or post persistence | No Feed routes, post table, media association or publish/list/read/delete handler. | Implement authorization and transactional post lifecycle before Flutter integration. |
| P1 | No durable job creation/dispatch | Media-job/lease rows and lease adapter exist, but no upload path creates jobs and no dispatcher claims them. | Add atomic quarantine/job creation and durable dispatch semantics. |
| P1 | Lease/heartbeat not connected to worker cancellation | Lease adapter, lease-fence helpers, processor and supervisor are separate modules; no production orchestrator links renewal failure to AbortSignal and worker termination. | Wire heartbeat, fencing loss, process termination, artifact cleanup and atomic READY at application boundary. |
| P1 | Native Feed UI absent | No Feed mobile paths/packages/screens. | Add typed API/UI integration only after backend contract and security acceptance. |
| P1 | 71/81 tests excluded from standard CI | Only four worker-supervisor and six PostgreSQL lease tests are selected. | Add explicit Feed test scripts/workflow with Node + PostgreSQL; keep real-host Docker acceptance separate. |
| P1 | Real worker runtime acceptance absent | Supervisor tests fake Docker; no production image/decoder or real host cgroup execution. | Validate pinned image, cgroup v2, UID, network, filesystem, quotas, kill/reap and cleanup on a real supported Linux host before activation. |

No code defect in the existing lease adapter was established by this audit; its six PostgreSQL tests passed on current main. The principal finding is integration incompleteness and test-selection/acceptance gaps.

## 5. Status classification

- **VERIFIED:** the six PostgreSQL lease/fencing scenarios passed on exact main SHA; the four supervisor argument/precondition tests passed on exact main SHA.
- **PARTIAL:** encrypted storage, key management, media policy, quarantine, processor adapter and rules have source/test primitives, but most tests are not in standard CI and none of these pieces is connected to a user-facing Feed lifecycle.
- **UNMAPPED / ABSENT:** Feed routes, post persistence/association, job enqueue/dispatch, production orchestration and native Feed UI.
- **NOT_EXECUTED / NOT_ACCEPTED:** full 81-test suite; actual Docker/cgroup worker runtime; real decoder; end-to-end upload → quarantine → process → READY → publish → authenticated media delivery; Flutter integration and Beta 1.0 acceptance.

No coverage percentage is claimed.

## 6. Next implementation/audit sequence

1. Create a focused Feed integration plan/PR boundary against current main; do not change unrelated chat/MLS or existing object-store semantics.
2. Define the server-owned Feed media/job/post schema and transactional upload reservation → quarantine → job creation.
3. Wire PostgreSQL lease heartbeat and fencing into the worker supervisor and processor adapter; lost lease must abort and prevent READY.
4. Add authenticated Feed post create/list/cursor/media-delivery/delete APIs with exact object-level authorization and current privacy rules.
5. Add live PostgreSQL tests for the full media/job/post lifecycle, races, idempotency, cancellation and cleanup.
6. Add a dedicated Feed CI workflow that runs all 81 declared Feed tests plus new integration tests; verify exact-SHA TAP output.
7. Complete native Flutter Feed UI and typed repository only against accepted backend contracts.
8. Perform real-host Docker/cgroup and release acceptance; do not activate a decoder/worker in production before this gate passes.

No production code, API, schema, workflow or mobile files were changed in this audit. PR #268 remains Draft/open/unmerged.
