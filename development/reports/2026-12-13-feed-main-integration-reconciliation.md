# Feed/main selective integration reconciliation — 2026-12-13

## Decision and baseline

- Repository: `vahe210991-cloud/InOne-chat`
- Integration branch: `integration/feed-main-2026-12-13`
- Exact base: `ac3e0aed12199fba6eb3e38747fcb29a658c373c` (live `main` at branch creation)
- Source candidate: PR #272, head `ab50d400f4f5a0b3afecf0e7551fe3734766b878`, 16 commits ahead / 452 behind at inspection.
- PR #273 had already merged as `da2a5b8970c63a96c540e25eef8b27c99c84d53b`; its checks apply only to its own tested head SHA, not this integration branch.

## Selective disposition

- Ported lease-heartbeat shutdown barrier: `watch.stop()` now waits for an in-flight renewal to settle before the caller can release the lease. Added a regression test proving the barrier.
- Removed the test's manual reapplication of migration 0040. The test helper creates an isolated schema from canonical `schema.sql`, whose schema version is 0045; applying an old migration on top was redundant and could create schema drift.
- Increased the email/PostgreSQL workflow job timeout from 45 to 120 minutes because it runs both the complete Node suite and PostgreSQL suite.
- Did not copy migration 0041: current main uses the later 0044 Feed job-intake and 0045 storage-accounting sequence.
- Did not replace current workflow files or continuity documents with old candidate snapshots; main already contains later updates. The exact-SHA gate and other timeout adjustments are already present on main.
- Did not wholesale replace the worker supervisor. Current main has a distinct process-group drain implementation and a regression test for hard-deadline cleanup; the old candidate implementation is not transplanted without a separate targeted review.
- PR #273's merged Feed worker/storage work remains the current base; this branch does not activate workers/decoders or claim full Feed Beta acceptance.

## Validation

- Status at branch preparation: NOT RUN on this branch. GitHub Actions must run against the final PR head SHA.
- Required: all applicable exact-SHA Actions green; review migration/test behavior and the complete diff.
- Merge status: NOT MERGED.
- Predecessor PR closeout: deferred until successor merge and full supersession verification.
