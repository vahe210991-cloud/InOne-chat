# Release readiness remediation — 2026-12-27

## Task

Implement the owner's requested release-readiness remediation on a clean branch from current `main`, preserve security invariants, and exclude SMS delivery because no production SMS service exists.

- Repository: `vahe210991-cloud/InOne-chat`
- Base: `main` at `c18d8bb4db2704aac419fe07da5561230f29655f`
- Branch: `fix/release-readiness-remediation-2026-12-27`
- Implementation source checkpoint after recovery-test corrections: `fae5b21dbd6b9e940771666346c566b8dd40f08e`
- Status: IN PROGRESS / NOT ACCEPTED

## Owner scope decision

- Native MLS must be active by default in ordinary Android/iOS builds. The diagnostic opt-out remains explicit.
- SMS has no production provider and is excluded. Do not activate the in-memory SMS sender or build a fake production service.
- Calls and Feed must become operational, but activation must follow implementation of their security and media-processing dependencies. Removing fail-closed gates without replacing the missing protections is not an acceptable fix.

## Changes implemented in this tranche

### MLS default activation

- `mobile/lib/app/inone_mobile_app.dart:99-102`: changed `INONE_MLS_NATIVE_ENABLED` default from false to true.
- Explicit `--dart-define=INONE_MLS_NATIVE_ENABLED=false` remains available for diagnosis.
- `inone-development-archive-0.6.0/engine/test/api-contract.test.js:91-92`: updated the source contract assertion to require the enabled-by-default value.
- Updated `mobile/README.md`, `mobile/API-INTEGRATION.md`, `mobile/API-CONTRACTS-BETA-1.md`, and `development/AI-AGENT-MANDATE.md` to reflect the new owner decision.
- No plaintext, Megolm or other unencrypted fallback was introduced. Existing Rust handoff and protected-storage failure paths remain fail-closed.

**Not yet accepted:** CI/build checks on this exact branch SHA, Android/iOS physical-device runtime, two-device message exchange, SQLCipher restart/recovery, Welcome/Commit, offline retry, ACK ordering, revocation and purge.

### SMS exclusion and recovery behavior

- `inone-development-archive-0.6.0/engine/src/config.js:188`: production configuration rejects `INONE_SMS_ENABLED=true` while the canonical bootstrap has no real SMS provider injection. This prevents the in-memory development sender from being mistaken for delivery.
- `inone-development-archive-0.6.0/engine/src/server.js:4538-4561`: when SMS is unavailable, recovery for legacy accounts with previously verified phone numbers uses the existing email recovery path. The SMS branch is guarded by `smsEnabled`.
- `inone-development-archive-0.6.0/engine/test/config.test.js:100-109`: added configuration regression coverage.
- `inone-development-archive-0.6.0/engine/test/recovery.test.js:439-471`: added a regression test proving email recovery works for a legacy verified-phone account and the memory SMS outbox remains empty.
- `INONE_SMS_ENABLED` remains false by default. No production SMS credentials or service were added.

## Important existing state discovered during remediation

- Calls PR #305 is already merged into current `main`. Its device-scoped call control/signaling, sender-device binding, multi-device answer winner and revoke-time termination must be preserved. The remaining critical gap is cryptographic peer identity and actual DTLS fingerprint binding, not the old account-only control implementation described in historical audit notes.
- The AIRK/RAK/DIK design and F-01 security matrix explicitly require independent review by a qualified cryptographer who did not author the design or implementation. The review brief states a model-generated review is not an acceptable substitute. No such review result is present in the repository.
- The current Calls UI has Answer/Decline controls. The media path is intentionally fail-closed while identity binding is unverified. Simply changing `identityBindingVerified` to true would expose unauthenticated WebRTC media and is not an acceptable remediation.
- Feed has encrypted quarantine, durable jobs, fencing and isolated-worker source, but no accepted production decoder image/digest, final codec/rendition policy, finite production resource limits, storage/retention configuration or real-host production acceptance. The roadmap identifies the existing decoder evidence as test-only.
- Older PR #299 and Feed PR #346 branches are deeply diverged from current `main` (hundreds of commits behind). They must not be merged or copied wholesale. Port only individually reviewed changes with current-main tests.

