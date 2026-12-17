# PR #293 exact-head revalidation — 2026-12-17

## Live GitHub checkpoint

- PR: #293, Draft / open / unmerged.
- Branch: `qa/mobile-interaction-coverage-2026-12-13`.
- Observed head before this checkpoint: `c0e93762ea5e4eef98d6378cab046ade09c61a27`.
- GitHub reports zero Actions workflow runs and zero commit check runs for this exact SHA at inspection time. Earlier green or failed results belong to different SHAs and are not acceptance evidence for this head.

## Coverage and release gates

- All registry entries remain release-required. No screen is waived by this checkpoint.
- The previously documented SCREEN-195 organization-leave / multi-device purge gate and SC-05 native provider nonce/verify gate remain unresolved in the last authoritative PR description. They must not be marked complete by changing a fail-closed flag or inventing a provider route.
- The old 33/39 and 152/161 figures are historical measurements from a prior exact SHA, not verified totals for this head. Regenerate the interaction coverage artifact in CI and report its exact output.

## Android repository throttling

- The branch contains a Gradle init script that adds the Google-hosted Maven Central mirror across plugin, dependency-resolution and legacy buildscript repository scopes.
- This source configuration is not proof that the current Android build passes. Re-run the exact-head Android build and inspect the resolved repository/log output. Keep retries limited to transient HTTP 429/5xx/network failures; source/compiler/configuration failures must fail immediately.

## Required next validation

- Run Flutter analysis/tests, Android build and emulator checks on the exact new PR head.
- Run iOS, Native MLS, OpenMLS client, Rust Bridge and recovered P0 checks on the same exact head.
- Regenerate and inspect the screen/action coverage artifact; retain SCREEN-195 and SC-05 as explicit blockers unless their real end-to-end contracts and tests are complete.
- Inspect every failed workflow job log. Do not weaken any security, privacy, MLS or exact-SHA gate.

## Disposition

Draft / NOT ACCEPTED. No merge, deployment or release acceptance.
