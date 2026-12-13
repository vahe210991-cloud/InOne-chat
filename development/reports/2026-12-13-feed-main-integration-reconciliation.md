# Feed/main selective integration reconciliation — completed 2026-12-13

## Decision and baseline

- Repository: `vahe210991-cloud/InOne-chat`
- Source candidate: PR #272, head `ab50d400f4f5a0b3afecf0e7551fe3734766b878`, 16 commits ahead / 452 behind at inspection.
- PR #273 had already merged as `da2a5b8970c63a96c540e25eef8b27c99c84d53b`.
- Integration branches were created from exact live main SHAs; old candidate snapshots were not merged wholesale.

## Merged integrations

### PR #294 — Feed lease lifecycle and validation reconciliation

- Merge commit: `ddf700972fe4f32bf9c52bc10a8be9b7638753f2`.
- Final tested head: `80d0e99708e2fac5f5662f9842579d53fcc574d5`.
- All 8 applicable GitHub Actions workflows passed on that exact SHA.
- Ported the lease heartbeat shutdown barrier and regression test, removed obsolete migration reapplication from the PostgreSQL lease-store test, and increased the email/PostgreSQL validation timeout.
- Kept the current migration sequence; did not reintroduce old migration 0041.

### PR #295 — Docker CLI process-group close confirmation

- Merge commit: `18105224b24d15d12fcc99f34eb5ac7c9e9752a5`.
- Final tested head: `b95e6fe719b2f3f3cb65bd4b5fcde04126348659`.
- All 8 applicable GitHub Actions workflows passed on that exact SHA.
- Strengthened Feed worker cleanup to require the ChildProcess close event and an empty, inspectable process group; retained the newer main supervisor architecture.

## Predecessor closeout

- Closed as superseded with evidence-based comments: PR #251, #254, #259 and #272.
- PR #255 and #273 were already merged.
- PR records remain in GitHub history. Source branches were preserved; no branch deletion was performed.

## Product status

- Feed worker/decoder activation remains disabled.
- Feed Beta 1.0 product acceptance is NOT claimed. Authorization, post lifecycle, list/pagination, secure media, interactions and Flutter integration remain separate implementation gates.

## Next implementation gate

Continue with PROFILE-CORE-001, then PROFILE-PRIVACY-001 and FEED-SEC-001 from the canonical implementation plan. Preserve the owner-approved privacy variant В; do not introduce new public/private, block or follow semantics without a separate owner decision.
