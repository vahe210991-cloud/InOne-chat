# Latest source-of-truth addendum — 2026-11-26

Fetch the live `main` branch before any further work. The dated header below (2026-11-23) is historical and is superseded for current FEED/PROFILE status by this addendum and [CURRENT-STATE.md](CURRENT-STATE.md).

- FEED/PROFILE source audit snapshot: `216c6d9ea4e825182d3fc94b7aa6d9841e0ad250`.
- Source revalidation: main `920e2a2ecef244c925061348eb68c8b09fe63922`; two intervening commits were development-rule documentation only, with no FEED/PROFILE product-source changes.
- Plan initial publication commit: `8260beb7070d959dce17ee423e2768dbea4399c9`; follow-up publication-record correction: `9166a82448d2e06847e7212982aeecaf0acb9f19`; current plan blob: `08b1f984a3ded0543d5c20670c9b4e1d5d6e07ab`.
- Audit report: [2026-11-26 FEED / PROFILE audit](../../development/reports/2026-11-26-feed-profile-beta1-audit.md).
- Implementation plan: [FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md](../../development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md).
- Owner-approved privacy variant В: preserve existing privacy behavior unchanged; no new public/private, visibility, block/follow semantics or expanded access.
- Feed Beta 1.0 scope remains unresolved against WBS v1.1. Do not change the baseline without explicit owner approval.
- No product source, API, schema/migration, workflow, configuration or Flutter UI was changed by this audit. Runtime and dynamic security tests were NOT RUN.

---

# InOne — current source of truth (2026-11-23)

