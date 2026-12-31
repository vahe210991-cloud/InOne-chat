# Beta 1.0 — next implementation plan

**Snapshot date:** 2026-12-31
**Repository:** `vahe210991-cloud/InOne-chat`
**Base branch:** `main`
**Verified base SHA:** `5f8c5d526077fa44005253b09ee79036e5f209fc`
**Previous confirmed merge:** PR #381, `5f8c5d526077fa44005253b09ee79036e5f209fc`
**Plan status:** evidence-based initial plan; implementation and acceptance remain separate gates.

## 1. Synchronization and evidence boundary

- GitHub `main` branch tip was read directly and equals `5f8c5d526077fa44005253b09ee79036e5f209fc`.
- GitHub compare of the supplied PR #381 merge SHA against `main` returned `identical`, 0 ahead / 0 behind / 0 commits.
- The merge commit signature is reported by GitHub as verified.
- The repository is public and GitHub repository-native read/write operations are available. A local checkout was attempted, but the execution environment could not resolve `github.com`; therefore no local build, test, emulator or physical-device command has been run in this session. This is an execution limitation, not a passing test result.
- All source findings below are based on current-main GitHub file reads/searches at the exact base SHA. Search results are discovery evidence, not a substitute for complete source review.

## 2. Open PR inventory and PR #299

### Current open PR snapshot

GitHub REST pagination returned **65 open PRs** after creating this plan PR. Immediately before PR #382 was created, 64 were open. This matches the 2026-12-29 count numerically, but the set has changed: PR #375 has since merged and PR #382 is new. The full current list was reconciled from the first REST page (65 entries; one page, no truncation).

Manual title/author classification of the current 65:
- 24 Dependabot PRs.
- 32 documentation, audit, architecture or proposal PRs.
- 9 code/integration PRs.

This is a complete count classification, not a final merge/close disposition. No PR or branch is to be closed, merged or deleted as part of this plan.

### PR #299 — `feat(beta1): implement six missing mobile flows`

- State: open; GitHub reports `mergeable=false`; 252 commits; 44 changed files; 4,326 additions / 1,928 deletions in the PR description.
- Current PR head: `7f754db839518192ec3b8b251bafc1a822523c32`.
- Current main: `5f8c5d526077fa44005253b09ee79036e5f209fc`.
- Compare: **diverged**, 252 commits ahead / 547 behind; merge base `f8cd2ce65995c89f2706441938e5582cdf996658`.
- Changed surfaces include backend schema/migrations/server/stores, mobile app host/repositories/screens, lockfiles and CI workflows. It overlaps high-risk current-main surfaces and cannot be merged wholesale.
- The six originally approved product flows remain valid scope only to the extent they are still missing on current main. Current-main source already contains portions of the same surface, including avatar/cover, workspace, activity/project and audio-call code. Each behavior must be reconciled against current main and current acceptance evidence before any selective port.
- Migration names 0046/0047 and their historical reconciliation with PR #293 are documented in the PR body; do not replay these migrations or overwrite current schema/migration markers.
- Disposition: **retain open; do not merge, close, cherry-pick wholesale or rebase by synthetic tree**. Build a per-feature current-main gap matrix and port only independently verified missing behavior in separate PRs.

## 3. Confirmed, disproven and unresolved findings

### Confirmed on current main

1. **Organization leave is deliberately fail-closed.** `mobile/lib/app/inone_mobile_app.dart` sets `_organizationPurgeReady = false`; the host returns an unavailable notice. Backend leave/purge routes and native/local cleanup plumbing exist, but the purge contract explicitly lists unverified physical-device and residual erasure boundaries.
2. **Organization purge cannot be marked complete from server ACK alone.** Offline devices remain pending; cleanup-only signed discovery exists for revoked devices with enrolled cleanup keys. The contract still does not prove deletion of user-exported files outside app-private storage, OS notification-center copies, or every callback race. Physical Android Keystore/iOS Keychain/filesystem acceptance is not evidenced.
3. **Calls identity is intentionally blocked.** `InOneAudioCallScreen.identityBindingVerified` remains false. The repository already contains a device-identity protocol proposal and threat-model/review material, but the proposal explicitly says it is not cryptographically approved or implemented. The call key trust anchor, canonical encoding, signature algorithm and reviewer approval remain gates.
4. **Synchronous scrypt is present in the active Engine source.** `inone-development-archive-0.6.0/engine/src/account-rules.js` imports `scryptSync` for password hash and verification; `server.js` also uses `scryptSync` for PIN hash and verification. `MIN_PASSWORD_LENGTH` is 8. The active runtime path must be confirmed against deployment/build configuration, but this is not merely a stale audit note.
5. **DirectConversation is incomplete.** Current schema has `direct_conversations`, member/backing tables and guard triggers; a PostgreSQL test exists. Current canonical route inventory states there is no `/direct-conversations` handler in `server.js`/stores and no active mobile mapping. This is a database foundation, not a working personal-chat feature.
6. **Feed upload remains default-closed.** Engine config defaults `INONE_FEED_UPLOAD_ENABLED` to false; enabled mode requires PostgreSQL job storage and dedicated encrypted quarantine/output storage. The active Flutter Feed host currently reads/posts timeline data and likes; no complete composer/media-upload journey is evidenced in the inspected screen. Existing backend post/media lifecycle pieces must be reused, not duplicated.
7. **Android/iOS folders are generated scaffolding.** Current platform README files describe generation and signing material handling. Release signing/reproducible release artifacts are not accepted by the current readiness ledger.
8. **PR #299 is stale and non-mergeable against current main.** Its exact head is 252 ahead / 547 behind and touches many current high-risk files.

