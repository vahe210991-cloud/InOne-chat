# InOne — визуальное дерево Git-веток и Pull Requests

**Снимок GitHub:** 10 декабря 2026 · репозиторий `vahe210991-cloud/InOne-chat` · базовая ветка `main`.
**Охват:** 224 PR из доступной истории API (#10–#258); PR #1–#9 отсутствуют в выдаче API и здесь не реконструируются.

## Легенда статусов
- **[СЛИТ]** — PR принят в целевую ветку GitHub.
- **[ОТКРЫТ]** — PR открыт и не является draft.
- **[ОТКРЫТ · DRAFT]** — PR открыт как черновик.
- **[ЗАКРЫТ без merge]** — PR закрыт без слияния.
- Связь строится по `base.ref` → `head.ref`, а не по похожести названий.
- Если базовая ветка не представлена head-веткой другого PR в доступной истории, она вынесена в раздел внешних/непредставленных родителей.

## Сводка
- Всего PR: **224**
- Открыто: **81**
- Слито: **75**
- Закрыто без merge: **68**

## Дерево от main

```text
main
├── [#10](https://github.com/vahe210991-cloud/InOne-chat/pull/10) **[ЗАКРЫТ без merge]** CI: add Node, PostgreSQL and Rust validation workflow
│   └── ветка `ci/inone-engine-validation-2026-11-07`
├── [#15](https://github.com/vahe210991-cloud/InOne-chat/pull/15) **[СЛИТ]** docs: record approved InOne identity, localization and design decisions
│   └── ветка `cto/inone-audit-2026-11-08`
├── [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) **[ОТКРЫТ · DRAFT]** Recovery: preserve P0 patches and Beta 1.0 handoff artifacts
│   └── ветка `recovery/source-artifacts-2026-11-08`
├── [#18](https://github.com/vahe210991-cloud/InOne-chat/pull/18) **[ЗАКРЫТ без merge]** Recovery: validate and restore P0 backend + MLS core
│   └── ветка `recovery/p0-wave3-validation`
├── [#19](https://github.com/vahe210991-cloud/InOne-chat/pull/19) **[ЗАКРЫТ без merge]** Recovery: validate P0 core with restored base reference client
│   └── ветка `recovery/p0-wave3-validation-rerun`
├── [#20](https://github.com/vahe210991-cloud/InOne-chat/pull/20) **[СЛИТ]** docs: add Flutter screen handoff contract for Claude
│   └── ветка `docs/flutter-screen-handoff-claude`
├── [#21](https://github.com/vahe210991-cloud/InOne-chat/pull/21) **[СЛИТ]** feat(mobile): integrate approved InOne screens in Flutter WebView
│   └── ветка `feat/beta1-approved-html-webview`
├── [#22](https://github.com/vahe210991-cloud/InOne-chat/pull/22) **[СЛИТ]** feat(backend): publish restored P0 engine and MLS core
│   └── ветка `recovery/p0-wave3-applied`
├── [#23](https://github.com/vahe210991-cloud/InOne-chat/pull/23) **[ЗАКРЫТ без merge]** feat(mobile): add typed backend API transport foundation
│   └── ветка `feat/beta1-backend-api-foundation`
├── [#24](https://github.com/vahe210991-cloud/InOne-chat/pull/24) **[СЛИТ]** P0 recovery: apply Rust 1.91 formatting and rerun full validation
│   └── ветка `recovery/p0-wave3-rustfmt`
├── [#25](https://github.com/vahe210991-cloud/InOne-chat/pull/25) **[СЛИТ]** P0: durable MLS recovery, membership consistency and idempotent claims
│   └── ветка `recovery/p0-reimplementation`
├── [#26](https://github.com/vahe210991-cloud/InOne-chat/pull/26) **[ОТКРЫТ · DRAFT]** recovery: preserve P0 snapshot and group feature requirements
│   └── ветка `snapshot/p0-and-groups-2026-11-08`
├── [#27](https://github.com/vahe210991-cloud/InOne-chat/pull/27) **[ОТКРЫТ · DRAFT]** product: Beta 2.0 and later roadmap candidates
│   └── ветка `planning/beta-2.0-roadmap`
├── [#28](https://github.com/vahe210991-cloud/InOne-chat/pull/28) **[СЛИТ]** feat(mobile): unified 95-screen QA host and backend API test layer
│   └── ветка `feat/beta1-full-screen-api-harness`
│       ├── [#29](https://github.com/vahe210991-cloud/InOne-chat/pull/29) **[ОТКРЫТ · DRAFT]** feat(web): add phone-ready InOne visual preview
│       │   └── ветка `feat/inone-phone-web-preview`
│       └── [#30](https://github.com/vahe210991-cloud/InOne-chat/pull/30) **[ЗАКРЫТ без merge]** feat(mobile): add typed authenticated chat room list
│           └── ветка `feat/beta1-chat-room-list-data`
│               └── [#31](https://github.com/vahe210991-cloud/InOne-chat/pull/31) **[ЗАКРЫТ без merge]** feat(ui): begin Claude screen handoff integration for Beta 1.0
│                   └── ветка `feat/claude-ui-beta1-integration`
├── [#32](https://github.com/vahe210991-cloud/InOne-chat/pull/32) **[ОТКРЫТ · DRAFT]** docs(development): add timestamped 2026-11-09 status report
│   └── ветка `docs/dev-report-2026-11-09-0809`
├── [#33](https://github.com/vahe210991-cloud/InOne-chat/pull/33) **[ОТКРЫТ · DRAFT]** docs(development): mandate for all AI agents and timestamped reporting
│   └── ветка `docs/mandatory-ai-agent-protocol-2026-11-09`
├── [#34](https://github.com/vahe210991-cloud/InOne-chat/pull/34) **[ОТКРЫТ · DRAFT]** docs(audit): full Beta 1.0 and Beta 2.0 functional audit
│   └── ветка `audit/beta1-beta2-full-audit-2026-11-09`
├── [#35](https://github.com/vahe210991-cloud/InOne-chat/pull/35) **[СЛИТ]** feat(ui): integrate owner-approved Beta 1.0 screen assets
│   └── ветка `feat/beta1-ui-source-integration`
├── [#36](https://github.com/vahe210991-cloud/InOne-chat/pull/36) **[СЛИТ]** Import and verify owner-approved UI archive
│   └── ветка `task/ui-archive-import-2026-11-09`
├── [#37](https://github.com/vahe210991-cloud/InOne-chat/pull/37) **[СЛИТ]** Connect owner-approved HTML screens to Flutter WebView
│   └── ветка `feat/ui-approval-webview-runtime-2026-11-09`
├── [#38](https://github.com/vahe210991-cloud/InOne-chat/pull/38) **[ОТКРЫТ · DRAFT]** docs: daily UI and P0 MLS status 2026-11-09
│   └── ветка `automation/daily-audit-2026-11-09-1303`
├── [#39](https://github.com/vahe210991-cloud/InOne-chat/pull/39) **[ЗАКРЫТ без merge]** feat(mls): adopt Flutter session in persistent OpenMLS client
│   └── ветка `feat/openmls-client-ci-baseline`
│       └── [#40](https://github.com/vahe210991-cloud/InOne-chat/pull/40) **[ЗАКРЫТ без merge]** feat(mls): connect persistent OpenMLS client to Flutter via FRB
│           └── ветка `feat/openmls-frb-bridge`
├── [#42](https://github.com/vahe210991-cloud/InOne-chat/pull/42) **[ЗАКРЫТ без merge]** [Draft] Security: verify F-01/F-02 org-link revocation races on PostgreSQL
│   └── ветка `security/f01-f02-pg-verify-2026-11-10`
├── [#43](https://github.com/vahe210991-cloud/InOne-chat/pull/43) **[СЛИТ]** chore: remove confirmed duplicate archive README
│   └── ветка `cleanup/remove-duplicate-archive-readme-2026-11-11`
├── [#44](https://github.com/vahe210991-cloud/InOne-chat/pull/44) **[СЛИТ]** feat(api): add canonical Beta 1 API contracts and route guards
│   └── ветка `feature/stage-3-api-contracts-2026-11-11`
├── [#45](https://github.com/vahe210991-cloud/InOne-chat/pull/45) **[СЛИТ]** Stage 4 — Native MLS runtime hardening for Beta 1.0
│   └── ветка `feature/stage-4-native-mls-runtime-2026-11-11`
│       ├── [#47](https://github.com/vahe210991-cloud/InOne-chat/pull/47) **[ЗАКРЫТ без merge]** Docs: Beta 1.0 system audit, service map and UI gap plan
│       │   └── ветка `docs/beta1-system-audit-ui-gap-plan-2026-11-12`
│       └── [#48](https://github.com/vahe210991-cloud/InOne-chat/pull/48) **[ЗАКРЫТ без merge]** Beta 1.0: screen API integration and typed Flutter registration slice
│           └── ветка `feature/beta1-screen-api-integration-2026-11-12`
├── [#46](https://github.com/vahe210991-cloud/InOne-chat/pull/46) **[ЗАКРЫТ без merge]** docs(report): record Stage 4 CI triage and current handoff
│   └── ветка `docs/stage-4-native-mls-triage-2026-11-11`
├── [#50](https://github.com/vahe210991-cloud/InOne-chat/pull/50) **[ОТКРЫТ · DRAFT]** Architecture v0.1 — Propo, InOne Business and InOne
│   └── ветка `architecture/product-and-platform-blueprint-2026-11-13`
│       └── [#51](https://github.com/vahe210991-cloud/InOne-chat/pull/51) **[ОТКРЫТ · DRAFT]** Identity Stage 0 — engineering readiness and contracts
│           └── ветка `stage0/identity-engineering-readiness-2026-11-13`
│               └── [#52](https://github.com/vahe210991-cloud/InOne-chat/pull/52) **[ЗАКРЫТ без merge]** Flutter-native Beta 1.0 migration and legacy HTML archival
│                   └── ветка `feat/flutter-ui-dart-migration-2026-11-14`
│                       ├── [#53](https://github.com/vahe210991-cloud/InOne-chat/pull/53) **[ЗАКРЫТ без merge]** docs: Stage 4 and Flutter MLS integration audit
│                       │   └── ветка `task/beta1-stage4-mls-merge-audit-2026-11-14`
│                       ├── [#54](https://github.com/vahe210991-cloud/InOne-chat/pull/54) **[СЛИТ]** [Draft] Security: make file downloads device-bound and revocable
│                       │   └── ветка `fix/backend-revocable-file-downloads-2026-11-15`
│                       ├── [#55](https://github.com/vahe210991-cloud/InOne-chat/pull/55) **[ЗАКРЫТ без merge]** [Draft] Mobile: add authenticated transport for revocable file downloads
│                       │   └── ветка `feat/mobile-authenticated-file-download-transport-2026-11-15`
│                       ├── [#56](https://github.com/vahe210991-cloud/InOne-chat/pull/56) **[СЛИТ]** [Draft] Mobile: add authenticated transport for revocable file downloads
│                       │   └── ветка `feat/mobile-authenticated-file-download-transport-v2-2026-11-15`
│                       ├── [#57](https://github.com/vahe210991-cloud/InOne-chat/pull/57) **[СЛИТ]** [Draft] MLS: add AES-256-GCM attachment crypto core
│                       │   └── ветка `feat/mls-attachment-aead-core-2026-11-15`
│                       ├── [#58](https://github.com/vahe210991-cloud/InOne-chat/pull/58) **[СЛИТ]** [Draft] Mobile: port persistent Rust MLS runtime and Flutter bridge
│                       │   └── ветка `feat/native-mls-persistent-ffi-2026-11-15`
│                       └── [#59](https://github.com/vahe210991-cloud/InOne-chat/pull/59) **[ЗАКРЫТ без merge]** [Draft] MLS: complete encrypted attachment send and receive pipeline
│                           └── ветка `feat/mls-encrypted-attachment-flow-2026-11-15`
├── [#60](https://github.com/vahe210991-cloud/InOne-chat/pull/60) **[ОТКРЫТ · DRAFT]** docs(architecture): propose OneBot platform and StickyBot
│   └── ветка `docs/bots-stickers-platform-2026-11-16`
│       └── [#83](https://github.com/vahe210991-cloud/InOne-chat/pull/83) **[СЛИТ]** chore(bots): sync branch with main · head = main (sync)
├── [#63](https://github.com/vahe210991-cloud/InOne-chat/pull/63) **[ОТКРЫТ · DRAFT]** fix(security): remove test private keys and harden Flutter CI
│   └── ветка `fix/security-hygiene-and-ci-2026-11-16`
├── [#66](https://github.com/vahe210991-cloud/InOne-chat/pull/66) **[ЗАКРЫТ без merge]** fix(ci): remove write access from backend PR formatting job
│   └── ветка `fix/ci-readonly-rust-format-2026-11-16`
├── [#79](https://github.com/vahe210991-cloud/InOne-chat/pull/79) **[СЛИТ]** feat(beta1): integrate verified Beta 1.0 platform history
│   └── ветка `feature/email-delivery-service-2026-11-16-b1`
│       ├── [#62](https://github.com/vahe210991-cloud/InOne-chat/pull/62) **[ОТКРЫТ · DRAFT]** docs(audit): OneBot and StickyBot API contract readiness
│       │   └── ветка `audit/onebot-stickybot-contract-readiness-2026-11-16`
│       ├── [#64](https://github.com/vahe210991-cloud/InOne-chat/pull/64) **[ЗАКРЫТ без merge]** fix(email): renew outbox leases during long SMTP sends
│       │   └── ветка `fix/email-outbox-lease-renewal-2026-11-16`
│       ├── [#65](https://github.com/vahe210991-cloud/InOne-chat/pull/65) **[ЗАКРЫТ без merge]** fix(api): prevent internal error detail disclosure
│       │   └── ветка `fix/api-error-disclosure-2026-11-16`
│       ├── [#67](https://github.com/vahe210991-cloud/InOne-chat/pull/67) **[СЛИТ]** fix: restore Beta 1 pre-test validation
│       │   └── ветка `fix/beta1-pretest-readiness-2026-11-16`
│       ├── [#68](https://github.com/vahe210991-cloud/InOne-chat/pull/68) **[ЗАКРЫТ без merge]** fix(ci): make Beta 1 validation safe and executable
│       │   └── ветка `fix/beta1-test-readiness-2026-11-16`
│       ├── [#69](https://github.com/vahe210991-cloud/InOne-chat/pull/69) **[ЗАКРЫТ без merge]** fix(beta1): close backend test-readiness gaps
│       │   └── ветка `fix/beta1-test-readiness-2026-11-16b`
│       ├── [#70](https://github.com/vahe210991-cloud/InOne-chat/pull/70) **[СЛИТ]** test: fix Email Delivery and Flutter validation readiness
│       │   └── ветка `fix/email-delivery-test-readiness-2026-11-17`
│       │       └── [#73](https://github.com/vahe210991-cloud/InOne-chat/pull/73) **[СЛИТ]** fix(email): enforce canonical outbox encryption key encoding
│       │           └── ветка `fix/email-outbox-key-canonicalization-2026-11-17`
│       ├── [#71](https://github.com/vahe210991-cloud/InOne-chat/pull/71) **[СЛИТ]** fix(email): harden outbox shutdown and encryption key parsing
│       │   └── ветка `fix/email-delivery-shutdown-and-key-hardening-2026-11-17`
│       ├── [#72](https://github.com/vahe210991-cloud/InOne-chat/pull/72) **[ЗАКРЫТ без merge]** fix(email): repair recovery URL syntax blocking validation
│       │   └── ветка `fix/email-ci-server-regex-2026-11-17`
│       ├── [#74](https://github.com/vahe210991-cloud/InOne-chat/pull/74) **[СЛИТ]** test(email): verify registration through PostgreSQL outbox and SMTP
│       │   └── ветка `feature/registration-email-live-smoke-2026-11-18`
│       ├── [#75](https://github.com/vahe210991-cloud/InOne-chat/pull/75) **[СЛИТ]** chore: sync latest main into email delivery readiness branch · head = main (sync)
│       ├── [#76](https://github.com/vahe210991-cloud/InOne-chat/pull/76) **[СЛИТ]** chore: sync Beta 1 screen/API base into email readiness branch
│       │   └── ветка `feature/beta1-screen-api-integration-2026-11-12`
│       │       ├── [#49](https://github.com/vahe210991-cloud/InOne-chat/pull/49) **[ЗАКРЫТ без merge]** Beta 1.0: native Flutter Chats screen backed by rooms API
│       │       │   └── ветка `feature/beta1-native-chats-screen-2026-11-12`
│       │       └── [#61](https://github.com/vahe210991-cloud/InOne-chat/pull/61) **[ЗАКРЫТ без merge]** feat(email): build durable Email Delivery service
│       │           └── ветка `feature/email-delivery-service-2026-11-16-b1`
│       ├── [#77](https://github.com/vahe210991-cloud/InOne-chat/pull/77) **[ЗАКРЫТ без merge]** docs: record Beta 1.0 email delivery stage and merge gates
│       │   └── ветка `docs/beta1-email-delivery-stage-report-2026-11-18`
│       └── [#78](https://github.com/vahe210991-cloud/InOne-chat/pull/78) **[СЛИТ]** docs: record current Beta 1.0 integration evidence
│           └── ветка `docs/beta1-email-delivery-stage-report-integration-2026-11-18`
├── [#80](https://github.com/vahe210991-cloud/InOne-chat/pull/80) **[ОТКРЫТ · DRAFT]** docs(beta1): define full readiness checklist and acceptance gates
│   └── ветка `docs/beta1-full-readiness-checklist-2026-11-18`
├── [#81](https://github.com/vahe210991-cloud/InOne-chat/pull/81) **[ЗАКРЫТ без merge]** audit(beta1): record G1 native UI blockers and migration path
│   └── ветка `audit/beta1-g1-native-ui-2026-11-18`
├── [#82](https://github.com/vahe210991-cloud/InOne-chat/pull/82) **[СЛИТ]** feat(beta1): switch production mobile entry to native Dart UI
│   └── ветка `feat/beta1-native-dart-ui-g1-2026-11-18`
├── [#84](https://github.com/vahe210991-cloud/InOne-chat/pull/84) **[ЗАКРЫТ без merge]** docs(beta1): record G1 native UI merge and CI closeout
│   └── ветка `docs/g1-native-ui-closeout-2026-11-18`
├── [#85](https://github.com/vahe210991-cloud/InOne-chat/pull/85) **[ЗАКРЫТ без merge]** audit(beta1): start G2 native MLS acceptance
│   └── ветка `feat/beta1-g2-mls-audit-2026-11-18`
├── [#86](https://github.com/vahe210991-cloud/InOne-chat/pull/86) **[ОТКРЫТ · DRAFT]** fix(beta1): bind signed file downloads to active devices
│   └── ветка `fix/beta1-g2-device-bound-file-download-2026-11-18`
├── [#87](https://github.com/vahe210991-cloud/InOne-chat/pull/87) **[ЗАКРЫТ без merge]** feat(beta1): connect G2 platform organization request screens
│   └── ветка `feat/beta1-g2-org-admin-requests-2026-11-18`
│       └── [#89](https://github.com/vahe210991-cloud/InOne-chat/pull/89) **[ОТКРЫТ]** fix(g2): complete encrypted document lifecycle and authorization checks
│           └── ветка `fix/beta1-g2-document-lifecycle-auth-2026-11-19`
├── [#88](https://github.com/vahe210991-cloud/InOne-chat/pull/88) **[ЗАКРЫТ без merge]** ci(g2): validate exact G2 head
│   └── ветка `ci/g2-exact-head-validation-2026-11-18`
├── [#90](https://github.com/vahe210991-cloud/InOne-chat/pull/90) **[ЗАКРЫТ без merge]** [Draft] G2 MLS: persistent messaging, encrypted attachments and device-bound downloads
│   └── ветка `fix/g2-mls-ffi-hardening-2026-11-19`
│       ├── [#91](https://github.com/vahe210991-cloud/InOne-chat/pull/91) **[ЗАКРЫТ без merge]** [Superseded] Android PathProvider JNI smoke fix
│       │   └── ветка `fix/android-path-provider-jni-smoke-2026-11-19b`
│       ├── [#93](https://github.com/vahe210991-cloud/InOne-chat/pull/93) **[ЗАКРЫТ без merge]** [Superseded] Android PathProvider JNI smoke fix
│       │   └── ветка `fix/android-path-provider-jni-smoke-2026-11-19c`
│       └── [#94](https://github.com/vahe210991-cloud/InOne-chat/pull/94) **[ЗАКРЫТ без merge]** fix(android): bypass PathProvider JNI lookup in MLS runtime
│           └── ветка `fix/android-path-provider-jni-smoke-2026-11-19d`
├── [#92](https://github.com/vahe210991-cloud/InOne-chat/pull/92) **[СЛИТ]** fix(android): restore native Keystore runtime smoke
│   └── ветка `fix/android-keystore-runtime-smoke-2026-11-19`
├── [#95](https://github.com/vahe210991-cloud/InOne-chat/pull/95) **[СЛИТ]** fix(mls): harden Rust FFI lifecycle and panic boundaries
│   └── ветка `fix/a1-rust-ffi-concurrency-2026-11-19`
├── [#96](https://github.com/vahe210991-cloud/InOne-chat/pull/96) **[СЛИТ]** fix(beta1): close critical backend P0 authorization and atomicity gaps
│   └── ветка `fix/beta1-p0-backend-2026-11-19`
├── [#97](https://github.com/vahe210991-cloud/InOne-chat/pull/97) **[ОТКРЫТ · DRAFT]** [Draft] A2: FRB reconciliation audit and clean-generation baseline
│   └── ветка `feature/a2-frb-reconciliation-2026-11-19`
├── [#98](https://github.com/vahe210991-cloud/InOne-chat/pull/98) **[СЛИТ]** test(mls): cover access failures without room desync
│   └── ветка `fix/p1-mls-access-error-regressions-2026-11-19`
├── [#99](https://github.com/vahe210991-cloud/InOne-chat/pull/99) **[СЛИТ]** test(mls): harden unreadable payload and durable inbox regressions
│   └── ветка `fix/p1-mls-resilience-tests-2026-11-19`
├── [#100](https://github.com/vahe210991-cloud/InOne-chat/pull/100) **[СЛИТ]** fix(mls): harden incoming processing and access failures
│   └── ветка `fix/p1-canonical-mls-utf8-inbox-2026-11-19`
├── [#101](https://github.com/vahe210991-cloud/InOne-chat/pull/101) **[СЛИТ]** ci: complete P1 validation triggers and retain evidence
│   └── ветка `ci/p1-complete-validation-artifacts-2026-11-19`
├── [#102](https://github.com/vahe210991-cloud/InOne-chat/pull/102) **[СЛИТ]** A2: deterministic FRB contract and platform reconciliation
│   └── ветка `feature/a2-frb-contract-reconciliation-2026-11-20`
├── [#103](https://github.com/vahe210991-cloud/InOne-chat/pull/103) **[СЛИТ]** docs(p2): audit push token and profile integration gaps
│   └── ветка `audit/p2-push-profile-2026-11-20`
├── [#104](https://github.com/vahe210991-cloud/InOne-chat/pull/104) **[СЛИТ]** feat(mobile): add typed device push token repository
│   └── ветка `feat/p2-push-repository-2026-11-20`
├── [#105](https://github.com/vahe210991-cloud/InOne-chat/pull/105) **[СЛИТ]** [P0] Prove MLS SQLCipher crash consistency
│   └── ветка `feature/p0-mls-crash-consistency-2026-11-20`
├── [#106](https://github.com/vahe210991-cloud/InOne-chat/pull/106) **[СЛИТ]** feat(mobile): connect Firebase Installation ID registration
│   └── ветка `feature/firebase-native-platforms-2026-11-20`
├── [#107](https://github.com/vahe210991-cloud/InOne-chat/pull/107) **[СЛИТ]** [P0] Make server-side MLS message idempotency atomic
│   └── ветка `fix/server-message-idempotency-atomic-2026-11-20`
├── [#108](https://github.com/vahe210991-cloud/InOne-chat/pull/108) **[ЗАКРЫТ без merge]** [CI validation] G2 MLS fixes on exact source head
│   └── ветка `ci/g2-mls-validation-2026-11-20`
├── [#109](https://github.com/vahe210991-cloud/InOne-chat/pull/109) **[СЛИТ]** [Ops] Add read-only audit for legacy MLS message reservations
│   └── ветка `chore/legacy-client-message-pending-audit-2026-11-20`
├── [#110](https://github.com/vahe210991-cloud/InOne-chat/pull/110) **[ОТКРЫТ · DRAFT]** docs(mls): reconcile Issue #1 acceptance evidence
│   └── ветка `fix/issue-1-acceptance-evidence-2026-11-20`
├── [#111](https://github.com/vahe210991-cloud/InOne-chat/pull/111) **[ЗАКРЫТ без merge]** test(mls): prove crash consistency at inbox journal boundaries
│   └── ветка `fix/issue-1-inbox-write-boundaries-2026-11-20`
├── [#112](https://github.com/vahe210991-cloud/InOne-chat/pull/112) **[СЛИТ]** chore(devcontainer): use current engine and preserve PostgreSQL 16/18 split
│   └── ветка `chore/codespaces-postgres18-current-engine-2026-11-20`
├── [#113](https://github.com/vahe210991-cloud/InOne-chat/pull/113) **[СЛИТ]** [Draft] test(mls): crash recovery at every inbound inbox journal boundary
│   └── ветка `fix/issue-1-inbox-boundaries-main-2026-11-20`
├── [#115](https://github.com/vahe210991-cloud/InOne-chat/pull/115) **[СЛИТ]** ci: harden GitHub Actions and validate Dev Container runtime
│   └── ветка `chore/ci-infrastructure-hardening-2026-11`
├── [#116](https://github.com/vahe210991-cloud/InOne-chat/pull/116) **[ЗАКРЫТ без merge]** [Draft] Reconcile G2 MLS attachments with canonical engine
│   └── ветка `feat/canonical-mls-g2-reconciliation-2026-11-21`
├── [#117](https://github.com/vahe210991-cloud/InOne-chat/pull/117) **[ЗАКРЫТ без merge]** [Draft] MLS: extend canonical Engine B key-store lifecycle contract
│   └── ветка `feat/issue-114-canonical-engine-b-ffi-2026-11-21`
├── [#118](https://github.com/vahe210991-cloud/InOne-chat/pull/118) **[СЛИТ]** feat(push): durable FCM FID notifications and Flutter receive pipeline
│   └── ветка `feature/push-notifications-foundation-2026-11-21`
├── [#119](https://github.com/vahe210991-cloud/InOne-chat/pull/119) **[СЛИТ]** [Draft] MLS: persistent session lifecycle in canonical Engine B
│   └── ветка `feat/issue-114-engine-b-session-resume-2026-11-21`
├── [#120](https://github.com/vahe210991-cloud/InOne-chat/pull/120) **[СЛИТ]** fix(backend): establish canonical InOne backend identity
│   └── ветка `fix/canonical-backend-identity-2026-11-21`
├── [#121](https://github.com/vahe210991-cloud/InOne-chat/pull/121) **[СЛИТ]** test(backend): repair Docker Compose runtime acceptance
│   └── ветка `fix/backend-compose-runtime-acceptance-2026-11-21`
├── [#122](https://github.com/vahe210991-cloud/InOne-chat/pull/122) **[СЛИТ]** fix(backend): harden backup restore verification
│   └── ветка `fix/backend-backup-restore-verification-2026-11-21`
├── [#123](https://github.com/vahe210991-cloud/InOne-chat/pull/123) **[СЛИТ]** fix(backend): harden FILES_DIR restore safety
│   └── ветка `fix/backend-files-restore-safety-2026-11-21`
├── [#124](https://github.com/vahe210991-cloud/InOne-chat/pull/124) **[ЗАКРЫТ без merge]** Draft: integrate persistent MLS Flutter operations on Engine B
│   └── ветка `integration/g2-engine-b-pr90-pr94-2026-11-22`
├── [#125](https://github.com/vahe210991-cloud/InOne-chat/pull/125) **[ЗАКРЫТ без merge]** [Draft] Reconcile PRs #116/#117 with post-#119 Engine B baseline
│   └── ветка `fix/reconcile-pr-116-117-after-119-2026-11-22`
├── [#126](https://github.com/vahe210991-cloud/InOne-chat/pull/126) **[СЛИТ]** [Draft] Reconcile G2 attachments with persistent Engine B after #119
│   └── ветка `integration/beta1-mls-g2-main-2026-11-22`
├── [#127](https://github.com/vahe210991-cloud/InOne-chat/pull/127) **[ОТКРЫТ · DRAFT]** [DRAFT] feat(beta1): integrate G2 organization requests on current main
│   └── ветка `integration/g2-org-requests-main-2026-11-22`
├── [#128](https://github.com/vahe210991-cloud/InOne-chat/pull/128) **[ЗАКРЫТ без merge]** [Draft] G2: prepare selective PR #90 integration on canonical Engine B
│   └── ветка `integration/g2-pr90-engine-b-main-2026-11-22-r1`
├── [#129](https://github.com/vahe210991-cloud/InOne-chat/pull/129) **[ЗАКРЫТ без merge]** [Draft][CI mirror] Validate G2 PR #128 exact SHA
│   └── ветка `ci/g2-pr128-exact-sha-2026-11-22`
├── [#130](https://github.com/vahe210991-cloud/InOne-chat/pull/130) **[СЛИТ]** Draft: sync G2 Engine B Flutter integration onto current main
│   └── ветка `integration/g2-engine-b-pr90-pr94-main-sync-2026-11-22`
├── [#131](https://github.com/vahe210991-cloud/InOne-chat/pull/131) **[СЛИТ]** [Integration][CI validation] Beta 1.0 G2 organization requests + Engine B MLS
│   └── ветка `feature/beta1-screen-backend-wiring-2026-11-23`
├── [#132](https://github.com/vahe210991-cloud/InOne-chat/pull/132) **[СЛИТ]** [Draft] MLS production acceptance: crash consistency, push, recovery and device gates
│   └── ветка `work/mls-production-acceptance-2026-11-23`
├── [#133](https://github.com/vahe210991-cloud/InOne-chat/pull/133) **[ЗАКРЫТ без merge]** [Temporary CI] Verify MLS recovery fixes at 86cf08e
│   └── ветка `ci/verify-mls-fixes-2026-11-23`
├── [#134](https://github.com/vahe210991-cloud/InOne-chat/pull/134) **[ЗАКРЫТ без merge]** [Temporary CI] Verify MLS fixes at 69ba6ad
│   └── ветка `ci/verify-mls-fixes-final-2026-11-23`
├── [#135](https://github.com/vahe210991-cloud/InOne-chat/pull/135) **[СЛИТ]** [Draft] security(beta1): combined Stage 1+2 authorization and file lifecycle remediation
│   └── ветка `security/beta1-backend-remediation-2026-11-24`
├── [#136](https://github.com/vahe210991-cloud/InOne-chat/pull/136) **[ОТКРЫТ · DRAFT]** CI: produce unsigned iOS diagnostic IPA artifact
│   └── ветка `feature/ios-unsigned-build-2026-11-22`
├── [#149](https://github.com/vahe210991-cloud/InOne-chat/pull/149) **[ОТКРЫТ · DRAFT]** [Draft] docs(beta2): CTO roadmap and Identity Phase 1 foundation
│   └── ветка `planning/beta-2.0-cto-2026-11-24`
├── [#152](https://github.com/vahe210991-cloud/InOne-chat/pull/152) **[СЛИТ]** [Draft] security(beta1): Stage 3 runtime, proxy, logging and JWKS hardening
│   └── ветка `security/beta1-stage3-runtime-hardening-2026-11-25`
├── [#154](https://github.com/vahe210991-cloud/InOne-chat/pull/154) **[СЛИТ]** [Draft] security(beta1): Stage 4 database integrity and FCM race hardening
│   └── ветка `security/beta1-stage4-db-integrity-2026-11-25`
│       └── [#157](https://github.com/vahe210991-cloud/InOne-chat/pull/157) **[ЗАКРЫТ без merge]** [Draft] security(beta1): Stage 5 supply-chain and production hardening
│           └── ветка `security/beta1-stage5-supply-chain-2026-11-25`
├── [#156](https://github.com/vahe210991-cloud/InOne-chat/pull/156) **[ОТКРЫТ · DRAFT]** [Draft] docs(identity): record WP-01 compatibility discovery
│   └── ветка `audit/beta2-identity-compatibility-2026-11-25`
├── [#158](https://github.com/vahe210991-cloud/InOne-chat/pull/158) **[ОТКРЫТ · DRAFT]** [Draft] docs(ui): record Dart archive integration plan and dependencies
│   └── ветка `feature/ui-dart-archive-stage1-2026-11-25`
├── [#159](https://github.com/vahe210991-cloud/InOne-chat/pull/159) **[СЛИТ]** [Draft] security(beta1): Stage 5 supply-chain and production hardening
│   └── ветка `security/beta1-stage5-supply-chain-main-2026-11-25`
│       ├── [#163](https://github.com/vahe210991-cloud/InOne-chat/pull/163) **[ЗАКРЫТ без merge]** [Draft] security: prove OpenMLS 0.10 SQLCipher compatibility
│       │   └── ветка `security/prototype-openmls-0.10-sqlcipher-2026-11-26`
│       ├── [#164](https://github.com/vahe210991-cloud/InOne-chat/pull/164) **[ЗАКРЫТ без merge]** test: extend OpenMLS 0.10 legacy signer compatibility prototype
│       │   └── ветка `security/prototype-openmls-signer-compat-2026-11-26`
│       ├── [#165](https://github.com/vahe210991-cloud/InOne-chat/pull/165) **[СЛИТ]** [Draft] security(beta1): validate stable OpenMLS 0.9.2 with patched SQLCipher
│       │   └── ветка `security/prototype-openmls-092-sqlcipher-compat-2026-11-26`
│       └── [#169](https://github.com/vahe210991-cloud/InOne-chat/pull/169) **[СЛИТ]** [Draft] security(beta1): validate stable OpenMLS 0.9.2 with patched SQLCipher
│           └── ветка `security/prototype/openmls-092-sqlcipher-compat-2026-11-26`
├── [#160](https://github.com/vahe210991-cloud/InOne-chat/pull/160) **[СЛИТ]** docs: approve Free-first monetization and Creator Economy strategy
│   └── ветка `docs/monetization-growth-strategy-2026-11-25`
├── [#161](https://github.com/vahe210991-cloud/InOne-chat/pull/161) **[ЗАКРЫТ без merge]** [Draft] feat(mobile): add native organization picker screen
│   └── ветка `feature/beta1-org-picker-screen-2026-11-26`
├── [#162](https://github.com/vahe210991-cloud/InOne-chat/pull/162) **[ЗАКРЫТ без merge]** [Draft] feat(branding): add editable InOne app icon master
│   └── ветка `feat/branding-inone-app-icon-2026-11-26`
├── [#166](https://github.com/vahe210991-cloud/InOne-chat/pull/166) **[ОТКРЫТ · DRAFT]** [Draft] docs(audit): Beta 1.0 chats and groups implementation plan
│   └── ветка `audit/chat-groups-beta1-main-216c6d9-20261126`
├── [#167](https://github.com/vahe210991-cloud/InOne-chat/pull/167) **[ЗАКРЫТ без merge]** [Draft] docs(audit): Beta 1.0 feed and profile implementation plan
│   └── ветка `audit/feed-profile-beta1-main-216c6d9-20261126`
├── [#170](https://github.com/vahe210991-cloud/InOne-chat/pull/170) **[ЗАКРЫТ без merge]** [Draft] docs(audit): account and organization profiles Beta 1.0 plan
│   └── ветка `audit/account-organization-profiles-beta1-main-7d34b99-20261126`
├── [#171](https://github.com/vahe210991-cloud/InOne-chat/pull/171) **[ЗАКРЫТ без merge]** feat(auth): wire Beta 1 registration, login and recovery screens
│   └── ветка `feat/auth-screen-backend-wiring-beta1-2026-11-26`
├── [#172](https://github.com/vahe210991-cloud/InOne-chat/pull/172) **[ОТКРЫТ · DRAFT]** docs(feed): approve publications and news feed for Beta 1.0
│   └── ветка `docs/feed-beta1-scope-approval-20261126`
├── [#173](https://github.com/vahe210991-cloud/InOne-chat/pull/173) **[ЗАКРЫТ без merge]** [Draft] fix(mls): block membership revocation outside MLS commits
│   └── ветка `fix/profile-sec-mls-membership-revocation-2026-11-26`
├── [#174](https://github.com/vahe210991-cloud/InOne-chat/pull/174) **[ЗАКРЫТ без merge]** [Draft] feat(feed): add media-first Beta 1 domain foundation and API proposal
│   └── ветка `feat/feed-domain-foundation-beta1-main-7d34b99-20261127`
├── [#175](https://github.com/vahe210991-cloud/InOne-chat/pull/175) **[ЗАКРЫТ без merge]** feat(chats): complete Beta 1.0 chat, group and contact flows
│   └── ветка `work/chat-groups-beta1-implementation-2026-11-26`
├── [#176](https://github.com/vahe210991-cloud/InOne-chat/pull/176) **[ОТКРЫТ]** feat(chats): complete Beta 1.0 chat, group and contact flows
│   └── ветка `work/chat-groups-beta1-implementation-2026-11-27`
├── [#177](https://github.com/vahe210991-cloud/InOne-chat/pull/177) **[ОТКРЫТ · DRAFT]** [Draft] docs(architecture): define AI-agent operating and test policy
│   └── ветка `docs/architecture-ai-agent-checks-policy-2026-11-27`
├── [#178](https://github.com/vahe210991-cloud/InOne-chat/pull/178) **[ОТКРЫТ]** build(deps): bump devcontainers/javascript-node from 1-22-bookworm to 5-26-bookworm in /.devcontainer
│   └── ветка `dependabot/docker/dot-devcontainer/devcontainers/javascript-node-5-26-bookworm`
├── [#179](https://github.com/vahe210991-cloud/InOne-chat/pull/179) **[ЗАКРЫТ без merge]** build(deps): bump node from 22-alpine to 26-alpine in /inone-engine-poc-0.6.0
│   └── ветка `dependabot/docker/inone-engine-poc-0.6.0/node-26-alpine`
├── [#180](https://github.com/vahe210991-cloud/InOne-chat/pull/180) **[ЗАКРЫТ без merge]** build(deps): bump node from 22-alpine to 26-alpine in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/docker/inone-development-archive-0.6.0/engine/node-26-alpine`
├── [#181](https://github.com/vahe210991-cloud/InOne-chat/pull/181) **[ОТКРЫТ]** chore(deps): bump actions/checkout from 4.4.0 to 7.0.1
│   └── ветка `dependabot/github_actions/actions/checkout-7.0.1`
├── [#182](https://github.com/vahe210991-cloud/InOne-chat/pull/182) **[ОТКРЫТ]** chore(deps): bump actions/upload-artifact from 4.6.2 to 7.0.2
│   └── ветка `dependabot/github_actions/actions/upload-artifact-7.0.2`
├── [#183](https://github.com/vahe210991-cloud/InOne-chat/pull/183) **[ОТКРЫТ]** build(deps): bump anchore/sbom-action from 0.24.0 to 0.24.4
│   └── ветка `dependabot/github_actions/anchore/sbom-action-0.24.4`
├── [#184](https://github.com/vahe210991-cloud/InOne-chat/pull/184) **[ОТКРЫТ]** chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/rusqlite-0.43.0`
├── [#185](https://github.com/vahe210991-cloud/InOne-chat/pull/185) **[ОТКРЫТ]** build(deps): bump actions/download-artifact from 4.3.0 to 8.0.2
│   └── ветка `dependabot/github_actions/actions/download-artifact-8.0.2`
├── [#186](https://github.com/vahe210991-cloud/InOne-chat/pull/186) **[ОТКРЫТ]** chore(deps): bump sha2 from 0.10.9 to 0.11.3 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.2`
├── [#187](https://github.com/vahe210991-cloud/InOne-chat/pull/187) **[ОТКРЫТ]** build(deps): bump actions/github-script from 7.1.0 to 9.0.0
│   └── ветка `dependabot/github_actions/actions/github-script-9.0.0`
├── [#188](https://github.com/vahe210991-cloud/InOne-chat/pull/188) **[ЗАКРЫТ без merge]** build(deps): bump libphonenumber-js from 1.13.15 to 1.13.18 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.17`
├── [#189](https://github.com/vahe210991-cloud/InOne-chat/pull/189) **[ОТКРЫТ]** chore(deps): bump aes-gcm from 0.10.3 to 0.11.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-gcm-0.11.1`
├── [#190](https://github.com/vahe210991-cloud/InOne-chat/pull/190) **[ЗАКРЫТ без merge]** build(deps): bump actions/setup-node from 4.4.0 to 7.2.0
│   └── ветка `dependabot/github_actions/actions/setup-node-7.1.0`
├── [#191](https://github.com/vahe210991-cloud/InOne-chat/pull/191) **[ЗАКРЫТ без merge]** build(deps-dev): bump smtp-server from 3.21.3 to 3.21.9 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.7`
├── [#192](https://github.com/vahe210991-cloud/InOne-chat/pull/192) **[ОТКРЫТ]** chore(deps): bump aes from 0.8.4 to 0.9.4 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-0.9.4`
├── [#193](https://github.com/vahe210991-cloud/InOne-chat/pull/193) **[ОТКРЫТ]** build(deps-dev): bump @noble/ciphers from 2.1.1 to 2.4.0 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.4.0`
├── [#194](https://github.com/vahe210991-cloud/InOne-chat/pull/194) **[ОТКРЫТ]** build(deps): bump ureq from 2.12.1 to 3.5.2 in /inone-engine-poc-0.6.0/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/ureq-3.5.2`
├── [#195](https://github.com/vahe210991-cloud/InOne-chat/pull/195) **[ОТКРЫТ]** build(deps): bump ureq from 2.12.1 to 3.5.2 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.5.2`
├── [#196](https://github.com/vahe210991-cloud/InOne-chat/pull/196) **[ЗАКРЫТ без merge]** build(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.1.0 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.0.1`
├── [#197](https://github.com/vahe210991-cloud/InOne-chat/pull/197) **[ОТКРЫТ]** chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/base64-0.23.1`
├── [#198](https://github.com/vahe210991-cloud/InOne-chat/pull/198) **[ОТКРЫТ]** chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-engine-poc-0.6.0/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/base64-0.23.1`
├── [#199](https://github.com/vahe210991-cloud/InOne-chat/pull/199) **[ОТКРЫТ]** build(deps-dev): bump @noble/curves from 2.0.1 to 2.4.0 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.4.0`
├── [#200](https://github.com/vahe210991-cloud/InOne-chat/pull/200) **[ОТКРЫТ]** chore(deps): bump ghash from 0.5.1 to 0.6.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ghash-0.6.0`
├── [#201](https://github.com/vahe210991-cloud/InOne-chat/pull/201) **[ОТКРЫТ]** chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-engine-poc-0.6.0/mobile-mls/mls-client
│   └── ветка `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/rusqlite-0.43.0`
├── [#202](https://github.com/vahe210991-cloud/InOne-chat/pull/202) **[ЗАКРЫТ без merge]** build(deps): bump nodemailer from 10.3.1 to 10.6.3 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.1`
├── [#203](https://github.com/vahe210991-cloud/InOne-chat/pull/203) **[ОТКРЫТ]** chore(deps): bump sha2 from 0.10.9 to 0.11.3 in /mobile/rust
│   └── ветка `dependabot/cargo/mobile/rust/sha2-0.11.2`
├── [#204](https://github.com/vahe210991-cloud/InOne-chat/pull/204) **[ОТКРЫТ]** build(deps): bump jni from 0.21.1 to 0.22.4 in /mobile/rust
│   └── ветка `dependabot/cargo/mobile/rust/jni-0.22.4`
├── [#205](https://github.com/vahe210991-cloud/InOne-chat/pull/205) **[ОТКРЫТ]** chore(deps): bump getrandom from 0.3.4 to 0.4.3 in /mobile/rust
│   └── ветка `dependabot/cargo/mobile/rust/getrandom-0.4.3`
├── [#206](https://github.com/vahe210991-cloud/InOne-chat/pull/206) **[СЛИТ]** feat(branding): integrate native InOne app icon
│   └── ветка `feat/branding-inone-icon-main-integration-2026-11-29`
├── [#207](https://github.com/vahe210991-cloud/InOne-chat/pull/207) **[СЛИТ]** feat(mobile): integrate organization picker and leave flow
│   └── ветка `feature/beta1-organization-picker-leave-main-2026-11-29`
│       ├── [#210](https://github.com/vahe210991-cloud/InOne-chat/pull/210) **[СЛИТ]** [Draft] Organization purge P0 implementation
│       │   └── ветка `feature/beta1-org-purge-p0-execution-2026-11-30`
│       │       └── [#213](https://github.com/vahe210991-cloud/InOne-chat/pull/213) **[СЛИТ]** Fix MLS Welcome storage-scope isolation
│       │           └── ветка `fix/mls-welcome-storage-scope-2026-12-04`
│       │               └── [#214](https://github.com/vahe210991-cloud/InOne-chat/pull/214) **[СЛИТ]** Harden MLS legacy ownership inventory
│       │                   └── ветка `work/mls-key-material-ownership-2026-12-04`
│       ├── [#225](https://github.com/vahe210991-cloud/InOne-chat/pull/225) **[ЗАКРЫТ без merge]** [Validation only] MLS processed-event room ownership fix
│       │   └── ветка `ci/verify-mls-processed-owner-9631909`
│       ├── [#226](https://github.com/vahe210991-cloud/InOne-chat/pull/226) **[ОТКРЫТ · DRAFT]** Audit revoked-device organization data erasure gaps
│       │   └── ветка `audit/org-revocation-local-erasure-2026-12-08`
│       ├── [#227](https://github.com/vahe210991-cloud/InOne-chat/pull/227) **[СЛИТ]** Fix revoked-device organization database cleanup
│       │   └── ветка `fix/revoked-device-org-local-erasure-2026-12-08`
│       │       └── [#228](https://github.com/vahe210991-cloud/InOne-chat/pull/228) **[ЗАКРЫТ без merge]** [Draft] Make account document cleanup durable and retryable
│       │           └── ветка `fix/account-document-purge-retry-2026-12-08`
│       ├── [#229](https://github.com/vahe210991-cloud/InOne-chat/pull/229) **[СЛИТ]** Fix revoked-device purge catalog finalization and startup smoke test
│       │   └── ветка `fix/purge-catalog-finalization-2026-12-08`
│       └── [#231](https://github.com/vahe210991-cloud/InOne-chat/pull/231) **[СЛИТ]** [Draft] Design cleanup-only recovery for revoked devices
│           └── ветка `docs/revoked-device-purge-recovery-design-2026-12-09`
├── [#208](https://github.com/vahe210991-cloud/InOne-chat/pull/208) **[ОТКРЫТ · DRAFT]** docs(handoff): Beta 1.0 continuation for next AI agent
│   └── ветка `handoff/agent-continuation-2026-11-29`
├── [#209](https://github.com/vahe210991-cloud/InOne-chat/pull/209) **[ЗАКРЫТ без merge]** [Draft] CI workbench for organization purge P0
│   └── ветка `audit/beta1-org-purge-p0-1-4-2026-11-30`
├── [#211](https://github.com/vahe210991-cloud/InOne-chat/pull/211) **[ОТКРЫТ · DRAFT]** [Draft] docs(calls): complete Gate 0 source audit
│   └── ветка `audit/calls-gate0-source-audit-2026-12-01`
├── [#212](https://github.com/vahe210991-cloud/InOne-chat/pull/212) **[ОТКРЫТ · DRAFT]** [Draft] docs(calls): propose Beta 1.0 WBS and security contracts
│   └── ветка `docs/calls-beta1-wbs-identity-control-2026-12-03`
├── [#215](https://github.com/vahe210991-cloud/InOne-chat/pull/215) **[СЛИТ]** fix(security): make PIN and recovery mutations atomic
│   └── ветка `work/auth-pin-audit-post-main-2026-12-05`
├── [#216](https://github.com/vahe210991-cloud/InOne-chat/pull/216) **[ОТКРЫТ]** build(deps): bump node from 22-alpine to 25-alpine in /inone-engine-poc-0.6.0
│   └── ветка `dependabot/docker/inone-engine-poc-0.6.0/node-25-alpine`
├── [#217](https://github.com/vahe210991-cloud/InOne-chat/pull/217) **[ОТКРЫТ]** build(deps): bump node from 22-alpine to 25-alpine in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/docker/inone-development-archive-0.6.0/engine/node-25-alpine`
├── [#218](https://github.com/vahe210991-cloud/InOne-chat/pull/218) **[ОТКРЫТ]** chore(deps-dev): bump ts-mls from 1.6.4 to 2.0.0 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/ts-mls-2.0.0`
├── [#219](https://github.com/vahe210991-cloud/InOne-chat/pull/219) **[ОТКРЫТ]** chore(deps): bump actions/setup-node from 4.4.0 to 7.2.0
│   └── ветка `dependabot/github_actions/actions/setup-node-7.2.0`
├── [#220](https://github.com/vahe210991-cloud/InOne-chat/pull/220) **[ОТКРЫТ]** build(deps): bump libphonenumber-js from 1.13.15 to 1.13.18 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.18`
├── [#221](https://github.com/vahe210991-cloud/InOne-chat/pull/221) **[ОТКРЫТ]** build(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.1.0 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.1.0`
├── [#222](https://github.com/vahe210991-cloud/InOne-chat/pull/222) **[ОТКРЫТ]** build(deps): bump nodemailer from 10.3.1 to 10.6.3 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.3`
├── [#223](https://github.com/vahe210991-cloud/InOne-chat/pull/223) **[ОТКРЫТ]** build(deps-dev): bump smtp-server from 3.21.3 to 3.21.9 in /inone-development-archive-0.6.0/engine
│   └── ветка `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.9`
├── [#224](https://github.com/vahe210991-cloud/InOne-chat/pull/224) **[ОТКРЫТ]** build(deps): bump android-native-keyring-store from 1.0.0 to 2.0.0 in /mobile/rust
│   └── ветка `dependabot/cargo/mobile/rust/android-native-keyring-store-2.0.0`
├── [#230](https://github.com/vahe210991-cloud/InOne-chat/pull/230) **[ОТКРЫТ · DRAFT]** [Draft] feat(feed): isolate encrypted quarantine and processed media storage
│   └── ветка `work/feed-media-profile-beta1-2026-11-29`
├── [#232](https://github.com/vahe210991-cloud/InOne-chat/pull/232) **[СЛИТ]** security: add dedicated device cleanup signing identity
│   └── ветка `fix/revoked-device-cleanup-auth-2026-12-09`
├── [#233](https://github.com/vahe210991-cloud/InOne-chat/pull/233) **[СЛИТ]** ci: scope Actions concurrency by PR and preserve exact-SHA gates
│   └── ветка `fix/ci-pr-concurrency-2026-12-09`
├── [#234](https://github.com/vahe210991-cloud/InOne-chat/pull/234) **[ОТКРЫТ · DRAFT]** docs(calls): post-merge architecture re-audit
│   └── ветка `audit/calls-post-merge-architecture-2026-12-09`
├── [#235](https://github.com/vahe210991-cloud/InOne-chat/pull/235) **[ОТКРЫТ · DRAFT]** docs(audit): independent InOne project assessment
│   └── ветка `audit/independent-project-audit-2026-12-09`
├── [#236](https://github.com/vahe210991-cloud/InOne-chat/pull/236) **[ОТКРЫТ · DRAFT]** docs(calls): DirectConversation Architecture V2
│   └── ветка `docs/calls-architecture-v2-2026-12-09`
├── [#237](https://github.com/vahe210991-cloud/InOne-chat/pull/237) **[ОТКРЫТ · DRAFT]** [Draft] Contact Card backend and Flutter foundation on current main
│   └── ветка `integration/contact-card-main-first-2026-12-10`
├── [#238](https://github.com/vahe210991-cloud/InOne-chat/pull/238) **[СЛИТ]** Enable Native MLS for owner-authorized CI validation
│   └── ветка `test/enable-native-mls-2026-12-09`
├── [#239](https://github.com/vahe210991-cloud/InOne-chat/pull/239) **[ОТКРЫТ · DRAFT]** feat(direct): establish DirectConversation aggregate schema
│   └── ветка `feat/direct-conversation-backend-foundation-2026-12-09`
├── [#240](https://github.com/vahe210991-cloud/InOne-chat/pull/240) **[ОТКРЫТ · DRAFT]** [Draft] feat(feed): add Linux Docker cgroup v2 worker supervisor
│   └── ветка `work/feed-worker-supervisor-cgroupv2-2026-12-09`
├── [#241](https://github.com/vahe210991-cloud/InOne-chat/pull/241) **[ОТКРЫТ · DRAFT]** [Draft] feat(feed): integrate isolated worker supervisor with Feed pipeline
│   └── ветка `work/feed-supervisor-integration-clean-2026-12-09`
│       └── [#242](https://github.com/vahe210991-cloud/InOne-chat/pull/242) **[ОТКРЫТ · DRAFT]** [Draft] feat(feed): add durable lease fencing contract
│           └── ветка `work/feed-lease-fencing-2026-12-09`
│               └── [#246](https://github.com/vahe210991-cloud/InOne-chat/pull/246) **[ОТКРЫТ · DRAFT]** feat(feed): add PostgreSQL lease fencing and READY persistence
│                   └── ветка `work/feed-postgres-lease-adapter-2026-12-09`
│                       └── [#247](https://github.com/vahe210991-cloud/InOne-chat/pull/247) **[ОТКРЫТ · DRAFT]** [Draft] feat(feed): add durable job intake and worker orchestration
│                           └── ветка `work/feed-job-orchestration-2026-12-09`
│                               └── [#248](https://github.com/vahe210991-cloud/InOne-chat/pull/248) **[ОТКРЫТ · DRAFT]** [Draft] feat(feed): add authenticated streaming media intake
│                                   └── ветка `work/feed-authenticated-upload-intake-2026-12-09`
│                                       └── [#251](https://github.com/vahe210991-cloud/InOne-chat/pull/251) **[ОТКРЫТ · DRAFT]** [Draft] fix(feed): drain heartbeat on worker shutdown
│                                           └── ветка `work/feed-worker-shutdown-lifecycle-2026-12-09`
│                                               └── [#254](https://github.com/vahe210991-cloud/InOne-chat/pull/254) **[ОТКРЫТ · DRAFT]** [Draft] fix(feed): require confirmed Docker worker cleanup
│                                                   └── ветка `work/feed-docker-termination-evidence-2026-12-10`
│                                                       └── [#255](https://github.com/vahe210991-cloud/InOne-chat/pull/255) **[ОТКРЫТ · DRAFT]** [Draft] test(feed): prepare isolated Docker cgroup v2 acceptance
│                                                           └── ветка `work/feed-docker-cgroup-acceptance-2026-12-10`
├── [#244](https://github.com/vahe210991-cloud/InOne-chat/pull/244) **[ОТКРЫТ · DRAFT]** docs: approve Feed scope for Beta 1.0
│   └── ветка `docs/feed-beta1-owner-scope-decision-2026-12-09`
├── [#245](https://github.com/vahe210991-cloud/InOne-chat/pull/245) **[ОТКРЫТ · DRAFT]** docs: add Feed Beta 1.0 WBS addendum
│   └── ветка `docs/feed-beta1-wbs-addendum-v1-2026-12-09`
├── [#249](https://github.com/vahe210991-cloud/InOne-chat/pull/249) **[ОТКРЫТ]** docs: reconcile Native MLS main status and CI acceptance
│   └── ветка `docs/native-mls-main-ci-acceptance-2026-12-09`
├── [#250](https://github.com/vahe210991-cloud/InOne-chat/pull/250) **[СЛИТ]** security: add revoked-device cleanup challenge protocol
│   └── ветка `security/revoked-device-cleanup-challenge-2026-12-09`
│       └── [#253](https://github.com/vahe210991-cloud/InOne-chat/pull/253) **[ЗАКРЫТ без merge]** security(mobile): provision native revoked-device cleanup signing key
│           └── ветка `security/native-cleanup-key-enrollment-2026-12-09`
├── [#252](https://github.com/vahe210991-cloud/InOne-chat/pull/252) **[ОТКРЫТ · DRAFT]** docs(direct): audit Stage 2 native capability boundary
│   └── ветка `feat/direct-conversation-native-capability-stage2-2026-12-09`
├── [#256](https://github.com/vahe210991-cloud/InOne-chat/pull/256) **[ОТКРЫТ]** fix: repair native cleanup signing integration
│   └── ветка `security/native-cleanup-key-enrollment-clean-2026-12-10`
├── [#257](https://github.com/vahe210991-cloud/InOne-chat/pull/257) **[ОТКРЫТ · DRAFT]** security: remove private material from biometric test fixtures
│   └── ветка `security/secretless-test-vectors-2026-12-10-v2`
└── [#258](https://github.com/vahe210991-cloud/InOne-chat/pull/258) **[ЗАКРЫТ без merge]** security: remove embedded biometric test private material
    └── ветка `security/remove-biometric-test-private-material-2026-12-10-v2`
```

## Важные текущие узлы

- #50 и #51 — открыты; агенту поручена их актуализация и продолжение. Этот аудит их не изменял.
- #63 — открыт; security successor #257 уже содержит исправление трёх fixture и трёх генераторов. Его exact-head CI ещё выполняется.
- #257 — открыт; единственный оставленный successor для #63.
- #258 — закрыт без merge как дублирующий successor; его head-ветка сохранена.
- #236, #239 и #252 — открыты и принадлежат активной работе владельца; не изменялись.
- Feed-цепочка #240 → #241 → #242 → #246 → #247 → #248 → #251 → #254 → #255 отображается по фактическим base/head ссылкам, без переименования веток.

## Границы достоверности

Это дерево PR-ветвления, восстановленное из GitHub Pull Request base/head refs. Оно не является полным списком всех Git refs репозитория: ветки без PR, удалённые refs и PR вне API-выдачи в него не входят. Статус отражает состояние PR, а не факт физического существования/удаления ветки. Закрытие PR не означает удаления ветки.
