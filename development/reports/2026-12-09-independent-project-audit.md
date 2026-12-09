# InOne — independent project audit

**Date:** 2026-12-09 (UTC+4)  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Audited baseline:** `main` at `114e047b400ccbf7b57dfea14cf1fbdd3d068428`  
**Previous integration baseline:** `6aeb6e245ba5c52d7d73da2b4bd1c8acf5cb4f60`  
**Scope:** product, architecture, backend, mobile, MLS/security, organization data lifecycle, CI/supply chain, release operations and project governance.  
**Method:** read-only source and documentation review; GitHub PR/branch/issue/Actions metadata; exact workflow/job-log inspection.  
**Not performed:** local builds/tests, dynamic penetration testing, production/cloud account inspection, database restore drill, physical Android/iOS testing, or user research.

## Executive verdict

**Strong engineering foundation; not ready for a public/commercial Beta 1.0 launch.**

InOne is materially beyond a mockup or a simple prototype. The repository contains a substantial backend, PostgreSQL persistence and migrations, device-bound authentication, recovery flows, encrypted messaging infrastructure, a canonical OpenMLS client, Rust/Flutter integration, SQLCipher persistence, organization authorization and migration controls, and a comparatively mature CI/supply-chain setup.

The main gap is no longer simply “write more code.” It is proving the complete product lifecycle on real devices and in a production-like environment: device revocation, organization departure and erasure, crash/restart recovery, native cryptographic storage, mobile UX, operational recovery and release acceptance.

A green backend suite does not establish that the mobile product is safe to release. The current mobile native MLS feature flag remains disabled by default. The organization purge protocol still has a revoked-device delivery/ACK gap. Calls and Feed remain incomplete product capabilities.

This report is an independent engineering assessment, not a change to the owner-approved WBS v1.1 and not a claim of a formal third-party security certification.

## 1. Evidence and current baseline

- Current main is `114e047b400ccbf7b57dfea14cf1fbdd3d068428`, the squash merge of PR #232.
- PR #233 is merged at `e763e1f386912b37b166a3cff77ed38048524377`.
- PR #232 and #233 had successful exact-PR-head acceptance before merge.
- The latest push-triggered checks observed on current main SHA `114e047b...` were 5/5 successful: Backend Docker Compose, OpenMLS client validation, Email/PostgreSQL, Dev Container Compose, and recovered P0 validation.
- On the preceding integration merge SHA `6aeb6e245...`, the Native MLS validation workflow passed. The Flutter mobile workflow failed because Maven Central returned HTTP 429 while Gradle was resolving Gson 2.11.0. This is an external dependency-resolution failure, not evidence of an application compile defect; however, the failed run remains part of the release evidence and should be rerun on a final release SHA.
- PR #210 final head `645a59b...` had 12/12 applicable workflows successful, including organization purge, legacy migration compatibility, Native MLS, Flutter mobile/iOS, backend, PostgreSQL and exact-SHA gate.
- Current exact-SHA main push checks are path-scoped. They are not a substitute for physical-device acceptance or a full release matrix.
- The combined GitHub commit-status endpoint returned no status contexts for current main. Repository branch-protection/required-check settings could not be independently confirmed through the available GitHub interface. Do not infer that main is protected or unprotected from this result.

## 2. Scorecard

Scores below are independent qualitative engineering ratings, not owner-approved WBS percentages.

