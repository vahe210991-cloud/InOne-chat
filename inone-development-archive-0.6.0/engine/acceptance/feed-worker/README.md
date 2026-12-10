# Feed worker isolated Docker / cgroup v2 acceptance

This is a **manual, destructive-to-the-test-container** acceptance harness. It is not a production worker and is not wired into server startup, npm test, or GitHub Actions.

## Safety boundary

- Run only on a disposable, isolated Linux host with Docker and cgroup v2.
- Do not use production credentials, media, databases, buckets, or Docker contexts.
- The harness creates and removes containers named `inone-feed-<32-hex-job-id>`.
- The image must be supplied as an immutable `repository@sha256:<64-hex>` reference or a local content-addressed Docker image ID `sha256:<64-hex>`.
- The base image used to build this harness must also be supplied by digest.
- The harness uses `--network=none`; do not add mounts, secrets, or network access.
- Never run the daemon-loss procedure on a shared or production Docker host.
- This harness does not activate the application worker or decoder.

## Build a dedicated image

Choose an approved Node.js 22+ image and resolve its digest out of band. Do not use a mutable tag as the build input.

```sh
cd acceptance/feed-worker
export FEED_ACCEPTANCE_BASE_IMAGE='node:<approved-version>-bookworm-slim@sha256:<64-hex-digest>'
export FEED_ACCEPTANCE_IMAGE_TAG='inone-feed-acceptance:local'
case "$FEED_ACCEPTANCE_BASE_IMAGE" in *@sha256:*) ;; *) echo 'base image must be digest-pinned' >&2; exit 2;; esac

docker build \
  --build-arg "BASE_IMAGE=$FEED_ACCEPTANCE_BASE_IMAGE" \
  -t "$FEED_ACCEPTANCE_IMAGE_TAG" \
  -f Dockerfile .
docker push "$FEED_ACCEPTANCE_IMAGE_TAG"
docker image inspect "$FEED_ACCEPTANCE_IMAGE_TAG" \
  --format '{{range .RepoDigests}}{{println .}}{{end}}'
```

The local image ID is immutable and is passed directly to Docker by the driver. A registry-published digest reference is also accepted. Do not put credentials in command-line arguments or the repository.

## Host prerequisites

- Linux, unified cgroup v2 mounted at `/sys/fs/cgroup`.
- Docker daemon available and configured with cgroup v2 resource controls.
- Node.js 22 or later on the host.
- Run as root on the disposable host so the harness can inspect host cgroup membership and create a private setgid scratch root.
- Docker CLI path must be absolute.
- Select a dedicated worker UID/GID (both positive and non-zero).
- Ensure no existing container uses the harness's deterministic name prefix.

Create a private scratch root owned by the selected worker group, setgid, and not accessible to other users. Example (replace the numeric group):

```sh
install -d -o root -g 65532 -m 2770 /var/lib/inone-feed-acceptance
```

Set the required environment:

```sh
export FEED_ACCEPTANCE_IMAGE='registry.example.invalid/inone/feed-acceptance@sha256:<64-hex-digest>'
export FEED_ACCEPTANCE_DOCKER='/usr/bin/docker'
export FEED_ACCEPTANCE_SCRATCH_ROOT='/var/lib/inone-feed-acceptance'
export FEED_ACCEPTANCE_UID=65532
export FEED_ACCEPTANCE_GID=65532
export FEED_ACCEPTANCE_EVIDENCE_DIR='/var/tmp/inone-feed-acceptance-evidence'
```

## Scenarios

Run the driver manually from the engine directory:

```sh
node acceptance/feed-worker/run.mjs
```

The driver fails closed unless all required variables and cgroup v2 controllers are present. It records host/kernel/Docker versions, immutable image reference, effective worker cgroup values, container identity and before/after process membership. It exercises:

1. Normal protocol and artifact copy, then explicit scratch cleanup.
2. Malformed JSON protocol.
3. Oversized stdout protocol.
4. Oversized stderr diagnostics.
5. External cancellation while the worker and a TERM-ignoring child are running. The driver captures evidence before cancellation, then requires container absence and disappearance of every recorded host cgroup PID.

A failed cleanup assertion is a failed acceptance. Preserve the complete evidence directory; do not rerun over it.

## Additional manual fault-injection gates

These steps are intentionally separate because they affect the Docker daemon or can exhaust host resources:

- **Timeout:** run the hang scenario with the supervisor hard deadline set to the agreed short test value; require a rejection, container absence, cgroup removal and no remaining process.
- **OOM:** use a disposable worker config with a low memory limit and the `oom` payload. Capture Docker's `State.OOMKilled`, memory.events, cgroup memory.max/current and cleanup evidence before deleting the test record.
- **PID exhaustion:** use a disposable worker config with a low pids limit and the `pids` payload. Capture pids.max, pids.current, pids.events and the worker's exit reason.
- **Docker daemon loss:** on a dedicated host only, start a hang attempt, stop the Docker daemon from a separate host session, and observe the supervisor. It must report cleanup as **unconfirmed**, never success. Restart the daemon, prove the named container and its cgroup are absent, and retain daemon + supervisor logs.
- **Scratch cleanup:** record the scratch directory before and after normal completion, timeout, external abort and daemon loss. It must be absent after failed attempts and after the caller invokes `cleanup()` for successful attempts.

Do not automate daemon stop/restart in this harness. It can disrupt every container on the host.

## PostgreSQL stale-fence gate

Use a disposable PostgreSQL instance and the existing Feed lease/job-store schema only. Create a job, claim lease A, expire/reassign it to lease B, then attempt READY finalization with lease A. Required result: stale lease A cannot publish READY and cannot attach artifacts; lease B remains the only valid owner. Capture transaction result, relevant job/media rows before and after, and database logs. Run the focused Feed PostgreSQL tests only after the owner separately authorizes test execution and a disposable database is confirmed.

## Evidence checklist

Keep these raw files together:

- host identity, kernel, Docker and Node versions;
- `/sys/fs/cgroup/cgroup.controllers` and relevant root controller files;
- immutable base and worker image digests;
- Docker inspect JSON before cancellation and explicit not-found result after;
- container host PID, host `/proc/<pid>/cgroup`, cgroup `cgroup.procs`, and after-state checks;
- worker evidence JSON, memory/pids controller values and events;
- scratch directory listings before and after;
- supervisor stdout/stderr and daemon logs;
- PostgreSQL stale-fence transaction evidence.

No single successful script exit is sufficient by itself. Review every evidence item before considering runtime acceptance. Worker activation remains a separate owner decision.
