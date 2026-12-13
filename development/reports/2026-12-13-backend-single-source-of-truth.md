# Единый источник истины backend — аудит и CI-консолидация

**Дата:** 2026-12-13  
**Статус:** IMPLEMENTATION IN TASK BRANCH; exact-SHA CI NOT RUN / PENDING  
**Репозиторий:** https://github.com/vahe210991-cloud/InOne-chat  
**Base:** `main` @ `fdacee15fb45782c3c52f54854ad6b4775822552`  
**Ветка:** `chore/backend-single-source-2026-12-13`  
**Последний CI-конфигурационный коммит:** `02cc1f7aba14976cd7decc50425d780d00bb4e60`  
**WBS:** Beta 1.0 → Backend/API и данные (вес 25%); QA, CI и E2E (вес 10%). Screen ID: N/A. API routes/contracts не менялись.

## 1. Итог аудита

Канонический backend Beta 1.0 — только `inone-development-archive-0.6.0/engine/`. Это Node.js API, серверные модули, PostgreSQL schema/migrations, package scripts и backend tests.

Проверенный Flutter dependency `mobile/rust/Cargo.toml` указывает на Engine B: `../../inone-development-archive-0.6.0/engine/mobile-mls/mls-client`. Следовательно, старое утверждение, что Flutter Rust client находится в POC-дереве, устарело.

`inone-engine-poc-0.6.0/` оставлен в репозитории как исторический/экспериментальный снимок и источник provenance. Его Node backend и Engine A MLS crates больше не являются runtime dependencies Beta 1.0. Дерево и release artifacts не удалялись; история и контрольные суммы сохранены.

## 2. Серверные модули в основном backend

Source-level wiring проверен по исходникам:

- `src/main.js`: подключает `createEmailDelivery`, `createFirebaseAdminPushSender`, Feed PostgreSQL job store и Feed cleanup worker.
- `src/server.js`: подключает `createFeedUploadIntake` и `createContactCardRuntime`; присутствуют Feed media и Contact Card/Contacts route dispatch.
- `src/migrate.js`: текущая схема — `0045-feed-storage-accounting`; проверяются Email Delivery, Feed и Contact Card migration markers.
- В дереве тестов есть отдельные Feed API/worker/PostgreSQL tests, email delivery/SMTP tests, push delivery/sender tests и Contact Card auth/integration validation.

Это подтверждает наличие и подключение модулей в исходниках, но не является доказательством успешного runtime/CI acceptance.

## 3. Изменения в task branch

1. `.github/workflows/openmls-client.yml`: тестирование persistent MLS client перенаправлено на Engine B в canonical engine; удалены старые POC Node source/package path triggers.
2. `.github/workflows/mls-native-validation.yml`: удалён legacy POC MLS job и POC path triggers; canonical Engine B validation остаётся.
3. `.github/workflows/validate-published-p0.yml`: удалён POC Node backend security/concurrency job. Legacy Cargo.lock inventory/remediation остаётся для security hygiene; POC Node backend не запускается.
4. `.github/workflows/backend-compose-acceptance.yml`: миграционный smoke теперь требует последнюю миграцию `0045-feed-storage-accounting` и не менее 44 migration records вместо устаревшего маркера 0031 и нижнего порога 30.
5. `.github/workflows/inone-acceptance.yml`: exact-SHA gate больше не ожидает Native MLS workflow при изменении только legacy POC MLS пути. Сохранён P0 historical validation trigger. В этот файл также перенесены проверенные изменения из PR #254: timeout 210 минут и polling deadline 180 минут.
6. `.github/dependabot.yml`: удалено Docker dependency tracking старого POC backend. Cargo entries для legacy Engine A lockfiles сохранены, поскольку они остаются частью отдельного RustSec/dependency hygiene inventory.
7. `scripts/check-mobile-bridge-ownership.mjs` и его test: проверка теперь требует точный Engine B dependency path.
8. `mobile/README.md`, `docs/CODESPACES_TEST_ENVIRONMENT.md`, `docs/continuity/BACKEND-SOURCE-OF-TRUTH.md` и ADR-004: запуск и архитектурное описание согласованы с canonical engine.
9. `docs/continuity/CURRENT-STATE.md` и `NEXT-SESSION.md`: добавлены актуальные указания по backend ownership.

Dev Container уже запускал backend из canonical engine через `.devcontainer/start-backend.sh`; его путь не менялся.

## 4. Связанные открытые PR и сохранение чужой работы