| Area | Rating | Assessment |
|---|---:|---|
| Backend/API and persistence | 7.5/10 | Substantial implementation, migrations, PostgreSQL and regression coverage |
| Authentication/device security | 7/10 | Strong foundations; device cleanup lifecycle still incomplete |
| MLS and encrypted storage source | 7.5/10 | Serious Rust/OpenMLS/SQLCipher implementation and recovery logic |
| Native mobile runtime acceptance | 3.5/10 | Native MLS remains opt-in/disabled; physical device and two-device acceptance outstanding |
| Organization data isolation/erasure | 5.5/10 | Durable ledger and isolated-store work exist; revoked-device protocol and end-to-end erasure remain incomplete |
| Flutter product integration | 5/10 | Native shell, typed API integration and many screens exist; numerous flows remain unavailable or read-only |
| Feed/Profile | 2/10 | Own-profile read/locale are partial; Feed/posts and social media lifecycle are not implemented/connected |
| Calls | 1/10 | Architecture and threat model exist; no verified WebRTC/Call implementation in the reviewed main source |
| CI and supply chain | 8/10 | Exact-SHA gates, pinned Actions/images, RustSec and SBOM workflow coverage; path-scoped evidence needs careful interpretation |
| Production operations | 2.5/10 | Runbook is a draft; no production deployment manifest or verified backup/restore/monitoring evidence |
| Product/release readiness | 3.5/10 | Core capability exists, but release-critical mobile, purge and operational gates remain |

Do not average these values into an “overall completion percentage.” The approved WBS v1.1 baseline (42% implementation / 31% verification) dates from 2026-11-09 and is not a current measured status. It must be refreshed with evidence and owner approval rather than silently recalculated.

## 3. Critical findings

### P0-A — Revoked devices cannot use the current purge delivery/ACK routes

The current backend `authed(req)` helper rejects revoked device records. Both `GET /org-purges/pending` and `POST /org-purges/:operationId/ack` use that helper. Consequently, a device included in an immutable purge snapshot can become unable to retrieve its purge task or ACK after ordinary credentials are revoked.

PR #232 adds a separate per-device P-256 cleanup public-key identity and protected enrollment. This is a necessary foundation, not the complete protocol. The dedicated challenge-response fetch/ACK path, single-use challenge persistence, replay protection, operation/device binding, native key generation/signing and mobile eraser integration remain to be implemented and accepted.

**Disposition:** release blocker for claims of complete revoked-device organization erasure. Keep organization leave/member-removal execution disabled until the cleanup-only channel and native erasure lifecycle are complete.

### P0-B — Native MLS is not enabled for production

`INONE_MLS_NATIVE_ENABLED` remains false by default. This is the correct fail-closed posture.

The codebase has a canonical Engine B Rust/OpenMLS client, Flutter Rust Bridge integration, SQLCipher storage, Android Keystore/iOS Keychain adapters and substantial CI. However, source presence and hosted CI do not prove actual user-device behavior.

Outstanding acceptance includes physical Android and iOS runtime, two-device send/receive, Welcome, attachment, offline/restart, token refresh ownership, protected key persistence, crash boundaries, device revocation and local purge. A skipped or host-only native check is not a physical-device pass.

**Disposition:** do not enable native MLS or describe E2EE messaging as production-accepted until the release matrix passes on the exact release candidate and real devices.

### P0-C — Organization migration recovery is intentionally fail-closed but not complete

The organization migration path has durable journaling, ownership preflight, destination verification, route cutover and source-retention safeguards. PR #210's final head passed the required CI matrix, including post-migration send/receive scenarios.

A separate migration audit documents a remaining crash window: an OpenMLS destination may be imported before the application journal/receipt advances. The implementation rejects an unverifiable pre-existing destination rather than falsely accepting it as a safe resume. This is the right safety choice, but it can leave an operation blocked for manual recovery.

Required: a supported full-state receipt/fingerprint strategy and process-kill/restart tests at every journal/import/cutover/source-cleanup boundary. Never solve this by deleting the source or accepting a partial destination.

### P0-D — A client-signed purge ACK is not proof of remote erasure

Even after challenge-response is implemented, a server cannot inspect a remote device's local storage. A signature proves possession of the enrolled key and attestation by that client implementation; it does not mathematically prove that a compromised client erased every copy.

The product and audit model must distinguish device-reported verified cleanup from independently proven remote erasure. Offline, lost, reset or key-destroyed devices must remain pending/unverified or enter a visibly separate administrative exception state. They must not silently count as successful local erasure.

