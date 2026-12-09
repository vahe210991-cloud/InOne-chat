# Feed Beta 1.0 — durable intake and worker orchestration

**Date:** 2026-12-09 (UTC+4)  
**Branch:** `work/feed-job-orchestration-2026-12-09`  
**Base:** PR #246 head `2d4dfcf5a5bffc5e9111ac96576a7e91001b6a6b`  
**Implementation HEAD:** `a8ac9d9496fb55b1eae1d1a22296b09e2660d6b4`  
**Status:** IMPLEMENTED SOURCE / NOT RUNTIME-VERIFIED / NOT PRODUCTION-WIRED

## Delivered

- Migration `0039-feed-job-intake.sql` adds trusted source byte length and SHA-256 receipt fields, plus a queued dispatch index.
- `feed-postgres-job-store.js` atomically persists media + job rows from server-generated IDs and the quarantine writer receipt; claims the oldest eligible job using PostgreSQL row locks and `SKIP LOCKED`; returns only server-trusted processing metadata; and marks terminal failures only for the matching live fencing token.
- `feed-job-orchestrator.js` connects durable dispatch, lease heartbeat, processor AbortSignal, current-lease assertions and the server-only READY finalizer. Heartbeat cleanup and lease release run in `finally`.
- PostgreSQL regression source covers atomic intake, concurrent dispatch, trusted receipt propagation and stale-token failure rejection.
- Orchestrator regression source covers heartbeat signal propagation, no READY after lease abort, terminal failure handling and watcher cleanup.
- Package scripts include both focused test files.

## Safety boundaries

- The worker receives no PostgreSQL pool, job store, lease store or finalizer.
- Only the server orchestrator can invoke the READY finalizer.
- Worker execution remains unavailable unless separately configured; no worker image/decoder is introduced or activated.
- No HTTP upload/post routes, authorization policy, media delivery route, Flutter integration or production startup wiring is included.
- Migration 0039 is discovered by the existing migration directory scanner. `SCHEMA_VERSION` remains 0037 because the canonical schema file still ends at 0037; new and existing databases must apply subsequent SQL migrations through the migration runner.

## Validation

- Tests, builds, migration execution and GitHub Actions: **NOT RUN**.
- No PASS, production-readiness or deployment claim.
- Required next gate: run both Feed test files and the complete DB suite on the exact final PR head; inspect migration application against a fresh schema and an existing 0038 database; then wire upload authorization and worker lifecycle into server startup only after worker image and Docker/cgroup acceptance evidence exists.

## Follow-on

Implement authenticated Feed upload intake and authorized media reads, then add publication/post lifecycle and Flutter integration. Preserve the owner's existing privacy decision and do not alter WBS weights.
