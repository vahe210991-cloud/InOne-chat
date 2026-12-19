# PR #299 — Rust and Flutter CI failure analysis — 2026-12-17

## Evidence examined

Historical failing workflow set on exact SHA `1aac44e5df974dbc5a55bc38757605a3c26703a8`:

- Flutter mobile validation: run `49609005353`.
- OpenMLS Flutter Rust Bridge generation: run `49609005383`.
- Native MLS client validation: run `49609005405`.
- OpenMLS client validation: run `49609005473`.
- Recovered P0 source validation: run `49609005453`.
- Exact-SHA acceptance gate: run `49609005439`.

These runs are historical and are not acceptance evidence for current PR head `4dc72f4c03dfb072cd61d4b2a19e238b805ccf9a`.

## Confirmed Flutter failures on historical SHA

The analyzer reported:
- `inone_mobile_app.dart:1108:55`: too many positional arguments.
- `inone_audio_call_screen.dart:289:50`, `:290:5`, `:318:7`: undefined `_pollInFlight`.

The current PR source now declares `bool _pollInFlight = false` in `_InOneAudioCallScreenState`, and the polling method guards, sets and clears it in a `try/finally`. The current source has moved since the failing line numbers; the old positional-argument diagnostic must be checked by a fresh analyzer run, not by guessing from stale line numbers. No fresh analyzer result is claimed.

## Confirmed Rust/OpenMLS failure class

The failed Rust validation jobs stop before completing the intended test suites. Their logs repeatedly report Cargo refusing to update a lockfile while `--locked` is active:

- `mls-client/Cargo.lock`: lock update required.
- `mls-bridge/Cargo.lock`: lock update required.
- P0's default-feature graph recording also fails on the client lockfile with the same Cargo lock-consistency error.
- Cargo warns that the `openmls_libcrux_crypto v0.4.0` path patch is not used in the client graph.

This establishes a lockfile/manifest/feature-graph reproducibility problem, not a demonstrated MLS cryptographic runtime failure. The exact minimal lockfile delta is not yet established. Do not remove a patch or regenerate/replace lockfiles by hand without proving the resulting feature graph and dependency provenance. Keep `--locked`, RustSec, source checksums and exact-SHA gates intact.

## Other historical CI outcomes

- Backend Docker Compose, PostgreSQL/email queue, Contact Card authorization, repository integrity and Dev Container validation passed on the inspected historical run set.
- Flutter iOS workflow was cancelled after its upstream bridge generation failed; it is not a successful iOS acceptance result.
- Exact-SHA acceptance correctly failed because Native MLS validation failed.

## Next required action

1. Reproduce lockfile consistency independently for each of the three MLS manifests on the current exact PR head with pinned Rust/Cargo 1.94.
2. Capture `cargo metadata --locked` and the proposed lockfile diff before accepting any changes.
3. Reconcile only the minimal legitimate Cargo.lock changes, verify all three lockfiles, and rerun RustSec plus all client/bridge tests.
4. Run fresh Flutter analysis and tests on the same exact SHA.
5. Inspect the new logs before updating the disposition.

## Disposition

Draft / NOT ACCEPTED. No bypass of `--locked`, no advisory exception, no weakened MLS tests, no merge.


## Follow-up root-cause narrowing — 2026-12-17

The historical exact-SHA logs now identify the lockfile failure more precisely:

- Client validation reports the `openmls_libcrux_crypto v0.4.0` path patch as unused immediately before Cargo refuses to update `mls-client/Cargo.lock`.
- Bridge validation reports unused `openmls_sqlite_storage v0.3.0` and `refinery-core v0.10.1` path patches immediately before Cargo refuses to update `mls-bridge/Cargo.lock`.
- The unused package records are present in the committed lockfiles. This strongly narrows the cause to stale lock graph entries relative to the active manifest/feature graph, but the exact generated delta still has to be produced by Cargo itself.
- The two manifests are separate package roots with separate lockfiles. They must be regenerated and validated independently; do not copy one lockfile into the other or hand-edit package blocks.
- The manifests retain `--locked` validation. No patch declarations were removed in this step because their removal and lock graph impact must be verified together.

The historical Flutter source errors were also compared with the current files: `_pollInFlight` is now declared and guarded in the current audio-call screen. A fresh Analyzer run is still required to establish whether the old positional-argument error remains.

## Current source mitigation

The shared Gradle init script was also hardened on this branch to route `com.google.errorprone` through an exclusive Google-hosted Maven Central mirror in plugin-management, dependency-resolution, and project buildscript repository handlers. This addresses the separately confirmed Android HTTP 429 path. It does not resolve the Cargo lockfile issue and still requires a fresh CI build.


## Repository-path correction and manifest/lockfile inspection — 2026-12-18

The MLS package roots are under the archived Engine tree, not at repository-root `mls-client/` or `mls-bridge/`:

- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/Cargo.toml`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/Cargo.lock`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-bridge/Cargo.toml`
- `inone-development-archive-0.6.0/engine/mobile-mls/mls-bridge/Cargo.lock`

Both current manifests and both committed lockfiles were fetched from PR branch `feat/beta1-six-missing-flows-2026-12-15`. The client manifest enables OpenMLS 0.9.2 with `openmls_rust_crypto`, storage-format and migration-import features, and separately includes the pinned OpenMLS 0.8.1 migration-export dependency. The bridge manifest enables OpenMLS 0.9.2 with `openmls_rust_crypto` and storage-format only. These are intentionally different feature graphs and remain separate lockfile roots.

The committed lockfiles contain Cargo-generated `[[patch.unused]]` records for the unused path patches. In particular, `openmls_libcrux_crypto` is not selected by the manifests' active OpenMLS feature set. The bridge lock also records unused storage/refinery patches. This confirms those warnings are about patch selection, but does not by itself prove they are the cause of the `--locked` failure. The earlier inference that the unused records alone establish stale lock graph entries was too strong and is withdrawn.

The exact cause remains unproven until the pinned Cargo 1.94 invocation is run independently against each manifest and its generated diff is captured. No Cargo.lock or manifest changes were made in this inspection. Do not remove unused patch declarations solely to silence warnings.

The GitHub connector available in this session exposes workflow-run inspection and rerun operations, but no workflow-dispatch operation. Rerunning historical failed jobs would execute against their original historical SHA and cannot validate the current PR head. Therefore no historical rerun is represented as current-head validation.
