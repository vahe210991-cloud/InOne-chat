# InOne Media Engine — existing-code audit

**Date:** 2026-12-28  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Audited branch:** `main`  
**Audited commit:** `c18d8bb4db2704aac419fe07da5561230f29655f`  
**Audit branch:** `audit/inone-media-engine-architecture-2026-12-28`  
**Status:** source audit in progress; no media implementation or production activation authorized.

## 1. Executive result

The repository contains reusable attachment transport and Feed lifecycle infrastructure, but no general-purpose client Image/Video processing engine was found in the inspected active source and dependency manifests.

The correct direction is to add a shared media orchestration contract and platform adapters around existing capabilities. Do not replace MLS attachment crypto/transport, do not build a second Feed upload pipeline, and do not treat UI source tiles as working camera/gallery integrations.

The current audit establishes source-level presence and boundaries. It does not claim that every native runtime, decoder, device permission path, or production worker has passed end-to-end acceptance.

## 2. Baseline and evidence caveats

- Repository default branch is `main`.
- Exact audited main SHA: `c18d8bb4db2704aac419fe07da5561230f29655f`.
- A prior Feed report, `docs/product-functionality/30-feed-beta1-runtime-integration-and-ci-evidence-stage17.md`, cites baseline `63cc91c2627f86efd5db1cebfd64426f1c8c2f27`. It is stale for this audit.
- The stale report's claim that no Feed HTTP API/post lifecycle exists is contradicted by current `src/server.js`, `src/main.js`, `feed-post-store.js`, Feed routes and tests.
- The stale report's statement that only four Feed tests are in `npm test` and six in `npm run test:db` is contradicted by the current `engine/package.json`, which includes many Feed unit/integration suites in both scripts.
- Code-search snippets are discovery evidence only. Final acceptance must use exact source, test and workflow evidence.

## 3. Component inventory

