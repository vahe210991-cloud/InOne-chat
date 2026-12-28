# Feed production decoder toolchain evaluation — 2026-12-27

**Status:** engineering evaluation / NOT PINNED / NOT PRODUCTION-ACCEPTED  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Policy source:** owner-approved Feed codec and rendition decisions in `docs/continuity/DECISIONS.md`

## 1. Executive result

The production worker must not use the acceptance-only worker image or assume that the default Sharp prebuilt binary can decode HEIC/HEIF.

Current upstream evidence supports the following candidate direction, but it is not yet a reproducible, security-accepted toolchain:

- Sharp 0.35.6 as the Node.js image-processing API, backed by a custom-built libvips rather than an unverified prebuilt bundle.
- libheif 1.23.7 or a later security-reviewed release, built with a specifically pinned HEVC decoder backend such as libde265.
- FFmpeg 9.1 as the video processing framework, built from the signed upstream release source with only the required decoders, filters and encoders.
- H.264 playback encoding requires an explicit encoder choice. libx264 changes the FFmpeg build to GPL; libopenh264 is an alternative but needs quality, profile, performance and licensing/patent validation before selection.

No exact versions beyond these candidate upstream releases, source hashes, package hashes, build flags, base-image digest, SBOM or final image digest are approved by this report. No production worker is built or activated.

## 2. Image toolchain findings

### Sharp / libvips

The current Sharp release page identifies v0.35.6 as the latest release observed during this evaluation. Sharp uses libvips and documents color-space/ICC handling and auto-orientation support.

However, Sharp's official installation documentation lists the image formats supported by its supplied prebuilt binaries and does not list HEIF/HEIC input among them. The project changelog also records that prebuilt binaries exposed HEIF as AVIF-only in an earlier release. Therefore, adding Sharp alone does not satisfy the approved HEIC/HEIF requirement.

A custom libvips build with libheif integration is required, and its decoder backend must be confirmed. The production image must run an actual HEIC and HEIF fixture through the same installed binaries that will ship. The worker must fail closed if runtime format capability checks do not report the expected HEIF decoder.

Candidate:
- Sharp 0.35.6.
- Custom libvips build, with exact version and source digest still to be selected.
- libheif 1.23.7 minimum candidate, plus a pinned HEVC decoder backend (candidate: libde265).
- Do not include an HEVC encoder in the image pipeline; HEIC/HEIF is input-only and output is WebP.

### libheif security requirement

The upstream libheif release page identifies v1.23.7 as a security release and reports fourteen high-severity fixes. Its security policy states that only the latest release receives security fixes. Recent advisories include CPU-exhaustion and memory-safety issues in crafted HEIF files.

Consequently:
- Reject any candidate below 1.23.7 unless a separately reviewed downstream package proves all relevant fixes are backported.
- Pin the exact libheif source tag/commit and archive checksum.
- Pin and inventory the selected HEVC decoder backend and all transitive codec libraries.
- Preserve default libheif security limits; do not disable strict decoding or raise limits without fixture-based threat review.
- Include malformed, tiled/derived-image and repeated-decode HEIF fixtures in acceptance tests.

### HDR and color

Sharp documents ICC/color-space handling and exposes metadata including gain-map information, but that alone does not establish that the chosen custom libvips/libheif build performs the owner's required HDR-to-SDR tone mapping deterministically.

The implementation must define and test:
- accepted HDR signaling and metadata (including HEIF nclx/ICC and supported gain-map forms);
- the explicit SDR target (sRGB) and tone-mapping operator/parameters;
- orientation before rendition sizing;
- behavior for unsupported/ambiguous HDR metadata (reject rather than silently mis-render);
- output profile policy and removal of GPS/EXIF/XMP/IPTC from published derivatives.

The encrypted source original remains separate and is not rewritten by derivative metadata stripping.

## 3. Video toolchain findings

FFmpeg 9.1 is the latest stable release observed on the official FFmpeg download page (released 2026-11-20). FFmpeg states that releases are cryptographically signed and provides a release-verification procedure. The build must verify the signature before compilation and record the exact source checksum and configure arguments.

FFmpeg documents native H.264 and HEVC decoders. The worker should use only the codecs required by the approved profile and should inspect actual streams with ffprobe before transcoding. The worker must not rely on the filename, client MIME or an MP4 extension.

H.264 output encoder decision:
- `libx264` is technically mature, but FFmpeg documents it as GPL-licensed and requires `--enable-gpl --enable-libx264`. This changes the resulting FFmpeg distribution to GPL and requires legal review of distribution and compliance obligations.
- `libopenh264` is a possible alternative with an FFmpeg wrapper. Its output quality, profile/level, bitrate control, performance and patent/license conditions must be tested and reviewed. It must not be selected solely to avoid GPL obligations.
- Do not use an unreviewed third-party static FFmpeg binary.

