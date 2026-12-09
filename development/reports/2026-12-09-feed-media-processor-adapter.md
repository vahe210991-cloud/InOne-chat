# Feed Beta 1.0 — isolated media processor adapter

**Date:** 2026-12-09  
**Status:** Adapter and test source committed; tests and CI not run.

## Repository and isolation

- Repository: `vahe210991-cloud/InOne-chat`
- Working branch: `feat/feed-domain-foundation-beta1-main-7d34b99-20261127`
- PR #207: open, Draft, not merged; checked head `37b457c3abfa10507778041849b89edf8d5c1220`.
- PR #207 changed-file list fetched immediately before this commit: 116 paths.
- New source, test and report paths have no path intersection with PR #207.
- PR #169 is merged. No workflow was manually dispatched or rerun.

## Files added

- `inone-development-archive-0.6.0/engine/src/feed-media-processor-adapter.js`
- `inone-development-archive-0.6.0/engine/test/feed-media-processor-adapter.test.js`

## Adapter contract

- Public method accepts only a 32-character server-generated quarantine object identifier.
- A server-only injected lookup resolves trusted kind, original byte length and SHA-256 receipt. No client metadata is accepted.
- Reads the original through the quarantine store's `getStream`; verifies complete consumption, byte count and SHA-256 before accepting processor output.
- Calls the injected `processor.process({ source, kind, limits })` contract. No Sharp, FFmpeg or real decoder is included.
- Processor output is an async iterable of artifacts. Each artifact is streamed to a separately injected output store with a server-generated opaque key.
- Enforces bounded chunks, configured aggregate output bytes and artifact count. Uses `validateDetectedFeedMedia` and `validateFeedArtifactManifest` from the existing Feed policy for source metadata, variants, MIME types, output sizes and SHA-256 manifest validation.
- Returns a manifest only after every artifact write completes and the complete manifest passes policy validation.
- Removes all attempted output object keys on any failure. Cleanup failures are surfaced together with the original processing error.
- Never removes or modifies the quarantine source.

The caller must inject separately configured encrypted Feed quarantine and final-output stores. This adapter checks that separate store adapters are supplied; it does not configure production storage, credentials, keyrings or deployment.

## Test source

Authored coverage for successful streaming and manifest return, opaque-ID-only input, source checksum mismatch, incomplete source consumption, rejected source/output MIME, aggregate output limits, required variants, interrupted output streams, cleanup and preservation of the quarantine source.

**Tests are NOT RUN.** No local execution is claimed. GitHub Actions lookup for the implementation commit returned no push workflow runs. The repository's existing workflow/CI restrictions were respected: no manual dispatch or rerun was attempted. A missing run is not a PASS.

## Scope exclusions

No new dependency, package/lockfile change, migration, database/queue/state transition, API route, startup/configuration, shared infrastructure, Flutter, Rust/OpenMLS, chat-file or organization-purge change. No actual decoder or production worker was added. PR #207 and its branch were not modified.
