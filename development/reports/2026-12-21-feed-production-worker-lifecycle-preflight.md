# Feed production worker lifecycle — integration preflight (2026-12-21)

## Scope

This stage begins the production Feed worker integration on a branch created from the exact current `main` tip:

- Base SHA: `2ac67d912790322958aa1d95ac2c2fe4831822b2`
- Branch: `feat/feed-worker-runtime-bootstrap-2026-12-21`

No changes are made to `main`, existing Feed PRs, Contact Card, chat/MLS storage, or the public Feed upload gate.

## Verified current implementation

The canonical backend already contains:

- PostgreSQL durable job store, atomic claims, lease expiry and monotonically increasing fencing tokens;
- server-side fenced READY finalizer;
- Feed-only encrypted quarantine/output object-store primitives with separate keyrings;
- streaming media processor adapter with checksum/read-back verification and artifact cleanup;
- Docker/cgroup v2 supervisor with digest-pinned image enforcement, no network, read-only root, non-root identity, bounded resources and explicit cleanup confirmation;
- supervised-processor adapter and single-flight worker runner;
- upload quota/retention accounting and cleanup worker.

The worker runner and processor pipeline are not started by the public API server. This is intentional: media decoding must remain outside the public HTTP process.

## Implemented in this stage

- Added `getQuarantineRecord(objectKey)` to the PostgreSQL Feed job store.
- The lookup accepts only a server-generated 32-character lowercase hex object ID.
- It returns only the trusted server-recorded kind, byte length and SHA-256 receipt.
- It excludes physically deleted quarantine objects.
- It fails closed when the persisted receipt is incomplete or malformed.
- Added PostgreSQL integration coverage for valid lookup, unknown/deleted object, and invalid identifier.

This closes the receipt-lookup interface needed by the processor adapter without trusting client metadata or exposing owner/device identifiers.

### Follow-up implementation (2026-12-22)

- Hardened the existing `feed-supervised-media-processor.js` bridge. Candidate files are opened with `O_NOFOLLOW` and `O_NONBLOCK`; regular-file checks reject hard links (`nlink !== 1)) on both validation and streaming opens.
- Added adapter integration coverage using the existing supervised processor. It verifies artifact publication/read-back, scratch cleanup on success, cleanup after a worker-receipt integrity failure, and cleanup after an ambiguous object-store publication acknowledgement.
- Added `createFeedWorkerRuntime()` as an explicit composition factory for the PostgreSQL job/lease stores, fencing coordinator, READY finalizer, supervised processor, encrypted-store adapters, orchestrator and single-flight runner.
- Added a lifecycle test proving the runtime remains stopped until explicitly started, drains on stop, and does not start a decoder when the queue is empty.
- Registered the adapter, supervised processor and runtime lifecycle tests in the backend `npm test` script.

The new runtime factory is not a production process entrypoint. It deliberately accepts pre-provisioned PostgreSQL, separate Feed stores, a digest-pinned supervisor, finite media limits and operator-owned IDs/configuration. It reads no environment variables, invents no deployment values and is not imported by API startup. A real production worker process, its startup validation and deployment manifest remain outstanding.

## Blocking production dependencies

The repository does not yet contain a production-ready decoder image or deployment contract:

1. `acceptance/feed-worker/Dockerfile` builds a disposable acceptance-only worker. Its own README explicitly forbids publishing it and states that it is not a production decoder.
2. The acceptance worker emits test artifacts; it does not decode images/video, remove metadata, transcode renditions or enforce codec-specific decode policy.
3. No production worker image is published or pinned by digest for deployment.
4. The Feed media policy requires finite deployment-supplied limits, but product-approved rendition dimensions/quality and supported codec profile are not fully selected in the deployment contract.
5. No production worker service/deployment manifest mounts the isolated tmpfs scratch root and dedicated Feed quarantine/output volumes with the required permissions.

Do not point the supervisor at the acceptance image, use a mutable image tag, invent a production image digest, or substitute a fake processor.

## Next implementation sequence

1. Select and document the production decoder stack and supported image/video formats. Candidate Sharp and FFmpeg remain proposals until exact versions, native dependencies, codecs and security posture are pinned.
2. Define operator-approved finite decode limits and required rendition variants. Do not invent production values.
3. Build a production-only worker image from a digest-pinned base, add adversarial media fixtures, scan the resulting image and publish it to the approved registry. Record the immutable image digest.
4. Add a dedicated worker process entrypoint around the new runtime composition factory. It must be a separate service from the public API and must construct only from approved deployment configuration.
5. Add startup validation for separate quarantine/output/chat roots, Feed keyrings, scratch tmpfs, Docker/cgroup v2, image digest, and all finite media limits. Fail closed on any missing dependency.
6. Add integration tests for actual decoding, EXIF/GPS stripping, malformed/polyglot media, decompression bombs, output policy, stale lease, shutdown, worker crash, artifact cleanup and READY fencing.
7. Add a dedicated deployment manifest with narrowly scoped shared Feed volumes and no chat/MLS mounts. Do not grant the decoder container database or encryption credentials.
8. Keep `INONE_FEED_UPLOAD_ENABLED` false until exact-SHA CI, PostgreSQL/Docker acceptance and deployment smoke tests pass and release approval is recorded.

## Safety disposition

- Public upload remains disabled by default.
- No worker starts from the API server.
- No production decoder or image is claimed.
- No existing PR is merged, closed or rewritten.
- This preflight is not production acceptance and does not authorize Beta activation.
