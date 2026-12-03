# Calls Beta 1.0 — dependency security remediation plan

Date: 2026-12-03  
Scope: read-only triage of the exact dependency state on PR #212 head `25ec0b8fc92b38c71d2b9e358651cec2ad387e38`.  
Status: plan only. No dependency, manifest, lockfile, source, workflow or infrastructure changes were made.

## 1. Evidence and scope

- PR #212 is OPEN / DRAFT / unmerged. Base `main` SHA: `f3a14d6c0871dbd050b321bc7215c560ba64cab6`; branch is 73 commits ahead and 0 behind.
- PR Actions run #47152941784 was executed against earlier head `906784ab0865edbadce787715631feac99079e46`, not the current PR head. Its dependency findings are therefore triage evidence, not a fresh exact-head validation.
- Node audit ran with Node 22.23.5 / npm 10.9.9 against `inone-development-archive-0.6.0/engine`. It failed on `websocket-driver`; the Node test step was skipped.
- RustSec cargo-audit 0.23.0 audited all five tracked Cargo.lock files. Each reported one vulnerability and the same unmaintained/yanked warnings. The run used generic target filters (target_arch and target_os empty).
- OpenMLS client and Rust bridge checks/tests passed on the earlier run SHA. These results do not validate any dependency update.

## 2. Lockfiles and dependency chains

### Rust — five affected lockfiles

All five lockfiles contain `curve25519-dalek 5.0.0`:

1. `mobile/rust/Cargo.lock` — Flutter Rust bridge; its manifest path-depends on the canonical Engine B MLS client.
2. `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/Cargo.lock` — canonical Engine B MLS client.
3. `inone-development-archive-0.6.0/engine/mobile-mls/mls-bridge/Cargo.lock` — canonical Engine B bridge.
4. `inone-engine-poc-0.6.0/mobile-mls/mls-client/Cargo.lock` — legacy Engine A client, still included in the committed-lockfile audit.
5. `inone-engine-poc-0.6.0/mobile-mls/mls-bridge/Cargo.lock` — legacy Engine A bridge, still included in the committed-lockfile audit.

Observed transitive paths in the lockfiles/default-feature trees:

- MLS signature path: `mls-client` / `mls-bridge` → `openmls 0.9.2` → `openmls_rust_crypto 0.6.0` and/or `openmls_basic_credential 0.6.0` → `ed25519-dalek 3.0.0` → `curve25519-dalek 5.0.0`.
- HPKE/X25519 path: `hpke-rs 0.8.0` → `hpke-rs-rust-crypto 0.8.0` → `x25519-dalek 3.0.0` → `curve25519-dalek 5.0.0`.
- `mobile/rust` reaches the same client graph through its local `mls-client` path dependency.

The installed upstream manifests declare `curve25519-dalek = "5.0.0"` for both `ed25519-dalek 3.0.0` and `x25519-dalek 3.0.0`; SemVer permits 5.1.0. This is a compatibility signal only, not proof of OpenMLS/MLS behavioral compatibility. Do not update until the crypto review and targeted build/test matrix pass.

### npm — two lockfiles, one affected

- Affected: `inone-development-archive-0.6.0/engine/package-lock.json`, with `websocket-driver 0.7.5`.
- Not affected by this package finding: `inone-engine-poc-0.6.0/package-lock.json`; no `websocket-driver` entry was found.
- The canonical Engine B root manifest pins `firebase-admin 14.5.1`. The lockfile path is `firebase-admin` → `@firebase/database-compat 2.1.7` → `@firebase/database 1.1.5` → `faye-websocket 0.11.4` → `websocket-driver 0.7.5`.
- Source search found the production sender importing Firebase Admin `app` and `messaging` APIs only. No Realtime Database import/use was found in the searched canonical source. The vulnerable package remains installed transitively; application-level reachability of its WebSocket server/client handlers is not established. Do not treat this as a waiver for npm audit.

## 3. Advisory triage

### RUSTSEC-2026-0620 — curve25519-dalek

- Installed: `5.0.0` in all five Cargo.lock files.
- Fixed upstream version: `>=5.1.0`.
- Advisory scope: x86_64 and specifically the AVX-512 backend. Incorrect Edwards/Ristretto scalar-multiplication results may occur for attacker-chosen points. Serial, fiat and AVX2 SIMD backends are not affected; x-only multiplication in x25519-dalek is not affected.
- Mobile Apple/Android ARM64 targets do not have the affected x86_64 AVX-512 execution path. The CI audit itself is architecture-agnostic. The reviewed source search did not find `target-cpu=native`, explicit AVX-512 cfg or AVX-512 target-feature settings, but this is not a complete proof of every external runner/environment flag.
- Classification: confirmed vulnerable version in dependency inventory; runtime exploitability on shipped mobile targets is not established and the described AVX-512 condition is not applicable to ARM64. Keep the finding open until x86_64 build flags and shipped target matrix are verified.

