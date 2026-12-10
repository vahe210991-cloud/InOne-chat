# Feed worker isolated Docker / cgroup v2 acceptance

This is an isolated acceptance harness for the Feed Worker lifecycle. It is exercised by a branch-scoped GitHub Actions workflow on a disposable Ubuntu runner. It is not wired into server startup and does not activate the production worker or decoder.

## Safety boundary

- Run only on the disposable GitHub Actions runner or a dedicated disposable Linux host.
- Never use production credentials, media, databases, buckets, secrets, or Docker contexts.
- The worker image is built locally from a digest-pinned base image. **Do not push or publish the test image to any registry.**
- The PostgreSQL test image is digest-pinned, network-disabled, and accessed only through a temporary Unix socket.
- The worker container uses `--network=none`, `--read-only`, `--cap-drop=ALL`, `no-new-privileges`, an unprivileged UID/GID, bounded memory/CPU/PIDs/file descriptors, and limited tmpfs mounts.
- The daemon-loss test stops and restarts Docker only inside the disposable GitHub Actions runner. Never run it on a shared, developer, staging, or production Docker host.
- PR #255 must remain Draft until the owner separately authorizes any merge or activation.

## Build a local test image

The CI workflow supplies a digest-pinned Node.js 22 base image and builds a local content-addressed Docker image ID. No registry publication is required or permitted.

For a separate disposable host, resolve an approved Node.js image digest out of band and build locally:

```sh
cd acceptance/feed-worker
export FEED_ACCEPTANCE_BASE_IMAGE='node:<approved-version>-bookworm-slim@sha256:<64-hex-digest>'
export FEED_ACCEPTANCE_IMAGE_TAG='inone-feed-acceptance:local'
case "$FEED_ACCEPTANCE_BASE_IMAGE" in *@sha256:*) ;; *) echo 'base image must be digest-pinned' >&2; exit 2;; esac

docker build \
  --build-arg "BASE_IMAGE=$FEED_ACCEPTANCE_BASE_IMAGE" \
  -t "$FEED_ACCEPTANCE_IMAGE_TAG" \
  -f Dockerfile .
docker image inspect "$FEED_ACCEPTANCE_IMAGE_TAG" --format '{{.Id}}'
```

Do not run `docker push`. Keep the image local to the disposable acceptance environment.

## Automated acceptance gates

The workflow runs the following gates and preserves separate evidence:

1. Normal protocol, live tmpfs artifact creation, copy-before-exit handshake, and explicit scratch cleanup.
2. Malformed manifest, stdout overflow, and stderr overflow.
3. Hard timeout and external cancellation with a worker plus a child process that ignores TERM. Both host PIDs must be absent afterward.
4. OOM enforcement with `memory.events oom_kill`.
5. PID exhaustion with `pids.max`, `pids.events`, and child-process reaping.
6. Orchestrator regression: no READY finalizer call when Docker cleanup is unconfirmed.
7. PostgreSQL stale lease fencing: lease A cannot renew, release, or publish READY after lease B reclaims the job; B alone may publish READY.
8. PostgreSQL cleanup: daemon availability, explicit container absence, socket directory absence, and `cleanup_confirmed=true`.
9. Actual Docker daemon stop/recovery on the disposable runner. Supervisor must reject with cleanup unconfirmed while the daemon is unavailable. After recovery, container, cgroup and every captured host PID must be absent, and scratch state must be restored.

## Manual driver

Run the Docker/cgroup driver only in a disposable Linux environment with cgroup v2 and Docker:

```sh
node acceptance/feed-worker/run.mjs
```

The driver requires the immutable image reference, absolute Docker path, private setgid scratch root, non-root worker UID/GID, and evidence directory. It does not activate application services.

Do not run `daemon-loss.mjs` manually on a shared host. The workflow invokes it only on an ephemeral GitHub Actions runner.

## Evidence review

The uploaded `feed-worker-acceptance-<run-id>` artifact includes:

- `RESULT.json` with scenario and gate status;
- `before-artifact-copy-*.json` with Docker inspect, logs, /work listing, worker identity, artifact stats and cgroup values immediately before transfer;
- failure diagnostics captured before cleanup;
- normal, malformed, stdout/stderr, timeout, OOM, PID and cancellation evidence;
- PostgreSQL stale-lease transaction evidence and cleanup proof;
- daemon-loss before/after evidence and Docker journal;
- orchestrator regression TAP output.

A successful workflow is not production readiness. Review the raw artifact, preserve all unresolved risks, and keep worker/decoder disabled until a separate owner decision.
