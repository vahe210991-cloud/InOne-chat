# Feed worker shutdown and heartbeat lifecycle

**Date:** 2026-12-09 (UTC+4)  
**Branch:** `work/feed-worker-shutdown-lifecycle-2026-12-09`  
**Base:** Draft PR #248 head `46d562408f37cb07676953e549534fa1891d4755`  
**Status:** SOURCE IMPLEMENTED / NOT RUNTIME-VERIFIED / NOT ACCEPTED

## Delivered

- `feed-job-orchestrator.js` accepts an optional host shutdown AbortSignal.
- Shutdown is checked before durable job claim; no new job is claimed once shutdown has begun.
- The signal is passed into the durable lease watcher. Its AbortSignal continues through the existing processor adapter into the Docker supervisor.
- A cancelled attempt does not call READY and is not marked as a permanent processing failure.
- Orchestration awaits heartbeat stop before releasing the matching lease.
- `feed-lease-fence.js` now drains an in-flight renewal when `watch.stop()` is awaited, preventing heartbeat/release races.
- Added regression test source for pre-claim shutdown, in-flight processor cancellation, no READY/no failed state on shutdown, and heartbeat drain before stop returns.

## Safety boundaries

- No worker polling loop, production startup activation, decoder or image was added.
- Docker/cgroup enforcement, daemon-loss behavior, hard-kill confirmation and real container termination remain unverified.
- The worker still receives no DB pool, job store, lease store or READY finalizer.
- Atomic PostgreSQL READY fencing remains the only publication transition.
- No public media read, post lifecycle, expanded visibility or chat/room file changes.

## Validation

- Tests, builds, migrations and GitHub Actions: **NOT RUN**.
- No PASS, Docker acceptance or production-readiness claim.
- Exact-head source review and authorized runtime acceptance remain required.

## Next gate

Add a bounded worker polling/drain controller only after the cancellation and lease-drain source is independently reviewed. Then validate real Docker/cgroup termination and daemon-loss behavior on an isolated Linux runner before enabling any worker startup path.


## Bounded runner addition

- Added `feed-worker-runner.js`: opt-in single-flight polling, bounded 50 ms–60 s poll interval, no overlapping claims, error backoff and graceful stop that aborts the active orchestrator call and awaits drain.
- Added runner lifecycle test source and registered it in the backend `test` script.
- Runner is not imported by server startup and cannot activate itself. No production worker is enabled.