### Organization purge — deeper current-main trace

- The server already implements the leave state machine: `POST /orgs/:id/leave` creates an immutable purge operation and returns HTTP 202 with `left:false`; `/org-purges/:id/mls-complete` verifies the complete MLS room snapshot and server membership revocation before moving to device cleanup.
- The Flutter app already has an organization lifecycle barrier. It runs before authenticated organization data is loaded, on app resume and before push-route navigation. The barrier stages target-device tombstones, processes initiated and delegated MLS coordinator work, then stages/ACKs target-device cleanup again.
- Native Rust already persists server-originated tombstones and durable scope-denial markers in the account control database, clears organization clients, removes legacy room state, deletes isolated SQLCipher DB files/sidecars and their protected database key, verifies absence, sends server ACK, and only then clears the local catalog/tombstone. Errors leave the deny barrier for retry.
- The revoked-device cleanup-only route uses signed, single-use challenges for list/fetch/ACK and does not restore ordinary account access. Backend tests cover challenge replay/expiry, cross-device assignment denial and pending ACK behavior.
- **Confirmed client wiring gap:** `_leaveOrganization()` calls only `_repositories.leaveOrganization()`, updates the visible organization list, calls `_loadMlsRooms(synchronize:false)`, and displays that local history is not deleted. It does **not** invoke `_runOrganizationLifecycleBarrier()` immediately after initiating leave. The barrier is otherwise reached on startup/authenticated load, resume and push navigation. Once the product gate is eventually enabled, the initiating device must execute the barrier immediately and keep the UI blocked until the durable MLS + local purge + ACK path completes.
- **Confirmed acceptance gap:** `engine/test/org-management.test.js` has substantial server-level purge tests. Its two-device cleanup test creates a second device record and then directly calls the store ACK for that sibling device; it does not run two independent clients through real server requests and independent native stores. The revoked-device test exercises signed HTTP cleanup but not a real second app/device. Flutter coordinator tests use test doubles. No real A/B two-device + server + SQLCipher/Keystore/Keychain acceptance was found.
- **Remaining unverified surfaces:** organization-scoped encrypted documents/attachments/media outside the MLS DB, preview/image caches, pending upload/download queues, push subscriptions and OS-owned notification copies must be traced against the purge contract. The native MLS executor's database/key deletion does not by itself prove these other surfaces were removed.
- Therefore the backend/native architecture is materially more complete than the original one-line audit suggests, but `_organizationPurgeReady` must remain false until the immediate leave orchestration is corrected and all independent-device/native-storage acceptance runs on real devices.


### Not confirmed / must not be assumed

1. **PostgreSQL RLS absence:** initial source search did not find `ENABLE ROW LEVEL SECURITY`, but search coverage is not a complete proof. Inspect every canonical schema/migration table and connection role before declaring absence.
2. **Account export/deletion absence:** no complete route family was established in the initial search. Perform full route/controller/store/schema/mobile trace before concluding missing.
3. **npm semver vulnerability:** no current advisory, affected path or exploitable active dependency has yet been verified. Run the canonical Engine `npm audit --json` and trace only the active dependency path.
4. **OpenMLS provenance/patch inventory:** vendored crates and local patches need exact manifests, source provenance and diff against upstream. No external audit has occurred.
5. **Password policy beyond minimum 8:** compromised-password protection, stuffing controls, logging and migration compatibility need a full auth path audit. Do not raise the minimum or invalidate existing credentials without owner approval.
6. **PR inventory count:** 64 is a search result snapshot; reconcile against all pages of `GET /repos/vahe210991-cloud/InOne-chat/pulls?state=open` before final PR disposition.

### Already completed and not to be repeated

