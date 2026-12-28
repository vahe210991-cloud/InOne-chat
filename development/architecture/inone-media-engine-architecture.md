# InOne Media Engine — target architecture

**Status:** proposed architecture for owner review  
**Baseline:** main `c18d8bb4db2704aac419fe07da5561230f29655f`  
**Implementation status:** not started by this audit.

## 1. Architectural decision

Build one logical InOne Media Engine with a stable cross-platform contract, shared policy/orchestration and separate platform implementations. It is not one universal codec binary and it is not one storage/transport model.

- Camera, Gallery and Files are source adapters.
- Media Core owns jobs, limits, cancellation, progress, resource budgets, temporary artifacts and normalized results.
- Image Engine and Video Engine own content operations through platform-specific backends.
- Media Profiles express Personal Chat, Group Chat and Feed requirements.
- MLS Attachment Transport remains the protected Chat transport.
- Feed retains its dedicated quarantine, encrypted stores, API, worker supervisor and publication lifecycle.

## 2. Component boundaries

### Media Sources

- Camera Adapter: capture stills/video, permission/lifecycle recovery, hand off a file/URI handle.
- Gallery Adapter: system photo/video picker, MediaStore/PHPicker asset access and scoped permissions.
- File Adapter: file picker and filesystem sources.
- Adapters return a capability-bearing source handle. They do not decode or transcode.

### Media Core

Responsibilities:
- typed API and job identity;
- content sniffing and verified media classification;
- profile policy validation;
- asynchronous job lifecycle;
- progress, cancellation and bounded concurrency;
- CPU, memory, pixel/frame/duration and wall-clock limits;
- scratch allocation and deterministic cleanup;
- error taxonomy and retry classification;
- output manifest and processing-version metadata.

Media Core must not know Feed post business rules, room membership, MLS keys or publication permissions.

### Image Engine

Operations:
- decode JPEG/PNG/WebP/HEIC/HEIF;
- apply orientation before sizing;
- inspect and normalize ICC/color space;
- explicit HDR-to-SDR conversion where profile requires it;
- preview/thumbnail creation;
- safe derivative encoding and metadata stripping;
- validate actual output signature and dimensions.

Animated/multi-frame images must be explicitly rejected or handled under a separate bounded animation profile. They must not silently enter the still-image path.

### Video Engine

Operations:
- inspect actual container and elementary streams;
- decode H.264/AVC and H.265/HEVC;
- validate AAC audio where required;
- resize, FPS cap and transcode;
- preserve audio/video timestamps and synchronization;
- handle rotation metadata;
- extract poster frame;
- explicit HDR/SDR policy;
- independently inspect and decode outputs.

### Media Profiles

- `personal_chat`: preserve original where possible; local safe preview; optional local derivatives; E2EE before upload.
- `group_chat`: same processing contract as personal chat, with the exact target MLS room context used only by the transport.
- `feed`: client-side preflight plus the existing server-side Feed quarantine/isolated-worker pipeline. Feed-specific server processing remains separate from Chat.

Profiles are policy objects, not separate engines.

## 3. Runtime placement

| Capability | Android | iOS | Linux Feed worker | Web |
|---|---|---|---|---|
| Image decode | Android ImageDecoder/Bitmap and platform-supported HEIF path | ImageIO/CoreImage and platform-supported HEIF path | Custom pinned libvips/Sharp + libheif candidate | Not established |
| Video decode/encode | MediaExtractor/MediaCodec | AVFoundation/VideoToolbox | FFmpeg candidate | Not established |
| Camera | CameraX/native camera adapter or validated Flutter wrapper | AVFoundation capture adapter or validated Flutter wrapper | N/A | Separate browser permission/capture design |
| Gallery | Android Photo Picker/MediaStore | PHPicker/Photos | N/A | Separate browser picker |
| MLS crypto/transport | Existing Rust/OpenMLS | Existing Rust/OpenMLS | Never for Chat media | Not established |

The same API contract may be implemented by different native backends. Hardware acceleration is capability-detected, not assumed. A deterministic software fallback is allowed only when explicitly configured and within resource budgets; it must not silently change the approved output profile.

## 4. Proposed API contract

The exact Dart types should be finalized in the first implementation PR. Conceptual shape:

```dart
abstract interface class InOneMediaEngine {
  Future<MediaJob> prepare({
    required MediaSource source,
    required MediaProfile profile,
    MediaPreparationOptions options,
  });

  Stream<MediaJobEvent> watch(String jobId);
  Future<void> cancel(String jobId);
  Future<void> release(String resultId);
}
```

Conceptual source:
- opaque source ID;
- platform URI/path or reopenable stream factory;
- declared filename/MIME/size as untrusted hints;
- access capability and expiry/lifecycle ownership.

Conceptual result:
- verified kind and detected content type;
- original handle and zero or more derivative handles;
- byte length, SHA-256, dimensions, duration, codec/profile/color metadata;
- processing implementation/version;
- explicit cleanup/release token.

Do not expose a required `Uint8List` contract for full media. Use reopenable handles and bounded streams. Any platform URI must remain valid for the operation lifetime and must be revalidated when opened.

## 5. Resource and temporary-file model

- Each job receives an isolated random scratch directory under app-private storage.
- No user-provided filename becomes a filesystem path.
- No-follow file opens; reject symlinks, hardlinks where relevant, non-regular files and path traversal.
- Stream source bytes with an enforced byte ceiling.
- Enforce decoded pixel/frame budgets before allocating large output buffers where the backend permits.
- Use bounded worker concurrency and one cancellation signal across decode, encode and write.
- Results are owned by an explicit result handle. Caller must release it.
- Cleanup on success, failure, cancel, app restart, logout and revoked-session cleanup.
- Never log filenames containing private information, source bytes, EXIF, key material or media payloads.

## 6. Integration boundaries

### Chat

Media Core returns local file handles. The existing MLS transport encrypts each attachment and sends the MLS-protected manifest. Multiple selected files may be submitted as multiple stable-ID attachment operations and grouped in UI; this does not require changing the v1 attachment manifest merely to support multi-select.

The current v1 transport is byte-buffer based. Large-file streaming requires a separately designed, versioned protocol/transport extension. Do not silently change manifest v1 or claim that current transport is streaming.

### Feed

Media Core may provide client-side preview/preflight. Server Feed intake continues to store the original in its dedicated encrypted quarantine store. The accepted isolated worker receives a bounded input stream and produces derivatives. Host-side adapters verify artifacts and encrypt them into the separate output store. The worker must not receive Feed keys, database credentials or object-store credentials.

## 7. Non-goals

- No common Chat/Feed object store.
- No server decoder for E2EE Chat.
- No business logic inside Media Core.
- No direct camera-to-MLS or gallery-to-Feed bypass.
- No automatic use of libx264.
- No automatic promotion of the acceptance worker image.
- No assumption that Web or desktop media paths are supported.

## 8. Acceptance conditions

Architecture is accepted only when source ownership, file-handle lifetime, cancellation, temporary plaintext exposure, Chat protocol limits, profile output formats, platform minimums, worker trust boundary and failure semantics are documented and reviewed.
