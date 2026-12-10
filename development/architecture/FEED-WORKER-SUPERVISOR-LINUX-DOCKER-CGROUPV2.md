# Feed Worker Supervisor: Linux, Docker and cgroup v2

**Status:** Accepted implementation baseline, isolated Feed stage.  
**Date:** 2026-12-09  
**Parent work:** Feed encrypted quarantine/output primitives in PR #230.

## Decision

The first executable worker boundary will target **Linux + Docker + cgroup v2**. No portable fallback is permitted for production execution. The supervisor fails closed when Linux or required cgroup v2 controllers are unavailable.

Each processing attempt uses a fresh Docker container launched with an immutable image reference pinned by SHA-256 digest. The container receives no network, a read-only root filesystem, no Linux capabilities, no-new-privileges, a non-root UID/GID, bounded CPU/memory/PID/file-descriptor limits, and a private per-attempt scratch mount. Docker applies the cgroup resource controls; the host cgroup v2 hierarchy must expose CPU, memory and PID controllers.

## Implemented in this stage

- engine/src/feed-worker-supervisor.js validates the immutable image digest, non-root identity, finite resource ceilings and hard timeout.
- It starts the wall-clock deadline before opening the quarantined input stream.
- It invokes Docker with an argument array and shell: false; user values cannot select an executable or container image tag.
- It streams plaintext input only through container stdin. The worker receives only job ID and media kind as environment metadata.
- stdout is a bounded JSON protocol; stderr is separately byte-capped.
- A timeout/cancellation attempts container termination and process-group cleanup.
- Successful attempts return a private scratch directory plus an explicit cleanup callback. The caller must validate and copy candidate artifacts before cleanup.

## Security invariants

- Image must be name@sha256:<64 lowercase hex>; mutable tags are rejected.
- Worker UID/GID must be non-zero.
- Container network is disabled; root filesystem is read-only; capabilities are dropped.
- Container cannot receive queue/database credentials, encryption keys, user tokens or object-store credentials.
- No Sharp, FFmpeg, ffprobe or other decoder is included.
- The worker cannot publish encrypted objects or change media state. A parent-side integration must validate artifacts and perform encrypted publication.
- Failure cleanup is fail-closed. A scratch directory from a failed attempt is removed; successful scratch remains private until the caller invokes cleanup.

## Known limitations / next hardening gates

- The initial supervisor is a process/container boundary primitive, not yet wired to the Feed processor adapter, durable lease fencing, encrypted output publication or READY state.
- Docker daemon availability and daemon-level cgroup configuration must be verified in deployment. Host controller presence alone does not prove that a particular daemon is configured to enforce all requested limits.
- The initial implementation has not been exercised against a real Docker daemon or adversarial worker image.
- Add integration tests for timeout, caller cancellation, container death, daemon loss, stdout/stderr floods, input backpressure, descendant cleanup, scratch symlink attacks, disk quota enforcement and stale lease fencing.
- Add a deployment-owned, digest-pinned minimal worker image and a dedicated non-root UID/GID before enabling execution.
- Do not add decoders until the supervisor integration and hard-kill acceptance tests pass.

## Scope exclusions

No shared server startup, chat object store, database schema, migrations, queue/outbox, mobile, Rust/OpenMLS, dependency manifests, production credentials or decoder packages are changed by this stage.
