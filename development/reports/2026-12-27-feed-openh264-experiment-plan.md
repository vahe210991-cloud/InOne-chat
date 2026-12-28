# OpenH264 experimental encoder evaluation plan — 2026-12-27

**Status:** owner-authorized experiment only. NOT a production encoder selection.
**Branch:** `experiment/feed-openh264-encoder-2026-12-27`
**Stacked on:** PR #364, branch `feat/feed-production-decoder-profile-2026-12-27`, base SHA `a0eb3db4a08b476b364d5e4f6568c1afe7c16730`.

## 1. Authorization boundary

The owner approved evaluating OpenH264 as the first experimental H.264 encoder candidate for Feed playback derivatives.

This approval does not authorize:
- selecting OpenH264 as the final production encoder;
- distributing a Cisco-provided binary or assuming its patent-license terms apply to a custom source build;
- changing the approved Feed input/output profile;
- enabling Feed uploads, worker deployment or production processing;
- replacing OpenH264 with libx264 automatically if the experiment fails.

The experiment must run in a separate build/test target and remain isolated from the production image until the owner reviews evidence.

## 2. Compatibility constraint discovered

FFmpeg's current documentation describes the `libopenh264` wrapper and its supported options. FFmpeg's general documentation notes that OpenH264 decoding is more limited than FFmpeg's native decoder, and that the library's feature support is centered on Constrained Baseline (with CABAC support noted separately). Cisco's project feature description lists Constrained Baseline as the encoder profile.

Therefore, the first experiment must target **H.264 Constrained Baseline, Level 3.1**, 8-bit 4:2:0 output, with a maximum frame size of 1280×720 and 30 FPS. This is a test target, not a promise that the library will meet InOne's visual-quality or bitrate needs.

Do not assume Main or High profile support. Do not set a profile or level solely by CLI option: inspect the produced bitstream and verify profile, level, chroma format, bit depth, frame rate and dimensions using an independent parser/decoder.

## 3. Encoder integration experiment

Build a separate FFmpeg test binary with:
- FFmpeg 9.1 source (`ffmpeg-9.1.tar.xz`), SHA-256 `1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433`; verify the official FFmpeg PGP signature before compilation;
- OpenH264 2.7.0, lightweight upstream tag `v2.7.0` resolving to commit `1bca62311e447fd9c39fc93de2c4b96cd5ce971c`; verify the commit's cryptographic signature and source archive SHA-256 `5178775c8b440073e70920e97d195efff721c0e56d0a78cc82c919e95d54924d` (cross-check against the upstream tag and pinned archive before use);
- `--enable-libopenh264`;
- a pinned OpenH264 source release/commit and source archive checksum;
- an explicit, recorded FFmpeg configure command;
- only the required AAC-LC encoder and MP4 muxer;
- no `--enable-gpl` and no libx264 linkage in the OpenH264 candidate binary;
- build logs and a machine-readable feature inventory.

Use FFmpeg's `libopenh264` wrapper for H.264 video and FFmpeg's native AAC encoder for AAC-LC audio. OpenH264 is not an audio encoder.

The test command must set a bounded bitrate, maxrate, GOP/keyframe interval and frame rate; it must never accept arbitrary user-supplied FFmpeg arguments. Exact values are test-matrix inputs, not production defaults.

## 4. Comparative test matrix

Use the same deterministic source fixtures and target constraints for:
1. OpenH264 candidate (the only candidate being considered for shipping in this experiment).
2. libx264 reference encoder in a separate non-shipping comparison environment, solely as a quality/size/performance reference. This does not authorize libx264 in the production image.

Fixtures:
- 720p30 natural motion, faces, fine texture, gradients, low-light/noisy footage, screen/text content and high-motion scenes.
- Short and maximum-duration clips.
- Constant and variable frame rate inputs normalized to the approved output frame-rate ceiling.
- Audio fixtures covering silence, speech, music and mixed content.

