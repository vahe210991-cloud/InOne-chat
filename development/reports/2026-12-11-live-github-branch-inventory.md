# InOne GitHub: live PR и branch inventory

**Снимок:** 11 декабря 2026 (GitHub REST API).  
**Репозиторий:** `vahe210991-cloud/InOne-chat`  
**Default branch:** `main`  
**HEAD main:** `e347946bce433b8974ebecefe3e65e824715438b`  
**Метод:** PR перечислены через REST `/pulls?state=all` с пагинацией; ветки через GitHub branch search с тремя страницами. Связи определяются строго по `base.ref → head.ref`, не по названиям.

## Сводка

| Метрика | Значение |
|---|---:|
| Всего PR в REST inventory | 229 |
| Открытые PR | 82 |
| Открытые Draft | 47 |
| Открытые Ready for review | 35 |
| Слитые PR | 78 |
| Закрытые без merge | 69 |
| Ветки в репозитории | 261 |
| Ветки, используемые как head хотя бы одного PR | 217 |
| Существующие ветки без соответствующего PR head | 43 |
| PR head refs, которых сейчас нет среди веток | 7 |

> Этот снимок точнее предыдущего дерева: поисковый индекс PR вернул только 192 записи, тогда как paginated REST API вернул 229. Предыдущая версия `PROJECT-BRANCH-TREE.md` указывала 224 PR и сводку 81/75/68. На дату этого снимка актуальные значения: 229 / 82 / 78 / 69. Не использовать старые числа для текущей инвентаризации.

## Состояние main

- `main` на `e347946bce433b8974ebecefe3e65e824715438b`.
- Последний commit: `security: remove private material from biometric test fixtures (#257)`.
- API branch payload сообщает `protected=false`, `protection.enabled=false`. Защита ветки не включена.
- Никакие настройки репозитория не менялись в рамках инвентаризации.

## Все открытые PR, сгруппированные по фактическому base


