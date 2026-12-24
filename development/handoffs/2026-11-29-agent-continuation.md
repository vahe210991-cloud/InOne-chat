# Handoff: InOne Beta 1.0 continuation
**Date:** 2026-11-29  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Current main:** `1f3dc57443967222b7c15b0a3a9e3eb38254c699`  
**Latest main commit:** `feat(branding): integrate native InOne app icon (#206)`  
**PR #169 merge commit:** `65f65f9c6cc5250b252b325e0677271a55c9a107` (merged 2026-11-28 16:52:48 UTC)

## 1. Mandatory operating rules

1. Continue the existing InOne Beta 1.0 project. Do not restart architecture or repeat completed work.
2. Work only in GitHub and only on the dedicated fresh branches listed below. Do not edit `main` directly.
3. **PR #169 is merged. Its merged OpenMLS 0.9.2 / patched SQLCipher changes are now part of main. Treat them as a dependency and do not rewrite, revert, or casually refactor the code introduced by #169.** Any required integration must be additive and must preserve its security decisions.
4. Do not merge any PR. Keep work in Draft PRs and wait for explicit owner approval.
5. Do not run tests, workflows, builds, or CI until the owner explicitly authorizes validation. Previous instruction allowed validation only after #169 merge and after owner permission; the merge condition is now satisfied, but permission to start checks has not yet been given.
6. Never claim test success without exact-SHA evidence. Report static review separately from executed tests.
7. Do not modify product policy, WBS, or approved architecture decisions without owner approval.
8. Preserve privacy and security defaults. No plaintext messaging fallback, no weakening of MLS, no server-side access to message plaintext.

## 2. Fresh development branches created from current main

All these branches were created at exact base SHA `1f3dc57443967222b7c15b0a3a9e3eb38254c699`:

| Workstream | Fresh branch | Purpose |
|---|---|---|
| Authentication / PIN | `work/auth-security-beta1-post169-2026-11-29` | Reconcile auth UI/backend integration, PIN KDF admission control and migration sequence |
| MLS membership revocation | `work/mls-membership-revocation-post169-2026-11-29` | Re-audit and implement safe organization/member revocation with the now-merged MLS runtime |
| Feed / media / profile | `work/feed-media-profile-beta1-2026-11-29` | Continue approved Feed media-first backend and account/organization profile work |
| Chats / groups / contacts | `work/chats-groups-contacts-beta1-2026-11-29` | Reconcile chat/group/contact flows and coordinate schema migrations |
| Handoff document | `handoff/agent-continuation-2026-11-29` | This transfer brief |

Do not assume old PR branches are rebased onto current main. The fresh branches are clean starting points. Inspect old PR diffs and selectively port only still-valid changes after checking the current main implementation.

## 3. Relevant previous PRs and their exact historical heads

| PR | State on 2026-11-29 | Historical head | Use |
|---|---|---|---|
| #169 | **Merged** | `5f3c2e497be483090dc131c37a1019140cc9a9ba`; merge commit `65f65f9c6cc5250b252b325e0677271a55c9a107` | Dependency baseline. Do not modify its merged changes. |
| #170 | Open Draft | `89252ee440d194284b3641f1733dff588c4ed749` | Account/organization profile audit and implementation plan; docs remain useful as reference. |
| #171 | Open Draft | `814e05ad68ce3ee95d843042469eee605c42aa3c` | Auth registration/login/recovery wiring; old base SHA was `7d34b99fcc026a828b838e211d039c575aeace1d`. |
| #173 | Open Draft | `e13bc51b95f90acc4dbd8f4023fe2b9239b71aa8` | Membership revocation / MLS guard prototype; old base SHA was `7d34b99fcc026a828b838e211d039c575aeace1d`. Must be re-reviewed after #169. |
| #174 | Open Draft | `c2d43f91052f21d193a496a046f695c9d1011fb6` | Feed domain foundation/API proposal; old base SHA was `7d34b99fcc026a828b838e211d039c575aeace1d`. |
| #175 | Closed, not merged | `0f9cc4c60e10c2ba08b52db0d0e8e96d603d81c8` | Chat/group/contact implementation prototype; retain as historical reference only. |