## 4. Product capability assessment

### Messaging and groups

The strongest current product area. The backend and canonical Engine B support encrypted message transport, durable inbox/outbox, membership and device operations, room authorization, SQLCipher persistence and recovery mechanisms. P0.2 staged membership metadata verification, P0.3 WaitingForCommit/quarantine and KeyPackage claim/replay appear in the canonical client and acceptance map.

Remaining release gap: the integrated Flutter app must exercise these paths on real devices through normal user journeys, including new-device approval, offline retry, duplicate delivery, Welcome, attachment exchange, group membership change and revocation. Historical P0 tickets and continuity documents should be reconciled with current source so implemented mechanisms are not incorrectly shown as unresolved or assumed accepted without current evidence.

### Organizations

Backend authorization and durable purge ledger are substantial. Organization-specific SQLCipher storage and migration are now present in the integration line. However, user-facing leave/removal remains deliberately gated. Do not expose or enable it until all-device MLS membership removal, cleanup-only delivery to revoked devices, local organization-scoped deletion, startup/resume barrier and ACK semantics are accepted.

### Profile and Feed

The source-backed Feed/Profile audit found:
- Feed/posts: not implemented/connected in the reviewed production source.
- Profile: own-profile read and locale update exist; general profile editing, other-user profile read, avatar/cover binding and social media lifecycle are absent.
- Generic encrypted file infrastructure is not a substitute for a social media lifecycle.
- The owner-approved privacy model must remain unchanged. Missing public-profile policy is not permission to expose data.

PR #174 was closed without merge. The current Feed storage/quarantine draft is infrastructure work, not a complete user-facing Feed. Feed's Beta 1.0 versus Beta 2.0 scope remains unresolved against WBS v1.1.

### Calls

The Calls architecture archive is detailed and contains useful product boundaries and a threat model. It explicitly says the reviewed main source did not contain a verified WebRTC implementation and that a WBS addendum is required before implementation. PR #212 remains a Draft documentation proposal. No verified Call Control API, signaling WebSocket, WebRTC client integration, TURN deployment or PushKit/CallKit acceptance was established in this audit.

Calls should not be represented as an implemented Beta 1.0 feature. The owner-approved scope needs a versioned WBS addendum, concrete API/signaling contracts and an implementation/acceptance plan before code is counted.

## 5. Architecture and repository governance

The canonical Node backend is `inone-development-archive-0.6.0/engine`. The Flutter-connected Rust MLS client is also under that canonical Engine B tree, and `mobile/rust/Cargo.toml` points to it. The repository additionally retains Engine POC/legacy trees and multiple audit, backup, feature and Dependabot branches.

This historical structure is manageable only if source-of-truth boundaries remain explicit. Never wholesale-copy an old engine tree or merge a stale feature branch. Require every PR to state its canonical source paths, base SHA, scope and exact-head checks.

The GitHub search snapshot showed 93 open PRs, including 30 Dependabot proposals, and at least 100 matching branches in the first branch-search page. Many non-dependency PRs are old Drafts or documentation/continuity artifacts. This creates review noise and increases the chance of duplicated or stale work. Establish a periodic triage: active, superseded, blocked, dependency update, or archive. Do not bulk-merge dependency PRs, especially cryptographic/MLS changes.

The repository's root README describes the Flutter UI source package and says Flutter 3.10+, while the mobile package manifest requires Flutter 3.44+. Clarify repository-level onboarding and version requirements to reduce setup confusion.

## 6. CI, supply chain and operational readiness

Positive:
- PR #232 and #233 were validated on exact PR heads before merge.
- PR #210 final head had 12/12 successful applicable workflows.
- Current main push workflows observed on `114e047b...` were 5/5 successful.
- External Actions are pinned to immutable full commit SHAs in the inspected workflows.
- Engine and PostgreSQL CI/development images are pinned by digest.
- RustSec advisory scanning and SPDX SBOM generation are present in the validation workflow.
- Least-privilege workflow permissions and exact-SHA validation are used in the inspected paths.

