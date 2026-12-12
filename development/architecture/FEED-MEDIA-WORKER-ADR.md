# Feed Beta 1.0 — isolated media worker architecture

**Status:** DRAFT / architecture only. No queue, worker process, media decoder, route, schema, deployment or package dependency is implemented by this ADR.

**Scope:** Feed-owned photo/video upload processing only. This document explicitly excludes chat/MLS files, organization data-erasure flows, SQLCipher databases, organization membership/purge, and all Flutter organization-picker/leave work.

## 1. Change-isolation boundary

PRs #207, #232 and #233 are now merged. Their merge commits were independently verified against GitHub, and current main includes the resulting organization, device-cleanup and CI changes.

The Feed work remains intentionally isolated even though those integration boundaries are now merged. This ADR authorizes Feed-owned modules and architecture only. It does not authorize edits to shared server startup, common persistence, schema/migrations, package manifests/lockfiles, global object storage, chat/MLS files, organization data-erasure flows or mobile clients.

The Feed-only storage implementation is in `feed-object-store.js`; it does not modify the shared `object-store.js`. The Feed runtime factory remains unwired into production startup and API routes.

Do not reopen, rewrite, rebase or otherwise alter the merged PRs #207, #232 or #233. Any future shared integration must be proposed as a separate, narrowly scoped change against the current main and reviewed for its own path/dependency impact.

## 2. Decision summary

Use a separate Feed media-worker process/service, not an in-process background task in the public HTTP server. The worker receives durable jobs from a queue/outbox, reads only quarantined Feed objects, validates and transforms untrusted media under hard resource limits, writes encrypted output artifacts to a private Feed namespace, and marks the media READY only after every required artifact is durable and the database state transition succeeds.

The public API must never decode media. It may authenticate, reserve an upload, stream bytes into quarantine, verify transport-level byte count/checksum, and request processing. Quarantined bytes are never downloadable by Feed clients and never referenced by a published post.

The worker is not a member of the chat MLS trust domain. It must not access chat file storage, MLS keys, room membership, organization storage, user SQLCipher stores, or mobile local databases.

## 3. Components and responsibilities

### Public Feed API

- Authenticates the current device session and authorizes the upload reservation.
- Generates opaque media/reservation IDs and server-generated quarantine object keys.
- Enforces streaming byte ceilings and request deadlines without trusting client MIME/extension.
- Writes to a Feed quarantine namespace only.
- In one database transaction, records the quarantined media state and a durable processing-outbox event.
- Returns a processing receipt, not a READY media ID.
- Never launches FFmpeg, Sharp, image decoders or other parsers inside the request process.

### Durable outbox / queue

The queue technology remains intentionally undecided because the shared persistence and deployment topology are being changed in other open work. The required semantics are:

- A durable job is committed atomically with the media's QUARANTINED state.
- Delivery is at-least-once. Exactly-once execution is not assumed.
- Every job has a random job ID, media ID, schema version, created time, attempt count and a fencing/lease generation.
- Claims use a finite lease and monotonically increasing fencing generation. A worker whose lease expires may finish computation, but it MUST NOT commit READY after a newer generation has claimed the job.
- Retry delay is bounded with jitter and a maximum attempt policy; poison jobs move to a terminal failure/dead-letter state with an operator-visible reason code, never raw user bytes.
- Queue messages contain identifiers and bounded metadata only. No media bytes, secret keys, user tokens, raw object keys from clients, or untrusted command-line fragments.
- The queue is not the source of truth for media status. The authoritative media row/state is checked on every claim and finalization.

A PostgreSQL transactional outbox is a candidate, not a decision. It cannot be implemented safely until the open shared schema/store work is reconciled. Do not add a second queue table or modify schema in this isolated stage.

### Feed worker

