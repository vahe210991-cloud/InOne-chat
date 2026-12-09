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

## Immediate implementation sequence

1. Re-audit current `main`, PR #241, PR #242, and the canonical Beta 1.0 plan at their current exact SHAs.
2. Prepare a versioned WBS addendum mapping Feed work to Beta 1.0 without changing unrelated scope.
3. Implement durable PostgreSQL lease acquisition/renewal/release with monotonic fencing tokens and database-clock expiry.
4. Implement heartbeat cancellation through the media adapter and Docker supervisor.
5. Implement transactional READY finalization guarded by the current fencing token.
6. Add PostgreSQL concurrency, expiry, stale-token, cancellation, and cleanup tests; run applicable GitHub Actions and record exact-SHA results.
7. Continue the remaining Feed security, API, media, pagination, Flutter, and release acceptance work in dependency order.

## Related tracking

- Blocking issue: [#243](https://github.com/vahe210991-cloud/InOne-chat/issues/243)
- Feed worker integration: [PR #241](https://github.com/vahe210991-cloud/InOne-chat/pull/241)
- Lease/fencing contract: [PR #242](https://github.com/vahe210991-cloud/InOne-chat/pull/242)

**Release status:** Feed is approved for Beta 1.0 scope; implementation and release acceptance remain NOT COMPLETE.
