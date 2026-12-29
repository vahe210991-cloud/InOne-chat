# InOne Media Engine — data-flow design

**Status:** proposed; diagrams describe target behavior, not current implementation.

## 1. Component overview

```mermaid
flowchart LR
  CAM[Camera Adapter] --> CORE[Media Core]
  GAL[Gallery Adapter] --> CORE
  FILES[File Adapter] --> CORE
  CORE --> IMG[Image Engine]
  CORE --> VID[Video Engine]
  IMG --> PROFILE[Media Profiles]
  VID --> PROFILE
  PROFILE --> CHAT[MLS Attachment Transport]
  PROFILE --> FEED[Feed Client Intake]
  CHAT --> MLS[Rust / OpenMLS]
  MLS --> SERVER[Ciphertext-only file service]
  FEED --> API[Feed API]
  API --> Q[Encrypted Quarantine]
  Q --> WORKER[Isolated Feed Worker]
  WORKER --> VERIFY[Host-side validation]
  VERIFY --> OUT[Encrypted Feed output store]
```

## 2. Personal Chat sequence

```mermaid
sequenceDiagram
  participant UI as Chat UI
  participant SRC as Camera/Gallery/Files
  participant CORE as Media Core
  participant CODEC as Platform Image/Video Engine
  participant MLS as Rust/OpenMLS
  participant API as File API
  participant RX as Recipient device

  UI->>SRC: Select or capture media
  SRC-->>UI: Opaque source handle
  UI->>CORE: prepare(profile=personal_chat)
  CORE->>CORE: Sniff, validate, reserve bounded scratch
  CORE->>CODEC: Decode/normalize/derive locally
  CODEC-->>CORE: Original + safe preview handles
  CORE-->>UI: Result handles and progress
  UI->>MLS: Send each selected attachment with stable operation ID
  MLS->>MLS: Encrypt bytes; build MLS-protected manifest
  MLS->>API: Upload ciphertext only
  API-->>MLS: File receipt
  MLS->>MLS: Persist exact message/outbox state in SQLCipher
  MLS-->>UI: Accepted operation/event
  RX->>API: Authenticated device-bound ciphertext download
  API-->>RX: Ciphertext
  RX->>MLS: Verify manifest, AEAD tag and hashes; decrypt locally
  MLS-->>RX: Plaintext handle for local display
  UI->>CORE: release result
  CORE->>CORE: Cleanup scratch
```

No Chat plaintext media is sent to a server decoder. The server sees ciphertext and transport metadata only.

## 3. Group Chat sequence

```mermaid
sequenceDiagram
  participant UI as Group Chat UI
  participant CORE as Media Core
  participant MLS as Room MLS client
  participant API as File API
  participant MEMBER as Group member device

  UI->>CORE: Prepare media with group_chat profile
  CORE-->>UI: Verified local handles
  UI->>MLS: Send attachment to exact room ID
  MLS->>MLS: Encrypt file and create room-bound manifest
  MLS->>MLS: Deliver manifest in current MLS room context
  MLS->>API: Upload ciphertext
  API-->>MLS: File receipt
  MLS->>MLS: Persist stable operation/outbox
  Note over MLS: Membership/epoch changes remain governed by OpenMLS.
  MEMBER->>API: Authenticated device-bound download
  API-->>MEMBER: Ciphertext
  MEMBER->>MLS: Verify room/file binding and decrypt
```

Media Core does not inspect or mutate MLS epoch/member state. Transport resolves the correct room client. Tests must cover send/retry/download before and after membership/epoch transitions.

## 4. Feed sequence

```mermaid
sequenceDiagram
  participant UI as Feed UI
  participant CORE as Media Core
  participant API as Feed API
  participant Q as Encrypted quarantine
  participant DB as PostgreSQL job/lease store
  participant SUP as Docker supervisor
  participant W as Decoder worker
  participant OUT as Encrypted output store

  UI->>CORE: Select media; local preflight
  CORE-->>UI: Verified local preview/metadata
  UI->>API: POST /feed/media (bounded streaming upload)
  API->>Q: Encrypt and store original in quarantine
  API->>DB: Persist trusted receipt and durable job
  API-->>UI: Opaque media ID/status
  SUP->>DB: Claim job with fencing lease
  SUP->>Q: Host opens/decrypts bounded source stream
  SUP->>W: Stream input into isolated worker
  W->>W: Decode, inspect and produce derivatives
  W-->>SUP: Bounded manifest and candidate files
  SUP->>SUP: Validate regular files, names, sizes and hashes
  SUP->>OUT: Host encrypts verified derivative streams
  OUT-->>SUP: Read-back verification
  SUP->>DB: READY only under current fencing token
  API-->>UI: Owner-scoped media status
```

The worker never receives Feed encryption keys, PostgreSQL credentials or object-store credentials. Worker output is not trusted until host-side validation and encrypted read-back complete.

## 5. Camera flow

```mermaid
sequenceDiagram
  participant UI
  participant CAM as Native Camera Adapter
  participant OS as Android/iOS camera API
  participant CORE as Media Core
  UI->>CAM: Capture request
  CAM->>OS: Request permission / configure session
  OS-->>CAM: Permission or denial
  CAM->>OS: Capture still or record video
  OS-->>CAM: Temporary file/asset handle
  CAM-->>CORE: Source handle + lifecycle lease
  CORE->>CORE: Validate and process using selected profile
  CORE-->>UI: Result/progress/error
  UI->>CAM: Release capture session
  CORE->>CORE: Delete temporary source/derivatives when released
```

On interruption, backgrounding or process death, the adapter must report whether the capture is complete, recoverable or invalid. A partially written video must never be treated as a valid source.

## 6. Gallery and file flow

```mermaid
sequenceDiagram
  participant UI
  participant PICK as System Picker Adapter
  participant OS as Android Photo Picker / iOS PHPicker / Files
  participant CORE as Media Core
  participant CODEC as Platform Decoder
  UI->>PICK: Choose image/video/file
  PICK->>OS: Request scoped asset access
  OS-->>PICK: URI/asset capability
  PICK-->>CORE: Reopenable source handle
  CORE->>CORE: Verify access and sniff actual content
  CORE->>CODEC: Stream decode/prepare
  CODEC-->>CORE: Bounded output handles
  CORE-->>UI: Result or explicit access/format error
  UI->>CORE: Release
  CORE->>CORE: Cleanup and release OS capability
```

Do not assume a path exists for every picker result. Support stream-only providers and access expiration.

## 7. Error model

Use stable machine-readable categories:
- `source_access_denied`, `source_expired`, `source_unavailable`
- `unsupported_container`, `unsupported_codec`, `malformed_media`
- `media_limit_exceeded`, `decoded_resource_limit_exceeded`
- `color_profile_unsupported`, `hdr_conversion_failed`
- `processing_cancelled`, `processing_timeout`, `resource_exhausted`
- `output_validation_failed`, `temporary_storage_failed`
- `transport_failed`, `transport_retryable`

Do not return native decoder stack traces or sensitive file metadata to user-facing UI. Preserve a redacted diagnostic code and correlation ID.