For every run record:
- source fixture ID and SHA-256;
- exact FFmpeg/OpenH264 build versions and configure flags;
- CPU architecture, worker CPU/memory limits and elapsed wall time;
- output size, average/peak bitrate, frame count, keyframe cadence and dropped/skipped frames;
- profile, level, chroma format, bit depth, dimensions, FPS, audio codec/profile/sample rate/channels;
- independent decode/playback result;
- VMAF when available, plus SSIM/PSNR and a human-reviewed sample set. Metrics must be interpreted together; do not treat one score as sufficient.

Run tests on the supported deployment architecture and at least one independent software decoder/player path. Verify playback on current Android and iOS device/browser targets before any production selection.

## 5. Acceptance gates

OpenH264 can be proposed for production only if all gates pass:

### Bitstream and playback
- Output is H.264 Constrained Baseline, Level 3.1 or lower, 8-bit 4:2:0, maximum 1280×720 and 30 FPS.
- MP4 contains H.264 video and AAC-LC audio; independent probing confirms stream metadata.
- Full decode succeeds with FFmpeg native H.264 decoder and independent playback succeeds on supported Android/iOS targets.
- No malformed timestamps, unexpected frame loss, invalid SPS/PPS, or non-monotonic presentation timestamps.

### Quality and performance
- Matched-bitrate comparison against the libx264 reference is documented for all fixtures.
- Quality is acceptable on every required content class, not only on aggregate metrics.
- CPU, memory, wall time and output size fit within resource ceilings that are separately approved after measurement.
- Any quality/bitrate trade-off is documented for owner review; no hidden fallback is permitted.

### Security and licensing
- Exact OpenH264 source version/commit and checksum are pinned; security advisories are reviewed.
- Source and binary notices are included in the SBOM and distribution notices.
- Legal review separately evaluates BSD-2-Clause source licensing, H.264 patent exposure, and any additional terms applicable to Cisco-provided binaries. Do not assume a source build inherits Cisco's binary patent-license grant.
- The final FFmpeg binary is checked to ensure no GPL/libx264 components are linked into the OpenH264 candidate.

## 6. Failure behavior

If OpenH264 cannot satisfy profile, playback, quality, performance, security or legal gates:
- mark the experiment failed with evidence;
- do not silently substitute libx264;
- do not change Feed's output contract;
- present the measured alternatives and trade-offs for a separate owner decision.

## 7. Sources

- FFmpeg encoder wrapper and options: https://ffmpeg.org/ffmpeg-codecs.html
- FFmpeg general OpenH264 capability notes: https://ffmpeg.org/general.html
- Cisco OpenH264 project and feature description: https://github.com/cisco/openh264
- Cisco OpenH264 binary license: https://www.openh264.org/BINARY_LICENSE.txt

## 8. Candidate source pins (not yet build-verified)

- OpenH264 v2.7.0, upstream release tag commit `1bca623`; Meson WrapDB records source archive SHA-256 `5178775c8b440073e70920e97d195efff721c0e56d0a78cc82c919e95d54924d`. The upstream ref is a lightweight tag (not an annotated signed tag); its target commit has a GitHub API signature-verification result of `verified=true`, `reason=valid`. Before the build, verify the exact downloaded archive against this digest, assert the ref resolves to the pinned full commit SHA, and verify that commit signature.
- FFmpeg 9.1 source archive SHA-256 candidate: `1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433`. The official FFmpeg release page publishes the release and PGP verification procedure. CI must verify the upstream PGP signature before trusting the source archive; the checksum is an additional integrity assertion, not a replacement for signature verification.
- These are candidate source pins for the isolated experiment, not an accepted production toolchain. Base-image digest, architecture, reproducible system build dependencies, OpenH264/FFmpeg configure options and final image digest are not yet established.

## 9. Current result

The source provenance gate has passed on commit `6e7cbbef871bf05508f039c12ddb4034465f435b`. The isolated build workflow has now been added, but its first execution is still in progress on the follow-up commit. No encoder build or smoke test is considered passed until its exact-SHA workflow result and uploaded evidence are inspected. Feed upload and production worker activation remain disabled.

## 10. Source provenance CI gate

