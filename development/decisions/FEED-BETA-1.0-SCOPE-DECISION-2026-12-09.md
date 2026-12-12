# Owner decision: Feed is included in Beta 1.0

- **Decision ID:** SCOPE-001
- **Decision date:** 2026-12-09 (UTC+4)
- **Decision owner:** InOne project owner
- **Status:** APPROVED
- **Source:** Explicit owner instruction in the project conversation: “Входит в 1.0.”

## Decision

The Feed/publications subsystem is included in the InOne Beta 1.0 release scope. SCOPE-001 is resolved in favour of Beta 1.0.

The implementation plan's conditional Feed work items are therefore in-scope for Beta 1.0, subject to their existing dependencies, security requirements, acceptance criteria, and release gates. This decision authorizes engineering work on the Feed scope; it does not mean that any Feed implementation is already complete or accepted.

## Constraints retained

1. Preserve the existing InOne privacy model. This decision does not authorize new public/private visibility semantics, blocking rules, or broader disclosure of account data.
2. Keep server-side authorization, owner/device checks, object-level access controls, and transactional data integrity mandatory.
3. Do not treat worker isolation or a process-local lease guard as a substitute for durable database fencing and atomic READY finalization.
4. No decoder or production media processing is enabled until worker isolation and durable fencing acceptance criteria are met.
5. All implementation tasks remain open until their code, exact-SHA automated tests, review, and acceptance evidence are complete.
6. This record is a versioned scope decision. It does not silently rewrite the approved WBS v1.1; any task-level WBS changes must be made through a separately versioned, reviewed addendum that preserves existing task IDs and acceptance criteria.

## Implementation sequence and current evidence

1. **Scope decision:** SCOPE-001 is recorded here as owner-approved. The companion WBS mapping is tracked in PR #245 and remains subject to review/merge.
2. **Completed persistence milestone:** durable PostgreSQL lease acquisition/renewal/release, monotonic fencing, database-clock expiry, and transactional READY persistence were implemented in PR #246 and merged to `main` on 2026-12-12. Merge commit: `cfaf1b1510d06b62910a9bb9dfd57bb1b761e9b8`.
3. **Next integration work:** wire heartbeat renewal/cancellation through the media adapter and Docker supervisor, including bounded cleanup and observable failure propagation.
4. **Route-level finalization:** connect the persisted fencing contract to the actual Feed media/job orchestration and ensure READY publication is atomic at the application boundary.
5. **Remaining implementation:** complete Feed authorization, post lifecycle, list/cursor pagination, secure media lifecycle, API contracts, and native Flutter integration in dependency order.
6. **Verification:** add/run the required PostgreSQL concurrency, lease expiry/reclaim, stale-token, cancellation, cleanup, API, Flutter and integration checks on exact SHAs. Record physical host acceptance separately before production worker activation.

PR #246 completes the persistence-adapter/schema milestone only. It does not complete production orchestration, activate a decoder/worker, or constitute Feed release acceptance.

## Related tracking

- Blocking issue: [#243](https://github.com/vahe210991-cloud/InOne-chat/issues/243)
- Feed worker integration: [PR #241](https://github.com/vahe210991-cloud/InOne-chat/pull/241)
- Lease/fencing contract: [PR #242](https://github.com/vahe210991-cloud/InOne-chat/pull/242)

**Release status:** Feed is approved for Beta 1.0 scope; implementation and release acceptance remain NOT COMPLETE.