- Runs as a separately constrained process/service with no public ingress.
- Uses a dedicated non-root identity and a read-only root filesystem.
- Receives only the minimum credentials required for queue claim/ack and Feed quarantine/final object access.
- Has no access to chat file paths, MLS secrets, organization storage, account/device SQLCipher keys, mobile data, or broad database credentials.
- Uses a private per-job temporary directory with restrictive permissions, a byte quota, cleanup on success/failure/cancellation and startup orphan cleanup.
- Has finite concurrency, CPU, memory, PID, file-descriptor, disk, wall-clock and output-byte budgets.
- Disables outbound network access unless a specific processor requirement is documented and approved.
- Never follows user-provided URLs, remote playlists, external references or arbitrary filesystem paths.

### Media processor adapter

The processor is injected behind a narrow interface and is not implemented in this ADR. Candidate tools only:

- Images: Sharp for decoding, metadata removal and server-selected derivatives, subject to exact Node/musl architecture and version validation.
- Video: pinned FFmpeg/ffprobe binaries inside the worker image only. Invoke with a fixed argument array and shell disabled. Input must be a worker-owned local file. Do not interpolate user strings into arguments.

The processor contract must return a bounded manifest of artifacts with server-selected variant names, detected content types, byte counts, dimensions/duration and streaming bytes. It cannot choose final object keys or write directly to public storage.

## 4. State machine

Allowed state progression:

RESERVED → UPLOADING → QUARANTINED → PROCESSING → READY

Terminal or cleanup paths:

- RESERVED/UPLOADING → EXPIRED
- QUARANTINED/PROCESSING → REJECTED
- READY/REJECTED/EXPIRED → DELETING → DELETED

Rules:

1. Only the API can create reservations and move an upload to QUARANTINED.
2. Only a worker holding the current lease/fencing generation may claim PROCESSING or finalize READY/REJECTED.
3. A worker may transition PROCESSING back to QUARANTINED/retry only if the current generation still matches and retry policy permits.
4. READY is impossible until all required output objects have been durably written and verified.
5. A post can reference only READY Feed media owned by the authenticated author and reserved for that publish operation.
6. REJECTED, EXPIRED, DELETING and DELETED media are never attachable or readable.
7. A worker crash must not make partially written artifacts visible. Uncommitted artifacts are private orphans and are removed by retry/cleanup.
8. A deletion racing with processing increments/revokes the fencing generation. The old worker cannot restore READY.

## 5. Processing algorithm and crash consistency

For each claimed job:

1. Validate the job envelope and schema version; reject unknown fields/oversized metadata.
2. Read the authoritative media row. Confirm Feed scope, QUARANTINED state, matching job ID, unexpired reservation and current lease generation.
3. Atomically acquire PROCESSING for this generation. If the compare-and-set fails, acknowledge as stale/no-op.
4. Open the quarantine object through the Feed-only object-store adapter. Enforce a total byte ceiling while streaming and compute SHA-256; compare with the server-recorded upload checksum.
5. Copy the input into a private job temp file only if required by the selected processor. Use generated paths, no symlinks, no shared writable temp directory and no client filename.
6. Detect actual format from bytes/container structure and decode the entire input. MIME, extension and declared kind are hints only.
7. Enforce pixel count, dimensions, frame count, video duration, resolution, frame rate, codec/container allowlists, metadata bounds and decode/CPU/memory/time budgets before accepting output.
8. Strip sensitive metadata (including image location metadata) and generate only server-defined renditions. Do not pass through unsupported or unvalidated originals.
9. Stream each artifact into a fresh random object key in the encrypted Feed final namespace. Record a private artifact manifest. Verify stored byte counts and checksums.
10. In one database transaction, compare the current lease/fencing generation and PROCESSING state, write the artifact manifest and verified metadata, and transition to READY.
11. If finalization loses the race, remove artifacts written by this attempt. If cleanup fails, leave them private and enqueue/retry orphan cleanup.
12. Acknowledge the queue job only after READY or a durable terminal failure is committed. If acknowledgement fails, a redelivery sees READY/terminal state and becomes a no-op.

No queue delivery or worker execution is considered exactly-once. Idempotency plus fencing and private orphan cleanup provide safe at-least-once behavior.

