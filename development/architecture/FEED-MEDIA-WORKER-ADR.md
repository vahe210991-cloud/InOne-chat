# Feed Beta 1.0 — isolated media worker architecture

**Status:** DRAFT / architecture only. No queue, worker process, media decoder, route, schema, deployment or package dependency is implemented by this ADR.

**Scope:** Feed-owned photo/video upload processing only. This document explicitly excludes chat/MLS files, organization data-erasure flows, SQLCipher databases, organization membership/purge, and all Flutter organization-picker/leave work.

## 1. Change-isolation boundary

The organization picker/leave work in PR #207 currently changes 116 files, including backend server.js, store.js, store-memory.js, schema.sql, package.json, organization migrations/tests, Flutter application/data/session/UI files, Rust secure-store code, OpenMLS provider/client code and workflows.

The current Feed PR #174 changed-file list has no path intersection with PR #207's changed-file list. This does not mean shared runtime dependencies are safe to modify. Until PR #207 is integrated and reconciled, Feed work MUST NOT edit or depend on assumptions about any of the following:

- engine/src/server.js
- engine/src/store.js
- engine/src/store-memory.js
- engine/src/schema.sql
- engine/package.json or lockfiles
- engine/migrations/**
- engine/mobile-mls/**
- inone-engine-poc-0.6.0/mobile-mls/**
- mobile/**
- organization purge, organization storage migration, OpenMLS/SQLCipher provider, account/session ownership, and related test/workflow files changed by PR #207.

Do not cherry-pick, rebase, merge, retarget or otherwise alter PR #207 or its branch. Do not modify any file in its complete changed-file set. Before each Feed commit, fetch PR #207's current changed-file list again and compare paths.

The Feed-only primitives already on PR #174 (feed-rules.js, feed-key-provider.js, feed-encrypted-object-store.js, feed-runtime.js) remain isolated modules. This ADR does not authorize wiring them into shared startup or server routes.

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
- Partial final object writes: Feed filesystem storage writes encrypted bytes to a unique private temp file, fsyncs it, then publishes with an atomic same-filesystem hard link. The final key is create-only: a collision fails closed and cannot replace an existing object. Incomplete temp files are never visible under final keys; failed temp files are removed. Deployment filesystems must support hard links within the Feed store volume; unsupported filesystems fail closed.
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
9. Perform Android/iOS integration only after the owner-approved Feed Dart source is identified; do not modify PR #207 mobile files.
10. Keep Feed media unpublished until all security, operational and exact-SHA acceptance gates pass.

## 11. Current implementation status

- Existing isolated Feed modules: domain rules, key provider, encrypted streaming object-store wrapper, Feed-only atomic create-only filesystem object store and feed-runtime.js.
- Quarantine and final-output roots use separate keys and directories; Feed object IDs are published atomically without overwriting existing objects.
- No production Feed routes, persistence, outbox, durable queue, worker process, image/video processor, key configuration wiring or cleanup worker.
- No package dependency or shared server/store/schema/config/startup change is authorized in this stage.
- No test or CI PASS is claimed.
- PR #207, #232 and #233 are merged; Feed remains isolated from shared startup and publication paths until separately reviewed and approved.