PR links:
- #169: https://github.com/vahe210991-cloud/InOne-chat/pull/169
- #170: https://github.com/vahe210991-cloud/InOne-chat/pull/170
- #171: https://github.com/vahe210991-cloud/InOne-chat/pull/171
- #173: https://github.com/vahe210991-cloud/InOne-chat/pull/173
- #174: https://github.com/vahe210991-cloud/InOne-chat/pull/174
- #175: https://github.com/vahe210991-cloud/InOne-chat/pull/175

## 4. Work completed immediately before handoff

### Cross-PR migration collision
Static inspection found that old PR #171 and old PR #175 both assign migration versions `0036` and `0037` to different schema changes:
- #171: `0036-recovery-identity-challenges.sql`, `0037-pin-security-state.sql`
- #175: `0036-direct-conversations.sql`, `0037-contacts-and-blocks.sql`

This is a real integration blocker if both sets are to be retained. It is not sufficient to rename SQL files: reconcile migration order and update all authoritative schema metadata, including `SCHEMA_VERSION`, `schema.sql`, `MARKERS`, migration registry and migration tests. Confirm fresh install and upgrade-from-supported-version behavior by source review before requesting tests.

Comments documenting this collision were added to #171 and #175.

### PIN KDF admission control
Static inspection of the old #171 branch found a likely race in `engine/src/pin-security.js`:
- `withKdfSlot()` queues waiters after `activeKdfs` reaches its limit.
- On release, decrementing the active count before resolving the waiter can expose a free slot to another request before the waiter resumes.
- This may allow concurrent KDF work to exceed the configured cap.
- Legacy scrypt verification appears to bypass the same admission control.

A comment was added to #171 requesting a true semaphore/slot-transfer implementation and a deterministic concurrency regression test. Treat this as a finding to verify against current main and the post-#169 branch, not as a proven defect in current main.

### PR #173 historical approach
Old #173 tried to prevent server-only room membership deletion where an MLS epoch exists:
- legacy direct room-member DELETE returned 409 `mls_commit_required`;
- organization member removal/leave blocked when MLS-protected rooms remained, returning `mls_removal_required` and room IDs;
- organization-link revocation blocked while inherited MLS-protected memberships remained;
- PostgreSQL and in-memory stores received equivalent guards and lock-order changes.
Potential issue: this was designed before PR #169 merged. Do not blindly transplant it. Re-evaluate against the new OpenMLS 0.9.2 / SQLCipher implementation and the actual membership/epoch lifecycle now in main.

## 5. Workstream instructions

### A. MLS membership revocation
On `work/mls-membership-revocation-post169-2026-11-29`:
1. Inspect current main's MLS group, epoch, membership, organization link, device-removal and revocation flows.
2. Compare old PR #173 against the current post-#169 code; document which parts are obsolete, correct, or unsafe.
3. Preserve a strict invariant: a member/device must not retain the ability to process future MLS epochs after revocation; server-side membership changes must not create a false impression that an MLS Remove Commit was applied.
4. Cover direct room removal, organization member removal/leave, linked-organization inherited membership, device revocation and multi-room cases.
5. Preserve consistent lock ordering across PostgreSQL paths. Review transaction boundaries and retry/idempotency behavior.
6. Do not invent a server-side MLS Remove Commit. The client-side authenticated MLS participant must generate/apply the cryptographic operation. If product UX/API coordination is missing, document the contract and fail closed.
7. Do not change #169's merged files/commits. Add only compatible follow-up changes.
8. Request owner authorization before running any tests.

