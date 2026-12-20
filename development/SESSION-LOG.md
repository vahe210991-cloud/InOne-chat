

## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.


## 2026-12-20 — F-01 security acceptance matrix

- Created `development/architecture/calls/F-01-SECURITY-ACCEPTANCE-MATRIX-v1.md` with 60 observable acceptance cases across AIRK/RAK recovery, device enrollment/directory/transparency, Calls DTLS binding/signaling, API persistence and legacy compatibility.
- Matrix commit: `3bc27d7ae188e25a6e508cb46cc2e955eee83329`; report: `development/reports/2026-12-20-f01-security-acceptance-matrix.md`.
- Work branch `calls/f01-security-acceptance-matrix-2026-12-20` is based on main `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`, after PR #305 merge.
- Matrix is test design only. All cases NOT RUN; independent cryptographic review NOT RECEIVED; no algorithms, encodings, KDF, QR payload or witness quorum selected.
- PR #304 exact head `0af6713e07b142e318fbcde0c707b18ddb962541`: OpenAPI, backend, RustSec, PostgreSQL, Rust bridge/format, P0 regression, SBOM, lockfile and integrity checks PASS; OpenMLS and exact-SHA acceptance gate still in progress at checkpoint. PR #304 is 1 commit behind main due to PR #305 merge.
- PR #303 exact head `39eed0f9bf5a9f17bfdbe01205348d21d2c727aa`: iOS native assets compile FAILED; exact-SHA acceptance gate FAILED. Other listed jobs passed. PR #303 remains Draft and must not be merged.
- WBS unchanged; B1-CALL-05 remains NOT ACCEPTED. No merge performed.
