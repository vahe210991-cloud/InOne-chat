# InOne GitHub open-work inventory

Snapshot 2026-12-24. Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. Open PRs 56; Draft 31; Dependabot 21. Branches 306; protected flag main. Branch names without an open PR head association: 250. This does not automatically mean obsolete.

## Open PRs

Ahead/behind is GitHub compare for declared base ref → head ref. For stacked PRs it is relative to the declared base, not main. CI summary is from workflow runs queried for that exact PR head SHA. Green historical head CI does not make a branch current with main.

| PR | Title | Head | Base | State | Ahead/behind | Exact-head CI | Mergeable metadata | Recommendation |
|---:|---|---|---|---|---:|---|---|---|
| [#347](https://github.com/vahe210991-cloud/InOne-chat/pull/347) | docs(feed): propose comments and likes API contract | docs/feed-comments-likes-api-contract-2026-12-23 | main | Draft | 10/140 | PASS exact gate; 3/3 green | no | Reconcile docs with current main; keep Draft pending refreshed checks. |
| [#346](https://github.com/vahe210991-cloud/InOne-chat/pull/346) | feat(feed): add audience-scoped comments API | feat/feed-comments-beta1-2026-12-22-v2 | main | Draft | 35/141 | FAIL; P0, exact gate, email/Postgres, native MLS | no | Do not merge as-is; reconcile unique patch with current main. |
| [#325](https://github.com/vahe210991-cloud/InOne-chat/pull/325) | chore(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.3.1 in /inone-development-archive-0.6.0/engine | dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.3.1 | main | Ready | 1/147 | PASS all 8 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#324](https://github.com/vahe210991-cloud/InOne-chat/pull/324) | chore(deps): bump jni from 0.21.1 to 0.22.5 in /mobile/rust | dependabot/cargo/mobile/rust/jni-0.22.5 | main | Ready | 1/155 | FAIL Flutter, FRB, exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#323](https://github.com/vahe210991-cloud/InOne-chat/pull/323) | chore(deps): bump firebase-admin from 14.6.0 to 14.7.0 in /inone-development-archive-0.6.0/engine | dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/firebase-admin-14.7.0 | main | Ready | 1/153 | PASS all 8 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#321](https://github.com/vahe210991-cloud/InOne-chat/pull/321) | chore(deps-dev): bump @noble/curves from 2.0.1 to 2.5.1 in /inone-development-archive-0.6.0/engine | dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.5.1 | main | Ready | 1/153 | FAIL 7/8 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#320](https://github.com/vahe210991-cloud/InOne-chat/pull/320) | chore(deps): bump subosito/flutter-action from 2.23.0 to 2.24.0 | dependabot/github_actions/subosito/flutter-action-2.24.0 | main | Ready | 1/155 | PASS all 7 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#299](https://github.com/vahe210991-cloud/InOne-chat/pull/299) | feat(beta1): implement six missing mobile flows | feat/beta1-six-missing-flows-2026-12-15 | main | Ready | 252/165 | PASS 14/14 on historical head | no | Selective port only; heavily diverged despite historical green CI. |
| [#291](https://github.com/vahe210991-cloud/InOne-chat/pull/291) | Bump sha2 from 0.10.9 to 0.11.3 in /mobile/rust | dependabot/cargo/mobile/rust/sha2-0.11.3 | main | Ready | 1/184 | FAIL Flutter, FRB, native, iOS, exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#290](https://github.com/vahe210991-cloud/InOne-chat/pull/290) | Bump rusqlite from 0.42.0 to 0.43.0 in /mobile/rust | dependabot/cargo/mobile/rust/rusqlite-0.43.0 | main | Ready | 1/184 | PASS all 6 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#289](https://github.com/vahe210991-cloud/InOne-chat/pull/289) | Bump base64 from 0.22.1 to 0.23.1 in /mobile/rust | dependabot/cargo/mobile/rust/base64-0.23.1 | main | Ready | 1/184 | FAIL Flutter and exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#287](https://github.com/vahe210991-cloud/InOne-chat/pull/287) | Bump serde from 1.0.229 to 1.0.230 in /mobile/rust | dependabot/cargo/mobile/rust/serde-1.0.230 | main | Ready | 1/184 | FAIL FRB and exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#284](https://github.com/vahe210991-cloud/InOne-chat/pull/284) | Bump sha2 from 0.10.9 to 0.11.3 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.3 | main | Ready | 1/184 | FAIL Flutter/iOS/native/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#282](https://github.com/vahe210991-cloud/InOne-chat/pull/282) | chore(deps-dev): bump @noble/ciphers from 2.1.1 to 2.5.0 in /inone-development-archive-0.6.0/engine | dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.5.0 | main | Ready | 1/153 | FAIL 7/8 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#281](https://github.com/vahe210991-cloud/InOne-chat/pull/281) | Bump serde from 1.0.229 to 1.0.230 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/serde-1.0.230 | main | Ready | 1/184 | FAIL Flutter and exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#279](https://github.com/vahe210991-cloud/InOne-chat/pull/279) | Bump ureq from 2.12.1 to 3.6.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.6.0 | main | Ready | 1/184 | FAIL Flutter/iOS/native/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#264](https://github.com/vahe210991-cloud/InOne-chat/pull/264) | docs: add live GitHub PR and branch inventory | docs/live-branch-inventory-2026-12-11 | main | Draft | 1/779 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#252](https://github.com/vahe210991-cloud/InOne-chat/pull/252) | docs(direct): audit Stage 2 native capability boundary | feat/direct-conversation-native-capability-stage2-2026-12-09 | main | Draft | 1/825 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#249](https://github.com/vahe210991-cloud/InOne-chat/pull/249) | docs: reconcile Native MLS main status and CI acceptance | docs/native-mls-main-ci-acceptance-2026-12-09 | main | Ready | 12/825 | FAIL Flutter and exact gate | no | Review full patch and dependencies; no merge before current-main comparison. |
| [#235](https://github.com/vahe210991-cloud/InOne-chat/pull/235) | docs(audit): independent InOne project assessment | audit/independent-project-audit-2026-12-09 | main | Draft | 2/826 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#226](https://github.com/vahe210991-cloud/InOne-chat/pull/226) | Audit revoked-device organization data erasure gaps | audit/org-revocation-local-erasure-2026-12-08 | feature/beta1-organization-picker-leave-main-2026-11-29 | Draft | 6/70 | PASS purge P0 and exact gate | no | STACKED: resolve declared base dependency before main integration. |
| [#224](https://github.com/vahe210991-cloud/InOne-chat/pull/224) | build(deps): bump android-native-keyring-store from 1.0.0 to 2.0.0 in /mobile/rust | dependabot/cargo/mobile/rust/android-native-keyring-store-2.0.0 | main | Ready | 1/732 | FAIL iOS and exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#218](https://github.com/vahe210991-cloud/InOne-chat/pull/218) | chore(deps-dev): bump ts-mls from 1.6.4 to 2.0.0 in /inone-development-archive-0.6.0/engine | dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/ts-mls-2.0.0 | main | Ready | 1/153 | FAIL 7/8 | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#211](https://github.com/vahe210991-cloud/InOne-chat/pull/211) | [Draft] docs(calls): complete Gate 0 source audit | audit/calls-gate0-source-audit-2026-12-01 | main | Draft | 2/1721 | P0 FAIL; exact gate PASS | no | Review unique content and rebase selectively; keep Draft. |
| [#208](https://github.com/vahe210991-cloud/InOne-chat/pull/208) | docs(handoff): Beta 1.0 continuation for next AI agent | handoff/agent-continuation-2026-11-29 | main | Draft | 3/1725 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#205](https://github.com/vahe210991-cloud/InOne-chat/pull/205) | build(deps): bump getrandom from 0.3.4 to 0.4.3 in /mobile/rust | dependabot/cargo/mobile/rust/getrandom-0.4.3 | main | Ready | 1/732 | FAIL iOS and exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#200](https://github.com/vahe210991-cloud/InOne-chat/pull/200) | chore(deps): bump ghash from 0.5.1 to 0.6.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ghash-0.6.0 | main | Ready | 1/828 | FAIL native/Flutter/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#197](https://github.com/vahe210991-cloud/InOne-chat/pull/197) | chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/base64-0.23.1 | main | Ready | 1/828 | FAIL native/Flutter/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#192](https://github.com/vahe210991-cloud/InOne-chat/pull/192) | chore(deps): bump aes from 0.8.4 to 0.9.4 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-0.9.4 | main | Ready | 1/828 | FAIL native/Flutter/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#189](https://github.com/vahe210991-cloud/InOne-chat/pull/189) | chore(deps): bump aes-gcm from 0.10.3 to 0.11.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-gcm-0.11.1 | main | Ready | 1/828 | FAIL native/Flutter/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#184](https://github.com/vahe210991-cloud/InOne-chat/pull/184) | chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/rusqlite-0.43.0 | main | Ready | 1/828 | FAIL iOS/native/Flutter/P0/exact gate | no | Regenerate against current dependency graph and rerun exact-head checks. |
| [#177](https://github.com/vahe210991-cloud/InOne-chat/pull/177) | [Draft] docs(architecture): define AI-agent operating and test policy | docs/architecture-ai-agent-checks-policy-2026-11-27 | main | Draft | 4/1923 | exact gate CANCELLED; P0 PASS | no | Review unique content and rebase selectively; keep Draft. |
| [#176](https://github.com/vahe210991-cloud/InOne-chat/pull/176) | feat(chats): complete Beta 1.0 chat, group and contact flows | work/chat-groups-beta1-implementation-2026-11-27 | main | Ready | 58/1923 | FAIL Flutter/iOS/FRB/native/exact gate | no | Review full patch and dependencies; no merge before current-main comparison. |
| [#172](https://github.com/vahe210991-cloud/InOne-chat/pull/172) | docs(feed): approve publications and news feed for Beta 1.0 | docs/feed-beta1-scope-approval-20261126 | main | Draft | 27/1923 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#166](https://github.com/vahe210991-cloud/InOne-chat/pull/166) | [Draft] docs(audit): Beta 1.0 chats and groups implementation plan | audit/chat-groups-beta1-main-216c6d9-20261126 | main | Draft | 7/1937 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#158](https://github.com/vahe210991-cloud/InOne-chat/pull/158) | [Draft] docs(ui): record Dart archive integration plan and dependencies | feature/ui-dart-archive-stage1-2026-11-25 | main | Draft | 8/1989 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#156](https://github.com/vahe210991-cloud/InOne-chat/pull/156) | [Draft] docs(identity): record WP-01 compatibility discovery | audit/beta2-identity-compatibility-2026-11-25 | main | Draft | 1/1989 | PASS P0 and exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#149](https://github.com/vahe210991-cloud/InOne-chat/pull/149) | [Draft] docs(beta2): CTO roadmap and Identity Phase 1 foundation | planning/beta-2.0-cto-2026-11-24 | main | Draft | 58/2157 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#127](https://github.com/vahe210991-cloud/InOne-chat/pull/127) | [DRAFT] feat(beta1): integrate G2 organization requests on current main | integration/g2-org-requests-main-2026-11-22 | main | Draft | 43/2160 | CANCELLED gate/iOS/native/Flutter/FRB | no | Review unique content and rebase selectively; keep Draft. |
| [#110](https://github.com/vahe210991-cloud/InOne-chat/pull/110) | docs(mls): reconcile Issue #1 acceptance evidence | fix/issue-1-acceptance-evidence-2026-11-20 | main | Draft | 2/2332 | P0 PASS; no exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#97](https://github.com/vahe210991-cloud/InOne-chat/pull/97) | [Draft] A2: FRB reconciliation audit and clean-generation baseline | feature/a2-frb-reconciliation-2026-11-19 | main | Draft | 2/2335 | 5 platform/P0 runs green; no exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#89](https://github.com/vahe210991-cloud/InOne-chat/pull/89) | fix(g2): complete encrypted document lifecycle and authorization checks | fix/beta1-g2-document-lifecycle-auth-2026-11-19 | feat/beta1-g2-org-admin-requests-2026-11-18 | Ready | 29/43 | Flutter mobile FAIL; iOS/backend PASS | no | STACKED: resolve declared base dependency before main integration. |
| [#86](https://github.com/vahe210991-cloud/InOne-chat/pull/86) | fix(beta1): bind signed file downloads to active devices | fix/beta1-g2-device-bound-file-download-2026-11-18 | main | Draft | 5/2485 | P0/email PASS; no exact gate | no | Review unique content and rebase selectively; keep Draft. |
| [#80](https://github.com/vahe210991-cloud/InOne-chat/pull/80) | docs(beta1): define full readiness checklist and acceptance gates | docs/beta1-full-readiness-checklist-2026-11-18 | main | Draft | 4/2514 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#62](https://github.com/vahe210991-cloud/InOne-chat/pull/62) | docs(audit): OneBot and StickyBot API contract readiness | audit/onebot-stickybot-contract-readiness-2026-11-16 | feature/email-delivery-service-2026-11-16-b1 | Draft | 9/64 | NOT RUN | no | STACKED: resolve declared base dependency before main integration. |
| [#60](https://github.com/vahe210991-cloud/InOne-chat/pull/60) | docs(architecture): propose OneBot platform and StickyBot | docs/bots-stickers-platform-2026-11-16 | main | Draft | 45/2485 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#51](https://github.com/vahe210991-cloud/InOne-chat/pull/51) | Identity Stage 0 — engineering readiness and contracts | stage0/identity-engineering-readiness-2026-11-13 | architecture/product-and-platform-blueprint-2026-11-13 | Draft | 53/0 | Identity contract FAIL | no | STACKED: resolve declared base dependency before main integration. |
| [#50](https://github.com/vahe210991-cloud/InOne-chat/pull/50) | Architecture v0.1 — Propo, InOne Business and InOne | architecture/product-and-platform-blueprint-2026-11-13 | main | Draft | 112/3157 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#38](https://github.com/vahe210991-cloud/InOne-chat/pull/38) | docs: daily UI and P0 MLS status 2026-11-09 | automation/daily-audit-2026-11-09-1303 | main | Draft | 29/3172 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#34](https://github.com/vahe210991-cloud/InOne-chat/pull/34) | docs(audit): full Beta 1.0 and Beta 2.0 functional audit | audit/beta1-beta2-full-audit-2026-11-09 | main | Draft | 4/3260 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#33](https://github.com/vahe210991-cloud/InOne-chat/pull/33) | docs(development): mandate for all AI agents and timestamped reporting | docs/mandatory-ai-agent-protocol-2026-11-09 | main | Draft | 13/3260 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#32](https://github.com/vahe210991-cloud/InOne-chat/pull/32) | docs(development): add timestamped 2026-11-09 status report | docs/dev-report-2026-11-09-0809 | main | Draft | 3/3260 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#29](https://github.com/vahe210991-cloud/InOne-chat/pull/29) | feat(web): add phone-ready InOne visual preview | feat/inone-phone-web-preview | feat/beta1-full-screen-api-harness | Draft | 5/0 | preview workflow PASS | no | STACKED: resolve declared base dependency before main integration. |
| [#27](https://github.com/vahe210991-cloud/InOne-chat/pull/27) | product: Beta 2.0 and later roadmap candidates | planning/beta-2.0-roadmap | main | Draft | 1/3419 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |
| [#26](https://github.com/vahe210991-cloud/InOne-chat/pull/26) | recovery: preserve P0 snapshot and group feature requirements | snapshot/p0-and-groups-2026-11-08 | main | Draft | 19/3358 | P0 FAIL | no | Review unique content and rebase selectively; keep Draft. |
| [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) | Recovery: preserve P0 patches and Beta 1.0 handoff artifacts | recovery/source-artifacts-2026-11-08 | main | Draft | 12/3491 | NOT RUN | no | Review unique content and rebase selectively; keep Draft. |

## Stacked PRs

| PR | Base branch | Dependency / disposition |
|---:|---|---|
| #226 | feature/beta1-organization-picker-leave-main-2026-11-29 | Resolve org picker/leave base before port. |
| #89 | feat/beta1-g2-org-admin-requests-2026-11-18 | Preserve unique document lifecycle changes after patch review. |
| #62 | feature/email-delivery-service-2026-11-16-b1 | Resolve durable mailer/schema base first. |
| #51 | architecture/product-and-platform-blueprint-2026-11-13 | Stacked on PR #50; Identity contract check failed. |
| #29 | feat/beta1-full-screen-api-harness | Stacked on screen API harness; preview is not product acceptance. |

## Notable findings

- PR #346: 35 ahead / 141 behind; P0, exact-SHA gate, email/PostgreSQL and native MLS checks failed. Current main has migration 0053-feed-comments-likes.sql and feed-comments-likes tests. Compare unique behavior; do not merge wholesale.
- PR #347: 10 ahead / 140 behind; three checks green, but base stale. Reconcile docs with current main.
- PR #299: 252 ahead / 165 behind; historical 14/14 checks green, but branch heavily diverged and touches large host/backend surface. Selective port only.
- PR #176: 58 ahead / 1,923 behind and multiple platform/FRB/native checks failed.
- PR #50: 112 ahead / 3,157 behind; PR #51 stacked on it.
- Dependabot branches are generally one commit ahead and significantly behind main; regenerate against current dependency graph.
- Diverged does not prove a textual conflict. Mergeability metadata can be null/unknown.

## Complete branch-name inventory

REST listing returned 306 branches across pages 1–4. 1 marked protected: main. 56 names are current open-PR heads; 250 have no current open PR association. Last activity, age, ancestry and intentional retention were not individually checked for every non-PR branch; those remain NOT_AUDITED, not assumed stale.

- architecture/product-and-platform-blueprint-2026-11-13
- artifacts/p0-bundles
- audit/account-organization-profiles-beta1-main-7d34b99-20261126
- audit/beta1-beta2-full-audit-2026-11-09
- audit/beta1-g1-native-ui-2026-11-18
- audit/beta1-org-purge-p0-1-4-2026-11-30
- audit/beta2-identity-compatibility-2026-11-25
- audit/calls-gate0-source-audit-2026-12-01
- audit/calls-post-merge-architecture-2026-12-09
- audit/chat-groups-beta1-main-216c6d9-20261126
- audit/feed-profile-beta1-main-216c6d9-20261126
- audit/independent-project-audit-2026-12-09
- audit/inone-full-project-inventory-2026-12-24
- audit/inone-functionality-catalog-2026-12-11
- audit/onebot-stickybot-contract-readiness-2026-11-16
- audit/org-revocation-local-erasure-2026-12-08
- audit/p2-push-profile-2026-11-20
- audit/stage-3-api-backend-2026-11-11
- automation/daily-audit-2026-11-09-1303
- backup/pr118-pre-main-sync-2026-11-21
- backup/pr-87-pre-main-sync-2026-11-22
- calls/f01-call-idempotency-db-tests-2026-12-20
- calls/f01-consolidated-architecture-and-tests-2026-12-21
- calls/f01-existing-device-controls-tests-2026-12-20
- calls/f01-idempotency-current-main-2026-12-20
- calls/f01-security-acceptance-matrix-2026-12-20
- calls/sdk-compatibility-spike-2026-12-19
- chore/backend-single-source-2026-12-13
- chore/ci-infrastructure-hardening-2026-11
- chore/codespaces-postgres18-current-engine-2026-11-20
- chore/feed-ui-source-drop-2026-12-12
- chore/github-actions-dependency-batch
- chore/legacy-client-message-pending-audit-2026-11-20
- ci/contact-card-preflight-2026-12-10
- ci/g2-exact-head-validation-2026-11-18
- ci/g2-mls-validation-2026-11-20
- ci/g2-pr128-exact-sha-2026-11-22
- ci/inone-engine-validation-2026-11-07
- ci/p1-complete-validation-artifacts-2026-11-19
- ci/verify-mls-fixes-2026-11-23
- ci/verify-mls-fixes-final-2026-11-23
- ci/verify-mls-processed-owner-9631909
- cleanup/remove-duplicate-archive-readme-2026-11-11
- cto/inone-audit-2026-11-08
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-0.9.4
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-gcm-0.11.1
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/base64-0.23.1
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ghash-0.6.0
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/rusqlite-0.43.0
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/serde-1.0.230
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.3
- dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.6.0
- dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/base64-0.23.1
- dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/ureq-3.5.2
- dependabot/cargo/mobile/rust/android-native-keyring-store-2.0.0
- dependabot/cargo/mobile/rust/base64-0.23.1
- dependabot/cargo/mobile/rust/getrandom-0.4.3
- dependabot/cargo/mobile/rust/jni-0.22.5
- dependabot/cargo/mobile/rust/rusqlite-0.43.0
- dependabot/cargo/mobile/rust/serde-1.0.230
- dependabot/cargo/mobile/rust/sha2-0.11.3
- dependabot/docker/inone-development-archive-0.6.0/engine/node-25-alpine
- dependabot/docker/inone-engine-poc-0.6.0/node-25-alpine
- dependabot/github_actions/actions/download-artifact-8.0.2
- dependabot/github_actions/actions/github-script-9.0.0
- dependabot/github_actions/actions/setup-node-7
- dependabot/github_actions/actions/upload-artifact-7.0.2
- dependabot/github_actions/anchore/sbom-action-0.24.4
- dependabot/github_actions/subosito/flutter-action-2.24.0
- dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/firebase-admin-14.7.0
- dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.3.1
- dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.5.0
- dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.5.1
- dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/ts-mls-2.0.0
- development
- docs/always-visible-testable-ui-2026-12-18
- docs/architecture-ai-agent-checks-policy-2026-11-27
- docs/beta1-email-delivery-stage-report-2026-11-18
- docs/beta1-email-delivery-stage-report-integration-2026-11-18
- docs/beta1-full-readiness-checklist-2026-11-18
- docs/beta1-system-audit-ui-gap-plan-2026-11-12
- docs/bots-stickers-platform-2026-11-16
- docs/calls-architecture-v2-2026-12-09
- docs/calls-beta1-wbs-identity-control-2026-12-03
- docs/contact-card-main-sync-audit-2026-12-10
- docs/dev-report-2026-11-09-0809
- docs/development-environment-2026-11-13
- docs/feed-beta1-owner-scope-decision-2026-12-09
- docs/feed-beta1-scope-approval-20261126
- docs/feed-beta1-wbs-addendum-v1-2026-12-09
- docs/feed-comments-likes-api-contract-2026-12-23
- docs/feed-integration-audit-2026-12-12
- docs/feed-integration-closeout-2026-12-13
- docs/feed-social-decisions-2026-12-15
- docs/flutter-screen-handoff-claude
- docs/g1-native-ui-closeout-2026-11-18
- docs/github-app-only-workflow-2026-12-14
- docs/inone-architecture-skeleton-2026-11-18
- docs/inone-identity-design-localization
- docs/live-branch-inventory-2026-12-11
- docs/mandatory-ai-agent-protocol-2026-11-09
- docs/monetization-growth-strategy-2026-11-25
- docs/native-cleanup-status-reconciliation-2026-12-12
- docs/native-mls-main-ci-acceptance-2026-12-09
- docs/repository-branch-map-2026-11-18
- docs/revoked-device-purge-recovery-design-2026-12-09
- docs/stage-4-native-mls-triage-2026-11-11
- engine-poc
- feat/approved-org-members-roles-adapter
- feat/auth-screen-backend-wiring-beta1-2026-11-26
- feat/auth-senior-backend-implementation-2026-11-26
- feat/beta1-approved-html-webview
- feat/beta1-backend-api-foundation
- feat/beta1-chat-room-list-data
- feat/beta1-full-screen-api-harness
- feat/beta1-g2-mls-audit-2026-11-18
- feat/beta1-g2-org-admin-requests-2026-11-18
- feat/beta1-native-dart-ui-g1-2026-11-18
- feat/beta1-six-missing-flows-2026-12-15
- feat/beta1-ui-source-integration
- feat/branding-inone-app-icon-2026-11-26
- feat/branding-inone-icon-main-integration-2026-11-29
- feat/canonical-mls-g2-reconciliation-2026-11-21
- feat/claude-ui-beta1-integration
- feat/connect-contact-card-screens
- feat/direct-conversation-backend-foundation-2026-12-09
- feat/direct-conversation-native-capability-stage2-2026-12-09
- feat/feed-comments-beta1-2026-12-22-v2
- feat/feed-comments-beta1-2026-12-22
- feat/feed-domain-foundation-beta1-main-7d34b99-20261127
- feat/feed-encrypted-quarantine-api-integration-main-2026-12-22
- feat/feed-encrypted-quarantine-api-integration-v2-2026-12-22
- feat/feed-upload-worker-e2e-acceptance-2026-12-22
- feat/flutter-ui-dart-migration-2026-11-14
- feat/import-all-92-approved-screens
- feat/inone-phone-web-preview
- feat/issue-114-canonical-engine-b-ffi-2026-11-21
- feat/issue-114-engine-b-session-resume-2026-11-21
- feat/mls-attachment-aead-core-2026-11-15
- feat/mls-encrypted-attachment-flow-2026-11-15
- feat/mobile-authenticated-file-download-transport-2026-11-15
- feat/mobile-authenticated-file-download-transport-v2-2026-11-15
- feat/native-mls-persistent-ffi-2026-11-15
- feat/openmls-client-ci-baseline
- feat/openmls-frb-bridge
- feat/p2-push-repository-2026-11-20
- feat/recovery-confirmation-deep-links-2026-11-15
- feat/ui-approval-webview-runtime-2026-11-09
- feature/a2-frb-contract-reconciliation-2026-11-20
- feature/a2-frb-reconciliation-2026-11-19
- feature/beta1-contact-card-mobile-2026-11-27
- feature/beta1-five-screens-isolated-2026-11-23
- feature/beta1-native-chats-screen-2026-11-12
- feature/beta1-nonoverlap-profile-workspace-2026-11-23
- feature/beta1-org-picker-screen-2026-11-26
- feature/beta1-org-purge-p0-execution-2026-11-30
- feature/beta1-organization-picker-leave-main-2026-11-29
- feature/beta1-profile-workspace-main-sync-2026-11-23
- feature/beta1-screen-api-integration-2026-11-12
- feature/beta1-screen-backend-wiring-2026-11-23
- feature/contact-card-package-import-2026-12-02
- feature/contact-card-package-review-2026-12-01
- feature/email-delivery-service-2026-11-16-b1
- feature/email-delivery-service-2026-11-16
- feature/feed-native-screen-integration-2026-12-12
- feature/firebase-native-platforms-2026-11-20
- feature/ios-unsigned-build-2026-11-22
- feature/p0-mls-crash-consistency-2026-11-20
- feature/push-notifications-foundation-2026-11-21
- feature/registration-email-live-smoke-2026-11-18
- feature/stage-3-api-contracts-2026-11-11
- feature/stage-4-native-mls-runtime-2026-11-11
- feature/ui-dart-archive-stage1-2026-11-25
- fix/a1-rust-ffi-concurrency-2026-11-19
- fix/a2-temp-flutter-scaffold-and-ci-response-rule-2026-11-20
- fix/account-document-purge-retry-2026-12-08
- fix/android-keystore-runtime-smoke-2026-11-19
- fix/android-path-provider-jni-smoke-2026-11-19b
- fix/android-path-provider-jni-smoke-2026-11-19c
- fix/android-path-provider-jni-smoke-2026-11-19d
- fix/android-path-provider-jni-smoke-2026-11-19
- fix/api-error-disclosure-2026-11-16
- fix/auth-pin-security-continuation-2026-12-04
- fix/backend-backup-restore-verification-2026-11-21
- fix/backend-compose-runtime-acceptance-2026-11-21
- fix/backend-files-restore-safety-2026-11-21
- fix/backend-revocable-file-downloads-2026-11-15
- fix/beta1-g2-device-bound-file-download-2026-11-18
- fix/beta1-g2-document-lifecycle-auth-2026-11-19
- fix/beta1-p0-backend-2026-11-19
- fix/beta1-pretest-readiness-2026-11-16
- fix/beta1-test-readiness-2026-11-16b
- fix/beta1-test-readiness-2026-11-16
- fix/canonical-backend-identity-2026-11-21
- fix/ci-pr-concurrency-2026-12-09
- fix/ci-readonly-rust-format-2026-11-16
- fix/cleanup-key-email-stepup-allowlist-2026-12-11
- fix/email-ci-server-regex-2026-11-17
- fix/email-delivery-shutdown-and-key-hardening-2026-11-17
- fix/email-delivery-test-readiness-2026-11-17
- fix/email-outbox-key-canonicalization-2026-11-17
- fix/email-outbox-lease-renewal-2026-11-16
- fix/feed-docker-cli-close-confirmation-2026-12-13
- fix/feed-patch-integration
- fix/g2-mls-ffi-hardening-2026-11-19
- fix/issue-1-acceptance-evidence-2026-11-20
- fix/issue-1-inbox-boundaries-main-2026-11-20
- fix/issue-1-inbox-write-boundaries-2026-11-20
- fix/mls-a1-ffi-path-validation-2026-11-19
- fix/mls-welcome-storage-scope-2026-12-04
- fix/openmls-client-fixture-2026-12-13
- fix/p1-canonical-mls-utf8-inbox-2026-11-19
- fix/p1-mls-access-error-regressions-2026-11-19
- fix/p1-mls-resilience-tests-2026-11-19
- fix/profile-sec-mls-membership-revocation-2026-11-26
- fix/purge-catalog-finalization-2026-12-08
- fix/reconcile-pr-116-117-after-119-2026-11-22
- fix/revoked-device-cleanup-auth-2026-12-09
- fix/revoked-device-org-local-erasure-2026-12-08
- fix/security-hygiene-and-ci-2026-11-16
- fix/server-message-idempotency-atomic-2026-11-20
- handoff/agent-continuation-2026-11-29
- integrate/pr59-on-current-flutter-2026-11-20
- integration/beta1-mls-g2-main-2026-11-22
- integration/beta1-notifications-2026-12-17
- integration/contact-card-claude-package-2026-12-03
- integration/contact-card-main-first-2026-12-10
- integration/contact-card-main-sync-2026-12-09
- integration/feed-main-2026-12-13
- integration/feed-main-candidate-2026-12-12
- integration/feed-main-candidate-v2-2026-12-12
- integration/g2-engine-b-pr90-pr94-2026-11-22
- integration/g2-engine-b-pr90-pr94-main-sync-2026-11-22
- integration/g2-engine-b-pr90-regression-port-2026-11-23
- integration/g2-org-requests-main-2026-11-22
- integration/g2-org-requests-main-sync-2026-11-23
- integration/g2-pr90-engine-b-main-2026-11-22-r1
- integration/g2-pr90-engine-b-main-2026-11-22
- integration/pr131-on-main-2026-11-23
- lockfile-refresh-pr116
- main
- planning/beta-2.0-cto-2026-11-24
- planning/beta-2.0-roadmap
- recovery/beta1-six-flows-main-integration-2026-12-19
- recovery/p0-reimplementation
- recovery/p0-wave3-applied
- recovery/p0-wave3-rustfmt
- recovery/p0-wave3-validation
- recovery/p0-wave3-validation-rerun
- recovery/source-artifacts-2026-11-08
- security/beta1-backend-remediation-2026-11-24
- security/beta1-stage3-runtime-hardening-2026-11-25
- security/beta1-stage4-db-integrity-2026-11-25
- security/beta1-stage5-supply-chain-2026-11-25
- security/beta1-stage5-supply-chain-main-2026-11-25
- security/f01-f02-pg-verify-2026-11-10
- security/native-cleanup-key-enrollment-2026-12-09
- security/native-cleanup-key-enrollment-clean-2026-12-10
- security/native-cleanup-key-enrollment-final-2026-12-10
- security/native-cleanup-key-enrollment-main-sync-2026-12-10
- security/native-cleanup-key-enrollment-main-sync-final-2026-12-10
- security/native-cleanup-key-enrollment-sync-2026-12-10
- security/native-cleanup-key-enrollment-synced-2026-12-10
- security/native-cleanup-key-main-ready-2026-12-11
- security/openmls-092-compat-hardening-2026-11-27
- security/prototype/openmls-092-sqlcipher-compat-2026-11-26
- security/prototype-openmls-0.10-sqlcipher-2026-11-26
- security/prototype-openmls-092-sqlcipher-compat-2026-11-26
- security/prototype-openmls-signer-compat-2026-11-26
- security/remove-biometric-test-private-material-2026-12-10-v2
- security/remove-biometric-test-private-material-2026-12-10
- security/revoked-device-cleanup-challenge-2026-12-09
- security/revoked-device-cleanup-native-protocol-2026-12-11
- security/secretless-test-signature-vectors-2026-12-10
- security/secretless-test-vectors-2026-12-10-v2
- snapshot/p0-and-groups-2026-11-08
- stage0/identity-engineering-readiness-2026-11-13
- stage0/identity-readiness-2026-11-13
- task/beta1-stage4-mls-merge-audit-2026-11-14
- task/ui-archive-import-2026-11-09
- test/enable-native-mls-2026-12-09
- test/feed-upload-enabled-ci-2026-12-22
- test/profile-own-contract-privacy-2026-12-13
- tmp/beta1-pretest-rebase-2026-11-16
- tmp/rebase-feed-post-lifecycle-2026-12-22
- tmp/rebase-feed-worker-cleanup-2026-12-22
- tmp/rebase-feed-worker-e2e-2026-12-22
- tmp/rebase-pr71-2026-11-17
- work/auth-pin-audit-post-main-2026-12-05
- work/auth-security-beta1-post169-2026-11-29
- work/chat-groups-beta1-implementation-2026-11-26
- work/chat-groups-beta1-implementation-2026-11-27
- work/chats-groups-contacts-beta1-2026-11-29
- work/feed-authenticated-upload-intake-2026-12-09
- work/feed-docker-cgroup-acceptance-2026-12-10
- work/feed-docker-termination-evidence-2026-12-10
- work/feed-job-orchestration-2026-12-09
- work/feed-lease-fencing-2026-12-09
- work/feed-media-profile-beta1-2026-11-29
- work/feed-postgres-lease-adapter-2026-12-09
- work/feed-supervisor-integration-clean-2026-12-09
- work/feed-worker-shutdown-lifecycle-2026-12-09
- work/feed-worker-supervisor-cgroupv2-2026-12-09
- work/mls-key-material-ownership-2026-12-04
- work/mls-membership-revocation-post169-2026-11-29
- work/mls-production-acceptance-2026-11-23

## Patch overlap and supersession

Full patch-overlap and unique-artifact disposition was not completed for all PRs. No PR or branch was closed, merged, deleted, rebased or modified. Follow development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md before superseding any PR.
