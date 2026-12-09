# Feed Beta 1.0 — PostgreSQL lease/fencing implementation stage

**Date:** 2026-12-09 (UTC+4)  
**Task:** FEED-LEASE-001  
**Branch:** `work/feed-postgres-lease-adapter-2026-12-09`  
**Base:** `work/feed-lease-fencing-2026-12-09` at `07d4e7ba6912326747f44b39cd60cfc37a26f52d`  
**PR:** [#246](https://github.com/vahe210991-cloud/InOne-chat/pull/246)  
**Status:** IN PROGRESS / NOT ACCEPTED

## Implemented

- Added `feed-postgres-lease-store.js` with PostgreSQL-backed acquire, renew, current-token check, release and READY finalization operations.
- Lease expiry uses PostgreSQL `clock_timestamp()`; application wall-clock time is not used for lease decisions.
- Claims lock the eligible job/media rows, increment a per-job monotonic fencing token and transition the media/job into PROCESSING.
- Renew/current/release operations compare the exact job, owner, fencing token and unexpired lease.
- READY finalization verifies the current owner/token, live expiry, PROCESSING state and exact media/job relationship, then persists the artifact manifest and READY states inside one transaction.
- Added migration `0038-feed-media-lease-fencing.sql`.
- Added PostgreSQL test source for duplicate concurrent claims, expiry/reclaim with a larger token, stale renew/release, expired finalization, media/job mismatch and atomic READY state.
- Added the focused test to `npm run test:db`.
- Updated the canonical Feed implementation plan with FEED-LEASE-001.

## Exact change set

- `inone-development-archive-0.6.0/engine/src/feed-postgres-lease-store.js`
- `inone-development-archive-0.6.0/engine/migrations/0038-feed-media-lease-fencing.sql`
- `inone-development-archive-0.6.0/engine/test/feed-postgres-lease-store.test.js`
- `inone-development-archive-0.6.0/engine/package.json`
- `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md`

## Verification

- Source/diff review: performed through GitHub file fetch and commit comparison.
- Node tests: NOT RUN.
- PostgreSQL migration tests: NOT RUN.
- Focused concurrency tests: NOT RUN.
- GitHub Actions: NOT RUN.
- Docker/cgroup runtime tests: NOT RUN.
- No PASS is claimed.

## Acceptance gaps

1. Execute migration and PostgreSQL tests on the exact final PR SHA.
2. Independently review transaction lock ordering and failure/rollback semantics.
3. Wire the adapter into the server-side Feed orchestration without exposing DB capabilities to the worker.
4. Connect heartbeat AbortSignal to adapter, worker bridge and Docker supervisor; stop the watcher in `finally`.
5. Implement durable job creation/dispatch and the authorized Feed media lifecycle.
6. Verify real Docker/cgroup cancellation, worker death confirmation and artifact cleanup.
7. Complete Feed authorization, API, media delivery, Flutter and exact-SHA release acceptance.

## Safety boundary

No queue/outbox, production server routes/startup wiring, decoder, worker activation, mobile integration, chat/MLS changes or production deployment changes are included. The finalizer remains server-only. The adapter is not yet wired into production and this PR is not a production-readiness claim.
