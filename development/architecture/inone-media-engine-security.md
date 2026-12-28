# InOne Media Engine — security model

**Status:** proposed security baseline; requires owner/security review before implementation.

## 1. Trust boundaries

1. Camera/Gallery/Files provide untrusted source bytes and untrusted metadata.
2. Media Core validates content and resource budgets but is not a security sandbox by itself.
3. Platform decoder libraries are complex attack surfaces; isolate work where the OS/platform permits and impose hard resource ceilings.
4. MLS transport is a separate cryptographic boundary. It must remain responsible for Chat encryption, manifest delivery and authenticated download.
5. Feed server-side decoding is permitted only for Feed and only inside the isolated worker boundary.
6. Feed host adapters, not the worker, own encryption keys, object stores and database/lease authority.

## 2. Chat E2EE invariants

- Chat source bytes and derivatives are prepared on the sending device.
- Chat plaintext must never be submitted to Feed worker, shared backend transcoder or ordinary server logs.
- The current MLS manifest v1 remains inside the MLS-encrypted message.
- Per-file AES-256-GCM key and nonce remain protected by the MLS manifest.
- Room-bound AAD, file/room identity binding, ciphertext/plaintext hashes and AEAD verification remain mandatory.
- The server receives ciphertext, not plaintext media.
- Downloads remain authenticated and device-bound.
- SQLCipher remains the durable native session/outbox store; platform-protected key storage remains unchanged.
- Stable attachment operation IDs and exact ciphertext retry behavior remain unchanged.
- No plaintext fallback when native MLS is disabled/unavailable.

A Media Core profile must not receive MLS keys or mutate membership/epoch. It returns file handles to the existing transport.

## 3. Temporary plaintext and memory

Transport encryption does not protect temporary plaintext files or Dart/native memory before encryption.

Current code reads chat picker bytes into Dart memory (`withData: true`) and sends a `Uint8List` through FFI as Rust `Vec<u8>`. Rust wraps its owned vector in `Zeroizing`, but this does not prove every Dart/FFI/runtime copy is wiped.

Target requirements:
- avoid full-file materialization for large media;
- use app-private scratch with restrictive permissions;
- encrypt scratch at rest if it must survive process death;
- never put plaintext scratch in shared/public cache or backup;
- explicit owner/lease and cleanup on success, failure, cancel, crash recovery, logout and revocation;
- do not claim guaranteed zeroization of managed-language copies;
- keep plaintext filenames, source paths and metadata out of logs/crash reports.

## 4. Parser and decompression attack controls

Validate actual file content, not extension or client MIME. Required controls:
- compressed input byte limit;
- pixel count, dimensions and decoded buffer budget;
- image frame count and animation policy;
- video duration, resolution, frame rate, stream count and decoded frame budget;
- maximum metadata size and nesting;
- bounded CPU, memory, PID, file descriptors, scratch bytes/inodes and wall-clock;
- reject malformed, truncated, polyglot and unsupported containers;
- reject unexpected extra streams and invalid codec/profile combinations;
- output signature and full independent decode validation;
- no-follow file opens and regular-file checks;
- random internal filenames and flat worker output manifest;
- cancellation propagation and hard process termination;
- cleanup failure must block READY/publication.

## 5. Metadata and color privacy

For published Feed derivatives:
- remove GPS/EXIF/XMP/IPTC and other privacy-sensitive metadata;
- apply orientation before output dimensions are computed;
- normalize output color profile to the explicitly approved target;
- test ICC and HDR tone mapping against real fixtures;
- preserve encrypted original separately; never rewrite original as a derivative.

For Chat, do not silently strip or rewrite the original. Derivative metadata policy is local and profile-specific; the user-visible behavior must be explicit.

## 6. Feed worker security

- Quarantine and output stores remain separate and encrypted with separate keyrings.
- Feed storage roots must be disjoint from Chat files.
- Worker image must be pinned by immutable SHA-256 digest.
- Worker runs non-root with finite cgroup v2 CPU/memory/PID limits, tmpfs scratch, bounded descriptors and deadline.
- Worker receives only a single input stream and bounded metadata.
- Worker has no DB, encryption key, object-store credential or host filesystem access.
- Host validates manifest schema, filenames, regular-file status, link count, byte length and SHA-256.
- Host streams output into encrypted output storage and verifies read-back.
- PostgreSQL lease/fencing token must still be current at READY finalization.
- Failure to confirm worker cleanup or current fencing token prevents READY.
- Feed upload remains default-disabled.

## 7. MLS epoch and membership

Attachment manifest delivery is governed by the exact MLS room client. Media Core must not cache room keys, reuse group keys across rooms or infer authorization from UI state. Regression coverage must test membership removal, epoch transition, revoked device, stale retry and download authorization.

## 8. Security acceptance tests

- corrupt and misleading-extension fixtures;
- malformed HEIC/HEIF and MP4;
- decompression bombs, oversized pixel dimensions, extreme frame counts;
- malicious metadata and path-like filenames;
- symlink/hardlink/path traversal attempts;
- source URI expiration and permission revocation mid-job;
- cancellation and process kill during every pipeline phase;
- memory/scratch exhaustion and timeout;
- plaintext absence from server-side Chat requests, logs and worker inputs;
- ciphertext tamper, wrong room/file manifest, wrong device and wrong epoch;
- outbox retry/restart and duplicate delivery;
- Feed stale lease, worker crash, cleanup failure and READY race.

Security review is not complete until tests run on exact PR head and device/worker acceptance evidence is attached.