- PR #381 invalid UTF-8 durable recovery is on current main.
- The preceding MLS work recorded by the owner (real Remove Commit, durable inbox/ACK recovery and excluded-member ciphertext rejection) must not be reimplemented blindly. Verify its exact current source/tests and only add missing acceptance proof.
- Organization purge server/native foundations, DirectConversation database foundation, Feed backend components, call signaling/control and the existing call-identity proposal are present to varying degrees. Continue from these, not from older "not implemented" snapshots.

## 4. Prioritized implementation work packages

| Order | Work package | Current evidence / status | Implementation plan | Required proof / exit criteria |
|---|---|---|---|---|
| 1 | Organization leave and scoped purge (Screen 195) | **BLOCKED** by host gate and real-device erasure evidence | Trace the active leave route, initiator MLS removal, purge coordinator, native cleanup key, SQLCipher stores, attachments/documents/previews/cache/index/push and multi-device assignment. Add missing restart/offline/race handling only after complete trace. Keep gate false until all proof exists. | Real backend + PostgreSQL + two independent clients/devices; A initiates; B online/offline; MLS Remove Commit per room; restart at every durable boundary; signed revoked-device cleanup; no stale cache resurrection; idempotent retries; physical Android/iOS Keystore/Keychain and filesystem checks. Document unerasable external exports and OS-owned copies; do not claim physical deletion for them. |
| 2 | Calls identity binding | **BLOCKED**; proposal exists, not approved | Reconcile `CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`, threat model, review response and current call signaling. Produce canonical `docs/security/CALL-IDENTITY-BINDING-PROTOCOL.md` only after source reconciliation. Obtain independent cryptographer review and owner approval for trust anchor, algorithm, encoding and key lifecycle before implementation. No new Identity model without approval. | Test vectors; real native signer; active-device key directory; revocation/rotation; replay and cross-call rejection; signaling-to-DTLS transcript/fingerprint binding; Android/iOS runtime tests; independent review report. Keep UI gate false until all pass. |
| 3 | Async scrypt and auth abuse controls | **CONFIRMED P1 source concern** | Replace synchronous KDF calls with bounded asynchronous scrypt; use explicit validated parameters; bound concurrency and queue length; apply account/IP/device rate limits before expensive work; avoid unbounded memory/work queues; preserve constant-time comparison and existing hash compatibility/versioning. Cover password and PIN paths, dummy hash and recovery/admin flows. | Unit tests for hash compatibility, async behavior, queue saturation, cancellation/timeouts and timing-safe compare; Node load tests measuring event-loop delay, memory and rejection under overload; PostgreSQL/auth E2E and exact-SHA CI. Never lower KDF cost. |
| 3a | Password policy | **PARTIAL / owner policy required** | Map registration/login/recovery/change/admin-created-account paths. Audit breach/stuffing/rate limits/logging. Evaluate a local breach corpus or privacy-preserving k-anonymity check that never transmits the plaintext password; record exactly what metadata is disclosed. Propose minimum-length and breached-password policy with backward compatibility. | No password/credential in logs; credential-stuffing controls; safe errors; no plaintext password leaves the service; migration/legacy-account behavior documented. Owner approval required before changing minimum length or rejecting existing passwords. |
| 4 | PostgreSQL RLS | **NOT VERIFIED** | Inventory tenant/user/message/file/call/feed/admin/job tables and all queries. Define a trusted transaction context that cannot be selected from client SQL input. Use transaction-local context with strict pool cleanup and an explicit service-worker role model. Review SECURITY DEFINER, BYPASSRLS and table-owner behavior. Add incremental migrations and safe rollback plan. | Real PostgreSQL tests with two tenants/users; cross-tenant SELECT/INSERT/UPDATE/DELETE denial; role escalation attempts; pooled connection reuse; rollback/exception cleanup; worker role; migration against existing populated schema. |
| 5 | Account export and deletion | **NOT VERIFIED** | Complete route/service/schema/client trace. Design data inventory, ownership, export filtering, re-auth, confirmation, retention/wait period, session/device revocation, organization membership, files, jobs and audit. Separate exportable user-owned data from other members' private data. No phone-based recovery. | PostgreSQL and object-store integration tests; IDOR/foreign-owner negatives; export completeness/privacy tests; interrupted deletion and retry; background-job races; audit proof. Legal/product retention and waiting-period choices require owner decision. |
| 6 | OpenMLS provenance and crypto review | **NOT VERIFIED** | Record active OpenMLS version, vendored origin/commit/checksums, every local patch and reason, upstream diff, dependency graph, Rust unsafe inventory, key lifecycle, SQLCipher/native keystore boundary. Assess upgrade in a disposable branch only. Prepare independent review scope. | Reproducible source provenance; patch register; RustSec/dependency inventory; regression suite for current and candidate version; independent external reviewer report. No external audit claim before signed report. |
| 7 | Android/iOS release signing | **BLOCKED on owner secrets / release infra** | Trace Flutter flavors, Gradle, generated Xcode project, bundle/application IDs, entitlements, provisioning, CI secrets, versioning, artifacts and reproducibility. Add protected CI-only signing wiring in an isolated PR. | CI signing smoke with test credentials; artifact signature verification; debug/release separation; secret redaction; key rotation/recovery runbook. Stop before production signing if owner-provided secrets/certificates are absent. |
| 8 | Personal conversations | **DB foundation only; API/UI missing** | Use existing DirectConversation tables and MLS backing contract. Reconcile owner-approved Option C/private mapping and first-contact/block decision. Implement service/routes and native private mapping without exposing backing room IDs or creating a plaintext protocol. Confirm owner decision scope before expanding beyond the already approved first-contact policy. | PostgreSQL pair-creation race and mapping integrity; participant ACL; IDOR; block/accept; MLS Welcome/Remove; durable inbox/ACK; offline/reconnect; history; multi-device and revoked-device tests. |
| 9 | Feed create/edit/delete and media | **PARTIAL**; upload remains disabled | Trace current Feed post/media routes, worker, quarantine/output stores and screen. Add missing composer/edit/delete and upload progress/cancel only using the approved media profile and existing encrypted pipeline. Keep production upload false until decoder/storage/retention/real-host acceptance. | Authenticated mobile/backend/object-store E2E; size/type limits; cancellation, retry and cleanup; ACL/IDOR negatives; worker crash/retry; UI acceptance; production decoder and retention gates. |
| 10 | npm semver | **UNCONFIRMED** | Run npm audit against canonical Engine lockfile; identify exact package, version, parent chain, production/dev reachability and advisory exploit conditions. Update only the affected dependency if a compatible fix exists. | Focused lockfile diff, advisory disposition, tests and exact-SHA workflow. Do not refresh unrelated lockfile entries. |
| 11 | PR/technical-debt lifecycle | **IN PROGRESS** | Paginate all open/closed PRs; classify by target branch, author, labels, head/base SHA, changed paths, ancestry, CI and mergeability. Review Dependabot separately from archive-only updates. Preserve stale branches. Extract #299 only after current-main feature matrix. | Reproducible inventory with SHA evidence; no bulk merge/close/delete; each PR receives explicit retain/port/superseded/owner-decision disposition. |

