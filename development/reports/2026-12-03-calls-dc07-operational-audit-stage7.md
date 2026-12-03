# InOne Calls — DC-07 operational privacy audit, stage 7

Date: 2026-12-03  
Status: repository-side review extended; DC-07 remains OPEN.  
Branch source before this report: `docs/calls-beta1-wbs-identity-control-2026-12-03`, head `de68517f240d0dbf24225d988b550c888ab21b1a`.  
Changes: documentation only. No application code, migrations, dependencies, CI workflows, secrets, infrastructure or deployments changed.

## 1. Additional source review

Reviewed the canonical Engine B request logger, Firebase native configuration, current Rust FFI/session boundary, MLS client sync/store paths, FRB generation workflow and relevant CI diagnostics.

### Backend request logging — confirmed safeguards

- `engine/src/server.js` removes the query string before logging.
- `safeRequestLogPath()` maps paths to a small allowlist of route roots/second-level names; unknown paths become `/__other__`. It does not log dynamic room IDs or full request URLs.
- Request completion logs only method, normalized path, status and duration.
- Top-level request failures log a bounded error code, not the raw exception message.
- Refresh-token reuse logs only a fixed event code.

### Backend logger — remaining concern

- `engine/src/logger.js` emits JSON fields supplied by each caller; it does not enforce a global field allowlist.
- The upload-cleanup paths log `fileId` and `error.message` on object deletion failures. This is not evidence of an MLS GroupID leak, but object identifiers and provider error strings should be treated as potentially sensitive. DirectConversation file attachments are not in the approved Beta 1.0 scope.
- A future DirectConversation implementation must use safe error codes and a field allowlist; it must not forward Rust/MLS error strings to backend or CI logs.

### Firebase analytics / crash reporting — confirmed repository evidence

- The checked-in `GoogleService-Info.plist` sets `IS_ANALYTICS_ENABLED=false`.
- `mobile/tool/configure_firebase_native.mjs` sets Android `firebase_analytics_collection_enabled=false`, `firebase_messaging_auto_init_enabled=false`, and configures the Firebase Messaging installation ID separately.
- The same script sets iOS Firebase Messaging auto-init off.
- The canonical Flutter manifest contains Firebase Core/Messaging and secure storage; no Firebase Analytics, Firebase Crashlytics or Sentry dependency was found.
- No `Crashlytics`, `FirebaseAnalytics`, `Sentry`, `os_log`, `NSLog` or Dart `debugPrint` use was found in the searched canonical source.

This proves the checked-in configuration disables Firebase Analytics collection and that the searched manifests/source do not declare the named SDKs. It does not prove that production has no native OS crash collection, provider-console diagnostics, externally injected SDK, remote telemetry or separate observability service.

### Rust / mobile diagnostics

- The production FFI still uses `Result<T, String>` and passes native client errors through. Canonical MLS client errors can interpolate raw room IDs (for example, local group state lookup and recovery/journal paths). The current FFI does not provide a general redaction layer.
- The existing MLS client stores room-keyed inbox/outbox, desync, quarantine, Welcome and membership state in its SQLCipher database. The platform SQLCipher key is accessed through Android Keystore/iOS Keychain-backed storage.
- The codegen workflow enables `RUST_BACKTRACE=full` and `RUST_LOG=debug` for its diagnostic build. The iOS validation workflow also uses full backtraces, debug Rust logging and verbose Flutter build output.
- Source search did not find Dart `debugPrint` calls or application-owned `tracing::info/debug/warn` calls in the canonical files searched. A vendored migration library does use `log`/stderr diagnostics; the MLS client contains a debug-only crash failpoint message. This is not proof that all native framework logs or OS-level diagnostics are absent.
- The Rust FFI DTO/error leak is a confirmed design issue and is addressed by the separate FFI v2 specification. No implementation has been applied.

## 2. DC-07 evidence matrix

