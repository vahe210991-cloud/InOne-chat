# PR #293 — historical exact-SHA CI log analysis — 2026-12-17

## Evidence examined

Historical exact-SHA workflow set for `2624e64c5545d532bc305c898665f54d928a9292`:

- Flutter mobile validation: run `49270738090`.
- OpenMLS Flutter Rust Bridge generation: run `49270738119`.
- Flutter iOS validation: run `49270737960`.
- Recovered P0 source validation: run `49270737904`.
- Exact-SHA acceptance gate: run `49270737907`.

These are historical results, not acceptance evidence for current PR head `fcacab8bb8623cbab8f78a8ba2c6079cc5e38b10`.

## Confirmed outcomes

- Recovered P0 source validation: Rust format, OpenMLS client, Rust bridge, RustSec audit, PostgreSQL integration, backend Node and room-list regression jobs passed on that historical SHA.
- OpenMLS FRB workflow: Linux generate-and-validate job failed during Android Gradle dependency resolution; its separate unsigned iOS native-assets compile job succeeded.
- Flutter mobile validation failed during Android preview APK dependency resolution.
- The standalone Flutter iOS validation workflow was cancelled; the successful unsigned iOS compile above is not a signed app/device acceptance test.

## Android failure classification

The Android build failed while resolving the Google Services Gradle plugin dependency `com.google.errorprone:error_prone_annotations:2.27.0`. Gradle attempted Maven Central via Plugin Portal and received HTTP 429 from `repo.maven.apache.org`. The workflow retried the build, but the repository continued returning 429.

This is a confirmed external repository throttling failure, not evidence of a Dart/Android source compilation defect. The previous mirror configuration did not demonstrably own this artifact path: Gradle still reported the Plugin Portal/Maven Central route in the failing included-build classpath. A follow-up source change now uses Gradle `exclusiveContent` for `com.google.errorprone` in plugin management, dependency resolution, and each project's buildscript repositories. This prevents fallback to the rate-limited public endpoint for that group. This is a source-level mitigation only; it is not accepted until a fresh exact-head Gradle build proves the mirror is selected and Android build/runtime checks pass.

## Product blockers unchanged

- SCREEN-195 remains blocked: do not enable organization leave until target-device purge is complete and acknowledged, with the deny barrier maintained.
- The active-session gap remains: the current typed push route parser handles message events only; a target device already in an authenticated session needs a typed security/purge event or a bounded foreground recheck that guarantees prompt cleanup. Add tests before enabling the leave action.
- SC-05 remains blocked: no provider nonce/verify native integration or approved server contract has been demonstrated. Do not invent routes or bypass native provider verification.
- The 33/39 screen and 152/161 action totals are historical and must be regenerated on the current head.

## Next validation

1. Re-run Android dependency resolution on the current PR head and inspect whether the Google-hosted Maven Central mirror is selected for `com.google.errorprone:error_prone_annotations` before Plugin Portal fallback.
2. Keep retries bounded and only for transient HTTP 429/5xx/network failures.
3. Run Flutter analysis/tests, Android APK build/emulator smoke, iOS native compile, Native MLS, OpenMLS, Rust Bridge and recovered P0 checks on the same exact SHA.
4. Regenerate the 39-screen/action coverage report and retain SCREEN-195 and SC-05 as blockers until their end-to-end contracts are accepted.

## Disposition

Draft / NOT ACCEPTED. No merge or release acceptance.