Gaps:
- The current main push run set is path-scoped; not every mobile workflow re-runs on every backend-only commit.
- The Flutter Android push run on `6aeb6e245...` failed due Maven Central HTTP 429 for Gson 2.11.0. Treat this as infrastructure/rate limiting, but rerun on the final release SHA.
- No production deployment manifest was found in the repository. Docker Compose acceptance is development/CI acceptance, not production deployment acceptance.
- The production operations runbook remains a draft template. Hosting/region, secret manager, backup schedule/retention, RPO/RTO, restore operator, object-store replication, monitoring/on-call and rollback process remain owner/operator inputs.
- No verified production restore drill, load test, incident exercise, production monitoring or real release signing evidence was found.
- Branch-protection and required-check settings were not independently confirmed through the available GitHub interface.

## 7. Commercial and product strategy

The engineering design has a coherent direction: privacy-preserving communications, device security, organizations and a path toward broader collaboration. However, the repository evidence does not establish product-market fit, validated demand, retention, acquisition economics, willingness to pay, support cost or regional compliance readiness.

The principal commercial risk is scope breadth before a complete, reliable core journey exists. A platform spanning encrypted chat, groups, organizations, Feed, Calls, Propo identity, Business/CRM and AI assistance needs staged delivery and a clear first user segment. Architecture breadth is not itself market differentiation.

Recommended commercial sequence:
1. Prove a narrow core use case with reliable registration, private messaging, groups and device recovery.
2. Validate real user activation, weekly retention, delivery reliability and support burden.
3. Complete organization security and administrative workflows before selling organization-level data-erasure guarantees.
4. Introduce Calls and Feed only against explicit scope, implementation and adoption gates.
5. Define monetization after a real usage pattern and cost model are measured; do not infer pricing viability from technical capability.

This is a strategic assessment, not market research. No external customer interviews, competitor study or financial model were performed in this audit.

## 8. Priority remediation sequence

1. **Revoked-device cleanup protocol:** finish challenge/fetch/ACK API, atomic nonce consumption, replay/expiry/rate limits, exact device/operation binding, audit events and store/PostgreSQL parity.
2. **Native eraser:** protected platform key generation/signing, durable tombstone before deletion, organization-scoped store/document/attachment/cache cleanup, restart-safe retry, and ACK only after local verification.
3. **Organization migration recovery:** supported full-state receipt/fingerprint and process-kill/restart tests at every critical boundary; source retained on all ambiguous outcomes.
4. **Real-device acceptance:** Android and iOS, two physical devices, fresh install, login, Welcome, messaging, attachment, offline/restart, key rotation, device revocation and organization purge.
5. **Beta 1 scope lock:** version WBS v1.1 only after explicit owner decision. Resolve Feed scope; approve Calls WBS addendum; define the minimum releasable profile and chat journeys.
6. **Mobile end-to-end completion:** ensure all visible actions have verified typed API contracts, correct loading/error/offline states and no fake success or local-only placeholder behavior.
7. **Production operations:** choose hosting/region, secret manager, database/object-store backups, restore drills, RPO/RTO, monitoring/on-call, deployment/rollback and release signing.
8. **Repository hygiene:** reconcile stale P0 issue states, triage old Draft PRs/branches, reduce duplicate dependency proposals, and refresh the approved progress baseline from evidence.

## 9. Final decision

**Engineering foundation: promising and substantial.**  
**Security design: thoughtful, with critical lifecycle gaps still open.**  
**Backend CI: strong.**  
**Native mobile release acceptance: not complete.**  
**Feed and Calls: not implemented as complete product features.**  
**Production operations: not demonstrated.**  
**Public/commercial Beta 1.0: NOT READY.**

The next investment should be completion and proof of the security-critical core, not adding more parallel modules. The project should not claim full organization erasure, production-ready E2EE mobile messaging, or launch readiness until the listed P0 acceptance gates are closed.
