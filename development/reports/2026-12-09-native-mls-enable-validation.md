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


## Post-merge outcome — 2026-12-09

The original report accurately records the state before merge. The owner subsequently gave explicit approval to merge PR #238. It was squash-merged into `main` at `550b750d93631046684af7a84f14694b105009d9`. Native MLS therefore defaults to enabled on current `main`; the explicit disable override remains `--dart-define=INONE_MLS_NATIVE_ENABLED=false`.

All seven push-triggered workflows on the exact merge SHA completed successfully, including Android Emulator Keystore/SQLCipher lifecycle smoke, Flutter iOS unsigned simulator/device builds, Rust Bridge generation and the P0 backend/PostgreSQL/security/regression suite. See `2026-12-09-native-mls-main-exact-sha-ci-acceptance.md` for the detailed evidence.

This later merge and CI result do not convert the original validation into physical-device acceptance. Real two-device MLS exchange, physical Android/iOS key-store acceptance, recovery/revocation acceptance, remote erasure limitations and production operations remain open. Beta 1.0 remains NOT READY.
