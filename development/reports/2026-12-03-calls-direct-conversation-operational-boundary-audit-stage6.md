# DirectConversation operational and CI/privacy audit — stage 6

**Date:** 2026-12-03  
**Status:** repository-level static audit completed; DC-07 remains OPEN  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Canonical main SHA revalidated:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`  
**Documentation branch before this report:** `docs/calls-beta1-wbs-identity-control-2026-12-03` at `906784ab0865edbadce787715631feac99079e46`  
**Scope:** GitHub Actions, retained artifacts, CI logs, backup/deployment evidence, support/export and crash/telemetry inventory, canonical Rust↔Dart FFI surface  
**Changes:** documentation only; no production code, workflow, dependency, secret, infrastructure or deployment changes

## 1. Executive summary

Stage 6 extends the stage-5 operational/native-boundary review. The repository inspection found no committed production cloud-backup/PITR configuration, no infrastructure-as-code deployment definition, no dedicated support-export implementation and no dedicated third-party crash-reporting/analytics SDK in the checked canonical manifests. These are repository-scope observations only: actual cloud accounts, provider consoles, secret stores, production logging destinations, GitHub organization settings and operator-owned infrastructure are not visible in this source audit.

The most important new findings are:

1. **CI artifacts are a material retained-data surface.** GitHub currently reports 16,792 retained Actions artifacts for the repository. Several workflows upload test logs, RustSec reports, SBOMs, generated bridge outputs and compiled mobile applications. Some explicitly retain artifacts for 14 days; the generated FRB artifact observed in the live artifact inventory remained available for about 90 days. Artifact contents and repository/organization-wide log-retention settings were not exhaustively inspected.
2. **Verbose CI diagnostics need an explicit privacy contract.** The iOS workflow sets `RUST_BACKTRACE=full`, `RUST_LOG=debug` and invokes verbose Flutter builds. This is not evidence that current logs disclose a DirectConversation backing ID, but it creates a high-risk sink for future diagnostics if room IDs, GroupIDs, account pairs or payloads enter debug output.
3. **A crypto dependency audit is failing on the current PR head.** The exact-SHA RustSec job reports `RUSTSEC-2026-0620` for `curve25519-dalek 5.0.0` in all five committed Cargo lockfiles checked. The advisory title is “Scalar Multiplication Arithmetic Bug in AVX-512 Backend”; the audit database lists `>=5.1.0` as patched. The lockfiles also report `proc-macro-error2 2.0.1` as unmaintained and yanked `pin-project-lite 0.2.18` / `sha2 0.11.2` packages. The precise runtime exposure of the AVX-512 code path is not established here.
4. **The Node dependency audit is also failing.** `npm audit --audit-level=high` reports `websocket-driver 0.7.5` (range `<=0.8.1`) with multiple denial-of-service advisories. The lockfile shows it transitively under `faye-websocket 0.11.4`, itself used by `@firebase/database 1.1.5`. Production reachability and whether the affected code path is used by the deployed backend require a separate dependency-path and runtime review.
5. **The documented backup limitations remain unresolved.** Canonical runbook explicitly says external storage, encryption, WAL/PITR, backup monitoring and cross-store snapshot consistency are production blockers. The checked repository contains only a development Docker Compose profile, not proof of production cloud configuration.

These findings do not close DC-07 and do not authorize dependency updates or production changes.

## 2. Repository and infrastructure inventory

The recursive canonical-main tree contained 1,192 paths. Relevant operational files are concentrated in canonical Engine B:

- `inone-development-archive-0.6.0/engine/BACKUP.md`
- `inone-development-archive-0.6.0/engine/DEPLOY.md`
- `inone-development-archive-0.6.0/engine/scripts/backup-db.sh`
- `inone-development-archive-0.6.0/engine/scripts/restore-db.sh`
- `inone-development-archive-0.6.0/engine/scripts/verify-restore.mjs`
- `inone-development-archive-0.6.0/engine/src/logger.js`
- `.github/workflows/*`

No Terraform, Kubernetes/Helm, cloud object-store policy, WAL archive job, PITR configuration, cloud backup lifecycle policy or production deployment manifest was found in the checked tree. Engine B `docker-compose.yml` explicitly identifies itself as development-only. `DEPLOY.md` documents environment variables and production operator requirements, not an actual deployed environment.

The canonical `mobile/pubspec.yaml` includes Firebase Core/Messaging, secure storage and the Rust bridge, but no dedicated Sentry, Crashlytics or Firebase Analytics package. The canonical Engine B `package.json` includes Firebase Admin for push delivery but no dedicated telemetry/crash-reporting service dependency. This does not rule out native OS crash collection, GitHub-side diagnostics, external provider configuration or telemetry in an unreviewed service.

No dedicated support-export or user-data export tool was identified by the repository path inventory. This is not proof that no manual support process, external console export or operator script exists outside Git.

## 3. Backup, restore and deletion implications

The canonical backup scripts and runbook confirm:

- PostgreSQL is exported as a custom-format full dump with a SHA-256 sidecar.
- If `FILES_DIR` is configured, its tar.gz archive is created in a separate operation. The DB and file archives do not represent one atomic cross-store snapshot.
- The script keeps the newest N archives per type; default `BACKUP_KEEP=14` is a count, not a calendar retention period.
- Archives are unencrypted unless the operator separately configures encryption.
- SHA-256 sidecars detect accidental corruption but do not authenticate archive origin against an actor able to replace both archive and checksum.
- Restore validates checksums, archive paths/types and an empty target; PostgreSQL restore is transactional. File objects are staged and published before the DB restore, with cleanup on ordinary failure, but a process/host crash between those operations is not a coordinated cross-store transaction.
- `verify-restore.mjs` compares table names, row counts and migration versions. It does not verify DirectConversation pair invariants, private MLS mapping integrity, Welcome/epoch/device state, account-deletion tombstones, ciphertext readability or cross-store object references.

**DirectConversation requirement:** before launch, the owner/operator must define the backup threat model, encryption-at-rest-before-transfer, separate key custody, off-host replication, WAL/PITR window, retention expiry, restore semantics and crypto-erasure/deletion behavior across every backup generation. A primary-row deletion cannot be represented as complete erasure while older dumps, WAL, snapshots or replicas remain recoverable.

Direct attachments remain disabled until DB/object snapshot consistency and a separate per-conversation object policy exist.

## 4. GitHub Actions logs and artifacts

### 4.1 Live artifact inventory

The repository Actions artifacts endpoint returned `total_count=16792` at inspection time. This is the count of currently retained artifact records returned by GitHub, not the number of artifacts for one PR or one workflow.

Observed artifact classes include:

- Backend Node and PostgreSQL test logs/toolchain metadata.
- Room-list regression evidence.
- Rust bridge and OpenMLS client test logs.
- RustSec JSON reports and resolved dependency-graph text.
- Source SBOM (SPDX JSON) and provenance.
- Generated Flutter Rust Bridge outputs.
- Compiled iOS simulator/device preview applications.

Explicit `retention-days: 14` is present in several workflows, including the P0 evidence workflow, iOS preview upload and selected prototype/devcontainer workflows. A generated FRB artifact observed in the live inventory had an expiry roughly 90 days after creation; the workflow does not override retention for that upload, so the repository default applied at that time. The exact organization-wide Actions log-retention setting was not available from this source inspection.

Artifacts are privileged build/release evidence, not a suitable location for production conversation data, user identifiers or MLS backing IDs. Future tests must use synthetic fixtures and scrubbed diagnostics only. Artifact naming, paths, retention and download permissions should be reviewed as part of the production data-retention policy.

### 4.2 Verbose diagnostics

The iOS validation workflow uses `RUST_BACKTRACE=full`, `RUST_LOG=debug` and `flutter build ... --verbose` for diagnostic builds. Other CI workflows retain stdout/stderr test logs and audit JSON.

No inspected evidence proves that current CI output contains a live DirectConversation backing ID. However, the stage-5 finding remains: the generic logger accepts arbitrary fields and current FFI diagnostics expose raw MLS IDs to Dart. A future call path could accidentally place those identifiers into test failure text, panic context, debug output or uploaded artifacts.

Required controls:

- Never log `mls_room_id`, MLS GroupID, raw `room_id`, participant pair, message/event content, SDP/ICE, tokens, key material or push tokens.
- Use allowlisted event codes and bounded scalar metadata only.
- If correlation is needed, use a keyed, non-reversible, environment-scoped diagnostic token, not a stable raw identifier or plain hash.
- Test logs and CI artifacts must use synthetic identifiers and must be checked by static/API contract gates.
- Production diagnostics must be separately configured from debug CI output; no debug logging level should be enabled in production by default.

## 5. Exact-SHA Actions result observed on PR #212

The documentation PR head `906784ab0865edbadce787715631feac99079e46` automatically triggered workflow run [#47152941784](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/47152941784). This run was generated by the existing PR workflow configuration; no tests were manually launched as part of stage 6.

Eight jobs completed:

| Job | Result |
|---|---|
| Rust format | PASS |
| OpenMLS client check and tests | PASS |
| Rust bridge check and tests | PASS |
| Backend Node suite | FAIL before Node tests |
| Source SBOM | PASS |
| RustSec advisory audit | FAIL |
| PostgreSQL integration suite | PASS |
| P0 room-list regression | PASS |

Backend Node tests were **skipped** because the preceding dependency audit failed. The log reports `websocket-driver 0.7.5` with multiple DoS advisories (including malformed handshake, crafted frames and memory exhaustion). It is a transitive lockfile dependency under `faye-websocket` / `@firebase/database`; actual production reachability is not yet established.

The RustSec job audited all five tracked Cargo lockfiles. Each reported `curve25519-dalek 5.0.0` with `RUSTSEC-2026-0620`; the advisory lists `>=5.1.0` as patched. The JSON evidence also reports unmaintained `proc-macro-error2 2.0.1` and yanked packages `pin-project-lite 0.2.18` and `sha2 0.11.2`. Do not blindly run `cargo update`: the affected dependency participates in the cryptographic stack and needs a compatibility/security review, lockfile ownership decision and exact-SHA regression plan.

**CI conclusion:** the run is not green. The successful Rust client/bridge and PostgreSQL jobs do not override the two security-audit failures. No claim of Calls readiness or E2EE verification follows from this run.

## 6. Rust↔Dart FFI v2 contract: required design

The canonical `mobile/rust/src/api/session.rs` confirms that the current public FFI surface is room-ID-centric. DirectConversation cannot be made private by adding only a Dart repository.

### DirectConversation public API

All DirectConversation-scoped FFI calls must accept `conversation_id` and never accept a client-supplied backing `mls_room_id`:

- Open/resume a conversation session using authenticated account/device context.
- Sync and pending-inbox retrieval.
- History retrieval.
- Send text, retry by stable client operation ID, enqueue text.
- Outbox read/retry/flush.
- Attachment operations only after a separate direct-file policy is approved.
- Epoch/recovery status and quarantine diagnostics.
- Device-scoped MLS Welcome/removal status and recovery actions.
- Local conversation listing and local metadata lookup.

The native encrypted store owns the verified mapping `conversation_id -> private MLS GroupID`. The server-authorized resolver must bind the mapping to account, device, status and the immutable participant pair. Unknown, stale, closed or mismatched mapping must fail closed.

### DirectConversation DTO rules

- Incoming Text/Attachment/Unreadable DTOs expose `conversation_id`, event ID and only the fields required by the UI; never expose backing `room_id`.
- Sync, pending inbox, history, outbox, epoch and recovery JSON must not contain the private MLS ID in keys, values, error strings or nested diagnostic fields.
- Welcome/removal transport stays inside the native MLS boundary; Dart receives only public conversation identity and safe state.
- `local_room_ids()` must remain group-only with explicit semantics or be replaced by typed opaque local identities. It must never return direct backing IDs to a general Flutter caller.
- Group APIs may retain their existing room-ID contract for compatibility, but the DirectConversation path must be separate and explicitly typed. Do not infer DirectConversation from a two-member MLS group or from an unknown local MLS ID.
- No FFI method should accept a free-form `room_id` when invoked for a DirectConversation. The native resolver, not Flutter, chooses the backing group.

### Static contract checks required before enabling the feature

1. Enumerate generated FRB bindings and Dart adapters; assert no DirectConversation DTO contains `room_id`, `mls_room_id` or GroupID.
2. Assert direct send/sync/history/outbox/recovery/epoch/Welcome/removal methods accept `conversation_id` only.
3. Inject synthetic backing IDs in unit fixtures and assert they never serialize to Dart, navigation, push, logs, exceptions or analytics.
4. Assert the group legacy API remains functional and cannot be used to resolve a DirectConversation backing room.
5. Verify missing/stale mapping behavior for cold start, offline mode, account switch, device revoke and restore.

These are design and acceptance requirements, not implemented or tested in this stage.

## 7. Support, export, crash and platform diagnostics: evidence limits

- No support-export or user-data-export implementation was identified in the checked repository path inventory.
- No dedicated crash analytics or analytics SDK was found in the canonical Flutter/Engine B dependency manifests inspected.
- No dedicated telemetry backend or infrastructure-as-code deployment definition was found in the checked tree.
- GitHub Actions retains logs/artifacts independently of the application logger.
- Native OS crash reporting, Apple/Google developer-console diagnostics, provider-side retention, production observability SaaS, cloud storage policies and manually operated support exports cannot be ruled out without access to those external systems.

Before DC-07 can close, the operator must provide a system inventory for production logging, crash collection, analytics, support access/export, object storage, backups/PITR, CI retention and access control. Each sink needs owner, data classes, retention, deletion behavior, access boundary and evidence of redaction.

## 8. Updated gate status

- **DC-07: OPEN.** Repository-level CI, artifact, backup/deployment, dependency-manifest and FFI review extended. External cloud backup/PITR, provider-side diagnostics, support exports, production log destinations, Actions organization settings and operator-owned scripts remain unverified. The negative route matrix and native FFI redesign are still not implemented.
- **DC-04: PARTIALLY VERIFIED.** Generic MLS durable invite/Commit/Welcome primitives exist; DirectConversation-specific bootstrap and native-only ID mapping do not.
- **DC-05/DC-06: PENDING.** Contact/block/first-contact/call eligibility and close/archive/restore/deletion/retention semantics require owner decisions.
- **DC-08/DC-09: NOT DONE.** No migration rehearsal/rollout approval or independent security/cryptographic review.
- **New dependency blockers:** RustSec `RUSTSEC-2026-0620` on `curve25519-dalek 5.0.0` across all five audited Cargo lockfiles; npm critical DoS advisory on `websocket-driver 0.7.5`. These require separate dependency security remediation and compatibility review.
- **No implementation:** no production source, schema, migration, Flutter, Rust, dependency, workflow, secret, infrastructure or deployment changes.
- No tests/builds/restore drills/device checks were run by this stage-6 work. The PR's existing automatic CI run above did execute its configured jobs and failed two security audits.
- PR #211 remains untouched. PR #212 remains Draft/unmerged. WBS v1.1/global readiness unchanged. E2EE remains NOT PROVEN.

## 9. Next required work

1. Create a separate security remediation plan for the RustSec and npm findings; establish dependency paths, target-platform exposure, fixed versions, compatibility and regression gates before changing lockfiles.
2. Complete the FFI v2 contract as a dedicated architecture document and reconcile it against every generated FRB method and Dart adapter.
3. Obtain operator evidence for cloud storage, backup encryption/key custody, WAL/PITR, production log/crash/analytics sinks, support/export, GitHub retention and access control.
4. Define artifact policy: synthetic data only, explicit minimum retention, least-privilege download access and no production payloads/identifiers.
5. Close DC-05/DC-06 owner decisions before implementation.
6. Keep DirectConversation disabled until route isolation, private FFI mapping, migration rehearsal and independent security review pass.

**No production implementation or merge is authorized by this report.**