- Added `.github/workflows/feed-openh264-source-provenance.yml` on the experiment branch.
- The workflow downloads the exact FFmpeg 9.1 and OpenH264 2.7.0 source archives, checks the pinned SHA-256 values, verifies the FFmpeg release signature against the pinned full signer fingerprint, and asserts that the OpenH264 v2.7.0 lightweight tag resolves to the pinned full commit SHA and verifies the commit signature against the pinned GitHub web-flow key fingerprint.
- The job is read-only with respect to repository contents and runs only on the experiment branch / relevant pull-request paths. It does not build or publish a binary or container.
- This is a provenance preflight, not a reproducible build. The Ubuntu runner and verification utilities are CI infrastructure, not production build dependencies. No production base image, OS package lock, FFmpeg configure command, resource ceiling or final image digest is approved by this change.
- CI result must be inspected on the exact resulting PR head before either source pin is treated as verified. If a checksum, signature, tag verification or target commit differs, stop and update the pin only after independent source review.


## 11. Isolated build and smoke-test workflow

- Added `.github/workflows/feed-openh264-isolated-build.yml` on the experiment branch.
- The build job independently repeats both source archive digest checks and upstream signature/commit checks in the same job that compiles the sources. It does not trust a prior job's downloaded files.
- It builds OpenH264 2.7.0 from source, then builds FFmpeg 9.1 with the `libopenh264` wrapper and native AAC encoder. The candidate configure profile disables GPL, nonfree, network and autodetection; it does not enable libx264.
- The first smoke fixture is synthetic 720p30 video plus 48 kHz AAC-LC audio. The test inspects the resulting stream metadata for Constrained Baseline, Level 3.1 or lower, yuv420p, 1280x720 and 30 FPS, then decodes the MP4 through FFmpeg's native decoder.
- Build logs, configure command, linkage report, probe JSON and smoke fixture are uploaded as a short-lived CI artifact for review. No image or binary is published to a registry.
- This is an isolated CI build experiment, not yet a reproducible production toolchain: `ubuntu-24.04` is a runner label, and apt build dependencies are not yet pinned to immutable package versions. It does not establish production resource ceilings, security approval, SBOM completeness, legal clearance, Android/iOS playback or matched-bitrate quality.
- The first workflow execution must be inspected on its exact commit. Any profile/level or build failure is evidence to report, not a reason to weaken the acceptance assertions or silently switch encoders.


## 12. Profile-ID mismatch diagnosis and experiment-only correction — 2026-12-28

The isolated build on PR head `a7cc8262c97d874d28ee0e123ee2c20126be8924` successfully built OpenH264 and FFmpeg and produced a 10-second MP4. The smoke test then failed its profile assertion. The encoder log reported:

```text
layerId(0) doesn't support profile(578), change to UNSPECIFIC profile
```

FFprobe reported the H.264 profile as numeric `578`, while level 31, 1280x720, yuv420p and 30/1 were present. The AAC and independent decode assertions were not reached because the profile assertion stopped the step.

Root cause localized in FFmpeg's `libavcodec/libopenh264enc.c`: the wrapper assigns FFmpeg's internal `AV_PROFILE_H264_*` value directly to OpenH264's `EProfileIdc` field (`uiProfileIdc`). FFmpeg's constrained-baseline enum is 578; OpenH264 expects H.264 profile_idc values such as `PRO_BASELINE` (66), `PRO_MAIN` (77), or `PRO_HIGH` (100). The OpenH264 warning and ffprobe output are consistent with this enum-domain mismatch, not a missing decoder or an encoder inability to emit H.264.

A narrowly scoped, experiment-only patch was added to the isolated build workflow on 2026-12-28. It translates FFmpeg's profile enum to OpenH264's `EProfileIdc` constants before assigning `uiProfileIdc`. The patch is applied to the already checksum/signature-verified FFmpeg source in the ephemeral CI workspace; it does not modify the upstream source archive, production dependencies, application code, or production image. The workflow fails closed if the expected upstream assignment is absent or ambiguous.

**Status after correction:** awaiting exact-head CI execution and evidence review. The correction is a testable hypothesis until the next build confirms the SPS/profile output and completes AAC-LC and native decode checks. Do not mark OpenH264 accepted until that run passes and the independent bitstream checks, playback, quality/performance, security and legal gates are complete.
