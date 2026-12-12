# Feed Beta 1.0 — post-#169 isolated media storage stage

**Date:** 2026-12-09  
**Work branch:** `work/feed-media-profile-beta1-2026-11-29`  
**Branch base:** `1f3dc57443967222b7c15b0a3a9e3eb38254c699`  
**Current main observed during audit:** `0ae4201afabd1adb44b55a18db0dd0eec515b5a4`  
**Validation:** source review only; tests/builds/Actions NOT RUN.

## Integration status

- PR #169 is merged and remains an immutable dependency.
- Historical PR #174 (Feed domain foundation) and PR #170 (profile audit) are closed without merge. Their branches are references, not integration bases.
- PR #208 is open Draft and carries the post-#169 handoff.
- The dedicated Feed work branch was created from the pinned handoff baseline and contains no non-Feed commits before this stage. It is six commits behind current main. It was deliberately not rebased, merged or fast-forwarded: the intervening main changes include shared lock/package paths also present in PR #207's changed-file set. No such shared path is changed here.
- PR #207 was rechecked before this commit: open Draft, head `37b457c3abfa10507778041849b89edf8d5c1220`, 116 changed paths. None of the paths changed by this stage overlap those 116 paths.

## Current-main audit

### Feed

The current main source still has no connected Feed publication path: no Feed/post HTTP routes, Feed persistence tables, Feed typed repository operations or production Feed screens were found. Existing general file routes are not a substitute for Feed media.

### Personal and organization profiles

- Personal profile remains an authenticated own-account summary with locale update. The DTO includes account/security fields and must not be reused as a guest/public profile DTO.
- User search remains relationship-gated and returns a restricted identity projection; it is not a guest profile endpoint.
- The native personal profile screen is connected, but avatar editing is not wired.
- Organization membership, roles, settings and admin operations exist. Organization guest profile, public identity fields and logo/cover media binding are absent.
- Generic avatar file reservation remains owner/device-bound and does not establish a profile media lifecycle or public image authorization.
- Owner-approved privacy variant В remains unchanged. No public profile, block, follow, or visibility semantics were added.
- Organization removal / MLS epoch consistency remains a separate security workstream. No organization, MLS or PR #207 code is changed here.

### Feed product/security boundary

The SHA-pinned Feed proposal records owner-approved variant A: separate server-side Feed media processing, TLS in transit, encrypted Feed storage at rest, authenticated access and fresh authorization at delivery. General Feed publication visibility does not make account profiles public. Chat/MLS files remain excluded.

## Selectively carried forward

Only Feed-specific source, tests and architecture documents were selected from the closed historical Feed branch. Shared server, store, schema, config, package, migration, workflow, mobile and continuity/session files were not copied.

- Feed domain/cursor rules and tests.
- Feed encryption key provider and tests.
- Chunked AES-256-GCM Feed object-store wrapper and tests.
- Existing single-store runtime and tests.
- Feed media policy and tests.
- Feed quarantine writer and tests.
- Streaming processor adapter and tests.
- Feed API contract proposal and media-worker ADR.

## New isolated-storage work

- Added `createFeedObjectStores()`, a Feed-only runtime factory that creates separate quarantine and final-output roots.
- Requires distinct keyring inputs and active key IDs for quarantine and final output.
- Rejects overlapping quarantine, output and chat directories before creating either Feed store.
- Disposes both key providers on normal shutdown; if second-store setup fails, disposes the first provider.
- Quarantine writer now streams the stored object back and verifies byte count/SHA-256 before returning its receipt.
- Processor adapter now requires output read-stream support and streams every stored artifact back to verify byte count/SHA-256 before including it in the returned manifest.
- Added regression test source for separate encryption keys, directory separation, failed second-store initialization, corrupt quarantine read-back and corrupt processed-output read-back.

The factory is not wired into shared server startup. The stores are encrypted Feed-only adapters, but production credentials, deployment, worker identity and runtime isolation remain deployment tasks.

## Not implemented / not claimed

- No durable queue/outbox, worker process, decoder, Sharp/FFmpeg integration, production routes, SQL tables/migrations, state persistence or media delivery.
- No production key configuration or shared startup wiring.
- No profile/organization API, schema, Flutter or media changes.
- No new dependency.
- PR #230 remains open Draft and unmerged. PRs #207, #232 and #233 have since merged.

## Validation

The handoff requires explicit owner authorization before tests, builds or CI. That authorization has not been given in this workstream. Therefore:

- Automated tests: **NOT RUN**.
- GitHub Actions: **NOT STARTED**.
- Runtime/security acceptance: **NOT RUN**.
- No PASS/green status is claimed.

## Next

