

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## Calls / F-01 checkpoint — 2026-12-20 after PR #305 merge

- Live main: `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`; PR #305 merged successfully with 20/20 exact-head checks green.
- PR #304 remains Draft/open/unmerged at head `0af6713e07b142e318fbcde0c707b18ddb962541`; compare reports 66 ahead / 1 behind main. At last checkpoint OpenAPI, backend, RustSec, PostgreSQL, Rust bridge/format, P0 regression, SBOM, lockfile and integrity checks passed; OpenMLS and exact-SHA acceptance gate were still running. Recheck before further action.
- PR #303 remains Draft/open/unmerged at head `39eed0f9bf5a9f17bfdbe01205348d21d2c727aa`; compare reports 62 ahead / 1 behind main. Exact-head iOS native assets compile and required acceptance gate failed. Do not merge; inspect exact logs and reconcile against current main.
- New test-design branch: `calls/f01-security-acceptance-matrix-2026-12-20`, based on this main SHA. Matrix covers 76 F-01 / B1-CALL-05 acceptance cases. Report: `development/reports/2026-12-20-f01-security-acceptance-matrix.md`.
- Matrix is documentation only; all cases NOT RUN. Independent cryptographic review NOT RECEIVED. Algorithms, canonical encoding, recovery derivation, QR format and witness quorum remain unselected.
- F-01 and B1-CALL-05 remain NOT ACCEPTED. No WBS percentage change. Media remains fail-closed for the exact unverified peer/device; UI controls remain visible.
- Next handoff: `docs/continuity/NEXT-SESSION-CALLS.md`.