## Remaining blockers

| ID | Priority | Area | Remaining work |
|---|---|---|---|
| REM-MLS-01 | P0 | MLS | Exact-SHA CI, physical Android/iOS, two-device, persistence/recovery, revocation/purge and security acceptance. |
| REM-CALL-01 | P0 | Calls | Independent AIRK/RAK/DIK cryptographic review; freeze reviewed primitives/encoding/test vectors; implement native non-exportable call signing, signed endpoint transcript, actual SDP/DTLS fingerprint binding, replay/revocation protection and negative/race tests; physical-device acceptance. |
| REM-FEED-01 | P1 | Feed | Select and pin production decoder image; approve supported formats/codecs/renditions and resource limits; wire production worker deployment/storage/retention/cleanup; real-host acceptance; only then enable upload by default. |
| REM-PROVIDER-01 | P1 | Identity | Complete real Google/Apple credential configuration and native callback end-to-end acceptance; no test-stub production fallback. |
| REM-PUSH-01 | P1 | Push | Complete live APNs/FCM credentials, device registration, delivery, tap/deep-link and terminated-state physical-device acceptance. |
| REM-OPS-01 | P1 | Operations | Production deployment, secrets, SMTP/domain, monitoring/alerting, backup/restore rehearsal, rollback, RPO/RTO and dependency failure acceptance. |
| REM-SEC-01 | P1 | Security | Complete adversarial authorization/IDOR/BOLA, account isolation, rate-limit, logging/secret leakage and current-SHA dependency/security checks. |

## Verification

- No local builds or tests were executed. Repository policy requires builds/tests to run in GitHub Actions.
- No exact-SHA Actions result is claimed yet for checkpoint `efca9c4787e0a34bc09e16792c70f611744d47c0`.
- The report and source changes are documentation/code only. No production deployment, secrets, infrastructure or real user data were touched.

## Acceptance

This tranche is **NOT ACCEPTED** until exact-SHA CI is green. The full remediation remains in progress. Calls media must remain fail-closed until the reviewed cryptographic protocol is implemented; Feed upload must remain closed until the real decoder/storage pipeline is production-accepted; SMS remains excluded until a real provider is intentionally added.
## WBS and cumulative progress

- Mapping: Beta 1.0 WBS v1.1 — Frontend Flutter/UI, API↔UI integration, MLS/mobile security/storage, Backend/API/data, QA/CI/E2E and DevOps/release readiness.
- The approved WBS denominator and baseline remain unchanged: Beta 1.0 42% implementation / 31% verification; Beta 2.0 2% / 0%; historical InOne overall 25%. This remediation tranche does not claim any WBS percentage increase because the exact-SHA acceptance gate has not completed.

## Five preceding workstreams reviewed

1. 2026-12-26 behavioral coverage audit of 181 registered user actions.
2. 2026-12-24 Beta 1.0 priority remediation and Feed/Calls/provider boundaries.
3. 2026-12-19 Calls CALL-00 source audit, device-identity proposal and API contract verification.
4. 2026-12-21 Feed production worker lifecycle and decoder-stack evaluation.
5. 2026-11-25 Beta 1.0 supply-chain audit and production operations runbook.

## Five next tasks

1. Finish exact-SHA CI for this PR and correct any failures without weakening checks.
2. Complete Android/iOS physical MLS, two-device, persistence/recovery, revocation and security acceptance.
3. Obtain the independent AIRK/RAK/DIK cryptographic review, then implement and test the Calls native signer and signed DTLS transcript binding.
4. Freeze the Feed media/codec/rendition/resource policy, build and pin the production decoder, and complete worker/storage/retention real-host acceptance.
5. Complete provider OAuth, SMTP, APNs/FCM, backup/restore, monitoring, rollback and security regression acceptance.

