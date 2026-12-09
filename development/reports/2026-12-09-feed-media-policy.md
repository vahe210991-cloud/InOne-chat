# Feed media policy slice — 2026-12-09

## Status

**Implemented as an isolated pure-policy module; not integrated into the production API or worker.** No media decoder, queue, persistence, route, schema, package dependency, deployment configuration or shared startup change was added.

- Repository: `vahe210991-cloud/InOne-chat`
- Working branch: `feat/feed-domain-foundation-beta1-main-7d34b99-20261127`
- Source commit: `a08def63a7222b159596a06047bc386a27f2c7ad`
- Test-source commit: `96310291a4e027861b05ba95bbba6419b0e92ce3`
- Current branch head at report creation: `96310291a4e027861b05ba95bbba6419b0e92ce3`
- PR #207 head checked: `37b457c3abfa10507778041849b89edf8d5c1220`, open / Draft / unmerged, 116 changed paths.

## Files added

- `inone-development-archive-0.6.0/engine/src/feed-media-policy.js`
- `inone-development-archive-0.6.0/engine/test/feed-media-policy.test.js`

## Policy coverage

The pure module provides:

1. Mandatory finite positive media limits. There are no guessed runtime defaults; the caller must supply every limit.
2. Strict identifier-only job envelope validation, including schema version, media kind, attempt count and lease generation. Unknown fields such as object keys are rejected.
3. Explicit Feed media lifecycle transition checks.
4. A lease-generation predicate for processing finalization. This is a policy helper only; durable storage must still perform an atomic compare-and-set.
5. Detected image/video metadata checks against byte, pixel, frame, duration and frame-rate limits. The function accepts decoder-detected metadata, not client-declared MIME.
6. Artifact manifest validation against server-owned variant allowlists, unique variant names, SHA-256 shape, required variants, artifact count and aggregate output bytes.

Tests were authored for valid and invalid limits, extra queue fields, invalid state transitions, stale lease generations, unsupported media types, image/video resource ceilings, malformed artifact manifests and output overflow.

## Isolation audit

Immediately before the report commit, PR #207 was re-fetched. Its 116 changed paths did not include either new Feed module or this report. No path overlap was found.

No PR #207 path or functional area was changed. No rebase, cherry-pick, merge, retarget or branch update was made to PR #207. Shared server/store/schema/package/config/startup, migrations, organization purge/storage, Flutter, Rust/OpenMLS and their tests/workflows remain outside this slice.

## Validation and limitations

- Tests are **NOT RUN**. This report records authored test source, not passing test evidence.
- No build, analyzer, workflow dispatch or CI rerun was performed.
- No media decoding, content sniffing, sanitization, derivative generation, encrypted quarantine/final object storage, queue delivery, lease persistence or worker process is implemented.
- The policy helper does not replace durable database CAS, filesystem/container isolation, decoder validation or cryptographic/storage acceptance.
- Supported media types in this policy are intentionally narrow (JPEG, PNG, WebP, AVIF, GIF; MP4 and WebM). Product/codec decisions and exact deployment limits still require validation and owner review.
- PR #174 remains closed and unmerged; do not reopen or create a replacement PR without owner instruction.
- PR #169 is merged at `65f65f9c6cc5250b252b325e0677271a55c9a107`; this does not imply current Feed-head test acceptance. The previously successful workflow runs were on an older SHA and are not current-head evidence.

## Next safe stage

Continue with isolated Feed-only tests and static review of this policy module. Before every subsequent Feed commit, re-fetch PR #207's complete changed-file list and compare all intended paths. Do not wire this module into shared server/persistence/configuration or add media dependencies until the PR #207 shared integration boundary is reconciled. Do not claim Feed media is production-ready or publishable.

## Static-review hardening addendum

- A follow-up static review found that artifact manifests checked the content-type string shape but did not restrict the value to safe raster-image/video output types.
- The policy now allowlists JPEG, PNG, WebP, AVIF, MP4 and WebM artifact content types; active content such as `text/html` is rejected.
- Added a regression case for a `text/html` artifact.
- Source hardening commit: `e393371659490c60c6b95ad40a2754ba0956232e`.
- Test hardening commit: `c9ae4549fc4d3e8fe65ec555db7fcce91a5b5c64`.
- These tests remain NOT RUN. No production integration or CI acceptance is claimed.
