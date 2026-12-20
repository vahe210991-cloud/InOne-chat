

## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.


## 2026-12-20 — iOS FRB artifact lockfile mismatch repair

- Inspected PR #303 exact-head iOS job failure in run `50495673496`, job `155827590306`.
- Confirmed failure at `Copy generated bridge files without committing`: generated artifact `pubspec.lock` differed from exact source SHA lockfile at line 950 (char 27797).
- Corrected `.github/workflows/openmls-frb-codegen.yml` to package `mobile/pubspec.lock` from the exact validated Git blob via `git show "$EXPECTED_SHA:mobile/pubspec.lock"`, rather than copying a mutable runner working-tree lockfile after Android build.
- Fix commit: `8eaddf9eb243cc65f69114a3425de93717ce07ea`; report: `development/reports/2026-12-20-ios-frb-lockfile-artifact-fix.md`.
- Branch `ci/fix-ios-frb-lockfile-artifact-2026-12-20` is based on live main `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`. Exact-SHA validation pending.
- This fixes the artifact lockfile mismatch only; it does not establish iOS compilation or full PR #303 acceptance. No WBS change and no merge.


## 2026-12-20 — F-01 executable call-control test stage

- Created PR #308 from live main `e5fdc43cf2c8bc5257d947ee6bf149037b6f0503`: HTTP device revocation ends a bound call, invalidates the exact device session, prevents silent reuse of the revoked device ID and releases call slots.
- PR #308 exact head `421286e2428abacc5be0ef42f2637dd7cacad5ca` completed 19/19 checks successfully, including backend Node and PostgreSQL integration. PR remains Draft/open/unmerged. No owner merge authorization.
- Created PR #310 from the same main: HTTP idempotent call retries return the same call ID; cross-room reuse is rejected; idempotency key is bound to the originating device. Included in both backend Node and PostgreSQL test commands.
- PR #310 initial head `dc1b680eeb1f1511afc3444446c53f4e9c1706d7` caught one incorrect expected status in the cross-device replay test: API correctly returns HTTP 409, not 403. Corrected the assertion; new head `c45c181ca586bf030104fdd526636a449415835b` awaits fresh exact-SHA Actions.
- Report: `development/reports/2026-12-20-f01-call-idempotency-test-stage.md`.
- No cryptographic identity or media security acceptance is claimed. F-01 60-case matrix remains design-only/NOT RUN.
