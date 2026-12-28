# InOne Media Engine — release readiness

**Audited main:** `c18d8bb4db2704aac419fe07da5561230f29655f`  
**Status:** NOT READY — architecture and implementation acceptance outstanding.

## 1. Current disposition

| Area | Status | Evidence |
|---|---|---|
| Existing MLS attachment crypto | Source implementation present | AES-256-GCM manifest v1 and attachment integration tests |
| MLS attachment runtime | Gated | `INONE_MLS_NATIVE_ENABLED=false` by default in ordinary builds |
| Multi-file media selection | Not implemented in chat picker | `allowMultiple: false` |
| Large-file streaming | Not implemented in current Dart/Rust attachment API | `withData: true`, `Uint8List` / `Vec<u8>` |
| Shared Media Core | Not found | No common job/source/result API in inspected source |
| Image decode/encode | Not accepted | No production codec implementation or fixture evidence found |
| HEIC/HEIF/HDR | Not accepted | PR #364 is Draft policy/toolchain work, not decoder implementation |
| Video H.264/HEVC/AAC | Not accepted | No accepted client or server production file decoder/encoder |
| OpenH264 | FAIL / experiment only | PR #365 exact-head smoke assertion failed |
| Camera | Not accepted | UI tile only; no confirmed capture adapter/permissions |
| Gallery/Photos | Partial source selection only | file_picker found; platform asset adapter not confirmed |
| Feed API/post lifecycle | Source implementation present | Existing server routes, stores, tests and mobile read path |
| Feed media worker | Infrastructure present, decoder absent | Supervisor/adapter/runtime exist; no accepted production decoder image |
| Feed upload | Disabled by default | Config and .env example set false |
| Web media | Not established | No Web bridge/source/runtime acceptance |

## 2. Required checks before release

### Flutter/Dart
- `flutter analyze`
- Dart unit/widget tests
- Android and iOS generated native builds
- camera/gallery permission and lifecycle tests
- source URI expiry and streaming tests
- real-device image/video codec matrix

### Rust/MLS
- `cargo test` for MLS client and attachment crypto
- attachment v1 compatibility tests
- ciphertext-only server and authenticated download tests
- idempotent retry, outbox restart, membership/epoch and revoked-device tests
- memory/zeroization and large-file tests

### Linux Feed
- Engine unit and PostgreSQL integration suites
- real Docker/cgroup v2 worker acceptance
- exact pinned decoder image and signature/provenance
- HEIC/HEIF/HDR and MP4 H.264/HEVC/AAC fixtures
- independent decode of outputs
- encrypted object read-back and stale lease/READY fencing
- cleanup after crash, cancellation, ambiguous publication and worker failure

### Supply chain/security
- SBOM for every shipped binary/image
- source signature/checksum verification
- transitive license and patent review
- current CVE scan on exact shipped artifacts
- reproducible build and immutable digest
- no plaintext media in logs/crash reports/backups
- finite CPU/RAM/PID/scratch/time budgets

## 3. Required fixtures

Images:
- JPEG, PNG, WebP, HEIC, HEIF;
- portrait EXIF orientations;
- ICC profile variants;
- HDR/gain-map and SDR;
- malformed/truncated and misleading extensions;
- large pixel dimensions, excessive frames and hostile metadata.

Video:
- MP4 H.264/AAC;
- MP4 HEVC/AAC;
- rotated video;
- variable frame rate and audio synchronization;
- unsupported profile/level, extra streams and corrupt/truncated MP4;
- duration/resolution/FPS/size boundary cases.

Transport/security:
- ciphertext tamper, wrong file/room binding, wrong device, revoked membership;
- retry after uncertain upload, process death and stale epoch;
- temporary plaintext cleanup and no-log assertions.

## 4. Release blockers

1. Owner approval of architecture and API contracts.
2. Shared Media Core implementation and resource manager.
3. Accepted Android/iOS image/video backends.
4. Real Camera and Gallery integrations.
5. A reviewed large-file strategy for current buffer-based MLS v1.
6. Feed production decoder build and real fixture acceptance.
7. OpenH264 pass or separately approved alternative; no automatic libx264 fallback.
8. Updated main Feed format policy after PR #364 review.
9. All required CI checks green on exact final SHA.
10. Device-level and worker-level security acceptance.

## 5. Explicit non-claims

- No production deployment was performed.
- Feed upload was not enabled.
- No PR was merged.
- No production codec binary was approved.
- No physical Android/iOS camera or media decoder acceptance was performed by this audit.
- Successful source inspection is not proof of real decoding or encoding.
