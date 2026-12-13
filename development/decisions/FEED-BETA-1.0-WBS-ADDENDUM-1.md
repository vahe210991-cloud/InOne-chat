# Feed in Beta 1.0 — WBS v1.1 Addendum 1

**Version:** 1.0  
**Decision date:** 2026-12-09 (UTC+4)  
**Owner decision:** Feed/publications are included in Beta 1.0.  
**Related decision:** `development/decisions/FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md`  
**Canonical baseline:** `development/PROGRESS-BASELINE.md`, WBS v1.1  
**Status:** Proposed versioned scope mapping; does not alter WBS v1.1 weights or historical percentages.

## 1. Purpose and authority

This addendum translates the owner's explicit SCOPE-001 decision into the existing Beta 1.0 work breakdown. It is subordinate to the numeric WBS v1.1 baseline and preserves all six top-level weights, their baseline implementation/verification values, and the Beta 1.0 total.

The owner decision authorizes Feed as Beta 1.0 scope. It does not assert that Feed is implemented, tested, accepted, or releasable.

## 2. WBS accounting rule

The approved top-level weights remain exactly:

| Existing WBS v1.1 direction | Weight | Feed deliverables accounted within this direction |
|---|---:|---|
| Backend/API and data | 25% | Feed authorization, post lifecycle, durable lease/fencing, transactional READY, feed query/pagination, media lifecycle, migrations and server contracts |
| Frontend Flutter and approved UI | 25% | Native Feed navigation/screens, composer, feed states, media presentation and interaction UI |
| API ↔ UI integration | 15% | Typed Feed DTOs/repositories, authenticated API wiring, pagination/refresh/error handling |
| MLS, mobile security and storage | 20% | Applicable mobile storage/security integration; Feed media must remain isolated from MLS chat key material and must not weaken existing MLS invariants |
| QA, CI and E2E | 10% | Feed unit/API/PostgreSQL concurrency/security/Flutter/integration/E2E matrix |
| DevOps and release readiness | 5% | Worker image provenance, runtime isolation, resource limits, secrets, observability, deployment and rollback evidence |

**No new numeric sub-weights are introduced in this addendum.** The owner approved Feed release inclusion, not a reallocation of the WBS. Feed work is tracked as explicit child deliverables within existing categories. Do not recalculate either Beta 1.0 progress percentage or the historical overall percentage from this addendum. A later numeric redistribution requires a separate explicit owner approval and a new WBS version.

## 3. Feed Beta 1.0 deliverable register

The following existing task IDs in `FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md` are now in-scope for Beta 1.0, subject to their dependencies and acceptance criteria:

- SCOPE-001 — resolved by the owner decision; implementation acceptance is not implied.
- FEED-SEC-001 — server-side authorization and object-level access model.
- FEED-CORE-001 — minimal post lifecycle and transactional integrity.
- FEED-LIST-001 — own publications and authorized global/news feed.
- FEED-PAGINATION-001 — stable cursor and deterministic ordering.
- FEED-MEDIA-001 — secure post attachment lifecycle.
- FLUTTER-FEED-001 — native Flutter Feed integration.
- FEED-PERFORMANCE-001 — minimum Beta 1.0 query/payload capacity profile.
- FEED-TESTS-001 — automated social security/regression matrix.
- FEED-ACCEPTANCE-001 — final Beta 1.0 Feed acceptance.

The existing task IDs and acceptance criteria are preserved. Comments/reactions (FEED-INTERACTION-001) are included only to the extent explicitly described by the existing plan's approved minimal Beta 1.0 requirements; no extra social semantics are inferred. Profile tasks retain their existing scope and privacy gates.

## 4. Mandatory architecture and security gates

1. Preserve the existing InOne privacy model. This addendum does not approve new public/private visibility settings, blocking semantics, or disclosure of private account fields.
2. All authorization is server-side. Client visibility or UI state is never an access-control boundary.
3. Feed media processing remains isolated from chat/MLS cryptographic material and storage.
4. Worker isolation alone is insufficient. Durable PostgreSQL lease state, monotonic fencing tokens, database-clock expiry, and stale-token rejection are required.
5. READY publication must be atomic with manifest persistence and conditional on the current fencing token.
6. Heartbeat renewal failure or caller cancellation must propagate to the processor and Docker supervisor; cleanup must be bounded and observable.
7. No production decoder/media worker activation until isolation and durable fencing acceptance criteria are met.
8. No migration, route, queue, or server wiring may weaken existing chat, profile, file ownership, device-session, or organization boundaries.

## 5. Implementation order and live status

1. Reconcile current `main`, PR #241, PR #242, PR #246 and the canonical Feed plan at exact live SHAs.
2. **Persistence adapter/schema milestone: COMPLETE.** PR #246 is merged to `main` at `cfaf1b1510d06b62910a9bb9dfd57bb1b761e9b8`. It provides the PostgreSQL lease adapter, migration 0040, monotonic fencing and transactional persistence-layer READY finalization. This does not mean production orchestration is wired.
3. Wire heartbeat renewal/cancellation through the adapter and Docker supervisor, with bounded cleanup and observable failure propagation.
4. Connect the fencing contract to the application/job orchestration and route-level READY publication.
5. Add and execute PostgreSQL concurrency, lease expiry/reclaim, stale-token, heartbeat cancellation, cleanup and Docker supervisor tests against the integrated path.
6. Complete Feed authorization and post lifecycle, then list/cursor and secure media lifecycle.
7. Integrate typed backend contracts with native Flutter Feed UI.
8. Execute the full exact-SHA Beta 1.0 Feed security, regression, integration, performance and release acceptance matrix.

Do not count PR #246's adapter tests as evidence that the remaining orchestration, routes, worker activation, Flutter integration or release acceptance are complete.

Do not skip dependency gates or mark a task complete based on source presence alone.

## 6. Acceptance and reporting

Every deliverable remains open until implementation, required automated tests, exact-SHA CI, independent review, PR acceptance/merge and canonical-plan evidence satisfy the repository's unified completion rules.

Required statuses are evidence-based: PASS, FAIL, BLOCKED, NOT RUN, or NOT ACCEPTED. Tests not executed remain NOT RUN. Draft PRs are not accepted features.

## 7. Change control

- WBS v1.1 top-level weights: unchanged.
- WBS v1.1 baseline values: unchanged.
- Beta 2.0 scope: unchanged.
- Existing privacy decision (variant В): unchanged.
- Feed Beta 1.0 release inclusion: approved by owner on 2026-12-09.
- Any numeric weight redistribution, privacy-policy expansion, or additional product semantics requires a separate owner decision.

## 8. Traceability

- Owner scope decision: [FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md](../decisions/FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md)
- Canonical Feed plan: [FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md](../FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md)
- Progress baseline: [PROGRESS-BASELINE.md](../PROGRESS-BASELINE.md)
- Worker integration PR: [#241](https://github.com/vahe210991-cloud/InOne-chat/pull/241)
- Lease/fencing contract PR: [#242](https://github.com/vahe210991-cloud/InOne-chat/pull/242)
- Scope tracking issue: [#243](https://github.com/vahe210991-cloud/InOne-chat/issues/243)

**Release status:** Feed is in Beta 1.0 scope. All implementation and verification deliverables remain NOT ACCEPTED until their individual evidence gates pass.
