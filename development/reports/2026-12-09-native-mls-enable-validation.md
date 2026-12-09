# Native MLS enablement validation — 2026-12-09

## Owner request
The owner explicitly authorized setting `INONE_MLS_NATIVE_ENABLED=true` and validating the change through a Git commit because physical device installation is not currently available.

## Changes
- In `mobile/lib/app/inone_mobile_app.dart`, changed the compile-time default of `INONE_MLS_NATIVE_ENABLED` from `false` to `true`.
- Kept the explicit build override: `--dart-define=INONE_MLS_NATIVE_ENABLED=false`.
- Updated mobile README, agent mandate, owner decisions and session log to clarify that this is an isolated validation branch, not release acceptance.
- `main` was not modified.

## Safety boundary
The branch enables the existing canonical Engine B Rust MLS bridge on Android/iOS. The existing fail-closed session handoff remains in place; no Dart refresh-token fallback or plaintext MLS fallback was added. Organization purge readiness remains separately disabled in the app source.

## Verification status
- Source change committed: PASS.
- Exact-head GitHub Actions: PENDING.
- Flutter analyze/test/build: PENDING Actions results.
- Android/iOS physical-device runtime: NOT RUN (owner does not currently have device installation available).
- Two-device MLS exchange: NOT RUN.
- Restart/recovery and device-revocation acceptance on physical devices: NOT RUN.
- Beta 1.0 Native MLS acceptance: NOT ACCEPTED.

CI green can establish compile/test coverage only. It cannot prove hardware-backed Android Keystore/iOS Keychain runtime behavior, real two-device MLS exchange, or production recovery/security acceptance.

## Branch and merge policy
- Branch: `test/enable-native-mls-2026-12-09`
- Base: `main`
- Merge to `main`: not authorized by this validation request.