### Base: `main`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) | Recovery: preserve P0 patches and Beta 1.0 handoff artifacts | Draft | `main` | `recovery/source-artifacts-2026-11-08` |
| [#26](https://github.com/vahe210991-cloud/InOne-chat/pull/26) | recovery: preserve P0 snapshot and group feature requirements | Draft | `main` | `snapshot/p0-and-groups-2026-11-08` |
| [#27](https://github.com/vahe210991-cloud/InOne-chat/pull/27) | product: Beta 2.0 and later roadmap candidates | Draft | `main` | `planning/beta-2.0-roadmap` |
| [#32](https://github.com/vahe210991-cloud/InOne-chat/pull/32) | docs(development): add timestamped 2026-11-09 status report | Draft | `main` | `docs/dev-report-2026-11-09-0809` |
| [#33](https://github.com/vahe210991-cloud/InOne-chat/pull/33) | docs(development): mandate for all AI agents and timestamped reporting | Draft | `main` | `docs/mandatory-ai-agent-protocol-2026-11-09` |
| [#34](https://github.com/vahe210991-cloud/InOne-chat/pull/34) | docs(audit): full Beta 1.0 and Beta 2.0 functional audit | Draft | `main` | `audit/beta1-beta2-full-audit-2026-11-09` |
| [#38](https://github.com/vahe210991-cloud/InOne-chat/pull/38) | docs: daily UI and P0 MLS status 2026-11-09 | Draft | `main` | `automation/daily-audit-2026-11-09-1303` |
| [#50](https://github.com/vahe210991-cloud/InOne-chat/pull/50) | Architecture v0.1 — Propo, InOne Business and InOne | Draft | `main` | `architecture/product-and-platform-blueprint-2026-11-13` |
| [#60](https://github.com/vahe210991-cloud/InOne-chat/pull/60) | docs(architecture): propose OneBot platform and StickyBot | Draft | `main` | `docs/bots-stickers-platform-2026-11-16` |
| [#80](https://github.com/vahe210991-cloud/InOne-chat/pull/80) | docs(beta1): define full readiness checklist and acceptance gates | Draft | `main` | `docs/beta1-full-readiness-checklist-2026-11-18` |
| [#86](https://github.com/vahe210991-cloud/InOne-chat/pull/86) | fix(beta1): bind signed file downloads to active devices | Draft | `main` | `fix/beta1-g2-device-bound-file-download-2026-11-18` |
| [#97](https://github.com/vahe210991-cloud/InOne-chat/pull/97) | [Draft] A2: FRB reconciliation audit and clean-generation baseline | Draft | `main` | `feature/a2-frb-reconciliation-2026-11-19` |
| [#110](https://github.com/vahe210991-cloud/InOne-chat/pull/110) | docs(mls): reconcile Issue #1 acceptance evidence | Draft | `main` | `fix/issue-1-acceptance-evidence-2026-11-20` |
| [#127](https://github.com/vahe210991-cloud/InOne-chat/pull/127) | [DRAFT] feat(beta1): integrate G2 organization requests on current main | Draft | `main` | `integration/g2-org-requests-main-2026-11-22` |
| [#149](https://github.com/vahe210991-cloud/InOne-chat/pull/149) | [Draft] docs(beta2): CTO roadmap and Identity Phase 1 foundation | Draft | `main` | `planning/beta-2.0-cto-2026-11-24` |
| [#156](https://github.com/vahe210991-cloud/InOne-chat/pull/156) | [Draft] docs(identity): record WP-01 compatibility discovery | Draft | `main` | `audit/beta2-identity-compatibility-2026-11-25` |
| [#158](https://github.com/vahe210991-cloud/InOne-chat/pull/158) | [Draft] docs(ui): record Dart archive integration plan and dependencies | Draft | `main` | `feature/ui-dart-archive-stage1-2026-11-25` |
| [#166](https://github.com/vahe210991-cloud/InOne-chat/pull/166) | [Draft] docs(audit): Beta 1.0 chats and groups implementation plan | Draft | `main` | `audit/chat-groups-beta1-main-216c6d9-20261126` |
| [#172](https://github.com/vahe210991-cloud/InOne-chat/pull/172) | docs(feed): approve publications and news feed for Beta 1.0 | Draft | `main` | `docs/feed-beta1-scope-approval-20261126` |
| [#176](https://github.com/vahe210991-cloud/InOne-chat/pull/176) | feat(chats): complete Beta 1.0 chat, group and contact flows | Ready | `main` | `work/chat-groups-beta1-implementation-2026-11-27` |
| [#177](https://github.com/vahe210991-cloud/InOne-chat/pull/177) | [Draft] docs(architecture): define AI-agent operating and test policy | Draft | `main` | `docs/architecture-ai-agent-checks-policy-2026-11-27` |
| [#178](https://github.com/vahe210991-cloud/InOne-chat/pull/178) | build(deps): bump devcontainers/javascript-node from 1-22-bookworm to 5-26-bookworm in /.devcontainer | Ready | `main` | `dependabot/docker/dot-devcontainer/devcontainers/javascript-node-5-26-bookworm` |
| [#181](https://github.com/vahe210991-cloud/InOne-chat/pull/181) | chore(deps): bump actions/checkout from 4.4.0 to 7.0.1 | Ready | `main` | `dependabot/github_actions/actions/checkout-7.0.1` |
| [#182](https://github.com/vahe210991-cloud/InOne-chat/pull/182) | chore(deps): bump actions/upload-artifact from 4.6.2 to 7.0.2 | Ready | `main` | `dependabot/github_actions/actions/upload-artifact-7.0.2` |
| [#183](https://github.com/vahe210991-cloud/InOne-chat/pull/183) | build(deps): bump anchore/sbom-action from 0.24.0 to 0.24.4 | Ready | `main` | `dependabot/github_actions/anchore/sbom-action-0.24.4` |
| [#184](https://github.com/vahe210991-cloud/InOne-chat/pull/184) | chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/rusqlite-0.43.0` |
| [#185](https://github.com/vahe210991-cloud/InOne-chat/pull/185) | build(deps): bump actions/download-artifact from 4.3.0 to 8.0.2 | Ready | `main` | `dependabot/github_actions/actions/download-artifact-8.0.2` |
| [#186](https://github.com/vahe210991-cloud/InOne-chat/pull/186) | chore(deps): bump sha2 from 0.10.9 to 0.11.3 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.2` |
| [#187](https://github.com/vahe210991-cloud/InOne-chat/pull/187) | build(deps): bump actions/github-script from 7.1.0 to 9.0.0 | Ready | `main` | `dependabot/github_actions/actions/github-script-9.0.0` |
| [#189](https://github.com/vahe210991-cloud/InOne-chat/pull/189) | chore(deps): bump aes-gcm from 0.10.3 to 0.11.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-gcm-0.11.1` |
| [#192](https://github.com/vahe210991-cloud/InOne-chat/pull/192) | chore(deps): bump aes from 0.8.4 to 0.9.4 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-0.9.4` |
| [#193](https://github.com/vahe210991-cloud/InOne-chat/pull/193) | build(deps-dev): bump @noble/ciphers from 2.1.1 to 2.4.0 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.4.0` |
| [#194](https://github.com/vahe210991-cloud/InOne-chat/pull/194) | build(deps): bump ureq from 2.12.1 to 3.5.2 in /inone-engine-poc-0.6.0/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/ureq-3.5.2` |
| [#195](https://github.com/vahe210991-cloud/InOne-chat/pull/195) | build(deps): bump ureq from 2.12.1 to 3.5.2 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.5.2` |
| [#197](https://github.com/vahe210991-cloud/InOne-chat/pull/197) | chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/base64-0.23.1` |
| [#198](https://github.com/vahe210991-cloud/InOne-chat/pull/198) | chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-engine-poc-0.6.0/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/base64-0.23.1` |
| [#199](https://github.com/vahe210991-cloud/InOne-chat/pull/199) | build(deps-dev): bump @noble/curves from 2.0.1 to 2.4.0 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.4.0` |
| [#200](https://github.com/vahe210991-cloud/InOne-chat/pull/200) | chore(deps): bump ghash from 0.5.1 to 0.6.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ghash-0.6.0` |
| [#201](https://github.com/vahe210991-cloud/InOne-chat/pull/201) | chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-engine-poc-0.6.0/mobile-mls/mls-client | Ready | `main` | `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/rusqlite-0.43.0` |
| [#203](https://github.com/vahe210991-cloud/InOne-chat/pull/203) | chore(deps): bump sha2 from 0.10.9 to 0.11.3 in /mobile/rust | Ready | `main` | `dependabot/cargo/mobile/rust/sha2-0.11.2` |
| [#204](https://github.com/vahe210991-cloud/InOne-chat/pull/204) | build(deps): bump jni from 0.21.1 to 0.22.4 in /mobile/rust | Ready | `main` | `dependabot/cargo/mobile/rust/jni-0.22.4` |
| [#205](https://github.com/vahe210991-cloud/InOne-chat/pull/205) | chore(deps): bump getrandom from 0.3.4 to 0.4.3 in /mobile/rust | Ready | `main` | `dependabot/cargo/mobile/rust/getrandom-0.4.3` |
| [#208](https://github.com/vahe210991-cloud/InOne-chat/pull/208) | docs(handoff): Beta 1.0 continuation for next AI agent | Draft | `main` | `handoff/agent-continuation-2026-11-29` |
| [#211](https://github.com/vahe210991-cloud/InOne-chat/pull/211) | [Draft] docs(calls): complete Gate 0 source audit | Draft | `main` | `audit/calls-gate0-source-audit-2026-12-01` |
| [#212](https://github.com/vahe210991-cloud/InOne-chat/pull/212) | [Draft] docs(calls): propose Beta 1.0 WBS and security contracts | Draft | `main` | `docs/calls-beta1-wbs-identity-control-2026-12-03` |
| [#216](https://github.com/vahe210991-cloud/InOne-chat/pull/216) | build(deps): bump node from 22-alpine to 25-alpine in /inone-engine-poc-0.6.0 | Ready | `main` | `dependabot/docker/inone-engine-poc-0.6.0/node-25-alpine` |
| [#217](https://github.com/vahe210991-cloud/InOne-chat/pull/217) | build(deps): bump node from 22-alpine to 25-alpine in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/docker/inone-development-archive-0.6.0/engine/node-25-alpine` |
| [#218](https://github.com/vahe210991-cloud/InOne-chat/pull/218) | chore(deps-dev): bump ts-mls from 1.6.4 to 2.0.0 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/ts-mls-2.0.0` |
| [#219](https://github.com/vahe210991-cloud/InOne-chat/pull/219) | chore(deps): bump actions/setup-node from 4.4.0 to 7.2.0 | Ready | `main` | `dependabot/github_actions/actions/setup-node-7.2.0` |
| [#220](https://github.com/vahe210991-cloud/InOne-chat/pull/220) | build(deps): bump libphonenumber-js from 1.13.15 to 1.13.18 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.18` |
| [#221](https://github.com/vahe210991-cloud/InOne-chat/pull/221) | build(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.1.0 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.1.0` |
| [#222](https://github.com/vahe210991-cloud/InOne-chat/pull/222) | build(deps): bump nodemailer from 10.3.1 to 10.6.3 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.3` |
| [#223](https://github.com/vahe210991-cloud/InOne-chat/pull/223) | build(deps-dev): bump smtp-server from 3.21.3 to 3.21.9 in /inone-development-archive-0.6.0/engine | Ready | `main` | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.9` |
| [#224](https://github.com/vahe210991-cloud/InOne-chat/pull/224) | build(deps): bump android-native-keyring-store from 1.0.0 to 2.0.0 in /mobile/rust | Ready | `main` | `dependabot/cargo/mobile/rust/android-native-keyring-store-2.0.0` |
| [#230](https://github.com/vahe210991-cloud/InOne-chat/pull/230) | [Draft] feat(feed): isolate encrypted quarantine and processed media storage | Draft | `main` | `work/feed-media-profile-beta1-2026-11-29` |
| [#234](https://github.com/vahe210991-cloud/InOne-chat/pull/234) | docs(calls): post-merge architecture re-audit | Draft | `main` | `audit/calls-post-merge-architecture-2026-12-09` |
| [#235](https://github.com/vahe210991-cloud/InOne-chat/pull/235) | docs(audit): independent InOne project assessment | Draft | `main` | `audit/independent-project-audit-2026-12-09` |
| [#236](https://github.com/vahe210991-cloud/InOne-chat/pull/236) | docs(calls): DirectConversation Architecture V2 | Draft | `main` | `docs/calls-architecture-v2-2026-12-09` |
| [#237](https://github.com/vahe210991-cloud/InOne-chat/pull/237) | [Draft] Contact Card backend and Flutter foundation on current main | Draft | `main` | `integration/contact-card-main-sync-2026-12-09` |
| [#240](https://github.com/vahe210991-cloud/InOne-chat/pull/240) | [Draft] feat(feed): add Linux Docker cgroup v2 worker supervisor | Draft | `main` | `work/feed-worker-supervisor-cgroupv2-2026-12-09` |
| [#241](https://github.com/vahe210991-cloud/InOne-chat/pull/241) | [Draft] feat(feed): integrate isolated worker supervisor with Feed pipeline | Draft | `main` | `work/feed-supervisor-integration-clean-2026-12-09` |
| [#244](https://github.com/vahe210991-cloud/InOne-chat/pull/244) | docs: approve Feed scope for Beta 1.0 | Draft | `main` | `docs/feed-beta1-owner-scope-decision-2026-12-09` |
| [#245](https://github.com/vahe210991-cloud/InOne-chat/pull/245) | docs: add Feed Beta 1.0 WBS addendum | Draft | `main` | `docs/feed-beta1-wbs-addendum-v1-2026-12-09` |
| [#249](https://github.com/vahe210991-cloud/InOne-chat/pull/249) | docs: reconcile Native MLS main status and CI acceptance | Ready | `main` | `docs/native-mls-main-ci-acceptance-2026-12-09` |
| [#252](https://github.com/vahe210991-cloud/InOne-chat/pull/252) | docs(direct): audit Stage 2 native capability boundary | Draft | `main` | `feat/direct-conversation-native-capability-stage2-2026-12-09` |
| [#256](https://github.com/vahe210991-cloud/InOne-chat/pull/256) | fix: repair native cleanup signing integration | Ready | `main` | `security/native-cleanup-key-enrollment-clean-2026-12-10` |
| [#260](https://github.com/vahe210991-cloud/InOne-chat/pull/260) | docs(contact-card): record main-first integration audit | Draft | `main` | `docs/contact-card-main-sync-audit-2026-12-10` |
| [#261](https://github.com/vahe210991-cloud/InOne-chat/pull/261) | ci(contact-card): add main-first source preflight runner | Draft | `main` | `ci/contact-card-preflight-2026-12-10` |
| [#262](https://github.com/vahe210991-cloud/InOne-chat/pull/262) | fix: sync native cleanup signing integration with main | Ready | `main` | `security/native-cleanup-key-enrollment-final-2026-12-10` |

### Base: `architecture/product-and-platform-blueprint-2026-11-13`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#51](https://github.com/vahe210991-cloud/InOne-chat/pull/51) | Identity Stage 0 — engineering readiness and contracts | Draft | `architecture/product-and-platform-blueprint-2026-11-13` | `stage0/identity-engineering-readiness-2026-11-13` |

### Base: `feat/beta1-full-screen-api-harness`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#29](https://github.com/vahe210991-cloud/InOne-chat/pull/29) | feat(web): add phone-ready InOne visual preview | Draft | `feat/beta1-full-screen-api-harness` | `feat/inone-phone-web-preview` |

### Base: `feat/beta1-g2-org-admin-requests-2026-11-18`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#89](https://github.com/vahe210991-cloud/InOne-chat/pull/89) | fix(g2): complete encrypted document lifecycle and authorization checks | Ready | `feat/beta1-g2-org-admin-requests-2026-11-18` | `fix/beta1-g2-document-lifecycle-auth-2026-11-19` |

### Base: `feature/beta1-organization-picker-leave-main-2026-11-29`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#226](https://github.com/vahe210991-cloud/InOne-chat/pull/226) | Audit revoked-device organization data erasure gaps | Draft | `feature/beta1-organization-picker-leave-main-2026-11-29` | `audit/org-revocation-local-erasure-2026-12-08` |

### Base: `feature/email-delivery-service-2026-11-16-b1`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#62](https://github.com/vahe210991-cloud/InOne-chat/pull/62) | docs(audit): OneBot and StickyBot API contract readiness | Draft | `feature/email-delivery-service-2026-11-16-b1` | `audit/onebot-stickybot-contract-readiness-2026-11-16` |

### Base: `security/native-cleanup-key-enrollment-main-sync-2026-12-10`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#263](https://github.com/vahe210991-cloud/InOne-chat/pull/263) | [Draft] feat(mls): add revoked-device cleanup transport | Draft | `security/native-cleanup-key-enrollment-main-sync-2026-12-10` | `security/revoked-device-cleanup-native-protocol-2026-12-11` |

### Base: `work/feed-authenticated-upload-intake-2026-12-09`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#251](https://github.com/vahe210991-cloud/InOne-chat/pull/251) | [Draft] fix(feed): drain heartbeat on worker shutdown | Draft | `work/feed-authenticated-upload-intake-2026-12-09` | `work/feed-worker-shutdown-lifecycle-2026-12-09` |

### Base: `work/feed-job-orchestration-2026-12-09`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#248](https://github.com/vahe210991-cloud/InOne-chat/pull/248) | [Draft] feat(feed): add authenticated streaming media intake | Draft | `work/feed-job-orchestration-2026-12-09` | `work/feed-authenticated-upload-intake-2026-12-09` |

### Base: `work/feed-lease-fencing-2026-12-09`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#246](https://github.com/vahe210991-cloud/InOne-chat/pull/246) | feat(feed): add PostgreSQL lease fencing and READY persistence | Draft | `work/feed-lease-fencing-2026-12-09` | `work/feed-postgres-lease-adapter-2026-12-09` |

### Base: `work/feed-postgres-lease-adapter-2026-12-09`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#247](https://github.com/vahe210991-cloud/InOne-chat/pull/247) | [Draft] feat(feed): add durable job intake and worker orchestration | Draft | `work/feed-postgres-lease-adapter-2026-12-09` | `work/feed-job-orchestration-2026-12-09` |

### Base: `work/feed-supervisor-integration-clean-2026-12-09`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#242](https://github.com/vahe210991-cloud/InOne-chat/pull/242) | [Draft] feat(feed): add durable lease fencing contract | Draft | `work/feed-supervisor-integration-clean-2026-12-09` | `work/feed-lease-fencing-2026-12-09` |

### Base: `work/feed-worker-shutdown-lifecycle-2026-12-09`

| PR | Назначение | Состояние | Base | Head |
|---|---|---|---|---|
| [#254](https://github.com/vahe210991-cloud/InOne-chat/pull/254) | [Draft] fix(feed): require confirmed Docker worker cleanup | Draft | `work/feed-worker-shutdown-lifecycle-2026-12-09` | `work/feed-docker-termination-evidence-2026-12-10` |
| [#259](https://github.com/vahe210991-cloud/InOne-chat/pull/259) | [Draft] chore(feed): sync main after DirectConversation foundation merge | Draft | `work/feed-worker-shutdown-lifecycle-2026-12-09` | `main` |


## Важные архитектурные цепочки и расхождения

### Feed

```text
main
├── #240  work/feed-worker-supervisor-cgroupv2-2026-12-09
└── #241  work/feed-supervisor-integration-clean-2026-12-09
    └── #242  work/feed-lease-fencing-2026-12-09
        └── #246  work/feed-postgres-lease-adapter-2026-12-09
            └── #247  work/feed-job-orchestration-2026-12-09
                └── #248  work/feed-authenticated-upload-intake-2026-12-09
                    └── #251  work/feed-worker-shutdown-lifecycle-2026-12-09
                        ├── #254  work/feed-docker-termination-evidence-2026-12-10
                        │   └── #255 [MERGED into #254]
                        └── #259  base=#251 head=main [OPEN · DRAFT · CONFLICT]
main
└── #230  work/feed-media-profile-beta1-2026-11-29
```

- #255 merged into the stacked Feed base #254, not into main.
- #259 is not a simple fast-forward sync. Comparing its base and head shows divergence: main contains 47 commits not in the Feed base, while the Feed base contains 114 commits not in main; GitHub reports `mergeable=false`. Treat this as a high-risk integration branch, not as a routine update.
- #254 contains 108 commits relative to its base and remains open Draft. No Feed runtime acceptance is inferred from the branch graph alone.

### DirectConversation / Contact Card

- #239 is merged into main at `802ada9325a0fd39a0d309747ad419ef9f10c671`.
- #252 remains Draft against main, but its recorded base SHA is `550b750d93631046684af7a84f14694b105009d9`, older than current main; GitHub reports `mergeable=false`.
- #237 Contact Card integration remains Draft; its recorded base SHA is `334068b5f4078f1a41f887ce343e337593679f22`, older than current main, and GitHub reports `mergeable=false`.
- #260 and #261 are separate documentation/CI preflight branches. #261 records current main as its base SHA; #260 records the earlier `802ada9...` SHA.

### Native cleanup signing / revoked-device cleanup

```text
main
├── #250 [MERGED] revoked-device cleanup challenge protocol
├── #256 [OPEN · READY] native cleanup signing integration (stale/diverged base)
└── #262 [OPEN · READY] sync native cleanup signing integration with main
    [#262 head is not the base of #263]

main
└── security/native-cleanup-key-enrollment-main-sync-2026-12-10
    └── #263 [OPEN · DRAFT] revoked-device cleanup transport
```

- #262 is based on current main SHA and has 2 commits / 12 files changed.
- #256 is based on old SHA `334068b5...`; comparison with current main reports 45 commits behind and 1 ahead. #262 and #256 diverge from their common ancestor. Do not treat #256 as current or merge-ready merely because GitHub says mergeable.
- #263 is based on an intermediate branch not represented by a PR head. That parent branch is 7 commits ahead of main; #263 adds 17 commits on top of it. #263 and #262 diverge (24 commits on the #263 side, 2 on #262 side). #263 is not simply stacked on #262.
- #253 was closed without merge; #250 and #232 were merged. #258 was closed without merge; #257 was merged.

## Existing branches not represented as a PR head

These refs exist in GitHub but are not the head of any PR in the complete REST PR inventory. Their existence does not prove they are obsolete. Preserve pending an explicit owner-approved cleanup audit.

- `artifacts/p0-bundles`
- `audit/stage-3-api-backend-2026-11-11`
- `backup/pr118-pre-main-sync-2026-11-21`
- `backup/pr-87-pre-main-sync-2026-11-22`
- `development`
- `docs/development-environment-2026-11-13`
- `docs/inone-architecture-skeleton-2026-11-18`
- `docs/inone-identity-design-localization`
- `docs/repository-branch-map-2026-11-18`
- `engine-poc`
- `feat/auth-senior-backend-implementation-2026-11-26`
- `feat/recovery-confirmation-deep-links-2026-11-15`
- `feature/beta1-contact-card-mobile-2026-11-27`
- `feature/beta1-five-screens-isolated-2026-11-23`
- `feature/beta1-nonoverlap-profile-workspace-2026-11-23`
- `feature/beta1-profile-workspace-main-sync-2026-11-23`
- `feature/contact-card-package-import-2026-12-02`
- `feature/contact-card-package-review-2026-12-01`
- `feature/email-delivery-service-2026-11-16`
- `fix/a2-temp-flutter-scaffold-and-ci-response-rule-2026-11-20`
- `fix/android-path-provider-jni-smoke-2026-11-19`
- `fix/auth-pin-security-continuation-2026-12-04`
- `fix/mls-a1-ffi-path-validation-2026-11-19`
- `integrate/pr59-on-current-flutter-2026-11-20`
- `integration/contact-card-claude-package-2026-12-03`
- `integration/g2-engine-b-pr90-regression-port-2026-11-23`
- `integration/g2-org-requests-main-sync-2026-11-23`
- `integration/g2-pr90-engine-b-main-2026-11-22`
- `integration/pr131-on-main-2026-11-23`
- `lockfile-refresh-pr116`
- `security/native-cleanup-key-enrollment-main-sync-2026-12-10`
- `security/native-cleanup-key-enrollment-main-sync-final-2026-12-10`
- `security/native-cleanup-key-enrollment-sync-2026-12-10`
- `security/native-cleanup-key-enrollment-synced-2026-12-10`
- `security/openmls-092-compat-hardening-2026-11-27`
- `security/remove-biometric-test-private-material-2026-12-10`
- `security/secretless-test-signature-vectors-2026-12-10`
- `stage0/identity-readiness-2026-11-13`
- `tmp/beta1-pretest-rebase-2026-11-16`
- `tmp/rebase-pr71-2026-11-17`
- `work/auth-security-beta1-post169-2026-11-29`
- `work/chats-groups-contacts-beta1-2026-11-29`
- `work/mls-membership-revocation-post169-2026-11-29`

## PR head refs absent from the current branch list

These branch names occur as PR heads in the PR inventory but are not currently present in the branch listing. This can happen after branch deletion on merge/close; no restoration is implied.

- `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.1`
- `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.0.1`
- `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.7`
- `dependabot/github_actions/actions/setup-node-7.1.0`
- `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.17`
- `dependabot/docker/inone-development-archive-0.6.0/engine/node-26-alpine`
- `dependabot/docker/inone-engine-poc-0.6.0/node-26-alpine`

## Safety / scope

- Inventory only. No PR was closed, merged, rebased, updated, or deleted.
- No branch was created for product work and no existing branch was modified.
- No branch was deleted.
- This report does not claim CI/test acceptance; it records GitHub metadata and ref topology.
- Branch protection read is available from the branch payload and currently reports disabled.

## Sources

- [Repository](https://github.com/vahe210991-cloud/InOne-chat)
- [All pull requests](https://github.com/vahe210991-cloud/InOne-chat/pulls)
- [Branch list](https://github.com/vahe210991-cloud/InOne-chat/branches)
- [Existing historical tree](https://github.com/vahe210991-cloud/InOne-chat/blob/main/development/PROJECT-BRANCH-TREE.md)