1. Define the worker supervisor/process isolation and resource limits without adding a queue or shared infrastructure.
2. Review the Feed API/persistence integration boundary against the now-merged main and prepare a separate owner-approved proposal.
3. Keep queue/outbox, persistence, routes and production wiring out of this isolated storage PR until separately scoped and reviewed.


## Follow-up stage: cooperative cancellation (2026-12-09)

- Added an optional caller AbortSignal to the processor adapter entry point and passed a derived signal to the processor contract.
- The adapter starts a finite maxJobRuntimeMs deadline for active stream processing. Timeout or caller cancellation aborts the source stream, stops artifact iteration where the processor/stream honors cancellation, and enters the existing private-output cleanup path.
- Added signal-aware Readable.from streams for processor input and artifact output.
- Extended the Feed encrypted object-store wrapper to forward stream options and propagate abort through encrypted input/output streams to the underlying private store. No shared object-store implementation was changed.
- Added test source for cooperative timeout, output-store signal propagation and encrypted-store option forwarding.

### Cancellation limits and unresolved risks

- This is cooperative cancellation only. A processor that ignores its signal can continue running; the adapter is not a process supervisor and cannot hard-kill native decoders. A separately constrained worker supervisor must enforce the hard wall-clock deadline before real Sharp/FFmpeg decoders are introduced.
- The deadline begins after the quarantine stream is opened. It bounds processor and artifact work, not the preceding metadata lookup or stream-open operation.
- Collision-safe create-only publication is NOT yet implemented. Random 128-bit object IDs reduce accidental collision probability but do not provide atomic no-overwrite semantics. The next storage hardening step must introduce an atomic Feed-only create-if-absent contract; a preflight existence check alone is insufficient.
- No queue, outbox, schema, shared object-store, route, startup, dependency, decoder, mobile or chat changes were made.

### Validation status for this follow-up

- Test source was added but tests were NOT RUN.
- Builds and GitHub Actions were NOT RUN.
- No runtime, timeout-hard-kill, collision-safety or production acceptance PASS is claimed.
- PR #207 was re-fetched at 116 changed paths before this follow-up; the current 17 PR #230 paths have zero intersection with it.


## Follow-up stage: atomic create-only Feed object publication (2026-12-09)

The owner confirmed PRs #207, #232 and #233 are merged. Their current GitHub state was independently checked: all three are closed and merged. PR #230 remains open Draft.

Implemented on the dedicated Feed branch:

- Added Feed-only `createFeedFsObjectStore()`. The shared chat `object-store.js` was not changed.
- Writes first land in a unique mode-0600 temporary file under the Feed root. The file is fsynced and then published under its final object ID using same-filesystem `link()`, which is atomic and create-only. An existing target returns `FEED_OBJECT_EXISTS`; it is never replaced.
- Temp and final names share one root/filesystem. Unsupported hard-link behavior fails closed rather than falling back to overwrite-capable rename.
- Updated Feed runtime factories to use this Feed-only store for both quarantine and output storage.
- Updated the processor adapter to track an object for cleanup only after storage confirms publication. A collision therefore cannot cause cleanup to delete an earlier object's data. A post-publication confirmation failure is explicitly identified so the adapter can clean the newly published object.
- Added test source for duplicate IDs, concurrent same-ID writes, malformed IDs, incomplete streams, runtime no-overwrite behavior and preserving an existing artifact after a generated-ID collision.
- Added a cancellation check immediately before final publication, reducing the chance that an aborted stream is published.

### Guarantees and limits

- This provides atomic no-overwrite semantics for a single filesystem namespace and works across concurrent processes sharing that filesystem, subject to the filesystem's hard-link guarantees.
- It is not a distributed object-store protocol. A future remote/object-storage backend must provide its own conditional create/If-None-Match equivalent.
- The store requires a filesystem/volume that supports hard links within the Feed root. Unsupported environments fail closed; deployment compatibility still needs explicit validation.
- This does not implement worker process isolation or hard-kill deadlines. The processor cancellation contract remains cooperative.

### Validation

- Test source added/updated; tests were NOT RUN.
- Builds and GitHub Actions were NOT RUN.
- No filesystem compatibility, concurrency runtime or production PASS is claimed.
- PR #230 remains Draft and unmerged. Its changed paths remain Feed-specific; no shared chat object-store, server startup, queue, schema, routes, dependencies, decoders or mobile files were changed.


## Follow-up stage: worker-supervisor architecture proposal (2026-12-09)