| Component | Source path | Implemented state | Test evidence / coverage | Reuse decision | Required changes |
|---|---|---|---|---|---|
| Chat attachment UI | `mobile/lib/app/inone_mobile_app.dart` | Single-file picker and send/download path | Mobile/session tests; native MLS tests | Reuse as transport caller | Route through Media Core; replace whole-file read for larger media |
| Upload source screen | `mobile/lib/approved_ui/inone/screens/files/inone_upload_screen.dart` | Camera/Gallery/Files presentation and callback only | UI tests need callback-to-adapter proof | Reuse presentation | Wire real adapters; no source implementation is established by this widget |
| File picker | `mobile/pubspec.yaml`, `mobile/lib/app/inone_mobile_app.dart` | `file_picker: ^11.0.3`; used with `withData: true` | Existing mobile CI | Reuse for general file selection where appropriate | Prefer path/URI/stream handles; do not load large media into Dart heap |
| Camera integration | Android/iOS generated scaffold and platform generator | Not found in checked active camera-source path | No camera-specific integration test found | New platform adapter required | Permissions, capture, interruption and recovery |
| Gallery integration | `file_picker` | Generic file picker found; no `image_picker`/Photo Picker/PHPicker adapter found in search | No gallery-specific runtime proof found | Add platform-aware adapter | Limited photo access, asset URI, permission/lifecycle, streaming |
| MLS Dart contract | `mobile/lib/core/mls/mls_session_bridge.dart` | Typed send/download/outbox APIs | `mobile/test/core/session/mls_session_handoff_test.dart` | Preserve | Add file-handle/stream path only after protocol/resource design |
| MLS Rust bridge | `mobile/lib/core/mls/rust_mls_session_bridge.dart` | Flutter-Rust bridge adapter | Rust bridge and Flutter tests | Preserve | Avoid whole-file FFI copies for large media |
| Session attachment API | `mobile/lib/core/session/inone_session.dart` | Stable-ID send, download and outbox APIs | Session handoff test | Preserve | Add Media Core integration above transport |
| Rust session API | `mobile/rust/src/api/session.rs` | `Vec<u8>` plaintext input wrapped in `Zeroizing`; stable-ID send | Rust/MLS tests | Preserve current v1 | Streaming/chunked path is a separately versioned design task |
| MLS AEAD | `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/src/attachment_crypto.rs` | AES-256-GCM, per-file key/nonce, room-bound AAD, manifest v1, hashes and zeroization | Unit tests in module and `mls-client/tests/attachments.rs` | Preserve | Extend only through a versioned protocol decision if streaming is required |
| MLS attachment integration tests | `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/tests/attachments.rs` | Tests ciphertext-only storage, device-bound download, restart and idempotent retry | Source tests present | Reuse as regression baseline | Add image/video and large-file fixtures |
| Feed media policy | `inone-development-archive-0.6.0/engine/src/feed-media-policy.js` | Pure metadata/policy/manifest checks | `feed-media-policy.test.js` | Reuse Feed-side only | Main still has older format policy; PR #364 has proposed approved-format update |
| Feed quarantine writer | `inone-development-archive-0.6.0/engine/src/feed-quarantine-writer.js` | Bounded streaming, SHA-256, read-back and cleanup | `feed-quarantine-writer.test.js` | Reuse | Keep Feed-specific |
| Feed encrypted storage | `inone-development-archive-0.6.0/engine/src/feed-runtime.js`, `feed-encrypted-object-store.js`, `feed-key-provider.js` | Separate encrypted stores/keyrings and disjoint-root validation | Feed store/runtime tests | Reuse | Keep separate from Chat/MLS stores |
| Feed processor adapter | `inone-development-archive-0.6.0/engine/src/feed-media-processor-adapter.js` | Trusted receipt validation, streaming source/artifact contract, lease checks, encrypted publication | Adapter/integration tests | Reuse as Feed orchestration boundary | Needs a real decoder implementation behind processor contract |
| Feed supervised processor | `inone-development-archive-0.6.0/engine/src/feed-supervised-media-processor.js` | Worker manifest and output validation; no decoder itself | Supervised processor tests | Reuse | Connect only to accepted immutable worker image |
| Feed Docker supervisor | `inone-development-archive-0.6.0/engine/src/feed-worker-supervisor.js` | Digest-pinned image, bounded resources, tmpfs, process cleanup, cgroup checks | Unit and isolated acceptance workflows | Reuse | Exact-host acceptance remains a release gate |
| Feed worker runtime | `inone-development-archive-0.6.0/engine/src/feed-worker-runtime.js`, `feed-worker-main.js` | Separate worker composition and lifecycle | Runtime/worker tests | Reuse | No production activation without decoder and operational gates |
| Feed API/storage | `inone-development-archive-0.6.0/engine/src/main.js`, `server.js`, `feed-postgres-job-store.js`, `feed-post-store.js` | Upload/status/post routes and storage wiring exist; upload default is false | Upload API, lifecycle, PostgreSQL tests | Reuse existing routes | Preserve one upload API; keep upload disabled |
| Feed mobile read path | `mobile/lib/core/data/inone_repositories.dart`, `mobile/lib/ui_dart_source/screens/main/inone_feed_screen.dart` | Feed read/detail/comments/likes integration found | Flutter repository/UI tests | Reuse | Media creation/upload remains gated |
| Image/video codec implementation | Mobile pubspec and Engine package manifests | No general image/video decode/encode dependency found in inspected manifests | No real codec fixture evidence found | Not yet available | Evaluate platform-native and isolated Linux implementations |
| Web media path | `mobile/.flutter_rust_bridge.yaml`, platform generator | No Web target established; generator accepts Android/iOS | No browser media runtime proof | Separate future platform decision | Do not imply Web support |

## 4. MLS attachment facts

### Confirmed in source

- AES-256-GCM encrypts each attachment.
- The key and nonce are carried only inside the MLS-encrypted manifest.
- AAD binds the ciphertext to the room ID and plaintext length.
- Manifest v1 binds file ID and room ID and carries plaintext/ciphertext SHA-256.
- Native Rust uses `Zeroizing` for owned plaintext and sensitive manifest/key material.
- The durable SQLCipher outbox preserves stable operation/message identity and supports retry after restart.
- Integration tests assert that the object service stores ciphertext, cross-device URL replay is denied, and a recipient can decrypt after restart.

### Current constraints

- The active picker selects one file (`allowMultiple: false`).
- Chat selection uses `withData: true`, materializing the complete file in memory.
- The UI caps the selected chat attachment at 50 MiB; the Rust crypto primitive allows up to 250 MiB. These are different layer limits.
- The Rust bridge API accepts `Vec<u8>`/Dart `Uint8List`; a streaming media path is not established.
- MIME selection in the current chat UI is extension-based. It is not authoritative content detection.
- Native MLS adoption is default-disabled in ordinary builds by `INONE_MLS_NATIVE_ENABLED=false`; source availability is not the same as enabled production behavior.

