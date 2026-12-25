# InOne CI coverage audit — 2026-12-25

## Scope and immutable revisions

- Repository: `vahe210991-cloud/InOne-chat`
- PR: [#353](https://github.com/vahe210991-cloud/InOne-chat/pull/353)
- PR head under audit: `0881f8ede04d35dcea214637a97b8797511fcc8a`
- Base/main SHA: `5d5627db7e7cd7f827a2d4344ddbb0e486779ff4`
- Audit branch: `audit/inone-ci-coverage-overlap-2026-12-25`
- No writes were made to `main`, PR #353, branch protection, or production configuration.

## Executive result

The preliminary 70% hypothesis is not supported by the file-level comparison. The measured overlap is **207 / 220 = 94.09%** for the active test-file set defined below.

This is a **test-source-file overlap measure**, not a claim that every assertion or runtime scenario is identical. Modified files are classified as partial coverage; the stale screen API inventory test is unverified and excluded from the numerator.

| Classification | Count | Meaning |
|---|---:|---|
| ALREADY_IN_MAIN | 207 | Unchanged, active test files present in main |
| PARTIALLY_COVERED | 5 | Test files existed in main but PR changed their scenarios/assertions |
| NEW_TEST | 7 | Test files added by PR #353 |
| UNVERIFIED | 1 | Existing test points at removed legacy Flutter sources |
| Total | 220 | Active Engine, Flutter, integration, Python, package and canonical Rust test files |

Calculation: `207 / 220 × 100 = 94.09%`.

Test-file inventory used for the denominator:
- Engine Node test files: 148
- Flutter unit/widget test files: 51
- Flutter integration test files: 2
- Native provider build-config Python test: 1
- Contact Card Flutter package test: 1
- Canonical OpenMLS client Rust integration test files: 17

The 7 new files are three Engine provider-config tests, three Flutter tests, and the Python native-provider-build-config test. Five existing files were modified: three Engine tests and two Flutter tests.

All 21 workflow YAML files in the PR head have identical blob contents to the corresponding files in main. Workflow names alone were not used as evidence of test overlap.

## Original PR SHA: GitHub Actions evidence

For SHA `0881f8e...`, GitHub returned 14 successful workflow runs representing 12 distinct workflows and 26 jobs. All 26 jobs concluded `success`; there were no failed or skipped jobs. Two workflow runs were duplicate reruns of the same-SHA integrity and acceptance gates.

| Direction | Result | Evidence |
|---|---|---|
| Backend Node.js | 615 passed, 16 skipped, 0 failed in `npm test` | [Email/PostgreSQL validation](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204751), [P0 validation](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204700) |
| PostgreSQL and migrations | 282 passed, 0 skipped, 0 failed in `npm run test:db` | [Email/PostgreSQL validation](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204751) |
| Docker Compose backend runtime | Build, migrations, readiness and HTTP smoke passed | [Backend Compose](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204697) |
| Dev Container Compose runtime | Runtime acceptance passed | [Dev Container](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204727) |
| Flutter unit/widget | 350 tests passed; analyze passed | [Flutter mobile](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204711) |
| Android build/runtime | Preview APK built; Android emulator Keystore/SQLCipher and WebRTC fingerprint smoke passed | [Flutter mobile](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204711) |
| iOS Simulator and unsigned Device builds | Both builds passed | [Flutter iOS](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204701), [FRB/native assets](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204761) |
| iOS native assets | Unsigned native assets compile passed | [FRB/native assets](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204761) |
| Rust and OpenMLS client | `cargo fmt`, `cargo check`, and test suites passed; canonical client suite reported 123 passing tests | [OpenMLS client](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204935), [native MLS](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204764) |
| Flutter Rust Bridge | Generation, format, host tests and native build steps passed; bridge host suite reported 4 passing tests | [FRB/native assets](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204761) |
| MLS native integration | Mobile Rust suite reported 64 passing tests; OpenMLS legacy 0.8.1 fixture migration test passed | [native MLS](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204764) |
| Authentication/OAuth | Provider config, OIDC/JWKS, nonce, PKCE, audience and replay assertions passed in backend/mobile tests | [Email/PostgreSQL](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204751), [Flutter mobile](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204711) |
| Provider configuration/encryption | Service, API, PostgreSQL persistence/audit and PA-04/PA-05 widget tests passed | [Email/PostgreSQL](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204751), [Flutter mobile](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204711) |
| Contact Card authorization | Canonical authorization/schema job passed | [Contact Card auth](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204730) |
| Calls | API/security regressions, Calls navigation and native WebRTC fingerprint smoke passed; no full two-device media acceptance | [Backend/P0](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204700), [Flutter mobile](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204711) |
| Feed | API/DB tests passed; production upload/worker activation remained disabled | [Email/PostgreSQL](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204751) |
| Repository integrity | Exact-SHA diff/workspace checks passed twice | [Integrity run 1](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204734), [integrity rerun](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51763330871) |
| Release acceptance | Exact-SHA required workflow gate passed twice; this is not Beta/release acceptance | [Acceptance run 1](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51745204716), [acceptance rerun](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51763330841) |

The 16 skipped tests in the default Node suite are PostgreSQL-dependent because that invocation has no `DATABASE_URL`. Their corresponding database test files are included in `npm run test:db`, which ran with PostgreSQL and reported 282/282 passing with zero skips. This is not counted as missing DB coverage.

## Additional tests not wired to the package scripts

The Engine contains 148 test files. 127 are referenced by `npm test` or `npm run test:db`; 21 are not. Of those 21:
- 11 Contact Card tests run in the dedicated Contact Card authorization workflow.
- `rooms-mine.test.js` runs in the P0 room-list regression.
- 9 files were not connected to the original PR pipeline:
  - `feed-key-provider.test.js`
  - `feed-lease-fence.test.js`
  - `feed-media-policy.test.js`
  - `feed-object-store.test.js`
  - `feed-quarantine-writer.test.js`
  - `feed-rules.test.js`
  - `feed-runtime.test.js`
  - `screen-api-inventory.test.js`
  - `screen-api-runtime-smoke.test.js`

Audit-only workflow [run 51764182939](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51764182939) initially reported 50/52 passing. Two causes were isolated:
1. `feed-object-store.js` treated `EBADF` from closing a descriptor already closed by the failed stream pipeline as an incomplete cleanup error. The temporary file was removed, but the aggregate cleanup error masked the original `source interrupted` error. The audit branch now ignores only this already-closed-descriptor condition; other cleanup errors remain fatal.
2. The screen API inventory test requires the verified UI archive import before it runs. The audit workflow now performs the same SHA-256-verified `Ui.zip` import as the Flutter workflow.

After those corrections, [audit run 51764409613](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51764409613) reported 51/52 passing, zero skipped. The remaining failure is not an environment omission: `scripts/audit-screen-api-contracts.mjs` reads `mobile/lib/claude_screen_catalog.dart` and `mobile/lib/claude_ui_bridge.dart`, which are absent from the active mobile tree. Those files exist only in the archived `мусорный ящик/HTML-архив/mobile-legacy-host` tree. The active app now uses `mobile/lib/ui_dart_source` and `mobile/lib/approved_ui`. This test is stale and UNVERIFIED; it must be rewritten against the active architecture, not skipped or made green by copying archived sources.

## Additional workflows run from the audit branch

These were not triggered by the original PR's path/branch filters. Copies were added only to the audit branch so the original workflow logic could be exercised without changing main or PR #353.

| Additional validation | Result | Evidence |
|---|---|---|
| Feed worker isolated Docker/cgroup v2 acceptance | 22 passed, 0 failed, 0 skipped; OOM, PID, timeout, external cancellation, lease fencing and daemon-loss/recovery scenarios passed | [Run 51764914588](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51764914588) |
| Contact Card Flutter package | 7 tests passed; analyze passed | [Run 51764919633](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51764919633) |
| OpenMLS 0.8.1 legacy SQLCipher database read by stable 0.9.2 | Formatting, OpenMLS 0.8.1 fixture generation, stable 0.9.2 database read, and candidate RustSec audit all passed; the blocking RustSec follow-up step was skipped because the audit succeeded | [Run 51764926472](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51764926472) |
| OpenMLS 0.10 SQLCipher prototype | Not executable: workflow references `development/prototypes/openmls-0.10-sqlcipher-compat/legacy-writer/Cargo.toml` and `current-reader/Cargo.toml`, neither exists in the audited tree. It also expects a candidate lockfile that is absent. | [Run 51765059401](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51765059401) |

The first OpenMLS 0.10 attempt also exposed ShellCheck SC2251 in `.github/workflows/validate-published-p0.yml` (top-level `! grep` commands under `set -e`). That check was rewritten as explicit `if grep ...; then exit 1; fi` assertions on the audit branch. The next run passed actionlint and then stopped at the missing 0.10 Cargo manifests. The test was not weakened.

## Untriggered workflow definitions and reasons

Nine of the 21 workflow definitions had no run attached to the original PR SHA. Four unique test/acceptance workflows were subsequently exercised from the audit branch as listed above. The remaining untriggered definitions are accounted for:

- Contact Card source preflight: manual/read-only source inventory, not a test suite; not needed to establish runtime test coverage.
- Import approved screens: writes extracted sources to a different feature branch. Not run because this task restricts changes to the audit branch.
- iOS runner capacity diagnostic: runner-allocation diagnostic, not an application test; restricted to a separate diagnostic branch.
- OpenMLS legacy migration compatibility workflow: its exact 0.8.1-to-0.9.2 migration test ran inside the canonical MLS client suite on the PR SHA.
- Organization purge P0 workflow: branch-target restricted; its backend Node/PostgreSQL and canonical Rust test suites overlap with the already successful P0, PostgreSQL and MLS runs. Not repeated as duplicate coverage.

The OpenMLS 0.10 prototype is counted as UNVERIFIED/NOT EXECUTABLE rather than passed. The workflow was actually attempted from the audit branch and failed because the referenced source manifests are absent.

## Duplicate coverage

The following are repeated invocations, not additional scenarios:
- `npm test`: invoked in Email/PostgreSQL, P0 acceptance and Flutter mobile workflows.
- `npm run test:db`: invoked in Email/PostgreSQL and P0 workflows.
- Canonical OpenMLS client `cargo test`: repeated across OpenMLS client and native MLS jobs.
- Mobile Rust `cargo test`: repeated across Flutter mobile, FRB generation and native MLS jobs.
- `node tool/frb_ci.mjs`: repeated across Flutter mobile, Flutter iOS and FRB generation workflows.
- Native provider build-config Python tests: run in both Android/mobile and iOS workflows.
- iOS Simulator and unsigned Device builds: repeated in Flutter iOS and FRB/native-assets workflows.
- Repository integrity and exact-SHA acceptance each had a duplicate rerun on the same SHA.

These duplicates were not counted as independent coverage in the 220-file denominator.

## Security and dependency audit

- RustSec audit of committed production lockfiles passed in the P0 workflow.
- Node `npm audit --audit-level=high` and `npm audit --omit=dev --audit-level=high` exited successfully because no high/critical finding was reported.
- The report did contain one **moderate production dependency** advisory: `semver@7.7.4`, reached through `jsonwebtoken@9.0.3`, GHSA-rfgr-cjwv-66j6 (ReDoS in range parsing). The audit says `npm audit fix` can resolve it.
- Engine `package-lock.json` is unchanged between main and PR #353, so this is pre-existing in main, not introduced by PR #353. It remains a dependency remediation item.

## Coverage and release limitations

The mobile interaction audit completed its CI gate but explicitly reported INCOMPLETE coverage:
- 34/41 required screens fully covered
- 2 blocked screens
- 7 not accepted
- 170/181 actions mapped to named behavior tests
- 3 blocked actions
- 8 not wired/inactive actions
- 0 unmapped actions

This 41-screen interaction audit is distinct from the 92-screen static crosswalk. Passing the CI audit gate does not mean all screens are accepted.

Production boundaries were preserved:
- Production MLS remains disabled.
- Calls media was not activated.
- Feed upload/worker/decoder production path was not activated.
- TEST_STUB was not treated as proof of production OAuth.
- No physical-device test is claimed as passed.

### PENDING_DEVICE scenarios

Seven hardware acceptance scenarios remain pending:
1. Physical Android MLS/Keystore acceptance.
2. Physical iOS MLS/Keychain acceptance.
3. Two-device Calls media and identity/DTLS acceptance.
4. Real Google Android sign-in with production client configuration.
5. Real Google iOS sign-in with production client configuration.
6. Real Apple Android Services ID/PKCE sign-in.
7. Real Apple iOS Sign in with Apple acceptance.

Simulator/emulator checks were run and passed where available; they do not replace these hardware/credential checks.

## Audit branch changes

Only the audit branch contains these audit artifacts/fixes:
- Five audit-only workflow files for uncovered Engine tests, Feed worker acceptance, Contact Card package validation and OpenMLS compatibility probes.
- Feed object-store cleanup error handling fix.
- ShellCheck-safe dependency lock verification in `.github/workflows/validate-published-p0.yml`.
- This report.

No PR #353 or main files were changed by these audit commits. The two code/config fixes above are not present in PR #353 and must be ported through the approved review path if desired.

## Merge status

PR #353 remains open and unmerged. Its 26 original jobs/checks are green and GitHub reports it mergeable. However, the PR body says it is intentionally partial and “No merge requested”, while the task also contains both “Do not merge PR #353” and “Merge 353”. This report does not silently resolve that contradictory instruction. The audit also identified pre-existing main issues described above; the audit-only fixes are not in the PR head.
