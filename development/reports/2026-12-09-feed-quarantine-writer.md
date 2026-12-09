# Feed Beta 1.0 — streaming quarantine writer slice

**Date:** 2026-12-09  
**Status:** Isolated implementation committed; tests authored but not executed.

## Repository state

- Repository: `vahe210991-cloud/InOne-chat`
- Working branch: `feat/feed-domain-foundation-beta1-main-7d34b99-20261127`
- PR #207 head checked: `37b457c3abfa10507778041849b89edf8d5c1220`
- PR #207 state: open; draft: true; merged: false
- PR #207 changed paths checked: 116
- Intended paths intersecting PR #207: none

## Files added

- `inone-development-archive-0.6.0/engine/src/feed-quarantine-writer.js`
- `inone-development-archive-0.6.0/engine/test/feed-quarantine-writer.test.js`

## Behavior

The new `createFeedQuarantineWriter` is a Feed-only adapter over the existing encrypted streaming object-store interface.

- Generates a server-side 128-bit opaque object key. It does not accept a client filename or object path.
- Consumes an async byte stream without buffering the complete upload in application memory.
- Enforces mandatory finite input-byte and per-chunk limits.
- Computes SHA-256 and byte count during the stream.
- Optionally compares a validated expected SHA-256 value.
- Returns the object key, byte count and digest only after the object-store write completes.
- Removes the generated object on source, storage, size or checksum failure.
- Surfaces an aggregate error when upload failure and cleanup failure both occur.
- Does not inspect MIME claims, decode media, enqueue work, change database state, or mark an object READY.

The existing filesystem object store's `putStream` implementation writes to a private temporary file and atomically renames it after successful completion. The existing encrypted Feed adapter wraps the stream before it reaches that store. The new writer composes with those interfaces without editing them.

## Test source authored

The new test file covers:
- streamed multi-chunk upload and digest calculation;
- input byte ceiling and cleanup;
- expected-checksum mismatch and cleanup;
- empty streams and malformed chunks;
- upstream stream failure and cleanup;
- invalid limits, checksum formats and generated object keys;
- combined storage-write and cleanup failures;
- encrypted-at-rest persistence through the Feed encrypted object-store adapter.

These tests are **NOT RUN**. The GitHub Actions lookup for a push run on the test commit returned no workflow runs. No manual workflow dispatch, local execution, build or CI PASS is claimed.

## Scope and safety

- No PR #207 path was changed. The complete changed-file list was fetched immediately before each write and again before this report.
- No server route, shared store, SQL schema, migration, package manifest/lockfile, startup/configuration, deployment, Flutter, Rust, OpenMLS, chat-file or organization-purge work was modified.
- No media processor/decoder, durable queue/outbox, database reservation, cleanup scheduler or public media delivery is implemented.
- Caller must persist QUARANTINED state only after upload resolves. The caller must keep the returned object key private and bind it to an authenticated reservation.
- The object-store adapter must preserve atomic `putStream` publication semantics. The provided filesystem store does; alternate implementations require equivalent verification.
- Object keys are random identifiers, not authorization capabilities. No client may download quarantine objects directly.
- PR #207 remains an independent protected boundary. Do not rebase, cherry-pick, merge, retarget, or otherwise alter it.
- PR #174 remains closed and unmerged; do not reopen or replace it without owner instruction.

## Next safe stage

Add an isolated processor adapter contract that accepts only server-owned quarantine object identifiers and emits a validated artifact manifest through the Feed encrypted store. Keep actual Sharp/FFmpeg dependencies, worker deployment, queue, DB/outbox and shared runtime wiring out of scope until the PR #207 integration boundary is reconciled. Before each Feed write, re-fetch and compare PR #207's full changed-file list.