| Area | Repository evidence | External evidence required |
|---|---|---|
| GitHub Actions logs/artifacts | Workflows retain test logs, audit reports, SBOM, generated FRB files and mobile build outputs. Explicit 14-day policies exist; one observed generated FRB artifact inherited an approximately 90-day default. | Organization/repository log retention, default artifact retention, who can read/download artifacts, audit log for downloads, secret masking settings |
| Production DB backup | Runbook/scripts describe PostgreSQL custom dumps and optional separate file archives; default retention is 14 archives per type. | Actual scheduled job, destination, encryption before transfer, key custody, replication, backup monitoring, retention/deletion evidence |
| WAL/PITR | No committed WAL archive/PITR configuration found. | Provider/DB configuration, recovery window, restore drill and proof of point-in-time recovery |
| Cloud object storage | Repository contains filesystem object-store implementation and deployment/runbook requirements; no production cloud bucket policy/IaC found. | Provider, bucket/container policy, public access status, server-side/client-side encryption, versioning, lifecycle, access logs, replication and deletion |
| Cross-store consistency | DB and file archives are separate operations, not one atomic snapshot. | Snapshot protocol or consistency barrier; object-reference reconciliation during restore |
| Support/export | No dedicated support export or user-data export implementation found in the checked source tree. | Manual/admin tooling, support vendor, access roles, export approval, export contents, download controls, retention and deletion |
| Crash/analytics | Firebase Analytics is disabled in checked config; no named analytics/crash SDK found in canonical manifest/source. | Apple/Google console diagnostics, native crash collection, externally injected SDKs, telemetry providers, production settings and retention |
| Rust/Flutter/iOS/Android logs | FFI can expose raw room IDs through DTOs/errors; CI has full backtraces/debug logs. Request path logger is normalized. | Production native logging configuration, crash symbolication pipeline, mobile OS diagnostic uploads and access/retention |
| Access control | Repository workflows show `contents: read` for reviewed CI workflows; no production IAM policy is committed. | GitHub org/repo roles, artifact download permissions, cloud IAM, database roles, key access, operator/support access and audit logs |

## 3. Required DC-07 closure evidence

The repository alone cannot verify production cloud consoles or operator-managed systems. Before DC-07 can close, the owner/operator must provide a controlled evidence package, without exporting customer content or secrets:

1. A system inventory of production database, object store, backups, WAL/PITR, logs, crash collection, analytics, support/export and CI evidence.
2. For every data sink: owner, data classes, encryption in transit/at rest, key custodian, access roles, retention period, deletion/crypto-erasure behavior, replication and audit trail.
3. A backup/restore record demonstrating a consistent restore of PostgreSQL plus object storage, including MLS mapping integrity, DirectConversation state, device/Welcome/epoch invariants and tombstone behavior.
4. GitHub Actions artifact and log retention settings, download permissions, auditability and confirmation that artifacts contain only synthetic test data.
5. Production confirmation that Analytics remains disabled unless a separately approved minimized event design exists; no private-message, call or MLS metadata is sent to analytics.
6. A redacted sample of production Rust/Flutter/iOS/Android crash/log output proving that no room ID, MLS GroupID, conversation contents, tokens, call signaling secrets or device secrets are present.
7. Support/export access policy and retention/deletion evidence, including whether any external support system receives user or communication metadata.

## 4. Decision and next step

- DC-07 remains OPEN. Repository-side safeguards and gaps are now more precisely documented, but production external-system evidence is unavailable from GitHub source.
- DirectConversation must not be enabled while FFI errors/DTOs can expose backing room IDs or while debug/crash sinks lack an approved redaction contract.
- The FFI v2 specification is recorded separately at `development/architecture/calls/CALLS-RUST-DART-FFI-V2-SPEC.md`.
- Dependency findings and the narrowly scoped remediation plan are recorded separately at `development/reports/2026-12-03-calls-dependency-security-remediation-plan.md`.
- No tests, builds, restore drills or external-provider checks were run in this stage.
- No global WBS/readiness update was made. PR #211 was not changed. PR #212 remains Draft and unmerged. E2EE remains NOT PROVEN.

**Next step:** obtain the operator evidence listed in section 3. Until then, DC-07 cannot be closed by repository inspection alone.