**Current `main` SHA:** `2430b0365ab71c60b0926b27854d17a9090e1fba`
**Last major merge:** PR #131 — G2 organization requests, canonical Engine B MLS and Beta 1.0 screen/backend integration.
**Current audit branch:** `work/mls-production-acceptance-2026-11-23` (draft PR #132), based directly on the current main SHA.

## Authority order

1. Current `main` source at the exact SHA above is the product implementation baseline.
2. Current contracts under `mobile/API-CONTRACTS-BETA-1.md` and backend route source define existing API contracts.
3. `mobile/README.md` and `docs/continuity/CURRENT-STATE.md` contain the latest implementation/acceptance distinction.
4. The latest post-PR131 audit report records exact-SHA evidence, blockers, physical-device status and estimates.
5. Older PR descriptions, branches and continuity sections below are historical records; do not treat their old Engine A, WebView, G1/G2 branch or push-sender claims as current without rechecking the source.

## Non-negotiable current decisions

- Beta 1.0 InOne remains the first product milestone. InOne Identity is a separate later phase.
- Beta 1.0 registration remains local as previously approved.
- Production mobile MLS uses canonical Engine B at `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`; Engine A is not the production runtime.
- `INONE_MLS_NATIVE_ENABLED` remains false by default until exact-SHA validation, physical Android/iOS runtime, two-device MLS and separate owner permission.
- No plaintext fallback for MLS messages or attachments.
- Do not weaken SQLCipher, Android Keystore, iOS protected Keychain or device-revocation controls.
- Production UI is Flutter/Dart. Approved HTML screens are visual references only.
- Do not invent backend routes or connect UI actions without an existing approved contract.
- PR #131 is merged; do not repeat or re-port it.
- No direct main edits, force pushes, stale branch merges, issue closures or PR closures without owner authorization.

## Current acceptance boundary

Source integration is not runtime acceptance. PR #131 head checks were 19/19 PASS. On merge SHA `2430b0365ab71c60b0926b27854d17a9090e1fba`, nine push workflows are present: eight completed PASS, including OpenMLS FRB generation and its iOS native-assets compile; Native MLS validation has four passing jobs, while its iOS Keychain target build was cancelled on the first attempt and a targeted rerun is QUEUED. The exact-SHA acceptance gate is PR-only and N/A for main push. PR #132 code-validation head `87930a5997b9ceb7aea44409b1e0d07020d3c82f` has nine PR workflows queued, including its exact-SHA gate; subsequent report/continuity commits are documentation-only. No completed result for the new Welcome, invalid-UTF-8 or 401/403/404 Rust tests is available yet. No physical two-device acceptance has been recorded.

The backend FCM sender and encrypted PostgreSQL push outbox are implemented and wired; live provider acceptance and physical device display/open remain pending. Beta recovery uses the custom scheme `inone://recovery/confirm`; production Universal/App Links require an owner-supplied production domain and exact app identifiers. Backup/restore implementation exists, but no production restore rehearsal or full operational readiness is accepted.

P0 Issue #1 remains open. The audit found a Welcome transaction gap; a transaction-aware fix and child-process SQLCipher restart tests are on draft PR #132 but have not yet run. Outbound Commit and Flutter/native ACK proof, WAL-specific coverage, P1 integration regressions, physical tests and production operations remain blockers.

**Current estimate (not WBS v1.1):** implementation 90%, verification 73%, release readiness 58%. **Release decision: NOT READY.**

---

# Historical source archive

> **OWNER UI SOURCE ARCHIVE — verified 2026-11-09:** Original `Ui.zip` is stored on `main` (owner upload commit `2050aa7c9fa6ba418bb06fa81964274b6f854a3a`), SHA-256 `cdff61b36673d45332f4809c5a42f1978e715adb3e4dcf280c96d92f3aa758bb`. PR #36 imports its nested `ui-approval.zip` into `mobile/assets/ui-approval/`; package manifest v0.8-approval-batch-2, 24 manifest screen IDs, 31 approved HTML screens, 5 WOFF2 fonts. CI run [#42586579987](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42586579987) passed Flutter analyze/tests and Android preview build after import. Post-import task branch head: `cb09a4058719576df6d589f1f8b59be517b592b5`. This source archive is distinct from the Android APK artifact. Native WebView rendering and live API/bridge acceptance remain pending. Keep PR #36 draft/open pending exact-head CI and owner authorization.

# InOne — источники истины и карта артефактов


> **ТЕКУЩИЙ ИСТОЧНИК ИСТИНЫ — 08.11.2026:** P0 закрыт в `main` на merge commit `97024ab03ce9583e298ee946f3679565007405ca`. PR #25 merged; шесть CI jobs прошли на PR head (run #124). Владелец прислал бандл `InOne-P0-snapshot-2026-11-08.bundle`; его постоянная копия хранится в GitHub branch `artifacts/p0-bundles`, путь `bundles/owner-upload-2026-11-08/InOne-P0-snapshot-2026-11-08.bundle`, SHA-256 `e76fdd39e2e9698d7f32061e3fd4fb3dbc52ef981bb075c6c252a7cce11f391e`. Не запрашивать повторную загрузку. Детали: [P0 closure report](../../development/recovered-source/P0-CLOSURE-2026-11-08.md) и [artifact retention](../../development/ARTIFACT-RETENTION.md). Нижеследующие старые записи сохранены как история.



> **ТЕКУЩИЙ ИСТОЧНИК ИСТИНЫ — 08.11.2026:** P0 закрыт в `main` на merge commit `97024ab03ce9583e298ee946f3679565007405ca`. PR #25 merged; шесть CI jobs прошли на PR head (run #124). Владелец прислал бандл `InOne-P0-snapshot-2026-11-08.bundle`; его постоянная копия хранится в GitHub branch `artifacts/p0-bundles`, путь `bundles/owner-upload-2026-11-08/InOne-P0-snapshot-2026-11-08.bundle`, SHA-256 `e76fdd39e2e9698d7f32061e3fd4fb3dbc52ef981bb075c6c252a7cce11f391e`. Не запрашивать повторную загрузку. Детали: [P0 closure report](../../development/recovered-source/P0-CLOSURE-2026-11-08.md) и [artifact retention](../../development/ARTIFACT-RETENTION.md). Нижеследующие старые записи сохранены как история.


**Срез:** 2026-11-08 08:25 (UTC+3)

## 1. GitHub repository

Основной репозиторий: https://github.com/vahe210991-cloud/InOne-chat

GitHub — постоянное хранилище кода, истории, решений, CI и handoff-документов. Папка `docs/continuity/` — стартовая точка следующего чата.

Не считать наличие архивов 0.6.0 на `main` доказательством наличия последней P0/UI рабочей копии.

## 2. Общая Library — обнаруженные артефакты

Все нижеперечисленные файлы обнаружены в Library в папке `/InOne`. Они доступны как project/library artifacts, но предыдущая попытка materialize бинарных файлов в рабочий контейнер завершилась ошибкой авторизации raw-byte path. Это ограничение текущего способа доступа, а не отсутствие файлов.

### P0 и backend
- `/InOne/InOne-P0-2026-11-08.bundle` — bundle, создан 2026-11-08 04:51 UTC.
- `/InOne/InOne-P0-local-2026-11-08.bundle` — локальный bundle, создан 2026-11-08 04:27 UTC.
- `/InOne/InOne-Backend-MLS-Session-2026-11-08.patch` — session handoff patch.
- `/InOne/INONE-PATCH-016-rust-idempotent-key-package-claim-journal.patch`.
- `/InOne/INONE-PATCH-017-idempotent-invite-retry.patch`.
- `/InOne/INONE-PATCH-018-message-idempotency-fingerprint.patch`.
- `/InOne/INONE-PATCH-019-outbound-ack-reconciliation.patch`.
- `/InOne/INONE-PATCH-020-outbox-restart-reconciliation.patch`.
- `/InOne/P0-ACTUAL-STATE-2026-11-08.md`.
- `/InOne/P0-CTO-ACCEPTANCE.md`.
- `/InOne/INONE-ROADMAP.md`.

### UI / Flutter
- `/InOne/InOne-Beta1-UI-API-2026-11-08-r2.zip`.
- `/InOne/InOne-Beta1-UI-API-2026-11-08.zip`.
- `/InOne/inone-ui-foundation.zip`.
- `/InOne/BETA-1.0-SCOPE.md`.
- `/InOne/MLS-FLUTTER-BRIDGE.md`.

### Дизайн
- `/InOne/InOne-mobile-design-system-curated.html` — исходный curated design-system артефакт (~1.3 MB). Это reference source; не пересобирать его по сниппетам и не заменять макетом, созданным заново.
- В Library есть и отдельный `Propo mobile app design system.html`; это другой продуктовый артефакт. Не путать его с InOne design system.

### Дополнительные handoff / worklog
- `/InOne/INONE-CTO-WORKLOG-2026-11-07.md`.
- `/InOne/INONE-CTO-STATUS-2026-11-07.md`.
- `/InOne/INONE-PATCH-STACK-VALIDATION-001-016-2026-11-07.md`.
- `/InOne/INONE-PATCH-020-VALIDATION.md`.
- В Library также лежат более ранние handoff ZIPs и patch artifacts. Использовать только после проверки даты и ancestry.

## 3. Противоречия между исходниками — обязательно разрешить

В разных сохранённых снимках встречаются разные refs:
- `cto/p0-finalize-fixtures` / `cbecb37` (handoff summary).
- `cto/p0-finalize-fixtures` / `ead8e4c` (P0-ACTUAL-STATE).
- `cto/p0-exact-pending-commit` / `6fe6b67` (roadmap).
- `claude/p0-mls-durability-ci` / `99fd3e0` (parent/source branch in P0-ACTUAL-STATE).
- UI `ui/beta1-api-integration` / `e83858b`, `97d08fd`.

Это может быть цепочка последовательных snapshots, но пока bundle refs/commit graph не осмотрены, не утверждать, что один файл является самым свежим. Сравнить bundle list-heads, verify, commit ancestry и diffs. Сохранять original history.

## 4. Ограничения текущего доступа

- Library list/search/read доступны для текстовых материалов.
- В предыдущем сеансе `files__materialize` для bundle/zip завершился ошибкой: нет authorized raw-byte materialization path.
- `files__read` не является способом распаковки бинарных архивов.
- GitHub connector может читать GitHub и выполнять GitHub API операции, но не заменяет обычный Git transport для публикации локального bundle с полной историей.
- Не утверждать, что архив импортирован, опубликован, проверен или объединён, пока это не выполнено реальным инструментом и подтверждено SHA/CI.

Если способ получения байтов изменится, сразу использовать существующие Library files; владельца не просить повторно загружать те же файлы.

## 5. Обязательные метаданные для любого нового артефакта

Каждый source bundle/zip/patch, добавленный в дальнейшем, должен сопровождаться:
- exact file name and storage path;
- SHA-256;
- branch/ref and commit SHA;
- parent/base commit and intended target;
- creation timestamp with timezone;
- applied patch list;
- exact tests run and output summary;
- known blockers;
- whether published to GitHub, PR URL and Actions run URL.

Для каждого нового CI результата указывать commit SHA, workflow/run URL, job status и тестовый scope.

## Дополнение — 2026-11-08: сохранённые текстовые артефакты

Ветка `recovery/source-artifacts-2026-11-08` / draft PR [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) содержит точные текстовые представления, прочитанные из Library:
- Patches 016–020;
- `P0-ACTUAL-STATE-2026-11-08.md`;
- `P0-CTO-ACCEPTANCE.md`;
- `MLS-FLUTTER-BRIDGE.md`;
- `BETA-1.0-SCOPE.md`;
- `InOne-screen-design-spec-v0.8.md`;
- `PATCH-COMPATIBILITY-REPORT.md`.

Они являются reference artifacts, не заменяют оригинальные ZIP/Git bundles и не содержат полный Flutter source. Проверка показала, что patch stack 016–020 нельзя применить к архивному GitHub 0.6.0 дереву. Оригинальные бинарные файлы остаются в Library и должны быть экспортированы через разрешённый raw-byte механизм, прежде чем выполнять source import.

## 6. Owner-provided P0 Wave 3 bundle — received and verified 2026-11-08

- Container upload: `Bundle(1).zip`; contents: `inone-engine-p0-wave3.bundle`, `BUNDLE-VERIFICATION.txt`, `ARCHITECTURE-MAP.md`.
- Git bundle SHA-256: `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`.
- Size: 1,052,468 bytes; `git bundle verify` passed; complete five-commit history.
- Ref: `refs/heads/engine/p0-wave3`; HEAD: `a7f60b6fdc969941e4354a117e17d32bfc951fb9`; declared base: `ea3b49ae9cdf1670a1b7499d4b5e608ee22fe1e9`.
- Bundle report states no common commit with GitHub main. Preserve it as a separate lineage; no force-push.
- PR [#18](https://github.com/vahe210991-cloud/InOne-chat/pull/18) contains a compressed base64 patch derived from this bundle and a CI workflow. It is not the original bundle and does not preserve its original commit ancestry.
- The original bundle bytes and companion architecture map still need to be placed in a durable, retrievable GitHub location with checksum verification. Until then, mark original archive preservation as pending.
- JavaScript/MJS syntax check of extracted source: 135 files PASS (syntax only). Full Node/DB/Rust/Flutter/device acceptance remains separate and must be evidenced by CI or device runs.


## 7. InOne ↔ Propo authentication integration brief — 2026-11-08

- The owner-provided `INONE_INTEGRATION_BRIEF.md` is preserved in [development/integrations/INONE-PROPO-AUTH-INTEGRATION-BRIEF.md](../../development/integrations/INONE-PROPO-AUTH-INTEGRATION-BRIEF.md).
- It is explicitly marked Planned; no InOne-side implementation is assumed. Propo owns its own account mapping, challenge validation, UI, and session/token issuance.
- Do not implement production integration until the listed identity subject, private chat initiation/delivery, S2S authentication, callback/receipt, consent, recovery, and retention decisions are resolved and the contract is versioned.


## 8. Repository tree audit and exact P0 test fixtures — 2026-11-08

- [Repository / Flutter source audit](../../development/REPO-AUDIT-2026-11-08.md) records full main and active-branch tree checks; no complete Flutter app is present.
- Original biometric client source is in `inone-development-archive-0.6.0/client-reference/biometric-client.mjs`, blob SHA `b03e72fe33c79e6b261d980bc86459babf03b388`; same exact blob restored under engine/client-reference for P0 tests.
- Original vector fixture is in `inone-development-archive-0.6.0/client-reference/vectors/biometric-vectors.json`, blob SHA `5a00755946219df2527591f00058a19d167c7811`; same exact blob restored under engine/client-reference/vectors.
- P0 recovery validation remains in PR #18. Current workflow correction commit `e0a8c08ddf68864963c3f8a65ba16a0612381e39` copies the restored reference files into the clean main-based published source branch before patch application.


## 9. Original bundle binary provenance — 2026-11-08

- Current upload `Bundle(1).zip` outer SHA-256 `a7ccfc12ae810dc1788f1b737ef4d53e032cafaf35797412784073a2db57f5a0`; inner bundle SHA-256 `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`.
- Inner bundle verifies complete, 5 commits, P0 ref `engine/p0-wave3` at `a7f60b6fdc969941e4354a117e17d32bfc951fb9`, base `ea3b49ae9cdf1670a1b7499d4b5e608ee22fe1e9`.
- Binary storage status and connector limitations: `development/recovered-source/README.md`. GitHub base64 blob API exists; current container-to-Code-Mode byte transfer is the blocker.


## 10. Published P0 recovery source — checked 2026-11-08 12:00 UTC+3

- Canonical published recovery branch for the current P0 review: `recovery/p0-wave3-applied`, checked HEAD `7ebdeac8b322d7a1fe0b26add039f48b5f9f776f`.
- Draft PR [#22](https://github.com/vahe210991-cloud/InOne-chat/pull/22) remains open and unmerged.
- P0 validation executes source from `inone-development-archive-0.6.0/engine/`; a separate `inone-engine-poc-0.6.0/` tree exists and must not be assumed identical.
- Exact-head Actions runs: [42465804591](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42465804591) and [42465808297](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42465808297). Node 369/369, room regression 2/2, PostgreSQL 43/43, OpenMLS client tests and Rust bridge 3/3 passed. Overall workflow failed only at Rust formatting (`cargo fmt -- --check`, 12 files).
- Source-integrity audit remains open: complete 240-file blob-hash comparison against the original bundle manifest; review six modified source files and five added P0 tests against exact bundle/patch provenance.
- Full details and exact next actions: [P0-GITHUB-RECOVERY-STATUS-2026-11-08.md](../../development/recovered-source/P0-GITHUB-RECOVERY-STATUS-2026-11-08.md).
- Original bundle binary SHA-256 remains `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`; the original binary and its original five-commit ancestry are not yet stored in GitHub. The published patch-derived branch must not be represented as that original bundle history.


## Owner-provided Beta 1.0 UI source — Ui.zip (2026-11-09)

- Attachment name: `Ui.zip`; outer SHA-256: `cdff61b36673d45332f4809c5a42f1978e715adb3e4dcf280c96d92f3aa758bb`.
- Contains nested `ui-approval.zip`; SHA-256: `d098738ff64fab0388aa72d22a92b097940c41bbcb4acfddfc30ff745e16ad0d`.
- Both ZIP integrity checks PASS. Nested package: 231 entries, 7,432,843 uncompressed bytes, 24 manifest screens, 31 HTML screens total, five WOFF2 fonts, iOS/Android light/dark screenshots and state screenshots. All 10 entries in `approved.sha256` PASS.
- Manifest version `0.8-approval-batch-2`; source files include `screen-manifest.json`, v1/v2 design tokens and interactions, API integration docs, screens and screenshots.
- Source audit and unresolved API/security notes: [UI integration report](../../development/reports/2026-11-09-1015-ui-integration-start.md).
- Status: **verified locally, not yet durably imported to GitHub**. Do not remove the original owner attachment or treat temporary extracted files as authoritative. Upload is blocked until a supported Git transport/Codespace or binary upload path is available. Do not claim the source bundle is in GitHub until its remote hash is verified.

## 11. Owner-approved product direction — two applications (2026-11-13)

The owner has approved a two-application product structure:

- **InOne** is the personal/social application: news feed, publications, personal chats, groups, Threads, and related social communication features.
- **InOne Business** is the professional/work application: Kanban, CRM, Leads, Deals, Wallet, Flags, and other business tools, with integration/interoperation with **Propo Seller Account**.

This is an authoritative product-boundary decision. Requirements, screen inventories, navigation, UX, and release scopes must identify which application owns each capability. Do not design the two products as one combined app/navigation.

The product split does not automatically imply separate or shared identity services, databases, backends, repositories, infrastructure, or UI foundations. Those remain governed by existing approved decisions or require separate ADRs. Existing InOne Beta 1.0 screens and implementation must be audited and classified before any migration or code change. See [owner decisions](DECISIONS.md#7-product-split-inone-and-inone-business--2026-11-13).


## Beta 1.0 Stage 5 supply-chain evidence — 2026-11-25

- Active candidate PR: [#159](https://github.com/vahe210991-cloud/InOne-chat/pull/159), branch `security/beta1-stage5-supply-chain-main-2026-11-25`, based on `main` SHA `74169a449de182ea734049e21d8424dfc4091c88`.
- Audit: [2026-11-25 Stage 5 supply-chain audit](../../development/reports/2026-11-25-beta1-stage5-supply-chain-audit.md).
- Operations: [Beta 1.0 production operations runbook](../../development/runbooks/beta1-production-operations-runbook.md).
- Dependabot: `.github/dependabot.yml`; weekly reviewed update PRs only.
- RustSec: `.github/workflows/validate-published-p0.yml`, job `rust-advisory-audit`; all five committed Cargo.lock files and JSON artifacts.
- SBOM: same workflow, job `source-sbom`; SPDX JSON plus source SHA/checksum sidecar. CI evidence only, not release attestation.
- Action pins: all external `uses:` references in the 10 inspected workflows are immutable 40-character SHAs; inventory and provenance notes are in the audit report.
- Image pins: canonical/archived engine Dockerfiles, Compose and CI service image digests are recorded in the audit report. Production deployment manifest is not present.
- Superseded historical PR: #157 (stacked Stage 5 branch); do not use for acceptance. Stage 4 PR #154 remains separate Draft/unmerged.
- Status: Stage 5 NOT ACCEPTED until exact-head Actions and advisory/SBOM review complete.


## Feed durable lease/fencing artifacts — 2026-12-12

- Owner Beta 1.0 scope decision is documented in PR #244; WBS mapping is proposed in PR #245. Both documentation PRs remain open Draft and are not represented as merged.
- Canonical plan: `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md`, task FEED-LEASE-001.
- Worker supervisor foundation: PR #241, merged at `3a86036f81888851ddd60724dc0e470f55cf6ad4`.
- Lease/fencing contract: PR #242, merged at `51d00f0805451417b9b577e9318e539cda89de00`.
- PostgreSQL lease adapter: PR #246, branch `work/feed-postgres-lease-adapter-2026-12-09`, currently under final integration reconciliation.
- Feed migration is `0040-feed-media-lease-fencing.sql`; 0038 is already used by organization purge and 0039 by Direct Conversations on main.
- Exact-head PostgreSQL/migration and six applicable Actions checks passed on the pre-reconciliation PR #246 SHA; new exact-head checks are required after the integration updates.
- No production Feed routes, queue activation, worker image/decoder or Flutter integration are included. Production activation remains gated on scope/WBS, authorization/privacy and orchestration work.

# Source-of-truth addendum — InOne Calls CALL-00 audit (2026-12-19)

- Live main: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- Recovery branch: `recovery/beta1-six-flows-main-integration-2026-12-19`; audited pre-report HEAD: `b7f849033a0311d244a6f0312f91881cd3d0cf76`.
- CALL-00 source audit report: [2026-12-19 Calls audit](../../development/reports/2026-12-19-calls-call00-source-audit.md).
- Implementation plan: [Calls Beta 1.0 implementation plan](../../development/architecture/calls/IMPLEMENTATION-PLAN-BETA1.md).
- Verified current Engine B call API: [CALLS-API-CONTRACTS-VERIFIED.md](../../development/architecture/calls/CALLS-API-CONTRACTS-VERIFIED.md).
- Verified source boundary: canonical Engine B call control and PostgreSQL persistence exist; device-scoped call identity, authenticated WebSocket, call wake-up and complete native audio/video acceptance remain incomplete. The branch-only blanket call 503 guard and hard-coded Flutter identity gate are not accepted product behavior.
- WBS v1.1 is unchanged. No automated tests/builds or physical-device calls were run during this source audit.

---

# Latest source-of-truth addendum — 2026-11-26

Fetch the live `main` branch before any further work. The dated header below (2026-11-23) is historical and is superseded for current FEED/PROFILE status by this addendum and [CURRENT-STATE.md](CURRENT-STATE.md).

- FEED/PROFILE source audit snapshot: `216c6d9ea4e825182d3fc94b7aa6d9841e0ad250`.
- Source revalidation: main `920e2a2ecef244c925061348eb68c8b09fe63922`; two intervening commits were development-rule documentation only, with no FEED/PROFILE product-source changes.
- Plan initial publication commit: `8260beb7070d959dce17ee423e2768dbea4399c9`; follow-up publication-record correction: `9166a82448d2e06847e7212982aeecaf0acb9f19`; current plan blob: `08b1f984a3ded0543d5c20670c9b4e1d5d6e07ab`.
- Audit report: [2026-11-26 FEED / PROFILE audit](../../development/reports/2026-11-26-feed-profile-beta1-audit.md).
- Implementation plan: [FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md](../../development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md).
- Owner-approved privacy variant В: preserve existing privacy behavior unchanged; no new public/private, visibility, block/follow semantics or expanded access.
- Feed Beta 1.0 scope remains unresolved against WBS v1.1. Do not change the baseline without explicit owner approval.
- No product source, API, schema/migration, workflow, configuration or Flutter UI was changed by this audit. Runtime and dynamic security tests were NOT RUN.

---

# InOne — current source of truth (2026-11-23)

**Current `main` SHA:** `2430b0365ab71c60b0926b27854d17a9090e1fba`
**Last major merge:** PR #131 — G2 organization requests, canonical Engine B MLS and Beta 1.0 screen/backend integration.
**Current audit branch:** `work/mls-production-acceptance-2026-11-23` (draft PR #132), based directly on the current main SHA.

## Authority order

1. Current `main` source at the exact SHA above is the product implementation baseline.
2. Current contracts under `mobile/API-CONTRACTS-BETA-1.md` and backend route source define existing API contracts.
3. `mobile/README.md` and `docs/continuity/CURRENT-STATE.md` contain the latest implementation/acceptance distinction.
4. The latest post-PR131 audit report records exact-SHA evidence, blockers, physical-device status and estimates.
5. Older PR descriptions, branches and continuity sections below are historical records; do not treat their old Engine A, WebView, G1/G2 branch or push-sender claims as current without rechecking the source.

## Non-negotiable current decisions

- Beta 1.0 InOne remains the first product milestone. InOne Identity is a separate later phase.
- Beta 1.0 registration remains local as previously approved.
- Production mobile MLS uses canonical Engine B at `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`; Engine A is not the production runtime.
- `INONE_MLS_NATIVE_ENABLED` remains false by default until exact-SHA validation, physical Android/iOS runtime, two-device MLS and separate owner permission.
- No plaintext fallback for MLS messages or attachments.
- Do not weaken SQLCipher, Android Keystore, iOS protected Keychain or device-revocation controls.
- Production UI is Flutter/Dart. Approved HTML screens are visual references only.
- Do not invent backend routes or connect UI actions without an existing approved contract.
- PR #131 is merged; do not repeat or re-port it.
- No direct main edits, force pushes, stale branch merges, issue closures or PR closures without owner authorization.

## Current acceptance boundary

Source integration is not runtime acceptance. PR #131 head checks were 19/19 PASS. On merge SHA `2430b0365ab71c60b0926b27854d17a9090e1fba`, nine push workflows are present: eight completed PASS, including OpenMLS FRB generation and its iOS native-assets compile; Native MLS validation has four passing jobs, while its iOS Keychain target build was cancelled on the first attempt and a targeted rerun is QUEUED. The exact-SHA acceptance gate is PR-only and N/A for main push. PR #132 code-validation head `87930a5997b9ceb7aea44409b1e0d07020d3c82f` has nine PR workflows queued, including its exact-SHA gate; subsequent report/continuity commits are documentation-only. No completed result for the new Welcome, invalid-UTF-8 or 401/403/404 Rust tests is available yet. No physical two-device acceptance has been recorded.

The backend FCM sender and encrypted PostgreSQL push outbox are implemented and wired; live provider acceptance and physical device display/open remain pending. Beta recovery uses the custom scheme `inone://recovery/confirm`; production Universal/App Links require an owner-supplied production domain and exact app identifiers. Backup/restore implementation exists, but no production restore rehearsal or full operational readiness is accepted.

P0 Issue #1 remains open. The audit found a Welcome transaction gap; a transaction-aware fix and child-process SQLCipher restart tests are on draft PR #132 but have not yet run. Outbound Commit and Flutter/native ACK proof, WAL-specific coverage, P1 integration regressions, physical tests and production operations remain blockers.

**Current estimate (not WBS v1.1):** implementation 90%, verification 73%, release readiness 58%. **Release decision: NOT READY.**

---

# Historical source archive

> **OWNER UI SOURCE ARCHIVE — verified 2026-11-09:** Original `Ui.zip` is stored on `main` (owner upload commit `2050aa7c9fa6ba418bb06fa81964274b6f854a3a`), SHA-256 `cdff61b36673d45332f4809c5a42f1978e715adb3e4dcf280c96d92f3aa758bb`. PR #36 imports its nested `ui-approval.zip` into `mobile/assets/ui-approval/`; package manifest v0.8-approval-batch-2, 24 manifest screen IDs, 31 approved HTML screens, 5 WOFF2 fonts. CI run [#42586579987](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42586579987) passed Flutter analyze/tests and Android preview build after import. Post-import task branch head: `cb09a4058719576df6d589f1f8b59be517b592b5`. This source archive is distinct from the Android APK artifact. Native WebView rendering and live API/bridge acceptance remain pending. Keep PR #36 draft/open pending exact-head CI and owner authorization.

# InOne — источники истины и карта артефактов


> **ТЕКУЩИЙ ИСТОЧНИК ИСТИНЫ — 08.11.2026:** P0 закрыт в `main` на merge commit `97024ab03ce9583e298ee946f3679565007405ca`. PR #25 merged; шесть CI jobs прошли на PR head (run #124). Владелец прислал бандл `InOne-P0-snapshot-2026-11-08.bundle`; его постоянная копия хранится в GitHub branch `artifacts/p0-bundles`, путь `bundles/owner-upload-2026-11-08/InOne-P0-snapshot-2026-11-08.bundle`, SHA-256 `e76fdd39e2e9698d7f32061e3fd4fb3dbc52ef981bb075c6c252a7cce11f391e`. Не запрашивать повторную загрузку. Детали: [P0 closure report](../../development/recovered-source/P0-CLOSURE-2026-11-08.md) и [artifact retention](../../development/ARTIFACT-RETENTION.md). Нижеследующие старые записи сохранены как история.



> **ТЕКУЩИЙ ИСТОЧНИК ИСТИНЫ — 08.11.2026:** P0 закрыт в `main` на merge commit `97024ab03ce9583e298ee946f3679565007405ca`. PR #25 merged; шесть CI jobs прошли на PR head (run #124). Владелец прислал бандл `InOne-P0-snapshot-2026-11-08.bundle`; его постоянная копия хранится в GitHub branch `artifacts/p0-bundles`, путь `bundles/owner-upload-2026-11-08/InOne-P0-snapshot-2026-11-08.bundle`, SHA-256 `e76fdd39e2e9698d7f32061e3fd4fb3dbc52ef981bb075c6c252a7cce11f391e`. Не запрашивать повторную загрузку. Детали: [P0 closure report](../../development/recovered-source/P0-CLOSURE-2026-11-08.md) и [artifact retention](../../development/ARTIFACT-RETENTION.md). Нижеследующие старые записи сохранены как история.


**Срез:** 2026-11-08 08:25 (UTC+3)

## 1. GitHub repository

Основной репозиторий: https://github.com/vahe210991-cloud/InOne-chat

GitHub — постоянное хранилище кода, истории, решений, CI и handoff-документов. Папка `docs/continuity/` — стартовая точка следующего чата.

Не считать наличие архивов 0.6.0 на `main` доказательством наличия последней P0/UI рабочей копии.

## 2. Общая Library — обнаруженные артефакты

Все нижеперечисленные файлы обнаружены в Library в папке `/InOne`. Они доступны как project/library artifacts, но предыдущая попытка materialize бинарных файлов в рабочий контейнер завершилась ошибкой авторизации raw-byte path. Это ограничение текущего способа доступа, а не отсутствие файлов.

### P0 и backend
- `/InOne/InOne-P0-2026-11-08.bundle` — bundle, создан 2026-11-08 04:51 UTC.
- `/InOne/InOne-P0-local-2026-11-08.bundle` — локальный bundle, создан 2026-11-08 04:27 UTC.
- `/InOne/InOne-Backend-MLS-Session-2026-11-08.patch` — session handoff patch.
- `/InOne/INONE-PATCH-016-rust-idempotent-key-package-claim-journal.patch`.
- `/InOne/INONE-PATCH-017-idempotent-invite-retry.patch`.
- `/InOne/INONE-PATCH-018-message-idempotency-fingerprint.patch`.
- `/InOne/INONE-PATCH-019-outbound-ack-reconciliation.patch`.
- `/InOne/INONE-PATCH-020-outbox-restart-reconciliation.patch`.
- `/InOne/P0-ACTUAL-STATE-2026-11-08.md`.
- `/InOne/P0-CTO-ACCEPTANCE.md`.
- `/InOne/INONE-ROADMAP.md`.

### UI / Flutter
- `/InOne/InOne-Beta1-UI-API-2026-11-08-r2.zip`.
- `/InOne/InOne-Beta1-UI-API-2026-11-08.zip`.
- `/InOne/inone-ui-foundation.zip`.
- `/InOne/BETA-1.0-SCOPE.md`.
- `/InOne/MLS-FLUTTER-BRIDGE.md`.

### Дизайн
- `/InOne/InOne-mobile-design-system-curated.html` — исходный curated design-system артефакт (~1.3 MB). Это reference source; не пересобирать его по сниппетам и не заменять макетом, созданным заново.
- В Library есть и отдельный `Propo mobile app design system.html`; это другой продуктовый артефакт. Не путать его с InOne design system.

### Дополнительные handoff / worklog
- `/InOne/INONE-CTO-WORKLOG-2026-11-07.md`.
- `/InOne/INONE-CTO-STATUS-2026-11-07.md`.
- `/InOne/INONE-PATCH-STACK-VALIDATION-001-016-2026-11-07.md`.
- `/InOne/INONE-PATCH-020-VALIDATION.md`.
- В Library также лежат более ранние handoff ZIPs и patch artifacts. Использовать только после проверки даты и ancestry.

## 3. Противоречия между исходниками — обязательно разрешить

В разных сохранённых снимках встречаются разные refs:
- `cto/p0-finalize-fixtures` / `cbecb37` (handoff summary).
- `cto/p0-finalize-fixtures` / `ead8e4c` (P0-ACTUAL-STATE).
- `cto/p0-exact-pending-commit` / `6fe6b67` (roadmap).
- `claude/p0-mls-durability-ci` / `99fd3e0` (parent/source branch in P0-ACTUAL-STATE).
- UI `ui/beta1-api-integration` / `e83858b`, `97d08fd`.

Это может быть цепочка последовательных snapshots, но пока bundle refs/commit graph не осмотрены, не утверждать, что один файл является самым свежим. Сравнить bundle list-heads, verify, commit ancestry и diffs. Сохранять original history.

## 4. Ограничения текущего доступа

- Library list/search/read доступны для текстовых материалов.
- В предыдущем сеансе `files__materialize` для bundle/zip завершился ошибкой: нет authorized raw-byte materialization path.
- `files__read` не является способом распаковки бинарных архивов.
- GitHub connector может читать GitHub и выполнять GitHub API операции, но не заменяет обычный Git transport для публикации локального bundle с полной историей.
- Не утверждать, что архив импортирован, опубликован, проверен или объединён, пока это не выполнено реальным инструментом и подтверждено SHA/CI.

Если способ получения байтов изменится, сразу использовать существующие Library files; владельца не просить повторно загружать те же файлы.

## 5. Обязательные метаданные для любого нового артефакта

Каждый source bundle/zip/patch, добавленный в дальнейшем, должен сопровождаться:
- exact file name and storage path;
- SHA-256;
- branch/ref and commit SHA;
- parent/base commit and intended target;
- creation timestamp with timezone;
- applied patch list;
- exact tests run and output summary;
- known blockers;
- whether published to GitHub, PR URL and Actions run URL.

Для каждого нового CI результата указывать commit SHA, workflow/run URL, job status и тестовый scope.

## Дополнение — 2026-11-08: сохранённые текстовые артефакты

Ветка `recovery/source-artifacts-2026-11-08` / draft PR [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) содержит точные текстовые представления, прочитанные из Library:
- Patches 016–020;
- `P0-ACTUAL-STATE-2026-11-08.md`;
- `P0-CTO-ACCEPTANCE.md`;
- `MLS-FLUTTER-BRIDGE.md`;
- `BETA-1.0-SCOPE.md`;
- `InOne-screen-design-spec-v0.8.md`;
- `PATCH-COMPATIBILITY-REPORT.md`.

Они являются reference artifacts, не заменяют оригинальные ZIP/Git bundles и не содержат полный Flutter source. Проверка показала, что patch stack 016–020 нельзя применить к архивному GitHub 0.6.0 дереву. Оригинальные бинарные файлы остаются в Library и должны быть экспортированы через разрешённый raw-byte механизм, прежде чем выполнять source import.

## 6. Owner-provided P0 Wave 3 bundle — received and verified 2026-11-08

- Container upload: `Bundle(1).zip`; contents: `inone-engine-p0-wave3.bundle`, `BUNDLE-VERIFICATION.txt`, `ARCHITECTURE-MAP.md`.
- Git bundle SHA-256: `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`.
- Size: 1,052,468 bytes; `git bundle verify` passed; complete five-commit history.
- Ref: `refs/heads/engine/p0-wave3`; HEAD: `a7f60b6fdc969941e4354a117e17d32bfc951fb9`; declared base: `ea3b49ae9cdf1670a1b7499d4b5e608ee22fe1e9`.
- Bundle report states no common commit with GitHub main. Preserve it as a separate lineage; no force-push.
- PR [#18](https://github.com/vahe210991-cloud/InOne-chat/pull/18) contains a compressed base64 patch derived from this bundle and a CI workflow. It is not the original bundle and does not preserve its original commit ancestry.
- The original bundle bytes and companion architecture map still need to be placed in a durable, retrievable GitHub location with checksum verification. Until then, mark original archive preservation as pending.
- JavaScript/MJS syntax check of extracted source: 135 files PASS (syntax only). Full Node/DB/Rust/Flutter/device acceptance remains separate and must be evidenced by CI or device runs.


## 7. InOne ↔ Propo authentication integration brief — 2026-11-08

- The owner-provided `INONE_INTEGRATION_BRIEF.md` is preserved in [development/integrations/INONE-PROPO-AUTH-INTEGRATION-BRIEF.md](../../development/integrations/INONE-PROPO-AUTH-INTEGRATION-BRIEF.md).
- It is explicitly marked Planned; no InOne-side implementation is assumed. Propo owns its own account mapping, challenge validation, UI, and session/token issuance.
- Do not implement production integration until the listed identity subject, private chat initiation/delivery, S2S authentication, callback/receipt, consent, recovery, and retention decisions are resolved and the contract is versioned.


## 8. Repository tree audit and exact P0 test fixtures — 2026-11-08

- [Repository / Flutter source audit](../../development/REPO-AUDIT-2026-11-08.md) records full main and active-branch tree checks; no complete Flutter app is present.
- Original biometric client source is in `inone-development-archive-0.6.0/client-reference/biometric-client.mjs`, blob SHA `b03e72fe33c79e6b261d980bc86459babf03b388`; same exact blob restored under engine/client-reference for P0 tests.
- Original vector fixture is in `inone-development-archive-0.6.0/client-reference/vectors/biometric-vectors.json`, blob SHA `5a00755946219df2527591f00058a19d167c7811`; same exact blob restored under engine/client-reference/vectors.
- P0 recovery validation remains in PR #18. Current workflow correction commit `e0a8c08ddf68864963c3f8a65ba16a0612381e39` copies the restored reference files into the clean main-based published source branch before patch application.


## 9. Original bundle binary provenance — 2026-11-08

- Current upload `Bundle(1).zip` outer SHA-256 `a7ccfc12ae810dc1788f1b737ef4d53e032cafaf35797412784073a2db57f5a0`; inner bundle SHA-256 `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`.
- Inner bundle verifies complete, 5 commits, P0 ref `engine/p0-wave3` at `a7f60b6fdc969941e4354a117e17d32bfc951fb9`, base `ea3b49ae9cdf1670a1b7499d4b5e608ee22fe1e9`.
- Binary storage status and connector limitations: `development/recovered-source/README.md`. GitHub base64 blob API exists; current container-to-Code-Mode byte transfer is the blocker.


## 10. Published P0 recovery source — checked 2026-11-08 12:00 UTC+3

- Canonical published recovery branch for the current P0 review: `recovery/p0-wave3-applied`, checked HEAD `7ebdeac8b322d7a1fe0b26add039f48b5f9f776f`.
- Draft PR [#22](https://github.com/vahe210991-cloud/InOne-chat/pull/22) remains open and unmerged.
- P0 validation executes source from `inone-development-archive-0.6.0/engine/`; a separate `inone-engine-poc-0.6.0/` tree exists and must not be assumed identical.
- Exact-head Actions runs: [42465804591](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42465804591) and [42465808297](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/42465808297). Node 369/369, room regression 2/2, PostgreSQL 43/43, OpenMLS client tests and Rust bridge 3/3 passed. Overall workflow failed only at Rust formatting (`cargo fmt -- --check`, 12 files).
- Source-integrity audit remains open: complete 240-file blob-hash comparison against the original bundle manifest; review six modified source files and five added P0 tests against exact bundle/patch provenance.
- Full details and exact next actions: [P0-GITHUB-RECOVERY-STATUS-2026-11-08.md](../../development/recovered-source/P0-GITHUB-RECOVERY-STATUS-2026-11-08.md).
- Original bundle binary SHA-256 remains `a226e578a732e5da886e3ec4bfb007102154405a95809c80fb28a2833493522f`; the original binary and its original five-commit ancestry are not yet stored in GitHub. The published patch-derived branch must not be represented as that original bundle history.


## Owner-provided Beta 1.0 UI source — Ui.zip (2026-11-09)

- Attachment name: `Ui.zip`; outer SHA-256: `cdff61b36673d45332f4809c5a42f1978e715adb3e4dcf280c96d92f3aa758bb`.
- Contains nested `ui-approval.zip`; SHA-256: `d098738ff64fab0388aa72d22a92b097940c41bbcb4acfddfc30ff745e16ad0d`.
- Both ZIP integrity checks PASS. Nested package: 231 entries, 7,432,843 uncompressed bytes, 24 manifest screens, 31 HTML screens total, five WOFF2 fonts, iOS/Android light/dark screenshots and state screenshots. All 10 entries in `approved.sha256` PASS.
- Manifest version `0.8-approval-batch-2`; source files include `screen-manifest.json`, v1/v2 design tokens and interactions, API integration docs, screens and screenshots.
- Source audit and unresolved API/security notes: [UI integration report](../../development/reports/2026-11-09-1015-ui-integration-start.md).
- Status: **verified locally, not yet durably imported to GitHub**. Do not remove the original owner attachment or treat temporary extracted files as authoritative. Upload is blocked until a supported Git transport/Codespace or binary upload path is available. Do not claim the source bundle is in GitHub until its remote hash is verified.

## 11. Owner-approved product direction — two applications (2026-11-13)

The owner has approved a two-application product structure:

- **InOne** is the personal/social application: news feed, publications, personal chats, groups, Threads, and related social communication features.
- **InOne Business** is the professional/work application: Kanban, CRM, Leads, Deals, Wallet, Flags, and other business tools, with integration/interoperation with **Propo Seller Account**.

This is an authoritative product-boundary decision. Requirements, screen inventories, navigation, UX, and release scopes must identify which application owns each capability. Do not design the two products as one combined app/navigation.

The product split does not automatically imply separate or shared identity services, databases, backends, repositories, infrastructure, or UI foundations. Those remain governed by existing approved decisions or require separate ADRs. Existing InOne Beta 1.0 screens and implementation must be audited and classified before any migration or code change. See [owner decisions](DECISIONS.md#7-product-split-inone-and-inone-business--2026-11-13).


## Beta 1.0 Stage 5 supply-chain evidence — 2026-11-25

- Active candidate PR: [#159](https://github.com/vahe210991-cloud/InOne-chat/pull/159), branch `security/beta1-stage5-supply-chain-main-2026-11-25`, based on `main` SHA `74169a449de182ea734049e21d8424dfc4091c88`.
- Audit: [2026-11-25 Stage 5 supply-chain audit](../../development/reports/2026-11-25-beta1-stage5-supply-chain-audit.md).
- Operations: [Beta 1.0 production operations runbook](../../development/runbooks/beta1-production-operations-runbook.md).
- Dependabot: `.github/dependabot.yml`; weekly reviewed update PRs only.
- RustSec: `.github/workflows/validate-published-p0.yml`, job `rust-advisory-audit`; all five committed Cargo.lock files and JSON artifacts.
- SBOM: same workflow, job `source-sbom`; SPDX JSON plus source SHA/checksum sidecar. CI evidence only, not release attestation.
- Action pins: all external `uses:` references in the 10 inspected workflows are immutable 40-character SHAs; inventory and provenance notes are in the audit report.
- Image pins: canonical/archived engine Dockerfiles, Compose and CI service image digests are recorded in the audit report. Production deployment manifest is not present.
- Superseded historical PR: #157 (stacked Stage 5 branch); do not use for acceptance. Stage 4 PR #154 remains separate Draft/unmerged.
- Status: Stage 5 NOT ACCEPTED until exact-head Actions and advisory/SBOM review complete.


## Feed durable lease/fencing artifacts — 2026-12-12

- Owner Beta 1.0 scope decision is documented in PR #244; WBS mapping is proposed in PR #245. Both documentation PRs remain open Draft and are not represented as merged.
- Canonical plan: `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md`, task FEED-LEASE-001.
- Worker supervisor foundation: PR #241, merged at `3a86036f81888851ddd60724dc0e470f55cf6ad4`.
- Lease/fencing contract: PR #242, merged at `51d00f0805451417b9b577e9318e539cda89de00`.
- PostgreSQL lease adapter: PR #246, branch `work/feed-postgres-lease-adapter-2026-12-09`, currently under final integration reconciliation.
- Feed migration is `0040-feed-media-lease-fencing.sql`; 0038 is already used by organization purge and 0039 by Direct Conversations on main.
- Exact-head PostgreSQL/migration and six applicable Actions checks passed on the pre-reconciliation PR #246 SHA; new exact-head checks are required after the integration updates.
- No production Feed routes, queue activation, worker image/decoder or Flutter integration are included. Production activation remains gated on scope/WBS, authorization/privacy and orchestration work.


## Calls design proposals — 2026-12-19

- WBS addendum proposal (owner approval pending): `development/architecture/calls/CALLS-WBS-ADDENDUM-PROPOSAL-v1.md`.
- Device identity/DTLS protocol proposal (independent cryptographic review pending): `development/architecture/calls/CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`.
- Stage report: `development/reports/2026-12-19-calls-wbs-protocol-design-stage.md`.
- These documents are proposals only. WBS v1.1 and live main are unchanged; no production runtime implementation or acceptance is claimed.



## Calls SDK compatibility spike — 2026-12-19

- Report: `development/reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`.
- Preparatory implementation in PR #303: `mobile/lib/core/calls/dtls_fingerprint.dart` and `mobile/test/core/calls/dtls_fingerprint_test.dart`.
- Candidate dependency on PR #303: `flutter_webrtc 1.8.0`, `webrtc_interface 1.6.0`. This dependency is not yet part of live main.
- The parser extracts a single consistent fingerprint across active DTLS media sections. It does not authenticate signatures, verify device-key trust, or enable media.
- Native Android/iOS DTLS behavior and hardware-backed call-key signing remain unverified. No production acceptance is claimed.


## Calls native provider and Android SDP smoke — 2026-12-19

- Native provider proposal: `development/architecture/calls/CALL-DEVICE-NATIVE-SIGNING-PROVIDER-DESIGN-v1.md`.
- Compatibility report: `development/reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`.
- Parser: `mobile/lib/core/calls/dtls_fingerprint.dart`; unit tests: `mobile/test/core/calls/dtls_fingerprint_test.dart` (19 cases).
- Android native smoke: `mobile/integration_test/calls_webrtc_fingerprint_test.dart`, invoked by `mobile/tool/android_runtime_smoke.sh`.
- Current limitations: test execution pending exact-SHA CI; native DTLS mismatch and iOS runtime not proven; no call key provider implementation; no protocol/trust-anchor approval.


## Source-of-truth addendum — GitHub branch/PR consolidation, 2026-12-26

- Repository snapshot: main `22629af8746bb136421630038a3cb88bea955d6e`.
- Consolidation branch: `maintenance/branch-pr-consolidation-2026-12-26`.
- Inventory report: [2026-12-26 GitHub branches consolidation audit](../../development/reports/2026-12-26-github-branches-consolidation-audit.md).
- Audit PR: [#357](https://github.com/vahe210991-cloud/InOne-chat/pull/357), Draft/open, current head `929313198930d2d1abd2d04dfc439fbb0777f02a`.
- The initial snapshot enumerated 309 branch refs, 58 open PRs and 264 closed PRs. This is an inventory baseline only; no branch deletions or old PR closures have been performed. All unreviewed branches remain preserved.


## Source-of-truth update — integration candidates

- Current consolidation PRs: [#358 behavioral audit](https://github.com/vahe210991-cloud/InOne-chat/pull/358), [#359 firebase-admin 14.7.0](https://github.com/vahe210991-cloud/InOne-chat/pull/359), [#360 Flutter action v2.24.0](https://github.com/vahe210991-cloud/InOne-chat/pull/360).
- Exact PR heads: #358 `f1105dffc114480d8415eeda06554f8a0075e2a9`; #359 `d9e80ad0216f579b301fda7ce9d041e631c19319`; #360 `b57d360cc93404337b3b47bb48a901837aa334d0`.
- These are current-main integration candidates, not merged changes. Exact-SHA checks are pending/in progress as recorded in the audit report.


## Current authoritative consolidation snapshot — 2026-12-26 23:31 +04

- Main: `39b25b84333dea7a3d5c75fee2d2e134d5c3e1a0`.
- Merged: PR #358 (behavioral coverage audit); pre-merge exact-head checks passed.
- Closed as replaced: PR #355. Its branch remains preserved.
- Blocked/open: PR #359 (Android runtime smoke failed, Native MLS iOS job cancelled); PR #360 (iOS WebRTC runtime smoke failed).
- Inventory: 312 branch refs, 60 open PRs. No branch refs deleted. Full branch-by-branch classification and post-merge main CI are outstanding.
- Detailed evidence: `development/reports/2026-12-26-github-branches-consolidation-audit.md`.

## Authoritative source-of-truth update — 2026-12-27

- Live main after PR #359: `7cae043ad278508c20c312b0ece30158a6b06a75`.
- PR #359 merged at 2026-12-27 03:42:37 UTC; all 11 returned workflows passed on exact head `a8f4c4f46f5d648f337e27242b5159ac7522a2c2`.
- PR #323 is closed without merge. Its only changes were the archived Engine firebase-admin dependency update now included in #359; source branch retained.
- PR #360 remains open and separate. Seven workflows passed on exact head `e3f466692b063f56f0d18ede9e1ca73a60da1785`; its branch is two commits behind main and requires synchronization before merge.
- PR #357 remains Draft/open. This update does not merge it. No unrelated PRs were closed or modified and no branches were deleted.
- Full branch-by-branch diff, ancestry and CI classification remains incomplete.