The AAC encoder and MP4 muxer must be verified in the final binary. The acceptance test must inspect the output streams with the same ffprobe binary and assert H.264 video, AAC audio, maximum 1280×720, no more than 30 FPS, duration no greater than the input policy, and a playable MP4 container.

## 4. Base image and supply chain

The existing acceptance worker Dockerfile uses a pinned Node 22.23.5 Bookworm slim image digest. That image is acceptance-only and must not be promoted or reused as the production decoder image.

Before a production Dockerfile is committed:
1. Select a currently supported Debian/glibc base image and resolve its full multi-architecture or platform-specific manifest digest.
2. Pin the target architecture explicitly; do not let build hosts silently select different architectures.
3. Pin every source archive, package version and checksum; verify FFmpeg's upstream signature.
4. Build native libraries in a controlled builder stage and copy only runtime libraries, binaries and the worker entrypoint into a minimal non-root runtime stage.
5. Generate an SBOM, scan the final image, record licenses and build provenance, and publish the immutable image digest only after acceptance.
6. Confirm runtime capabilities using `ffmpeg -version`, `ffmpeg -decoders`, `ffmpeg -encoders`, `ffprobe -version`, Sharp/libvips version reporting and real media fixtures.

Do not install unpinned packages from a moving apt repository in the final Docker build. Do not use `latest` tags.

## 5. Required implementation boundaries

The production worker must:
- read exactly one media input from stdin and enforce the input byte ceiling while reading;
- use only generated filenames under the isolated worker scratch directory;
- never access PostgreSQL, Feed encryption keys, object-store credentials or host paths;
- decode and validate the full input, not just headers;
- reject multiple image frames and unsupported codecs/streams;
- produce WebP preview (2048 px long edge, quality 82) and thumbnail (512 px long edge, quality 76);
- tone-map supported HDR HEIC/HEIF inputs to SDR sRGB with deterministic, fixture-tested behavior;
- preserve the source original separately through the existing encrypted host-side object-store flow;
- strip privacy-sensitive metadata from derivatives;
- emit the exact version-1 bounded JSON manifest expected by `feed-worker-supervisor.js`;
- wait for the host copy acknowledgement before exiting successfully.

Video input is MP4 with H.264 or HEVC video and AAC audio, up to 100 MiB, 60 seconds, 1920×1080 and 30 FPS. Output is H.264/AAC MP4 up to 720p. Image input is JPEG/PNG/WebP/HEIC/HEIF up to 20 MiB.

## 6. Decisions still required before implementation can be pinned

1. H.264 encoder: approve the legal review path for GPL libx264, or require a measured OpenH264 candidate with its own licensing/patent review.
2. Select and pin libvips and libde265 versions only after confirming their compatibility with the pinned libheif and Sharp versions.
3. Select a reproducible base-image digest and exact architecture.
4. Define finite production CPU, memory, PID, scratch bytes/inodes, file descriptor and hard wall-clock ceilings from measured fixtures and target deployment capacity.
5. Define original/quarantine retention duration and deletion/backup policy.

## 7. Acceptance gates

This evaluation is not implementation or acceptance. Before Feed activation, require:
- clean reproducible build from pinned sources;
- real JPEG/PNG/WebP/HEIC/HEIF fixtures and H.264/HEVC+AAC MP4 fixtures;
- orientation, ICC, HDR tone mapping and metadata-stripping fixtures;
- malformed, truncated, polyglot and resource-exhaustion fixtures;
- output conformance and independent playback checks;
- exact-SHA CI, Docker/cgroup acceptance and disposable-host worker acceptance;
- SBOM, vulnerability report, license inventory and immutable image digest;
- storage/retention/cleanup and deployment review.

Feed upload and worker production activation remain disabled until every gate is complete and accepted.

## 8. Upstream references

- Sharp releases: https://github.com/lovell/sharp/releases
- Sharp installation and prebuilt binary formats: https://sharp.pixelplumbing.com/install/
- Sharp input metadata: https://sharp.pixelplumbing.com/api-input/
- libheif releases: https://github.com/strukturag/libheif/releases
- libheif security policy: https://github.com/strukturag/libheif/blob/master/SECURITY.md
- libheif advisory GHSA-48p4-gj45-w9v6: https://github.com/strukturag/libheif/security/advisories/GHSA-48p4-gj45-w9v6
- FFmpeg release and signature verification: https://ffmpeg.org/download.html
- FFmpeg codec documentation: https://ffmpeg.org/ffmpeg-codecs.html
- FFmpeg licensing: https://ffmpeg.org/legal.html
