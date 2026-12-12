# Feed Docker termination confirmation

**Date:** 2026-12-10 (UTC+4)  
**Branch:** `work/feed-docker-termination-evidence-2026-12-10`  
**Base:** Draft PR #251 head `785cc41b64ceb5aa2cd51936e239b15e4192da5d`  
**Status:** SOURCE HARDENED / DOCKER RUNTIME NOT VERIFIED / NOT ACCEPTED

## Finding

The prior Docker supervisor cancellation path could swallow failures from `docker kill` and `docker rm -f`. It could therefore return the original processing error without surfacing that container removal was not confirmed. The Docker control helper also rejected immediately after signaling its CLI process group, rather than waiting for the child process close event.

## Changes

- Docker control cancellation now sends TERM, escalates to KILL after the configured grace period, and waits for the child process close event. If the child does not close after escalation, the operation rejects with an explicit termination-unconfirmed error.
- Supervisor failure cleanup stops and drains the Docker CLI process group before attempting container removal.
- Cleanup uses the deterministic container name, so it can attempt removal even when Docker did not finish writing the cidfile.
- `docker rm -f` is used as the single stop-and-remove operation.
- A Docker `No such container` response is treated as positive evidence that no container with that name remains. Daemon loss, timeout, permission errors and other failures are surfaced in an AggregateError instead of being silently swallowed.
- Scratch directory cleanup is attempted in the failure path; cleanup failures are included in the AggregateError.

## Boundaries

- No Docker daemon was contacted and no real container termination was tested.
- No worker image or decoder was added; no worker startup path was wired.
- No runtime acceptance, cgroup enforcement, daemon-loss behavior, or process-tree termination claim is made.
- No media read endpoint, privacy/access rule, READY transition or chat/room file behavior changed.

## Validation

- Tests, builds, migrations and GitHub Actions: **NOT RUN**.
- Docker runtime acceptance: **NOT RUN**.
- This is source hardening only, not a runtime PASS or production-readiness statement.

## Required isolated Linux acceptance

Before any worker activation, use a dedicated Linux host with cgroup v2 and Docker, no production credentials/data, and an explicitly pinned test image. Capture:
1. Docker/cgroup v2 controller availability and actual effective memory, CPU, pids and tmpfs/inode limits.
2. Container ID/name before cancellation and proof that `docker inspect` reports it absent after `run()` rejects.
3. Process tree and cgroup `cgroup.procs` before and after TERM/KILL, proving no worker descendants remain.
4. Docker daemon stop/restart during a running attempt; verify the API reports cleanup as unconfirmed rather than claiming successful cleanup.
5. Scratch directory and tmpfs cleanup after normal completion, timeout, external abort and daemon loss.
6. Stale fencing token cannot publish READY after cancellation; verify via PostgreSQL integration on the isolated environment.
7. Repeat tests under OOM, pids exhaustion, malformed worker protocol and oversized stdout/stderr.

Store raw command output, Docker inspect results, cgroup files and test logs as CI artifacts. Do not turn on the worker until all evidence is reviewed and explicitly accepted.
