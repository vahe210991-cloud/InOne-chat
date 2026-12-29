# InOne Beta 1.0 — Release Blockers

**Audit baseline:** `4dc5597fd9f833a40a94022bea4f79aef18fc0e1`  
**Updated:** 2026-12-29  
**Rule:** No blocker is closed by source presence alone. No product merge or deployment is authorized by this document.

| ID | Priority | Area | Status | Owner | Proposed branch | Evidence / root cause | Acceptance criterion |
|---|---|---|---|---|---|---|---|
| B1 | P0 | MLS P1 and durable messaging | NOT VERIFIED | Rust MLS + Backend + QA | `fix/mls-p1-release-blockers` | Canonical OpenMLS client and SQLCipher inbox are present; fresh exact-SHA scenario proof for invalid UTF-8, ACK ordering, Remove Commit, replay and crash recovery is required | Real canonical Rust/MLS tests pass; malformed payload is retained as unreadable without desync; next valid message succeeds; ACK follows durable commit; removed member cannot decrypt new epoch |
| B2 | P0 | MLS mobile runtime and protected storage | NOT VERIFIED | Mobile + Rust + QA | `feat/beta1-native-mls-integration` | MLS defaults on; Rust bridge uses SQLCipher and native platform key-store crates. Source presence does not prove runtime | Android and iOS physical-device two-member flows pass; restart/offline/reconnect, Welcome/Commit, key persistence, revocation and fail-closed key-loss pass |
| B3 | P0 | Secure Calls media identity | BLOCKED | Calls + AppSec + independent cryptographer | `feat/beta1-calls-device-identity` | `InOneAudioCallScreen.identityBindingVerified=false`; AIRK/RAK/DIK review, native signer and signed DTLS transcript binding remain required | Independent review verdict recorded; approved wire protocol and native signing implemented; per-device authorization and DTLS fingerprint negative/race tests pass; physical Android/iOS media test passes |
| B4 | P1 | Feed production upload/worker | BLOCKED | Backend + Media + SRE | `feat/beta1-feed-production-upload` | `INONE_FEED_UPLOAD_ENABLED` defaults false; enabled mode requires PostgreSQL job store and dedicated encrypted quarantine store; production decoder/codec/resource/retention acceptance remains incomplete | Pinned production decoder image and approved codec/rendition policy; bounded CPU/memory/time/input; isolated worker; quota and retention cleanup; PostgreSQL/Docker/real-host crash/retry tests pass |
| B5 | P1 | Auth/recovery E2E | NOT VERIFIED | Backend + Mobile + QA | `test/beta1-auth-recovery-e2e` | Phone-required/SMS-disabled policy is configured; current-main complete registration, email recovery and device-approval E2E not demonstrated | Registration requires phone as account information; no SMS call/outbox; recovery succeeds with email without phone; refresh rotation and new-device approval journeys pass |
| B6 | P1 | Physical platform acceptance | NOT RUN | Mobile + QA + owner/device operators | `test/beta1-physical-device-acceptance` | No physical Android/iOS acceptance was performed in this audit | Signed/unsigned QA builds install on physical Android and iOS devices; MLS, Keychain/Keystore, restart, notification and network recovery scenarios recorded with device/OS/build identifiers |
| B7 | P1 | Staging, backup/restore and rollback | NOT VERIFIED | SRE + Backend + Release | `chore/beta1-release-infrastructure` | No accepted evidence of staging isolation, backup restore, monitoring/alerts, redacted logs or rollback rehearsal was found | Staging deploy; clean install and upgrade migrations; backup restore verified; alert delivery; secret redaction; rollback rehearsal and RPO/RTO evidence |
| B8 | P1 | Release builds and signing | NOT VERIFIED | Mobile + Release | `chore/beta1-release-infrastructure` | Current CI validates development/preview builds; release signing and reproducibility not accepted | Reproducible Android/iOS release builds; signing/entitlements/provisioning validated without committing secrets; artifact hashes recorded |
| B9 | P1 | Behavioral E2E coverage | NOT VERIFIED | QA + Mobile + Backend | `test/beta1-e2e-acceptance` | UI action inventory includes source/widget coverage that is weaker than end-to-end runtime proof for some flows | Each critical user journey has a real backend/native test; no source-contract-only substitute where runtime is required; exact-SHA reports and negative ACL/IDOR tests |
| B10 | P1 | Current-main CI evidence | IN PROGRESS | Release + CI | `release/beta1-readiness-audit` | Main SHA `4dc5597...` has Flutter iOS run 52466525273, Flutter mobile 52466525286 and FRB 52466525266 queued/in progress at audit time | All applicable push/PR workflows and exact-SHA gate complete successfully on exact candidate SHA; failed jobs diagnosed and rerun on final SHA |
| B11 | P2 | Current closed-PR inventory | NOT VERIFIED | Release engineering | `release/beta1-readiness-audit` | Branch inventory is fully paginated at 317 refs and 40 open PRs were returned; latest closed-PR search returned 100 entries. PR #357 recorded 264 closed PRs on 2026-12-26, but current total is not yet fully paginated | Obtain complete current closed-PR inventory; compare active refs to main; classify each PR as active, merged, superseded or retained with unique work |
| B12 | P2 | Legacy and source-of-truth roadmap alignment | NOT VERIFIED | Technical lead | `release/beta1-readiness-audit` | Requested root filenames `PROJECT-ROADMAP.md`, `PROJECT-CHECKLIST.md`, `INONE-ROADMAP.md` were not found; WBS v1.1 is in `development/PROGRESS-BASELINE.md` | Map every release gate to approved WBS and canonical domain plans; do not create competing WBS or alter weights without owner approval |

## Product decisions that are not blockers to be reversed

- Phone is required during registration as additional account information.
- SMS confirmation is not required for Beta 1.0. Keep SMS disabled while no production provider exists.
- Phone number is not an account-recovery factor. Recovery must work through verified email independently.
- Native MLS defaults to enabled, but all security, persistence, recovery, revocation and device acceptance gates remain mandatory.
- No plaintext MLS fallback; no SQLCipher key in Dart.
- Keep Android emulator KVM/hardware acceleration enabled.
- Do not hide approved screens or controls to conceal incomplete functionality; keep security-sensitive operations fail-closed.
- Do not merge product PRs or deploy to production without explicit owner authorization.

## Blocker closure record

Append dated evidence for each blocker: branch, commit SHA, PR, exact test names, exact-SHA workflow run IDs/results, device or staging evidence, reviewer and owner decision. Preserve earlier failure history. Never mark a blocker closed solely because a PR merged or CI was green.