## 5. Required isolated branches and PR boundaries

Create each implementation branch only after re-reading `main` and confirming its base SHA:
1. `fix/beta1-org-purge-two-device-acceptance`
2. `security/calls-identity-binding-protocol` (protocol/design only until owner and independent reviewer approval)
3. `fix/engine-async-scrypt-auth-abuse`
4. `security/postgres-tenant-rls`
5. `feat/account-export-deletion`
6. `security/openmls-provenance-audit` (audit/plan first; upgrade separately)
7. `build/mobile-release-signing`
8. `feat/direct-conversations-mls`
9. `feat/flutter-feed-composer-upload`
10. `fix/engine-semver-advisory`

No branch is to be created from a stale PR head. Each PR must state its exact base/head SHA, source cause, changed files, architecture/migration impact, test commands/results, workflow links, residual limitations and Beta readiness impact. No squash merge and no merge to main without explicit owner instruction.

## 6. Decisions and external dependencies

Owner / independent-reviewer decisions required:
- Calls cryptographic trust anchor, algorithm, canonical encoding, native hardware assurance and final protocol approval.
- Any change to minimum password length or legacy-account credential policy.
- Account deletion waiting period, legal retention, organization membership handling and post-deletion audit retention.
- RLS service-role/worker authority boundaries if they alter operational access.
- Production release signing credentials/certificates and key custody.
- Physical Android/iOS devices and operators for organization purge, native MLS and calls acceptance.
- Independent OpenMLS/cryptographic reviewer and signed review scope/outcome.

No critical exploitable vulnerability has been established by this initial source pass. If a critical issue is found during implementation, stop the normal sequence and report it immediately.

## 7. Exact-SHA acceptance policy

A test result applies only to the exact SHA it ran against. Any source, test, workflow, lockfile or documentation change that changes the candidate SHA requires the applicable acceptance workflows to run again. CI green is necessary but not sufficient: physical-device, independent-review, privacy and product acceptance remain separate evidence.

**Current execution status:** Stage 0 synchronization PASS. Source triage and plan authored. Implementation stages are not yet PASS. No security gate has been enabled, no production secret has been configured, no branch has been merged and no test is claimed as executed in this session.