### websocket-driver — six findings in the CI npm audit

The exact CI log reports six current advisories for installed `0.7.5`:

- `GHSA-c4gv-fww2-jp3r` — malformed Sec-WebSocket-Key1 DoS; fixed in 0.8.0.
- `GHSA-v36f-rjg3-3v46` — crafted draft client message / message corruption and DoS; fixed in 0.8.0.
- `GHSA-9g4r-f5gq-qjrr` — crafted pong frame DoS; fixed in 0.8.0.
- `GHSA-7487-9gcw-9w8w` — zero-length fragmented-frame memory exhaustion; fixed in 0.8.1.
- `GHSA-v674-7268-hvqh` — buffering after socket close / memory exhaustion; fixed in 0.8.1.
- `GHSA-j7r2-xppq-m353` — long-lived TCP read references / memory exhaustion; fixed in 0.8.2.

The earlier 2026 advisories already fixed in 0.7.5 are not the current blocker. The conservative common target is `websocket-driver >=0.8.2`. Validate whether `faye-websocket 0.11.4` accepts the selected version and whether the Firebase Admin transitive graph remains compatible. Prefer a narrowly scoped override or upstream-compatible dependency update only after lockfile resolution and integration checks; do not run `npm audit fix` blindly.

## 4. Other RustSec warnings

The five JSON audit reports consistently identify:

- Unmaintained: `proc-macro-error2 2.0.1`, advisory `RUSTSEC-2026-0173`; default feature trees show it via `hax-lib 0.3.7`.
- Yanked: `pin-project-lite 0.2.18`.
- Yanked: `sha2 0.11.2`; feature trees show it in the cryptographic/signature dependency graph (including `ed25519-dalek` / `signature` and elliptic-curve dependencies).

These are separate from the single vulnerability count. Yanked does not itself prove malicious code or a known vulnerability; determine why the versions were yanked and whether a safe compatible replacement exists. `sha2` is cryptographic and requires explicit review. The audit installer also emitted a transient warning about `pin-project-lite 0.2.17` in the audit tool's own install process; that is not the project lockfile finding and must not be conflated with the committed `0.2.18` result.

## 5. Proposed remediation sequence — no changes authorized by this plan

1. Verify all target triples, compiler channels, `RUSTFLAGS`, `.cargo/config*`, CI build commands and release build provenance. Record whether any x86_64 artifact can enable AVX-512.
2. In a separate isolated branch, test a precise lock-only candidate for `curve25519-dalek 5.1.0` across the five lockfiles. Review full Cargo resolution diff; do not change OpenMLS, HPKE, ed25519-dalek, x25519-dalek or other crypto crate versions without a separate cryptographic compatibility decision.
3. Independently investigate the yank reason and replacement compatibility for `sha2 0.11.2` and `pin-project-lite 0.2.18`; investigate a maintained replacement for `proc-macro-error2` through its upstream `hax-lib` dependency. Do not bundle these into a broad update.
4. For npm, resolve the smallest compatible path to `websocket-driver >=0.8.2`; inspect the resulting `faye-websocket`, Firebase Admin and complete package-lock diff. Do not change the archived POC lockfile unless a matching finding is confirmed there.
5. After owner authorization for dependency changes, validate: clean `npm ci`; npm audit at the configured severity; complete Node suite; targeted Firebase Admin push sender tests; Cargo metadata/tree for each manifest; RustSec audit on all five lockfiles; OpenMLS client/bridge checks and tests; mobile Android/iOS target checks; SBOM regeneration and exact-SHA CI review.
6. Confirm that each lockfile is reproducible from its manifest and that no unrelated dependency versions moved. Review source and SBOM provenance before accepting the remediation.

## 6. Files in scope for a future authorized patch

- Rust lockfiles: the five paths in section 2.
- Rust manifests to inspect, not automatically edit: `mobile/rust/Cargo.toml`, canonical and legacy `mls-client/Cargo.toml`, canonical and legacy `mls-bridge/Cargo.toml`.
- npm: `inone-development-archive-0.6.0/engine/package-lock.json` and its matching `package.json`.
- No production source, schema, migrations, workflows, secrets, infrastructure or deployment files are in scope for this plan.

## 7. Current decision

No dependencies were changed. No tests or builds were launched by this triage. The CI results cited above belong to an earlier PR SHA. Dependency remediation remains pending owner authorization and a separate cryptographic compatibility review.