## PR state at first opening

- Implementation PR: [#363](https://github.com/vahe210991-cloud/InOne-chat/pull/363), Draft, base `main` at `c18d8bb4db2704aac419fe07da5561230f29655f`.
- Initial PR head: `7a2f8eafc64ca1027d92147d508753f0f98e799f`; subsequent regression-test correction and policy documentation updates moved the head. Always use the live PR head for acceptance.
- Audit PR #362 remains a separate documentation-only audit and is not superseded by this implementation PR.

## Exact-SHA CI correction history

- Initial implementation head `7a2f8eafc64ca1027d92147d508753f0f98e799f`: Node suite found the new recovery test queried the in-memory mailbox by user ID instead of the verified profile email. Corrected the test fixture to use `alice@example.test`.
- Follow-up head `8073bd78dca59d30555159d659a88c47b28d1812`: Node suite then found the six-digit code matcher was over-escaped in the test regex. Corrected the regex to use JavaScript word-boundary/digit patterns.
- Current implementation head before this report update: `fae5b21dbd6b9e940771666346c566b8dd40f08e`. New exact-SHA Actions are running. The two prior failures are test-fixture failures, not product behavior failures; the corrected test is not yet PASS until it runs successfully on the final report SHA.
- Earlier green results do not transfer to later SHAs. All final acceptance must be re-verified on the final PR head.
## Owner-approved Feed codec and media profile — 2026-12-27

The owner approved the Feed ingestion profile after review of HEVC and HEIC support:

- Image inputs: JPEG, PNG, WebP, HEIC and HEIF; maximum 20 MB.
- Video inputs: MP4 with H.264 or H.265/HEVC video and AAC audio; maximum 100 MB, 60 seconds, 1080p and 30 FPS.
- Image derivatives: WebP preview and thumbnail.
- Video playback derivative: H.264 up to 720p with AAC audio. HEVC is accepted only as an input; clients are not required to play HEVC.
- HEIC/HEIF and HEVC are decoded/transcoded inside the isolated ingestion worker. Validate actual container/codec content, not extensions or declared MIME types; preserve orientation and correct color/HDR handling.

This resolves the owner product-policy decision, not production readiness. The pinned decoder image digest and library versions, bounded CPU/memory/time limits, storage/retention/cleanup configuration, worker deployment and real-host acceptance remain blockers. Keep upload/worker production activation closed until all are complete and verified. See docs/continuity/DECISIONS.md for the canonical decision.


## Feed decoder policy enforcement — 2026-12-27

A dedicated follow-up branch `feat/feed-production-decoder-profile-2026-12-27` was created from the current remediation checkpoint. This is a policy/contract enforcement slice, not a production decoder implementation.

Implemented in this slice:

- Canonical detected input allowlist is now JPEG, PNG, WebP, HEIC and HEIF for images; MP4 for video.
- Image input is bounded to 20 MiB and requires a single frame. Animated GIF/AVIF and arbitrary image formats are rejected.
- MP4 video requires a decoder-reported `videoCodec` of `h264` or `hevc` and `audioCodec` of `aac`; missing or unsupported codec metadata is rejected.
- Video hard ceilings are enforced independently of looser deployment values: 100 MiB input, 60 seconds, 30 FPS, and maximum 1920×1080 bounds in either landscape or portrait orientation.
- Published derivatives are restricted to WebP for images and MP4 for video. The worker manifest bridge rejects image/video output MIME mismatches.
- Added policy tests for HEIC/HEIF, rejected AVIF/GIF, H.264/HEVC acceptance, AAC enforcement, and size/duration/resolution ceilings; added supervised-manifest tests for HEIC/HEIF and normalized WebP outputs.

Not implemented or accepted in this slice:

- Actual HEIC/HEIF or HEVC decoding/transcoding worker binary and production Docker image.
- Exact Sharp/libvips and FFmpeg versions/build flags, dependency lock/SBOM, immutable production image digest and vulnerability report.
- Image rendition details are now owner-approved: WebP preview 2048 px / quality 82; WebP thumbnail 512 px / quality 76; HDR HEIC/HEIF tone-mapped to SDR; encrypted source original retained separately; published derivatives strip privacy-sensitive metadata.
- Production worker resource limits, storage/retention/cleanup settings, deployment manifest and real-host acceptance.

Feed upload and worker production activation remain fail-closed. The acceptance-only worker is not reused or published. No SMS, Calls, MLS, API upload, storage, production infrastructure or secrets were changed in this slice.

### WBS

Beta 1.0 WBS v1.1 denominator and baseline remain unchanged: 42% implementation / 31% verification. Beta 2.0 remains 2% / 0%. No progress increase is claimed; exact-SHA CI has not yet run on this branch's final head.

### Five preceding workstreams reviewed

1. 2026-12-26 behavioral coverage audit of 181 registered user actions.
2. 2026-12-24 Beta 1.0 priority remediation and Feed/Calls/provider boundaries.
3. 2026-12-19 Calls CALL-00 source audit and identity protocol design.
4. 2026-12-21 Feed production worker lifecycle and decoder-stack evaluation.
5. 2026-11-25 Beta 1.0 supply-chain audit and production operations runbook.

### Five next tasks

1. Obtain owner approval for exact image preview and thumbnail dimensions/quality/metadata policy; no defaults are inferred.
2. Complete engineering/security selection and pinning of Sharp/libvips, FFmpeg, HEIF decoder dependencies, base image and build flags.
3. Implement the production-only worker entrypoint and Docker image against the supervisor's stdin/manifest/copy-ack protocol.
4. Add real media fixture tests for JPEG/PNG/WebP/HEIC/HEIF, H.264/HEVC MP4, malformed/polyglot/truncated files, HDR/orientation, metadata stripping, resource exhaustion and output conformance.
5. Produce immutable image digest, SBOM/vulnerability evidence, then complete Docker/PostgreSQL and disposable-host acceptance before any production activation.

## Feed image rendition and HDR policy — owner-approved 2026-12-27

The owner approved:

- Preview: WebP, maximum long edge 2048 px, quality 82.
- Thumbnail: WebP, maximum long edge 512 px, quality 76.
- HDR HEIC/HEIF: deterministic tone mapping to SDR before WebP derivative generation, preserving correct orientation and color interpretation.
- Retain the uploaded original separately in encrypted Feed storage. Published derivatives must strip privacy-sensitive metadata, including GPS/location metadata.

The approval does not select or pin Sharp/libvips, FFmpeg, libheif, the base image, build flags or immutable image digest. It does not set production CPU/memory/time/scratch limits or storage retention duration. Those remain explicit engineering/security/operations decisions; do not infer them from rendition approval.

### Next implementation stage

1. Evaluate and pin a reproducible worker base image and exact decoder toolchain (Sharp/libvips with HEIF support; FFmpeg/ffprobe with H.264, HEVC and AAC support; libheif and codec build configuration). Record provenance, licenses, architecture, SBOM and current vulnerability evidence.
2. Implement a production-only worker image and entrypoint that reads one bounded media stream from stdin, validates actual content, writes only server-approved derivatives in the worker scratch area, emits the supervisor's bounded JSON manifest, and waits for copy acknowledgement. Do not reuse the acceptance worker.
3. Add deterministic fixtures for orientation, ICC/color profiles, HDR tone mapping, GPS/EXIF stripping, HEIC/HEIF, H.264/HEVC+AAC, malformed/polyglot/truncated media, and resource exhaustion.
4. Run exact-SHA CI and isolated Docker acceptance. Then determine finite production resource ceilings and retention/deployment settings from measured workloads and threat review. Keep Feed disabled until all gates pass.


Toolchain evaluation: `development/reports/2026-12-27-feed-decoder-toolchain-evaluation.md`. This is a candidate assessment, not a pinned or accepted build.