## 6. Artifact and storage rules

- Quarantine and final media use separate Feed-only prefixes/directories and separate access policy.
- Both are encrypted at rest. Quarantine is not exempt because it contains untrusted source bytes.
- The existing feed-runtime.js creates an encrypted Feed object store using a dedicated Feed directory and key provider, but it is not wired into server startup and does not provide a separate quarantine namespace or queue.
- A production implementation must either use two separately configured Feed object-store roots or a rigorously enforced server-owned namespace with distinct credentials/policies. Never reuse the chat /files store.
- All original and derivative objects use server-generated random object keys. Client-provided names never become paths.
- A database row is the only authority for associating a rendition with a media ID/post.
- Final delivery re-authenticates the current session and rechecks post/media state for every request. Object IDs are not bearer capabilities.
- Temp files, processor scratch, crash dumps and diagnostic artifacts must not contain plaintext after job cleanup. The operational design must document filesystem/volume encryption and retention.
- Backups, replicas and worker scratch storage need equivalent access and retention controls.

## 7. Resource and abuse limits

Exact numeric limits are deliberately open until target devices, network conditions and deployment hardware are measured. The implementation must provide finite configurable ceilings from its first release:

- compressed input bytes and upload duration;
- decoded image pixels, dimensions, frame count and total decode memory;
- video duration, resolution, frame rate, stream count and decoded frame budget;
- output bytes, rendition count and aggregate derivative bytes;
- per-job CPU, memory, PIDs, file descriptors, disk and wall-clock time;
- global/per-account queue depth, worker concurrency and retry count;
- temporary storage quota and orphan retention;
- per-account upload and publication rate.

Unknown formats, malformed/truncated/polyglot files, unsupported codecs, decompression bombs, inconsistent metadata and budget overruns fail closed. No default-unbounded processor option is allowed.

## 8. Failure, retries and cleanup

- Transient infrastructure errors: retry with bounded exponential backoff and jitter, while preserving QUARANTINED/PROCESSING state under a new fencing generation.
- Invalid/unsupported media: durable REJECTED with a safe public reason code; internal diagnostics must not include plaintext bytes, credentials or full local paths.
- Worker timeout/OOM/signal: lease expires; a new worker may retry within budget. The killed worker cannot finalize after losing its fencing generation.
- Partial final object writes: Feed filesystem storage writes encrypted bytes to a unique private temp file, fsyncs it, then publishes with an atomic same-filesystem hard link. The final key is create-only: a collision fails closed and cannot replace an existing object. Incomplete temp files are never visible under final keys; failed temp files are removed when possible; any cleanup failure is surfaced and must keep the job private. Deployment filesystems must support hard links within the Feed store volume; unsupported filesystems fail closed.
- READY commit failure after artifact write: artifacts remain private and are removed by retry or orphan collector.
- Delete during processing: revoke the lease generation and transition to DELETING; the old worker cannot commit READY.
- Quarantine expiry: delete source and associated temp artifacts, retain only minimal tombstone/metrics as policy allows.
- Cleanup itself is idempotent, retryable and observable. A cleanup error never restores media visibility.

## 9. Security observability

Record structured, low-sensitivity events for reservation, quarantine, job claim, lease renewal/loss, processing start/finish, rejection reason code, artifact write, READY commit, retry, timeout, cleanup and orphan deletion.

Do not log media bytes, thumbnails, EXIF, file names supplied by users, DEKs, KEKs, keyring JSON, authorization tokens, session/device IDs, raw object keys or local temp paths in public-facing logs.

Metrics should include queue age/depth, lease expiries, processing duration by kind, resource-limit rejections, decode failures, retry counts, orphan bytes/age, cleanup failures and worker restarts. Alert on stuck QUARANTINED/PROCESSING items and orphan growth.

## 10. Acceptance gates before production implementation

