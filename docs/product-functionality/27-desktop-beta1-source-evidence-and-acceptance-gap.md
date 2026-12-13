# InOne Desktop Beta 1.0 — source evidence and acceptance gap

**Status:** IN PROGRESS — first repository evidence pass  
**Owner decision:** Desktop is required for Beta 1.0: Windows 10/11 and every macOS major version actively supported by Apple at release time; Linux excluded. Web is not required for Beta 1.0.  
**Audit branch:** `audit/inone-functionality-catalog-2026-12-11`  
**Evidence head:** `f95ca45b6ac4391d4c5f99047c0e2f07a815aae2`

## 1. Executive finding

The owner has explicitly included a desktop version in Beta 1.0. The current repository evidence inspected at this head establishes an Android/iOS Flutter application and native Rust/FRB integration, but does **not** establish a buildable or releasable desktop application.

This is an implementation and acceptance gap against the approved Beta 1.0 scope. It is separate from Web, which is not a Beta 1.0 release condition.

## 2. Direct repository evidence

| Evidence | Observed source fact | Implication |
|---|---|---|
| Recursive repository tree | 1,492 paths; `truncated=false`; no paths matching Windows, macOS, Linux, Desktop or desktop-Flutter platform naming | No explicit desktop platform project or desktop-specific directory was found in this tree scan |
| `mobile/tool/generate_flutter_platforms.sh` | Usage is `android[,ios]`; accepted values are only `android`, `ios`, `android,ios`; all other values exit with status 2 | Canonical platform scaffold cannot currently generate a desktop target |
| `mobile/pubspec.yaml` | Package description says “mobile application shell”; dependencies include `flutter_secure_storage`, `path_provider`, Firebase Messaging, file picker and FRB | Dependencies alone do not prove desktop plugin support, platform registration or runtime behavior |
| `mobile/.flutter_rust_bridge.yaml` | `web: false`; comments say generation is scoped to mobile native targets | Current bridge generation contract does not establish a desktop target |
| `mobile/rust/Cargo.toml` | Explicit target-specific keyring dependencies exist for `target_os = android` and `target_os = ios`; no corresponding Windows/macOS/Linux target adapter is declared in the inspected manifest | Desktop secure-key-storage integration is not established by this manifest |
| `.github/workflows/` | Workflow inventory includes Android/iOS Flutter validation and Rust/FRB jobs; no desktop-specific workflow filename or desktop package job was found | No desktop build/release CI evidence in the inspected workflow set |
| `mobile/README.md` | References “iOS simulator / desktop” only as a local backend URL address; generated platform instructions explicitly use `android,ios` | A development URL comment is not evidence of a desktop application |

## 3. What is and is not proven

**Proven by this pass**
- Android and iOS are the only platform targets accepted by the canonical Flutter platform generator.
- The checked-in FRB generation configuration disables Web and is documented as mobile-native.
- Rust manifest explicitly configures Android and iOS keyring adapters, but no desktop-specific target adapter is declared there.
- The inspected repository tree and workflow inventory do not show a desktop platform project or dedicated desktop CI pipeline.

**Not proven**
- Whether an untracked, external, archived or separately maintained desktop client exists.
- Whether the pinned Flutter 3.47.9 toolchain and all dependencies support every macOS major version still security-maintained by Apple at Beta 1.0 release time.
- Whether all current Flutter plugins resolve and behave correctly on any desktop OS.
- Whether the MLS Rust crate builds for desktop targets and whether its storage/keyring dependencies are secure and production-suitable there.
- Whether desktop UX, notifications, deep links, installers, signing, updates and recovery are implemented.
- Whether any desktop build or real-machine acceptance has ever passed.

Do not convert these unknowns into assumed support or assumed impossibility.

## 4. Required desktop workstreams

### DSK-01 — Product target
- Owner decision recorded: Windows 10/11 and all macOS major versions actively receiving Apple security updates at release time; current snapshot is macOS 15, 26 and 27. Linux excluded.
- Define release channels and packaging expectations.
- Treat the Apple-maintained macOS set as a dynamic product floor, not a permanently hard-coded version list.