### B. Authentication and PIN
On `work/auth-security-beta1-post169-2026-11-29`:
1. Compare old #171 source to current main. Reconcile UI wiring with existing backend routes; do not duplicate already-landed flows.
2. Review the PIN implementation in `engine/src/pin-security.js`, `server.js`, `store.js`, and `store-memory.js`.
3. Prove or disprove the KDF semaphore race with careful source reasoning. Ensure every expensive KDF path, including legacy scrypt verification/rehash, is bounded and cannot be used for unbounded CPU exhaustion.
4. Keep the owner-approved PIN policy: exactly 8 digits. Do not weaken lockout, rate limiting, recovery, step-up, or device/session invalidation.
5. Resolve migration version collision with chat/contact changes using one monotonic sequence and consistent schema metadata.
6. Preserve verified-phone recovery deep-link requirements; do not claim it is complete until actual route, association and state validation are reviewed.
7. Request owner authorization before tests.

### C. Feed, media and profiles
On `work/feed-media-profile-beta1-2026-11-29`:
1. Review old #174 and #170 against current main.
2. Owner-approved Feed architecture: **variant A**. Media processed by a separate server-side service, encrypted at rest, TLS in transit, mandatory authorization. Do not touch MLS chat transport or weaken E2EE.
3. Distinguish media publication/object access from chat attachments. Never silently route Feed media through the MLS attachment path or vice versa.
4. Audit ownership/authorization for personal profile, organization profile, avatar/media, visibility, membership roles and guest/public views.
5. Keep account identity and organization identity separate; avoid exposing enumerable or sensitive identifiers.
6. Preserve existing privacy variant В and WBS v1.1 unless owner changes them.
7. Request owner authorization before tests.

### D. Chats, groups and contacts
On `work/chats-groups-contacts-beta1-2026-11-29`:
1. Review old closed PR #175 as a source/reference, not as a merge-ready branch.
2. Preserve existing chat acceptance rule: an incoming first message from a non-contact is still delivered; next to the sender name show inline **Accept** and **Block** actions. Do not reject the message just because contact acceptance is pending.
3. Review direct conversations, groups, invites, contact requests, blocks, room membership and MLS epoch operations.
4. Coordinate all schema changes with the auth branch; do not independently reuse migration numbers.
5. No plaintext message route or fallback. MLS message transport remains the only approved path.
6. Request owner authorization before tests.

## 6. Product decisions and constraints

- Beta 1.0 first; InOne Identity is a later milestone. Registration during Beta 1.0 is local to InOne.
- Flutter/Dart is the mobile implementation path. Approved HTML screens are design/reference only, not the implementation target.
- Core InOne first, Identity later.
- The user expects GitHub-only work and exact commit-SHA reporting.
- Do not merge PRs without explicit approval.
- Do not modify PR #169's merged implementation.
- User has explicitly asked for continuation, not a project restart.

## 7. Required first actions for the new agent

1. Read this handoff and inspect the latest `main` at `1f3dc57443967222b7c15b0a3a9e3eb38254c699`.
2. Confirm the five fresh branches exist and start from that exact SHA.
3. Inspect the merged PR #169 diff and identify the actual files/behavior it introduced. Treat it as immutable dependency.
4. Inspect the old PRs and compare each to current main before porting anything.
5. Start with a concise integration matrix: source PR, current main overlap, still-needed changes, conflicts, risks, owner decision needed.
6. Prioritize migration-sequence coordination between auth and chats before either schema stream adds migrations.
7. Work in small, reviewable commits on the dedicated fresh branches. Keep each workstream separate.
8. Do not run tests or trigger CI until the owner explicitly authorizes validation. Do not merge.
9. Report every change with branch, commit SHA, files, security rationale, and remaining validation status.

## 8. Current validation status

This handoff and branch creation are repository organization/documentation operations only.
- Product tests: **NOT RUN**.
- GitHub Actions/workflows: **NOT STARTED by this handoff operation**.
- Flutter/Rust builds: **NOT RUN**.
- Device tests: **NOT RUN**.
- No PR was merged as part of this handoff.