### Group semantics

The attachment API receives a room ID and resolves the corresponding local MLS room client. The manifest is delivered through that room's MLS message context. Do not invent a second group transport or send the manifest outside MLS. Epoch/membership regression tests must be included when Media Core is integrated.

## 5. Camera/gallery evidence

- `InOneUploadScreen` renders Camera/Gallery/Files tiles and forwards an enum to a callback.
- No concrete camera capture plugin/adapter was found in the inspected active mobile dependency/source search.
- `generate_flutter_platforms.sh` generates Android/iOS scaffolding and adds microphone usage only; it explicitly states that camera permission is not requested.
- `file_picker` is present; `image_picker` and a dedicated camera package were not found in the active pubspec/code search.
- Therefore, Camera and system Photos integration are not accepted as implemented.

## 6. Feed facts and current gating

- Current Feed policy in main predates the proposed owner-approved HEIC/HEIF + H.264/HEVC/AAC policy. Main policy currently lists JPEG/PNG/WebP/AVIF/GIF inputs and MP4/WebM video.
- PR #364 contains the newer policy change: JPEG/PNG/WebP/HEIC/HEIF, MP4, H.264/HEVC plus AAC, one-frame still-image acceptance and approved size/dimension/duration/FPS limits. It is Draft and not merged.
- `INONE_FEED_UPLOAD_ENABLED` is parsed as `env.INONE_FEED_UPLOAD_ENABLED === 'true'`; config tests assert false by default. `.env.example` also sets false.
- Feed upload requires PostgreSQL, separate encrypted Feed stores, quota and free-space configuration.
- Feed worker is a separate process (`npm run start:feed-worker`); do not start it from ordinary API startup.
- The existing processor/supervisor is infrastructure, not an image/video decoder. No accepted production decoder image was found.

## 7. Exact PR and CI observations

### PR #364

- Open, Draft, not merged.
- Head: `a0eb3db4a08b476b364d5e4f6568c1afe7c16730`.
- Base: `fix/release-readiness-remediation-2026-12-27`, not main.
- Scope is Feed media policy and dependency/toolchain evaluation, not a real decoder implementation.
- Exact-head workflow observations include failures in Flutter Android runtime smoke, repository diff integrity, Feed isolated worker stale-lease gate and aggregate exact-SHA acceptance. The iOS native MLS step was cancelled in one run.
- Keep Draft.

### PR #365

- Open, Draft, not merged.
- Head: `8b09c402355093cf708a64a1064de794d7048870`.
- Base: PR #364 head.
- OpenH264 source provenance workflow passed.
- Isolated build compiled OpenH264 and FFmpeg and generated a 720p30 MP4 with H.264 and AAC, but the smoke test failed the profile assertion: ffprobe returned profile `578`, not the required Constrained Baseline profile result. Independent acceptance is therefore not established.
- No quality/bitrate comparison, production approval or binary distribution approval exists.
- Keep Draft and isolated.

## 8. Current main CI snapshot

For the audited main commit, the observed push workflows included:
- Flutter mobile validation: success.
- Flutter iOS validation: failure at native WebRTC SDP fingerprint access runtime smoke.
- OpenMLS Flutter Rust Bridge generation: generation job succeeded; iOS native assets compile was cancelled.

These are repository CI observations, not media codec acceptance. No local builds or device tests were run as part of this source-only audit.

## 9. Key gaps

1. No shared Media Core API or job/resource lifecycle.
2. No verified client image decoder/encoder stack.
3. No verified client video decoder/encoder stack for H.264/HEVC/AAC files.
4. No confirmed HEIC/HEIF decode/HDR-to-SDR path on supported devices.
5. No real Camera adapter.
6. No system Gallery/Photos adapter with limited-access handling.
7. Current file selection reads entire media into memory.
8. No verified image/video fixture matrix or resource exhaustion tests.
9. No unified profile contract for Personal Chat, Group Chat and Feed.
10. Main Feed policy has not yet incorporated PR #364's newer approved format policy.
11. OpenH264 experiment remains failing its bitstream profile assertion.
12. No Web media target has been established.

## 10. Audit disposition

The existing MLS attachment transport and Feed lifecycle are reusable. A new shared Media Core should be added above them, with platform-specific decoder/capture adapters and explicit Chat/Feed profiles. Do not begin codec implementation until the owner accepts the architecture and the media limit/temporary-file contracts are frozen.
