

## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.