1. Confirm deployment platform supports a separately constrained worker and private persistent storage shared only with Feed services.
2. Choose the durable queue/outbox only after shared database/store migrations from unrelated open PRs are reconciled.
3. Pin worker base image by digest, Node version, Sharp/FFmpeg versions and platform architecture; verify musl/native binary compatibility.
4. Threat-model image/video parsers, FFmpeg demuxers/protocols, symlinks, path traversal, zip/decompression bombs, malformed containers, resource exhaustion, SSRF and malicious metadata.
5. Add adversarial fixture tests for malformed, truncated, oversized, polyglot, unsupported, high-pixel, long-duration, timeout, OOM, cancellation and deletion-race cases.
6. Prove at-least-once delivery, stale lease fencing, crash recovery at every write/commit boundary, idempotent cleanup and orphan collection.
7. Verify encrypted quarantine and final objects on disk; test wrong-key, tamper, truncation, rotation and revoked-session delivery.
8. Run tests only after the existing #169 dependency gate is resolved and never run/re-run shared workflows manually before authorization.
9. Keep Android/iOS integration out of this backend storage/worker stage; any future client work requires its own owner-approved scope.
10. Keep Feed media unpublished until all security, operational and exact-SHA acceptance gates pass.

## 11. Current implementation status

- Existing isolated Feed modules: domain rules, key provider, encrypted streaming object-store wrapper, Feed-only atomic create-only filesystem object store and feed-runtime.js.
- Quarantine and final-output roots use separate keys and directories; Feed object IDs are published atomically without overwriting existing objects.
- No production Feed routes, persistence, outbox, durable queue, worker process, image/video processor, key configuration wiring or cleanup worker.
- No package dependency or shared server/store/schema/config/startup change is authorized in this stage.
- No test or CI PASS is claimed.
- PR #207, #232 and #233 are merged; Feed remains isolated from shared startup and publication paths until separately reviewed and approved.


## 12. Worker-supervisor execution contract (architecture decision proposal)

The adapter's AbortSignal is cooperative and is not a hard deadline. Before any native media decoder is introduced, processing must move behind a supervisor-controlled child process. The supervisor, not the decoder, owns the wall-clock deadline, process lifecycle, object-store credentials and final publication.

### 12.1 Process boundary

- One processing attempt runs in a fresh child process. No decoder runs in the public API server or in the long-lived queue/lease supervisor.
- The supervisor launches a fixed, absolute worker entrypoint with `spawn(process.execPath, [workerEntrypoint], { shell: false, ... })`. No user-controlled executable, module path, argument, environment variable or working directory is accepted.
- The worker process runs under a distinct unprivileged OS identity where supported, with a per-job scratch directory and a read-only application filesystem.
- The worker receives only the media kind, bounded policy values, an input byte stream on stdin and a scratch-directory handle/path. It does not receive database credentials, queue credentials, encryption keys, session tokens or object-store credentials.
- The supervisor decrypts quarantine input and streams plaintext to worker stdin. The child writes candidate renditions only into its private per-job scratch directory. The supervisor validates and streams accepted artifacts into the encrypted Feed output store.
- The worker has no public ingress and no network access. If a future codec requires a network resource, that requirement must be separately threat-modelled and approved; remote URLs and playlist references remain rejected.

### 12.2 Bounded result protocol

- stdout is reserved exclusively for a versioned, length-bounded result protocol. stderr is diagnostic-only, redacted and byte-capped. Neither channel may contain media bytes, credentials, raw object IDs or local secret paths.
- The result manifest is bounded by configured artifact count and metadata size. Variant names and MIME types are checked against server policy; the worker cannot choose final object IDs.
- Artifact names are server-defined fixed names, never paths supplied by clients. Before reading a candidate file, the supervisor uses lstat/open-with-no-follow semantics, confirms it is a regular file beneath the job scratch root, checks its size and streams its SHA-256.
- The supervisor, not the child, assigns final object IDs, writes encrypted output, performs read-back verification and constructs the final manifest.
- Child exit code zero alone is insufficient. The supervisor also requires a complete valid protocol frame, EOF, all expected artifacts, successful read-back verification and an unchanged job fencing generation before any READY transition.

