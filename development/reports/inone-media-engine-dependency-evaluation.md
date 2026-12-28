# InOne Media Engine — dependency and platform evaluation

**Status:** evaluation baseline; no new media dependency approved for production.  
**Audited main:** `c18d8bb4db2704aac419fe07da5561230f29655f`.

## 1. Existing dependency evidence

### Flutter mobile

Current `mobile/pubspec.yaml` includes:
- `file_picker: ^11.0.3`
- `flutter_webrtc: ^1.8.0`
- `flutter_rust_bridge: ^2.13.0`
- secure storage and path-provider dependencies.

No dedicated `camera`, `image_picker`, `flutter_image_compress`, `video_compress` or FFmpeg media package was found in the inspected active manifest/code search.

`flutter_webrtc` is a real-time call media dependency. It is not evidence of a general file decoder, video transcoder or gallery/camera capture implementation for posts and attachments.

### Engine

Current Engine `package.json` contains backend/API, PostgreSQL and cryptographic dependencies. No Sharp, libvips, libheif or FFmpeg runtime dependency is present in the main backend package manifest.

### Rust

Rust is already the correct home for MLS attachment cryptography and zeroization. No general image/video codec implementation was identified in the inspected Rust source search. Do not add media codecs to the MLS crate.

## 2. Platform-native candidates

| Capability | Candidate | Advantages | Open verification |
|---|---|---|---|
| Android still image | Android ImageDecoder/Bitmap APIs | Native lifecycle, hardware/system integration, no bundled codec by default | HEIC support by API/device, HDR behavior, color profiles, memory ceilings |
| Android video | MediaExtractor + MediaCodec | Hardware decode/encode and platform codec negotiation | Device codec profile/level, HEVC availability, AAC, HDR, timestamp behavior, fallback |
| Android camera | CameraX/native adapter | Platform capture, lifecycle and permissions | Min SDK, provider behavior, interruption and recovery |
| Android gallery | Android Photo Picker/MediaStore | Scoped access and no broad storage permission for common flows | Partial access, URI lifetime, cloud-backed assets, streaming |
| iOS still image | ImageIO/CoreImage | Native image and color APIs | HEIF sequences, HDR/gain maps, ICC and memory |
| iOS video | AVFoundation/VideoToolbox | Native hardware pipeline | HEVC/AAC profiles, HDR/SDR, rotation, audio sync and interruptions |
| iOS camera | AVFoundation capture | Native camera/session lifecycle | Permission states, background/interruption recovery |
| iOS gallery | PHPicker/Photos | Scoped asset access | Limited selection, asset retrieval, iCloud-backed content and cancellation |
| Linux Feed images | Sharp + custom libvips + libheif | Stream-oriented Node API and image operations | Exact source pins, HEVC backend, CVEs, HDR tone mapping, reproducibility |
| Linux Feed video | FFmpeg 9.1 candidate | Container/stream inspection and broad codec/filter support | Exact configure flags, source signature, resource profile, H.264 encoder, AAC, SBOM |

The shared contract should be implemented in Dart/Media Core, while native platform backends own decode/encode. Linux Feed uses a separate worker build. Do not bundle a full FFmpeg binary into mobile merely to force implementation uniformity.

## 3. Existing Feed toolchain evaluation

PR #364 adds `development/reports/2026-12-27-feed-decoder-toolchain-evaluation.md`. Its conclusions are candidates, not approved pins:
- Sharp 0.35.6;
- custom libvips build;
- libheif 1.23.7 minimum candidate with a pinned HEVC decoder backend such as libde265;
- FFmpeg 9.1;
- H.264 encoder unresolved.

The report correctly states that Sharp's default prebuilt binaries do not establish HEIC/HEIF support. A real HEIC/HEIF fixture must be decoded by the exact custom build intended for deployment.

The same report requires explicit HDR metadata policy, deterministic SDR target/tone mapping, orientation handling, and privacy metadata stripping. Merely reading ICC/gain-map metadata is not proof of correct HDR-to-SDR output.

## 4. H.264 encoder decision

- libx264 is a mature technical reference but enabling it changes FFmpeg licensing obligations to GPL. Keep it in a separate non-shipping comparison environment only.
- OpenH264 is an allowed experimental candidate, not a production decision. It requires measured profile/level/SPS, 8-bit 4:2:0, bitrate, quality, performance, independent decode, AAC-LC and legal/patent review.
- PR #365's exact current head built FFmpeg/OpenH264 and generated a file, but the smoke gate failed because ffprobe reported profile `578`, not the required Constrained Baseline result. The current evidence is FAIL, not acceptance.
- Do not automatically fall back to libx264 or any other encoder.

## 5. Licensing, security and supply chain gates

Before selecting any library:
1. Record upstream license and every transitive codec/backend license.
2. Review patent and commercial distribution obligations in target jurisdictions.
3. Pin source tag/commit and archive checksum; verify upstream signatures where provided.
4. Record build flags, static/dynamic linkage and shipped binary inventory.
5. Generate SBOM and scan exact shipped artifacts for known vulnerabilities.
6. Define update cadence and emergency patch process.
7. Build reproducibly on a pinned architecture/base image.
8. Run exact fixture matrix on the built artifact, not a developer workstation's different system libraries.

The PR #364 toolchain report identifies libheif 1.23.7 as a minimum security-release candidate and notes recent crafted-HEIF resource/memory issues. Recheck current advisories at the time of pinning; this audit does not constitute a fresh CVE clearance.

## 6. Recommendation

Prefer OS-native Android/iOS codecs for mobile processing and capture, behind one Media Core contract. Use the separately supervised Linux worker for Feed. Reuse current `file_picker` for general files where it can return a stable source handle, but do not use `withData: true` for large media.

No new package should be added until the first implementation PR compares platform minimums, codec availability, license/patent posture, binary size, hardware acceleration, memory and fixture behavior.
