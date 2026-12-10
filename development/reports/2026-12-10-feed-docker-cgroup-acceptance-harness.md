# Feed isolated Docker / cgroup v2 acceptance harness

**Date:** 2026-12-10 (UTC+4)  
**Branch:** `work/feed-docker-cgroup-acceptance-2026-12-10`  
**Base:** Draft PR #254 head `3fbec0feee875e489dac38b06f4ed4b1686ccb70`  
**Status:** HARNESS PREPARED / NOT EXECUTED / RUNTIME NOT ACCEPTED

## Scope

Prepared a manual, opt-in acceptance harness for the Feed worker supervisor. It is isolated under `engine/acceptance/feed-worker`, is not imported by application startup, is not registered in npm scripts, and does not create or enable a GitHub Actions workflow.

## Exact-head review finding

Review of PR #254 found that `stopDockerCliProcessGroup` returned success as soon as the Docker CLI leader had an exit code. A process group can outlive its leader, so leader exit alone is not proof that the group has drained. The helper now checks the process group itself, sends TERM and then KILL when necessary, and requires both leader closure and process-group absence. A Docker CLI `error` event for a process that has already spawned now enters termination handling instead of settling immediately.

The acceptance driver also distinguishes Docker's explicit missing-container response from daemon/permission/transport failures. It must never interpret an unavailable Docker daemon as proof that a container is absent.

## Added harness

- `acceptance/feed-worker/Dockerfile`: dedicated test image; base image is supplied by the operator and must be digest-pinned.
- `acceptance/feed-worker/worker.mjs`: test-only worker protocol modes for normal output, malformed protocol, oversized stdout/stderr, long-running cancellation, memory pressure and PID pressure.
- `acceptance/feed-worker/run.mjs`: manual host driver for normal artifact handling, malformed/oversized protocol rejection, external cancellation, container absence, cgroup disappearance and host PID disappearance.
- `acceptance/feed-worker/README.md`: isolated-host prerequisites, image build/pin procedure, evidence requirements and manual gates for timeout, OOM, PID exhaustion, daemon loss and PostgreSQL stale-fence rejection.

The driver requires Linux root on a disposable host, cgroup v2 cpu/memory/pids controllers, Docker cgroup v2, an immutable worker image digest, an absolute Docker path and a private setgid scratch root. It creates a fresh evidence directory and fails closed on missing prerequisites.

## Safety boundaries

- No production container, media, database, bucket or credentials are used.
- No Docker daemon was contacted by this development session.
- No Docker image was built or pulled.
- No acceptance driver or worker mode was run.
- No tests, builds, migrations or GitHub Actions were run.
- No server startup, worker polling, decoder, media read route, privacy policy or READY behavior was activated or changed.
- No PR was merged.

## Required execution evidence

The harness is prepared but not accepted. Execution must occur on a disposable Linux cgroup v2 + Docker host. The following remain mandatory and are not covered by the first driver pass: hard timeout, OOMKilled + memory.events, pids.events under exhaustion, Docker daemon loss/recovery, scratch cleanup under daemon loss, and PostgreSQL stale fencing (old lease cannot publish READY after reassignment). Preserve raw inspect output, cgroup files, host process evidence, daemon logs and PostgreSQL transaction evidence.

## Result

**Source/harness preparation only. Runtime acceptance: NOT RUN. Production readiness: NOT CLAIMED. Worker and decoder remain disabled.**