### DSK-02 — Flutter desktop shell
- Generate/commit or reproducibly scaffold the approved desktop projects.
- Validate all Flutter plugins on each target.
- Add desktop-specific navigation, window sizing, keyboard/mouse focus and accessibility behavior.
- Define close/minimize/tray and multi-window behavior.

### DSK-03 — MLS and Rust bridge
- Add supported Rust target triples and deterministic FRB generation for each desktop OS.
- Build and package the native MLS library for each target architecture.
- Prove SQLCipher/OpenSSL/native dependency compatibility and reproducible linking.
- Add desktop integration tests for login handoff, encrypted send/receive, inbox/outbox, restart and device revocation.

### DSK-04 — Key and local-data security
- Select OS-native credential/key storage for each target.
- Prove key non-exportability or documented protection properties, database-key lifecycle, SQLCipher storage, WAL cleanup, logout purge and crash recovery.
- Review desktop backup/snapshot behavior and local data exposure.
- Add negative tests for missing, corrupted, inaccessible and replaced keys.

### DSK-05 — Desktop system integration
- File picker, drag/drop, downloads and safe file opening.
- Notifications and notification-open routing.
- Deep-link/protocol registration and account recovery.
- Sleep/resume, offline/reconnect, app update and forced-quit behavior.
- Clipboard, camera and permissions only where product functionality requires them.

### DSK-06 — Delivery and CI
- Per-OS build jobs on supported runners.
- Package artifact inspection and dependency/SBOM checks.
- Code signing/notarization where required.
- Installer/update/rollback strategy.
- Automated UI smoke plus real-machine acceptance on each supported OS.

## 5. Beta 1.0 desktop acceptance gate

A desktop target may be marked accepted only when all applicable evidence exists on one exact release SHA:

1. Reproducible clean-checkout build and signed/distributable artifact.
2. Correct Rust/FRB MLS library packaged for the target architecture.
3. Secure key storage and SQLCipher database lifecycle tests pass.
4. Login, recovery, device revocation and logout/local purge pass.
5. Encrypted two-device messaging, attachment transfer and offline outbox pass.
6. Notifications, deep links, file operations and lifecycle behaviors pass or are explicitly declared out of scope by the owner.
7. Desktop-specific UI/API coverage has no unexplained disabled controls or unhandled platform states.
8. CI evidence and real-machine smoke report identify the exact source SHA and OS version.

A Flutter desktop build alone is not acceptance of the InOne desktop product.

## 6. Relationship to Web

Web is not a Beta 1.0 requirement. Do not hold Beta 1.0 on browser MLS, WebCrypto, service worker, browser key storage or Firebase Web Messaging work. Keep these in a separate post-Beta 1.0 roadmap and security design.

## 7. Owner decision and compatibility conflict

The owner has specified the Beta 1.0 desktop scope:
- Windows 10 and Windows 11.
- All macOS major versions actively receiving Apple security updates at the time of the InOne Beta 1.0 release.
- Linux is excluded.
- Web remains outside Beta 1.0.

Interpret the requirement dynamically: support all macOS major versions receiving Apple security updates when InOne Beta 1.0 is released. Apple's security-release page snapshot on 2026-12-13 lists macOS Sequoia 15, Tahoe 26 and Golden Gate 27; therefore macOS 15 is the current lower major-version boundary. This is not a permanent hard-coded floor: re-check Apple's security-release list at release freeze and include every still-maintained major version. Audit the repository-pinned Flutter 3.47.9, engine deployment target, Xcode toolchain, Rust targets and every desktop plugin against the current floor. Do not confuse Apple's hardware compatibility with InOne's OS deployment target.

## 8. Audit conclusion

**Desktop Beta 1.0: REQUIRED, NOT YET PROVEN IMPLEMENTED.** Owner targets are Windows 10/11 and all macOS major versions actively security-maintained by Apple at release time (current snapshot: 15, 26 and 27), Linux excluded. The current repository's explicit platform generation, FRB configuration, Rust target-specific keyring declarations and workflow inventory are mobile-only in the evidence inspected. The current Apple-maintained macOS floor is 15 as of 2026-12-13; exact feasibility against the repository-pinned Flutter 3.47.9 and dependency graph remains to be established.

**Web Beta 1.0: NOT REQUIRED.** No Web blocker is raised against Beta 1.0 by this report.