### 12.3 Hard timeout and cancellation

- The supervisor deadline starts before job-specific metadata lookup and quarantine stream opening. It covers the complete attempt, including input transfer, child execution, artifact validation, encrypted output writes and final read-back.
- On timeout, caller cancellation, lease loss or shutdown, the supervisor aborts input/output streams, closes child stdin, sends SIGTERM to the child process group, waits a short fixed grace period, then sends SIGKILL to the process group and waits for process exit.
- The worker must not be allowed to detach descendants. On Linux, the child runs in a dedicated process group and under a per-job cgroup/container boundary. The cgroup is the authoritative control for CPU, memory, PID and process-tree cleanup; process-group signalling is an additional fast termination mechanism.
- A worker that does not exit after SIGKILL is an infrastructure fault. The supervisor must not report the job as cleaned up or reuse its scratch namespace until the process/cgroup is confirmed dead.
- The same cancellation path is used for caller cancellation and stale lease/fencing loss. A child cannot commit state or publish a READY manifest directly.

### 12.4 Resource and credential isolation

- Apply hard CPU, memory, PID, file-descriptor, scratch-disk and wall-clock ceilings at the OS/container boundary. Node heap flags are supplementary, not a substitute for cgroup/container limits.
- The parent supervisor owns queue/database and Feed key-provider credentials. The child environment is an explicit allowlist and excludes all secrets; the child runs under a different UID or a separate per-job container.
- The job scratch directory is private, quota-limited, removed after the process is confirmed dead, and swept for orphans on supervisor startup. Scratch/volume encryption and retention are deployment requirements.
- Worker image, Node runtime, decoder binaries and libraries must be pinned by digest/version and scanned. No decoder dependency is added in this architecture-only stage.

### 12.5 State and failure handling

- The supervisor renews a finite job lease while processing. Lease loss immediately cancels and kills the child. Finalization is permitted only when the original fencing generation is still current.
- The child has no direct queue or database access. It cannot mark media READY, retry jobs, or change media state.
- A failed or timed-out attempt removes every output object it successfully published and deletes its scratch directory after process death. Cleanup errors are surfaced as a separate failure and leave the media private.
- A retry starts a fresh process, scratch directory and attempt identity. No child process or decoder state is reused between attempts.
- The durable queue/outbox, lease persistence and READY transaction remain separate work and are not implemented by this proposal.

### 12.6 Accepted deployment baseline

The owner approved **Linux + Docker + cgroup v2** as the initial worker boundary on 2026-12-09. The first implementation uses one fresh container per attempt, a digest-pinned image, a non-root UID/GID, no network, a read-only root filesystem, dropped capabilities, no-new-privileges, and cgroup-backed CPU/memory/PID limits. Docker stdin carries plaintext input; a bounded JSON manifest is returned on stdout. Candidate files are copied out only by manifest-listed flat filenames and are opened with no-follow semantics before hashing.

The supervisor and Feed adapter integration are implementation-stage code, not production deployment proof. A real daemon, cgroup enforcement, hard-kill behavior, lease fencing and adversarial lifecycle tests remain acceptance gates. No decoder may be enabled until those gates pass.


## 13. Supervisor integration stage (2026-12-09)