## 9. Post-handoff source verification addendum (2026-11-29)

The receiving agent re-checked the handoff against GitHub after the document commit. These observations supersede stale status text above where they conflict.

### Branch verification
- All five named branches exist.
- The four workstream branches compare identical to base `1f3dc57443967222b7c15b0a3a9e3eb38254c699` (0 ahead / 0 behind).
- The handoff branch is two documentation commits ahead of that base: the original handoff and this verification addendum.
- No workstream source changes have been ported or committed by this verification.

### PR state correction
At the time of this verification, PRs #170, #171, #173, #174 and #175 are **closed, not merged**. PR #169 is closed because it was merged; PR #208 remains open Draft. Treat all historical heads listed in section 3 as references only. Do not assume a closed PR's branch is current or mergeable.

### PR #169 merged dependency, source inventory
The merge commit `65f65f9c6cc5250b252b325e0677271a55c9a107` changes 156 files. Its inventory confirms the merged dependency includes:
- OpenMLS 0.9.2 and the audited RustCrypto/Libcrux dependency updates;
- vendored OpenMLS SQLite storage adapter and Refinery core with the patched SQLCipher/rusqlite integration;
- compatibility code and fixture for reading the legacy OpenMLS 0.8.1 storage format;
- synchronized Rust 1.94 toolchains and native iOS/Android build configuration;
- mobile Rust FFI crate manifests/lockfile and MLS bridge integration assets;
- associated native validation workflows and documentation.

Treat this inventory as an initial map, not permission to edit those files. Any follow-up must be additive and reviewed against the merged exact source.

### PIN KDF finding correction
The earlier note in section 4 that the historical #171 `withKdfSlot()` implementation releases the active slot before waking a waiter, and that legacy scrypt bypasses the same admission control, is **not supported by the inspected #171 head** `814e05ad68ce3ee95d843042469eee605c42aa3c`:
- The inspected implementation dequeues and wakes the next waiter while retaining the active-slot count; it decrements the count only when no waiter is transferred. This is a slot-transfer semaphore pattern and the claimed decrement-before-wakeup race is not present in those lines.
- Both Argon2id derivation and legacy scrypt verification call `withKdfSlot()`.
- This correction is limited to the inspected historical file. It does not establish that the full #171 implementation is safe, that cancellation/fairness/capacity behavior is complete, or that current main has the same KDF design. Current main at the pinned base still uses synchronous scrypt in `engine/src/server.js` and serializes per-user PIN verification with a PostgreSQL row lock in `engine/src/store.js`; it has not adopted #171's Argon2id module.
- Re-audit the complete auth implementation and resource-exhaustion model before deciding whether to port or redesign the KDF admission control. Do not carry forward the two disproven claims as established defects.

### Migration collision confirmed and coordination gate strengthened
- Current main's migration baseline is `0035-push-registration-generations` in `engine/src/migrate.js`; current main `schema.sql` ends with the 0034/0035 baseline.
- Historical #171 assigns 0036 to recovery identity challenges and 0037 to PIN security state.
- Historical #175 assigns 0036 to direct conversations and 0037 to contacts/blocks.
- The historical `schema.sql` snapshots are also mutually incomplete: the #171 snapshot includes auth schema additions but not the chat additions; the #175 snapshot includes chat additions but not the auth additions. Simply selecting either snapshot would silently omit the other feature set from fresh database creation.
- Do not add migrations on either workstream branch until a single monotonic combined migration plan is agreed and the migration owner/branch strategy is explicit. The combined schema, migration SQL, `SCHEMA_VERSION`, legacy `MARKERS`, migration registry and tests must describe the same ordered history. Fresh-install and supported-upgrade behavior require source review before validation is requested.

### Validation boundary
This addendum is source and GitHub metadata inspection only. No tests, builds, workflows, CI reruns, database operations, or PR merges were performed.
