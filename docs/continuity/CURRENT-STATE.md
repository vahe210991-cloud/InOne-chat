

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## iOS FRB artifact validation repair — 2026-12-20

- PR #303 exact-head run `50495673496`, job `155827590306` failed at artifact copy because generated `pubspec.lock` differed from the exact source Git blob at line 950.
- Main-based fix branch: `ci/fix-ios-frb-lockfile-artifact-2026-12-20`, base SHA `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`.
- Workflow now packages `mobile/pubspec.lock` from the validated exact SHA instead of a mutable runner working-tree file after Android build.
- Fix commit: `8eaddf9eb243cc65f69114a3425de93717ce07ea`; report: `development/reports/2026-12-20-ios-frb-lockfile-artifact-fix.md`.
- Exact-SHA CI pending; do not call the fix accepted until the iOS job and all applicable checks pass on its final SHA.
- This is isolated CI repair only. PR #303 remains Draft/open/unmerged. No WBS change and no merge.


## F-01 executable call-control tests — 2026-12-20

- PR #308 adds an HTTP-level device-revocation lifecycle test to backend Node and PostgreSQL suites. Exact head `421286e2428abacc5be0ef42f2637dd7cacad5ca`: 19/19 checks PASS. GitHub reports mergeable; PR remains Draft/open/unmerged pending owner authorization.
- PR #310 adds HTTP-level call idempotency/replay and caller-device binding tests to backend Node and PostgreSQL suites. Initial head `dc1b680eeb1f1511afc3444446c53f4e9c1706d7` exposed an incorrect expected status (API returns 409 for a cross-device idempotency-key reuse); assertion corrected. New exact head `c45c181ca586bf030104fdd526636a449415835b` awaits fresh Actions.
- Report: `development/reports/2026-12-20-f01-call-idempotency-test-stage.md`.
- These are existing operational call-control tests only. AIRK/RAK/DIK, signed directory, transparency, cryptographic peer identity and DTLS/E2EE acceptance remain unimplemented/not run.