- Updated the Feed worker ADR to reflect the now-merged PRs #207, #232 and #233 and the current integration boundary.
- Defined a supervisor-owned child-process contract: fixed executable/entrypoint, shell disabled, explicit environment allowlist, no worker access to queue/database/encryption credentials, streamed input over stdin, and bounded result manifest over stdout.
- Defined supervisor validation of scratch artifacts, including fixed server-side filenames, regular-file/no-symlink checks, size/hash verification and supervisor-owned final encrypted publication.
- Defined a hard deadline covering metadata lookup, stream open, input transfer, processing, output writes and read-back. Timeout, caller cancellation or lease loss requires process-group termination with SIGTERM followed by SIGKILL, plus cgroup/container confirmation that the full process tree is dead.
- Defined OS/container resource ceilings for CPU, memory, PIDs, file descriptors, scratch disk and wall-clock time. Node heap flags alone are explicitly insufficient.
- No supervisor executable, child worker, queue, DB persistence, decoder, dependency, API route or deployment configuration was implemented. This stage is architecture-only.
- Implementation gate: approve Linux/cgroup baseline, child UID/container strategy, IPC frame format and scratch-volume policy before coding the supervisor.

Validation remains NOT RUN: no tests, builds or Actions were started. No PASS is claimed.


## Follow-up stage: Linux/Docker worker supervisor integration (2026-12-09)

- Owner approved Linux + Docker + cgroup v2 as the first worker execution boundary.
- Added a per-attempt Docker supervisor with digest-pinned image enforcement, non-root identity, disabled networking, read-only root filesystem, dropped capabilities, no-new-privileges, bounded cgroup CPU/memory/PID settings, file descriptor limits, bounded tmpfs, wall-clock cancellation and bounded stdout/stderr.
- Added a Feed processor bridge that translates the worker's versioned manifest into the existing processor adapter contract. It rejects unsafe filenames, duplicate variants, unsupported MIME types, invalid lengths/hashes and non-regular/symlink candidates. Only manifest-listed candidate files are copied out of the container.
- The existing Feed adapter remains the sole owner of quarantine verification, media policy, encrypted create-only output publication, output read-back verification and artifact manifest construction. The worker receives no DB, queue, key-provider or object-store credentials.
- Added a processor cleanup callback so the bridge's per-attempt scratch directory is removed after output processing, including adapter failure paths.
- Added focused test source for worker candidate validation and cleanup. Tests, builds and GitHub Actions were NOT RUN. No PASS is claimed.
- Durable lease/fencing, queue integration, READY publication, real Docker daemon validation and decoder integration remain explicitly out of scope. No decoder was added.


## Follow-up stage: durable lease/fencing contract (2026-12-09)

**Branch:** `work/feed-lease-fencing-2026-12-09`  
**Base:** PR #241 head `11045771815280bbf46fa4a5d8a11d0858599d13`

### Implemented

- Added `engine/src/feed-lease-fence.js` with a durable-store contract for atomic claim, renew, current-token check and release.
- Fencing tokens must be positive, monotonically increasing per job, and allocated by the durable store. Expiry checks must use the database clock.
- Added a separate server-only finalizer contract. READY is permitted only through one atomic database operation that verifies the current unexpired fencing token, PROCESSING state and media/job relationship while persisting the manifest.
- Added optional lease assertions to the Feed media processor adapter before artifact publication, after stored-artifact read-back and before returning the private manifest. Lease loss enters the existing cleanup path.
- Added test source covering duplicate claims, expiry and reclaim, stale-token rejection, failed renewal, release ownership and stale READY finalization. Added an adapter test for removing private output after fencing loss.
- Updated the Feed worker ADR with the persistence contract, worker/server capability boundary and remaining acceptance gates.

### Explicitly not implemented

- No database schema, SQL adapter, migration, durable queue/outbox, production lease orchestration, automatic lease-loss-to-Docker wiring or READY transaction. A reusable heartbeat watcher now exists, but the application-level caller must connect it.
- No worker container receives the finalizer or database capability.
- No decoders, dependencies, shared server/startup, chat, mobile or common storage changes.
- The adapter's lease assertions are guardrails only. The final database READY compare-and-set is the authoritative fence and is not yet wired.

### Validation

- Test source added/updated; tests **NOT RUN**.
- Builds and GitHub Actions **NOT RUN**.
- Durable multi-process/database behavior and Docker cancellation **NOT RUN**.
- No PASS or production-readiness claim.


### Heartbeat follow-up

- Added a lease heartbeat watcher that renews the same fencing token and aborts its AbortSignal when renewal is rejected or the caller cancels.
- The orchestration contract passes this signal through the existing adapter/worker bridge so the Docker supervisor can enter its cancellation path. The watcher must be stopped in a finally block.
- Added test source for heartbeat-triggered abort. Automatic production orchestration and Docker daemon confirmation remain unimplemented; tests remain NOT RUN.