- **PR #254** — активный Feed/Docker workstream. Полные изменения проверены. Его два изменения timeout в общих workflow сохранены в task branch; Feed implementation, migration files и ветки PR не менялись.
- **PR #259** — Feed integration candidate с конфликтами; оставлен открытым, не использовался как база.
- **PR #271** — Feed/main integration audit; оставлен открытым.
- **PR #219** — Dependabot setup-node updates. Diff меняет только action pins; эти строки в task branch не затрагивались.
- **PR #181** — Dependabot checkout updates. Diff меняет только action pins; эти строки в task branch не затрагивались.
- **PR #178** — Dev Container Docker base image update; соответствующий Dockerfile не менялся.

Ни один из перечисленных PR не закрывался, не сливался и не переписывался.

## 5. Изменённые пути

```
.github/workflows/openmls-client.yml
.github/workflows/mls-native-validation.yml
.github/workflows/validate-published-p0.yml
.github/workflows/inone-acceptance.yml
.github/workflows/backend-compose-acceptance.yml
.github/dependabot.yml
scripts/check-mobile-bridge-ownership.mjs
scripts/check-mobile-bridge-ownership.test.mjs
mobile/README.md
docs/CODESPACES_TEST_ENVIRONMENT.md
docs/continuity/BACKEND-SOURCE-OF-TRUTH.md
development/architecture/ADR-004-CANONICAL-BACKEND-IDENTITY.md
docs/continuity/CURRENT-STATE.md
docs/continuity/NEXT-SESSION.md
development/reports/2026-12-13-backend-single-source-of-truth.md
development/SESSION-LOG.md
```

Исходники backend, SQL migrations, package manifests и POC archive files не изменялись и не удалялись.

## 6. Проверки и acceptance

| Проверка | Статус |
|---|---|
| Source-level audit main.js/server.js/migrate.js | PASS |
| Проверка Cargo dependency path | PASS |
| Static review workflow path/command changes | PASS |
| Local `npm test` | NOT RUN |
| Local `npm run test:db` | NOT RUN |
| Local Rust/Cargo tests | NOT RUN |
| Docker Compose runtime/migration acceptance | NOT RUN |
| Exact-SHA GitHub Actions | PENDING PR creation / NOT RUN at report time |
| Product acceptance | NOT ACCEPTED |

Локальный runner/clone в этой сессии не использовался. Приёмка возможна только после зелёного CI на точном финальном PR SHA. Отсутствующие результаты не считаются PASS.

## 7. Пять предыдущих связанных задач

1. A1 engine-tree drift audit — 2026-11-12.
2. Canonical backend identity audit / ADR-004 — 2026-11-21.
3. Feed PostgreSQL lease persistence milestone — PR #246.
4. Feed worker lifecycle and Docker/cgroup acceptance harness — PR #254 stack.
5. Feed main integration audit and migration conflict analysis — PR #271.

## 8. Пять следующих задач

1. Дождаться и проверить все применимые exact-SHA GitHub Actions на финальном PR head.
2. Отдельно разрешить Feed migration/branch supersession конфликт в стеке #254/#259, не перенося миграции вслепую.
3. Завершить Feed job dispatch, worker lifecycle и route-level READY integration в canonical engine.
4. Провести изолированную Docker/cgroup v2 runtime acceptance для Feed worker.
5. Выполнить контролируемые live SMTP и FCM/APNs delivery smoke tests; отдельно провести Android/iOS device acceptance.

## 9. WBS и ограничения

Утверждённые WBS v1.1 weights, implementation/verification baseline percentages и Beta release boundaries не менялись. Никакие endpoint contracts, Flutter screens, production flags, servers или deployments не менялись. PR остаётся Draft; merge запрещён без отдельной команды владельца.


## 10. Публикация Draft PR и исправление workflow

- Draft PR: [#275](https://github.com/vahe210991-cloud/InOne-chat/pull/275), base `main`, branch `chore/backend-single-source-2026-12-13`.
- CI-конфигурационный head перед архивным обновлением: `02cc1f7aba14976cd7decc50425d780d00bb4e60`.
- Первый push run [49115231960](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/49115231960) завершился FAIL до создания job: при удалении POC job остался дублированный пустой YAML job key. Это исправлено отдельным коммитом `02cc1f7aba14976cd7decc50425d780d00bb4e60`. Этот неуспешный run не считается проверкой кода.
- Новая проверка должна выполняться на актуальном PR head после обновления отчёта и SESSION-LOG. До получения зелёного exact-SHA CI статус остаётся NOT ACCEPTED.
- Исторические отчёты, release manifests/checksums и legacy Cargo.lock paths намеренно сохранены. В `development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md` остаётся старое примечание о README path; файл одновременно изменяется PR #254, поэтому оно оставлено до отдельной безопасной reconciliation.