- Added a Linux/Docker/cgroup-v2 supervisor implementation in `engine/src/feed-worker-supervisor.js` and integrated it with the existing Feed processor contract through `engine/src/feed-supervised-media-processor.js`.
- The adapter keeps ownership of quarantine reads, source byte-count/SHA-256 verification, policy validation, encrypted output writes, read-back verification and create-only object publication. The worker receives only the source stream and bounded job metadata; it cannot access Feed keys or object stores.
- Worker manifest version 1 has exact top-level fields `version`, `detectedContentType`, `metadata`, `artifacts`. Each artifact declares `variant`, `contentType`, `fileName`, `byteLength`, `sha256`, `width`, `height`, and `durationMs`. Candidate filenames are flat basenames, unique, and bounded. The supervisor copies only those named files from the container.
- The bridge opens candidates with `O_NOFOLLOW`, confirms regular-file type and exact byte length, verifies SHA-256 before exposing streams, then reopens with no-follow semantics for the adapter's streaming encrypted publication.
- The processor adapter now supports an optional result `cleanup()` callback and invokes it on both success and failure so worker scratch data is not retained after artifact processing.
- No worker image, decoder, queue/DB integration, durable lease/fencing transaction, READY state, server startup wiring or production credentials are included.
- Test source added for the bridge's checksum, symlink and path traversal checks. Tests/builds/Actions remain NOT RUN; no PASS is claimed.


## 14. Durable lease and fencing contract (2026-12-09)

The first Feed lease/fencing implementation is isolated behind a durable persistence adapter contract. It does not select a queue, add a database schema, or pretend that a process-local mutex is sufficient.

### Durable store requirements

`feed-lease-fence.js` defines the contract consumed by the Feed orchestration layer:

- `acquireLease` must atomically claim only an eligible job and allocate a strictly increasing positive fencing token for that job. A duplicate live claim returns no lease.
- `renewLease` must atomically extend only the matching, still-unexpired owner + token tuple. An expired lease cannot be resurrected.
- `isLeaseCurrent` must check owner, token, PROCESSING state and expiry using the database clock.
- `releaseLease` must release only the matching current token.
- These are transactional compare-and-set operations. A read followed by an unconditional update is not acceptable. Wall-clock checks in Node are not authoritative.

A worker attempt is identified by the opaque job ID, worker instance ID and fencing token. Reclaiming an expired job allocates a larger token. Every asynchronous attempt must treat a failed renewal/current-token check as lease loss, abort its streams and terminate its container through the existing supervisor cancellation path.

### Publication and READY boundary

- The Feed processor adapter accepts an optional server-supplied `assertLeaseCurrent` guard and checks it before artifact publication, after read-back verification and before returning its private manifest.
- These checks reduce stale work and trigger cleanup, but they are not the final concurrency boundary: lease expiry can race any application-level check.
- Final READY publication is a separate server-only capability, `createFeedMediaFinalizer()`. Its backing `finalizeReadyIfCurrent` operation MUST atomically verify the unexpired current fencing token, the PROCESSING state and the media/job relationship, then persist the artifact manifest and READY state in the same database transaction.
- The finalizer is never passed to a worker container. The worker cannot access queue/database credentials or call a READY transition. A failed CAS leaves the media non-READY and the attempt's output objects private for cleanup.
- Artifacts are immutable attempt-owned private objects until the authoritative database transaction references them. An old worker may at worst leave private orphan objects; it must never make them visible.

### Implementation boundary and acceptance

- Added the Feed-only lease coordinator and server-only finalizer contract, with no SQL, queue, migration, dependency, shared server startup or production wiring changes.
- Added an optional adapter fencing guard and cleanup behavior when the guard detects lease loss.
- Added test source for duplicate claims, expiry/reclaim, monotonic fencing tokens, failed renewal, current-token renewal/release and stale READY finalization.
- The durable database adapter, heartbeat orchestration, automatic lease-loss-to-Docker cancellation wiring and production READY transaction are NOT implemented. The contract is not production-durable until a real database adapter proves its transactional semantics.
- Tests/builds/GitHub Actions remain NOT RUN. No PASS is claimed. No decoder may be enabled until durable fencing and real Docker/cgroup acceptance gates pass.


### Lease heartbeat and cancellation propagation

The lease coordinator also exposes a heartbeat watcher. It renews the exact owner/token tuple on a bounded interval and aborts its returned AbortSignal on renewal failure or caller cancellation. The orchestration layer must pass that signal through the Feed adapter to the supervised processor bridge and Docker supervisor, and must stop the watcher in a finally block. A final atomic READY compare-and-set remains mandatory even if the heartbeat has not reported a loss.
