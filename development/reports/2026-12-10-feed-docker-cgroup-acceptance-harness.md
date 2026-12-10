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


## GitHub Actions execution attempts

### Run #1 — 48452644066

- Runner: ephemeral Ubuntu 24.04, Docker Engine 28.0.4, cgroup v2, systemd driver; cpu/memory/pids controllers present.
- Node.js 22.23.5 setup succeeded.
- Digest-pinned Node base image pull and dedicated test image build succeeded.
- Driver stopped before creating its evidence directory because it still accepted only `repository@sha256:...`, while the workflow intentionally supplied the local immutable Docker image ID `sha256:...`.
- Result: harness configuration failure; no worker container scenario was executed.

### Run #2 — 48452748125

- Image ID validation correction succeeded; the dedicated image built again.
- Driver entered the supervisor normal-artifact path.
- Runtime exposed a real lifecycle defect: the supervisor waited for the worker container to exit before calling `docker cp`, but `/work` is a tmpfs mount whose contents are not available for copying after container stop.
- Cleanup also reported that Docker CLI process-group drain was not confirmed.
- Result: acceptance FAILED; this is not a pass and no production-readiness claim is made.

### Corrections after run #2

- Supervisor now parses a newline-delimited manifest while the worker remains alive.
- It copies all declared artifacts from the live container, then sends a `docker exec` acknowledgement. The test worker waits for that acknowledgement before exiting, preserving tmpfs contents until copy completion.
- Docker CLI process-group confirmation now scans live `/proc` process-group membership, signals remaining members with TERM/KILL, and requires the child `close` event plus no live group members.
- The acceptance driver distinguishes missing-container evidence from Docker daemon errors and records scratch-root cleanup.

### Run #3 — 48453377850

- Head commit: `dfc07c412853b4336b288b848e0b774fb3ff591f`.
- Status at report update: **PENDING**; no job result available yet.
- No scenario from this attempt is counted as passed until the run completes and its evidence is reviewed.

The timeout, OOM/memory.events, pids.events, daemon outage/recovery and PostgreSQL stale-fence gates remain unexecuted. Worker and decoder remain disabled.
