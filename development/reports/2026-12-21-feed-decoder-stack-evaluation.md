# Feed decoder stack evaluation (proposal, 2026-12-21)

## Status

**Proposed, not approved.** This document narrows the implementation direction. It does not authorize publishing an image, setting production limits, or enabling uploads.

## Recommendation to evaluate

Use a deliberately small, split media toolchain inside the existing one-job-per-container supervisor:

- **Images:** Sharp backed by libvips, with explicit format allowlisting and decode/re-encode output. Do not preserve source metadata.
- **Video:** FFmpeg with a custom/minimal build containing only the demuxers, decoders, encoders, muxers, and filters required by the approved product formats. Use a fixed argument profile; never accept user-supplied filter graphs, codec names, URLs, paths, or arbitrary FFmpeg arguments.
- **Isolation:** Keep both tools inside the existing digest-pinned, network-disabled, read-only-root worker container. Do not link native media libraries into the public API process.
- **Protocol:** Preserve the current bounded JSON manifest + file-copy acknowledgement protocol expected by `feed-worker-supervisor.js`. The worker emits only bounded artifact metadata; the host validates and streams copied files into the encrypted output store.

This is a candidate architecture, not a final dependency selection. Exact versions, image digest, build flags, and supported input profiles remain unset until security and product review.

## Security requirements

1. Accept only explicit product-approved image/video MIME and container/codec combinations. File extensions and client MIME claims are not trusted.
2. Detect actual media type from decoded content; reject ambiguous, malformed, truncated, polyglot, and unsupported inputs.
3. Re-encode every published image and video rendition. Never copy source metadata or source container streams into published outputs.
4. Strip EXIF, GPS, XMP, IPTC, comments, thumbnails, creation metadata, and other nonessential metadata. Verify output metadata in tests.
5. For video, use explicit stream mapping. Exclude subtitles, attachments, data streams, chapters, and unapproved audio/video streams. Disable network protocols and external references.
6. Enforce finite input bytes, dimensions, pixel count, frame count, duration, output bytes, artifact count, runtime, memory, CPU, PIDs, file descriptors, and scratch-space limits.
7. Do not trust worker-reported dimensions, duration, content type, or hashes. The host validates the manifest and independently hashes/read-backs each stored artifact.
8. No database credentials, encryption keys, chat/MLS mounts, or cloud credentials enter the decoder container.
9. Pin every build input, including base image by digest, OS packages, Sharp/libvips, FFmpeg source/build configuration, and npm lockfile. Produce an SBOM and vulnerability report for the exact image digest.
10. Treat decoder crashes, timeout, OOM, malformed output, cleanup uncertainty, and stale leases as failed jobs. READY remains a fenced server-side operation.

## Required acceptance evidence

- Reproducible image build from pinned inputs.
- SBOM and vulnerability scan tied to the immutable image digest.
- Fixture matrix for every approved format/profile, including malformed, polyglot, truncated, oversized, decompression-bomb, and adversarial metadata cases.
- EXIF/GPS/XMP/IPTC removal tests for images and metadata/stream stripping tests for video.
- Output conformance tests for each required rendition and codec profile.
- Runtime/resource-bound tests and supervisor cleanup verification.
- End-to-end PostgreSQL lease, heartbeat, fencing, READY, crash/retry, and source-cleanup tests.
- Exact-SHA CI and deployment smoke test using the published digest.

## Decisions still required

| Decision | Required owner/input | Current state |
|---|---|---|
| Supported image formats | Product + security | Not approved |
| Supported video containers/codecs | Product + security | Not approved |
| Required rendition variants and quality | Product | Not approved |
| Finite media/resource limits | Product + operations + security | Not approved |
| Exact Sharp/libvips versions | Engineering + security review | Not pinned |
| Exact FFmpeg version and build flags | Engineering + security review | Not pinned |
| Registry and immutable image digest | Operations | Not available |
| Worker UID/GID and volume permissions | Operations | Not approved |

## Explicit non-goals

- No production decoder image is built or published by this proposal.
- No codec, rendition, quality, or resource-limit value is silently selected.
- No acceptance-only worker is repurposed as production.
- No worker is started from API startup.
- `INONE_FEED_UPLOAD_ENABLED` remains false.
- This proposal does not authorize Beta activation.
