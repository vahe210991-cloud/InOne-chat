# InOne Media Engine — incremental implementation roadmap

**Status:** proposed; implementation must wait for owner approval of architecture and transport/resource decisions.  
**Base:** `main` at `c18d8bb4db2704aac419fe07da5561230f29655f`.

## Rules for every PR

- One narrow purpose and independently reviewable diff.
- Branch from current approved main unless explicitly stacked.
- No PR merge without owner approval.
- No Feed production enablement, deployment or infrastructure mutation.
- No MLS protocol/crypto rewrite without a separate versioned design and owner approval.
- Every PR adds unit, integration and security tests relevant to its scope.
- Attach exact-head CI evidence and fixture hashes.
- Never delete an old path until migration and rollback evidence exist.

## Proposed PR sequence

### PR 0 — audit baseline and architecture documents
- Branch: `audit/inone-media-engine-architecture-2026-12-28`
- Goal: preserve source audit, architecture, data flows, security, dependency findings and release gates.
- Files: seven `development/architecture`, `development/reports` and `development/roadmaps` documents.
- Acceptance: exact SHA, source links, diagrams, stale-document corrections and no runtime changes.
- Status: documentation branch created; no implementation changes.

### PR 1 — Media Core contracts
- Branch: `feat/media-core-contracts-2026-12-29`
- Goal: define source handles, profiles, jobs, result handles, progress, cancellation, error codes and versioned output manifests.
- Tests: API contract, invalid state transitions, cancellation, profile policy, result ownership.
- Depends on: PR 0 owner approval.

### PR 2 — Media resource and temporary-file manager
- Branch: `feat/media-resource-lifecycle-2026-12-29`
- Goal: app-private scratch leases, reopenable streams, bounded I/O, cleanup and crash recovery.
- Tests: symlink/path traversal, permission denial, process restart, cleanup failure, memory/scratch ceilings.
- Depends on: PR 1.

### PR 3 — Image Engine abstraction and fixture harness
- Branch: `feat/media-image-engine-contract-2026-12-30`
- Goal: image operation contract, actual content detection, orientation/color/metadata result DTO and fixture registry.
- Tests: JPEG/PNG/WebP baseline, corrupt/misleading-extension, pixel/frame limits.
- Depends on: PR 1–2.

### PR 4 — Android image backend
- Branch: `feat/media-image-android-2026-12-31`
- Goal: native decode/resize/preview/thumbnail behind shared contract.
- Tests: Android API/device matrix, EXIF, ICC, malformed inputs, memory and lifecycle.

### PR 5 — iOS image backend
- Branch: `feat/media-image-ios-2026-12-31`
- Goal: ImageIO/CoreImage backend behind shared contract.
- Tests: iOS device/simulator matrix, orientation, ICC, HEIF, memory and interruption.

### PR 6 — HEIC/HEIF and HDR acceptance
- Branch: `feat/media-heif-hdr-acceptance-2027-01-02`
- Goal: establish actual supported API/device matrix, HEIF sequences policy and deterministic HDR-to-SDR behavior.
- Tests: real HEIC/HEIF/HDR fixtures, gain maps, color, malformed and decompression attacks.
- Gate: no claim of universal device support; unsupported input fails closed.

### PR 7 — Video Engine contract and fixture harness
- Branch: `feat/media-video-engine-contract-2027-01-03`
- Goal: stream inspection, codec/profile DTO, timestamp model, cancellation and poster-frame contract.
- Tests: MP4 H.264/AAC, HEVC/AAC, corrupt container, multiple streams and deceptive extensions.

### PR 8 — Android video backend
- Branch: `feat/media-video-android-2027-01-04`
- Goal: MediaExtractor/MediaCodec integration and hardware capability discovery.
- Tests: codec profile matrix, rotation, A/V sync, 30 FPS cap, thermal/memory and cancellation.

### PR 9 — iOS video backend
- Branch: `feat/media-video-ios-2027-01-04`
- Goal: AVFoundation/VideoToolbox integration.
- Tests: HEVC/H.264, AAC, orientation, A/V sync, HDR, background interruption and cancellation.

### PR 10 — OpenH264 experiment conclusion
- Branch: `audit/feed-openh264-evaluation-2027-01-05`
- Goal: inspect exact PR #365 evidence and complete profile/SPS, AAC-LC, independent decode, matched-bitrate quality/performance and license review.
- Tests: bitstream parsing, ffprobe, independent decoder, reproducibility.
- Gate: report PASS/FAIL; no production encoder selection unless owner explicitly approves.

### PR 11 — Media Profiles
- Branch: `feat/media-profiles-2027-01-06`
- Goal: implement Personal Chat, Group Chat and Feed profile policies using shared engine contract.
- Tests: profile limits, source/original retention, derivative selection, privacy metadata and unsupported behavior.
- Depends on: image/video backend acceptance.

### PR 12 — Gallery Adapter
- Branch: `feat/media-gallery-adapters-2027-01-07`
- Goal: Android Photo Picker/MediaStore, iOS PHPicker/Photos and Files handle integration.
- Tests: partial access, URI expiration, cloud-backed assets, large-file streaming and permission revocation.

### PR 13 — Camera Adapter
- Branch: `feat/media-camera-adapters-2027-01-08`
- Goal: photo/video capture, switch camera, permissions, interruption and incomplete-recording handling.
- Tests: Android/iOS real-device capture, background/foreground, permission denial and process death.

### PR 14 — MLS attachment integration
- Branch: `feat/media-mls-attachment-integration-2027-01-09`
- Goal: feed Media Core result handles into existing MLS transport; add multi-select as multiple stable-ID operations grouped at UI level.
- Tests: ciphertext-only server, stable retry, restart, group epoch/membership changes, revoked device, image/video attachments.
- Important: current v1 transport is byte-buffer based. Large-file streaming or chunked encryption requires a separately reviewed versioned protocol proposal. Do not mutate manifest v1 in this PR without explicit approval.

### PR 15 — Feed integration
- Branch: `feat/feed-media-engine-adapter-2027-01-10`
- Goal: connect Feed client profile and accepted Linux worker to existing Feed API/quarantine/lease/encrypted-output pipeline.
- Tests: real media fixtures, worker manifest, encrypted read-back, stale lease, cleanup and owner ACL.
- Gate: upload remains disabled; no deployment.

### PR 16 — Cross-platform and adversarial testing
- Branch: `test/media-cross-platform-fixtures-2027-01-12`
- Goal: run common fixtures and capability matrix on Android/iOS/Linux.
- Tests: corruption, malformed media, resource exhaustion, HDR, metadata, cancellation, repeated decode and hardware/software parity.

### PR 17 — Security hardening
- Branch: `security/media-engine-hardening-2027-01-14`
- Goal: close all temporary plaintext, filesystem, parser, resource and logging findings.
- Tests: fuzz corpus, symlink/hardlink, path traversal, decompression bomb, crash cleanup and secret scanning.

### PR 18 — Release readiness
- Branch: `release/media-engine-readiness-2027-01-16`
- Goal: consolidate exact-SHA evidence, SBOM/license/CVE review, device matrix and rollback/cleanup.
- Acceptance: no known P0/P1 defect, all required CI checks green, real codec fixtures pass, owner accepts residual limitations.

## Reordering rule

The sequence may be changed only with evidence from the source audit or a new owner decision. Platform adapters may be implemented in parallel after contracts and resource ownership are accepted. Feed integration must remain after real worker acceptance. MLS transport changes must remain separately versioned and reviewed.
