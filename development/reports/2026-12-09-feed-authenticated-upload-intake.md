# Feed Beta 1.0 — authenticated streaming media intake

**Date:** 2026-12-09 (UTC+4)  
**Branch:** `work/feed-authenticated-upload-intake-2026-12-09`  
**Base:** PR #247 (durable intake/orchestration)  
**Status:** SOURCE IMPLEMENTED / NOT RUNTIME-VERIFIED / NOT ACCEPTED

## Delivered

- New `feed-upload-intake.js` streams request bytes to the quarantine object store without buffering the full upload in the HTTP handler.
- Incremental byte count and SHA-256 receipt; strict Content-Length match; basic JPEG/PNG/WebP and MP4/WebM signature recognition.
- Image cap 20 MiB; total upload cap 100 MiB.
- PostgreSQL durable job creation only after the object write succeeds; the enqueue transaction locks and revalidates the active owner-device row (`FOR SHARE`) before persisting media/job rows.
- Compensating object deletion on confirmed device revocation or confirmed unreferenced enqueue failure. If the database outcome is ambiguous or the reference check fails, quarantine bytes are preserved rather than risking deletion beneath a committed job.
- New authenticated `POST /feed/media` route:
  - requires active authenticated device;
  - denies writes during the account recovery window;
  - requires a bounded Content-Length;
  - applies per-account limits of 12 uploads/hour and 40/day;
  - does not accept caller-provided owner, device, media ID, job ID, hash or media kind.
- Canonical `main.js` injects the PostgreSQL Feed job store when a pool is configured.
- Regression source covers valid/invalid signatures, size mismatch, cleanup, revoked-device database rejection, ambiguous-commit preservation, unauthorized upload, durable enqueue and quarantine non-exposure.
- Canonical Feed plan and continuity records updated.

## Privacy and publication boundary

- This is an owner/device-bound upload path only.
- Quarantine object keys are not exposed through generic `/objects/:id` download.
- No public media route, post read API, other-user profile API, visibility setting, block/follow rule or expanded access is introduced.
- No existing chat/room file authorization behavior is changed.

## Not delivered

- Full image/video decoder validation, dimensions/duration policy and normalized variants.
- Worker polling/startup, Docker activation, heartbeat-to-supervisor cancellation proof.
- Fenced READY integration with a retrieval endpoint.
- Post create/edit/delete, feed reads/pagination, comments/reactions, Flutter integration.
- Retention/deletion policy for ready media; no retention period is inferred.

## Validation

- Tests, builds, migration execution and GitHub Actions: **NOT RUN**.
- No PASS, runtime, deployment or production-readiness claim.
- Worker and decoder remain inactive.
