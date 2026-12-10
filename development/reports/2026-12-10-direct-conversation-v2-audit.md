# DirectConversation V2 — audit of architecture PR #236 and schema PR #239

**Date:** 2026-12-10  
**Auditor:** ChatGPT (single executor; this is not an independent review)  
**Repository:** `vahe210991-cloud/InOne-chat`  
**Main baseline:** `3c08114bac5e4d470259ee614a7d7232239cb569`  
**Schema PR:** [#239](https://github.com/vahe210991-cloud/InOne-chat/pull/239)  
**Architecture PR:** [#236](https://github.com/vahe210991-cloud/InOne-chat/pull/236)

## 1. Executive result

- PR #236 is a documentation-only target architecture. Its eight architecture/compatibility documents consistently distinguish design from implementation and preserve explicit unresolved decisions. Four additional files carry this audit and continuity updates, so the current PR contains 12 changed paths. No source-code tests/builds are claimed for this docs-only PR.
- PR #239 is only the stage-1 PostgreSQL aggregate/schema foundation. It does not implement DirectConversation routes, device-bound native capability/challenges, generic-route exclusion, Rust/FRB/Dart binding, a dedicated Direct MLS store, or Calls activation. This limitation is intentional and stated in the PR.
- The audit found a concurrency defect in the owner-membership invariant: `FOR KEY SHARE` did not conflict with a non-key update of membership state.
- The defect was corrected on the PR #239 branch: the backing-binding trigger now locks the active owner membership with `FOR UPDATE`. The fresh `schema.sql` contains the exact migration body.
- A real PostgreSQL concurrency regression was added and wired into `npm run test:db`.
- No merge was performed. Required independent schema/security review is still absent; this report is the implementing agent's own audit and cannot satisfy that gate.

## 2. PR #239 source audit

Audited exact head after repair: `0751a155c5f87b77f6c860178f457065e8685374`.

Changed paths:
- `development/reports/2026-12-09-direct-conversation-stage1.md`
- `inone-development-archive-0.6.0/engine/migrations/0039-direct-conversations.sql`
- `inone-development-archive-0.6.0/engine/src/migrate.js`
- `inone-development-archive-0.6.0/engine/src/schema.sql`
- `inone-development-archive-0.6.0/engine/package.json`
- `inone-development-archive-0.6.0/engine/test/migration-integrity.test.js`
- `inone-development-archive-0.6.0/engine/test/direct-conversation-db.test.js`

### Verified properties

1. Public aggregate ID `conversation_id` is separate from private backing `rooms.room_id`.
2. A backing room ID is unique and cannot be deleted while mapped (`ON DELETE RESTRICT`).
3. A backing room is constrained to `kind='group'`, `visibility='private'`, and `org_id='org-default'`.
4. Binding requires the room owner to be an active DirectConversation member.
5. The owner membership cannot be deactivated or deleted while its backing exists.
6. A mapped backing room cannot be reclassified or have its owner changed.
7. Migration order preserves `0038-org-purge-cleanup-challenges`; DirectConversation is `0039-direct-conversations`.
8. Fresh `schema.sql` ends with the exact migration SQL body.
9. Migration registration advances `SCHEMA_VERSION` and checks for the required tables and guard triggers.
10. No route or record-creation code is introduced in this stage, so no new public API exposes a backing ID.

### Finding DC-SCHEMA-01 — owner-membership race

**Initial state:** the binding trigger selected the owner membership using `FOR KEY SHARE`. PostgreSQL key-share locks are compatible with a non-key update that changes `state`; therefore concurrent binding and owner deactivation were not serialized.

**Repair:** changed the membership row lock to `FOR UPDATE` in both migration 0039 and the canonical fresh schema. The static assertion now expects `FOR UPDATE`.

**Regression:** added `test/direct-conversation-db.test.js`. It holds the binding transaction open, starts a concurrent membership deactivation, verifies the deactivation waits on a PostgreSQL row lock, commits the binding, and requires the deactivation trigger to reject the change with SQLSTATE `23514`. It then verifies the owner remains active and the backing remains mapped.

**Result:** the new PostgreSQL regression passed on exact head `0751a155c5f87b77f6c860178f457065e8685374`; the retained CI log records the named test as `ok 17`. The PostgreSQL integration job reported 243 tests, 243 passed, 0 failed.

### Remaining stage-1 boundaries

These are not claims of implementation and must remain gates for later stages:
- The schema does not itself provide direct HTTP authorization or generic-route exclusion.
- No direct binding resolver or device-bound native proof/challenge exists.
- No Direct-specific store, MLS queue, Welcome/Commit/ACK/removal transport, or Rust/FRB/Dart API exists.
- Service-level transitions must validate aggregate lifecycle and keep aggregate/backing binding generations consistent.
- Account deletion, retention, recovery, and local erase semantics remain separate decisions.
- Do not create backing rows or expose this feature until the generic isolation and authorization stages are accepted.

## 3. PR #236 architecture audit

PR #236 currently changes 12 paths: eight architecture/compatibility documents, this dated audit report, and three continuity/session records. The architecture documents consistently describe the V2 system as a target design, not an implemented feature. They correctly require:
- public `conversation_id` only outside Rust/backend;
- private backing ID only within backend and native Rust;
- a dedicated Direct SQLCipher store outside personal/organization registries and generic fan-out;
- separate Direct Welcome, Commit, inbox/outbox, ACK, removal, diagnostics and recovery paths;
- per-operation device, membership, lifecycle and generation checks;
- fail-closed behavior on missing protected keys and interrupted cleanup;
- negative tests for generic-route leakage, cross-store ACK, replay, revoke races and restart.

The compatibility report transparently identifies its audited source snapshot as `114e047b400ccbf7b57dfea14cf1fbdd3d068428` and states that the rebase to `334068b5f4078f1a41f887ce343e337593679f22` was not a fresh source audit. This is an important and accurate caveat.

Unresolved architecture gates are explicit: device-bound native capability design, account deletion/retention, Direct-specific removal transport, and independent security review. No source-level acceptance is claimed by PR #236.

## 4. Exact-SHA verification

Target code SHA: `0751a155c5f87b77f6c860178f457065e8685374`.

| Workflow / job | Run | Final status at audit refresh |
|---|---:|---|
| Backend Node suite | #48477981000 | PASS |
| PostgreSQL integration suite, including new Direct race regression | #48477981000 | PASS, 243/243 |
| Backend Docker Compose runtime acceptance | #48477980961 | PASS |
| Dev Container Compose runtime validation | #48477981115 | PASS |
| Email delivery and PostgreSQL validation | #48477980929 | PASS |
| Validate recovered InOne P0 source (RustSec, SBOM, Rust format/bridge, OpenMLS, P0 regression) | #48477981000 | PASS |
| Native MLS client validation (Rust bridge, OpenMLS integration, canonical B MLS regression, iOS Keychain target) | #48477981017 | PASS, all 5 jobs successful |
| Exact-SHA acceptance gate | #48477981116 | PASS |

All six applicable workflows completed successfully on exact code SHA `0751a155c5f87b77f6c860178f457065e8685374`. Run IDs: #48477980929, #48477980961, #48477981000, #48477981017, #48477981115, #48477981116. The PostgreSQL integration job passed 243/243, including the DirectConversation race regression. The OpenMLS main suite reported 64 passed and 0 failed, with additional OpenMLS, persistent Rust bridge, canonical B MLS, iOS Keychain and non-mutating source-verification jobs all successful.

## 5. Review and merge decision

**Merge: BLOCKED pending independent review.**

Reasons:
1. The repository's mandatory completion rules require independent review in addition to exact-SHA checks.
2. PR #236 explicitly calls for independent review of the architecture and threat model.
3. The implementation plan for schema stage 1 explicitly requires independent schema/security review and separate migration approval.
4. No independent review is recorded on PR #239 or #236 at the time of this audit. This report is not independent because the same executor authored/repaired the patch.
5. All six applicable exact-SHA workflows are now terminal and successful. However, GitHub records no submitted review on either PR, and no independent reviewer approval is present.

Owner authorization to merge has been received, but it does not replace the repository's independent-review gate. Keep both PRs open and Draft until independent review is recorded and all required checks are green on the exact final PR #239 head. Do not enable Calls or DirectConversation.

## 6. Next actions

1. Exact-SHA workflow verification is complete: six of six workflows PASS on `0751a155c5f87b77f6c860178f457065e8685374`.
2. Obtain independent schema/security review of migration 0039, its trigger lock order, cascade/deletion behavior, generation semantics, and the PostgreSQL concurrency regression.
3. Obtain independent architecture/security review of PR #236's native capability, store isolation, removal transport, account deletion and recovery semantics.
4. Resolve every critical review finding and rerun applicable checks on the final exact SHA.
5. Only then mark the relevant PR ready and merge with owner authorization.
6. Keep DirectConversation feature activation and Calls disabled until the later native, MLS lifecycle, generic isolation, cleanup and platform gates pass.

**No PR was merged and no branch was deleted.**


## 7. Follow-up source audit — 2026-12-10

A subsequent direct source review of PR #239 found a second owner-membership invariant gap: the membership guard did not fire when only `conversation_id` changed. That allowed the backing-room owner membership to be moved to a different aggregate without removing the original backing mapping.

Repair applied to PR #239:
- Trigger event expanded to `UPDATE OF conversation_id, user_id, state OR DELETE`.
- Trigger predicate now rejects a change to `NEW.conversation_id` when the old membership owns a mapped backing.
- The same SQL change is present in migration 0039 and canonical fresh `schema.sql`.
- PostgreSQL regression now attempts to move the backing owner membership to another conversation and requires SQLSTATE `23514`.
- Migration integrity test asserts the new trigger event and predicate.

Exact repaired code head: `408c05383fabbc88858199d8381313eccb98c287`.

Six applicable GitHub Actions workflows were triggered for this exact SHA: Email/PostgreSQL, Backend Docker Compose, recovered P0 source, Native MLS, Dev Container Compose, and Exact-SHA acceptance gate. At the time of this addendum they were still running; no PASS is claimed for this SHA until all runs are terminal. The earlier 6/6 PASS results apply only to `0751a155c5f87b77f6c860178f457065e8685374`.

### Current review result

- PR #239: **NOT ACCEPTED pending exact-SHA checks and mandatory independent review**.
- PR #236: documentation-only target architecture; no implementation claims. The source audit found no additional blocking contradiction in the reviewed V2 design documents. Compatibility source verification remains explicitly tied to its historical audited SHA and is not represented as a fresh post-rebase source audit.
- This follow-up remains a self-audit by the sole executor. It is not independent review and cannot satisfy the repository's independent-review gate.
- No PR merged; DirectConversation and Calls remain disabled.
