# InOne Feed: продуктовая дорожная карта до Beta 1.0

**Дата:** 2026-12-22 (UTC+4)
**Статус:** план разработки; пользовательский Feed ещё не принят
**Релизная цель:** InOne Beta 1.0
**Основание:** owner-approved SCOPE-001 и WBS v1.1 Addendum 1

## 1. Где мы находимся

Сейчас у InOne есть значительная backend/media foundation, но нет работающего пользовательского Feed. Движок обработки и инфраструктура хранения сами по себе не являются готовой лентой.

| Слой | Фактическое состояние |
|---|---|
| Feed storage/security | Encrypted API quarantine handoff подключён в PR #336; owner-scoped status API добавлен в PR #335; symlink/hardlink/path-traversal hardening находится в PR #340 |
| Upload intake | `POST /feed/media` и durable job creation интегрированы с encrypted Feed quarantine в PR #336; owner-scoped `GET /feed/media/:mediaId` добавлен в PR #335. На exact HEAD PR #335 (`2759069...`) Email/PostgreSQL и P0 PASS, Node 539/0/13 DB-gated skips, PostgreSQL 276/0/0; Native MLS и exact-SHA gate PASS. Сквозной API → отдельный worker process → READY ещё не доказан |
| PostgreSQL leases/fencing | Есть durable lease, fencing и persistence-level READY finalizer |
| Worker runtime | Runtime composition, отдельный process entrypoint и строгая проверка env-конфигурации находятся в Draft PR #332 (HEAD `18d8e46ba0a59a489b2467adf2017e93133b8e74`); exact-SHA worker Docker/cgroup acceptance PASS, не слит и не развёрнут |
| Production decoder | Не готов: нет утверждённого production image digest, согласованной codec/rendition policy и production-decoder acceptance; test-only Docker/cgroup harness уже проходит |
| Post domain | Нет полноценной модели публикаций и post-media association |
| Feed API | Нет полного create/read/list/edit/delete API и защищённой media delivery |
| Flutter | Нет подключённого нативного Feed, composer и typed repository |
| End-to-end | Не доказан сценарий upload → process → publish → feed → media read на двух устройствах |

**Текущее evidence PR #332:** exact HEAD `18d8e46ba0a59a489b2467adf2017e93133b8e74`. На этом SHA: Node suite PASS (572/0/13 DB-gated skips) и PostgreSQL suite PASS (276/0/0) через Email workflow `50955820612`, обе команды с `INONE_FEED_UPLOAD_ENABLED=true`; P0 PASS `50955820633` (Backend Node и PostgreSQL jobs PASS); isolated Docker/cgroup v2 worker acceptance PASS `50955820603`; Backend Compose PASS `50955820779`; Dev Container PASS `50955820807`; repository integrity PASS `50955821121`; OpenMLS PASS `50955820645`. Native MLS `50955820677` и exact-SHA gate `50955820638` ещё IN PROGRESS. Acceptance harness подтверждает изоляцию decoder container, fencing, bounded cleanup и daemon-loss recovery, но это test-only image, не production decoder acceptance.

**Вывод:** сейчас реализована техническая основа движка, часть media intake и отдельный worker process entrypoint. Пользовательская функция Feed ещё не собрана.

**Integration update:** исходный разрыв Chat generic store ↔ Feed quarantine устранён в коде PR #336. На его exact HEAD `e9d5f184...` Email/PostgreSQL и P0 PASS; API upload test подтверждает encrypted quarantine handoff и worker-side read compatibility. Его Native MLS check ещё QUEUED, exact-SHA gate IN PROGRESS. PR #335 поверх этого base прошёл полный exact-SHA gate. Полный отдельный worker-process E2E до READY остаётся незакрытым.

## 2. Продуктовые и архитектурные границы

1. Feed входит в Beta 1.0 согласно SCOPE-001. Шесть весов WBS v1.1 не меняются.
2. Сохраняется действующая модель приватности InOne. Не вводить самостоятельно public/private профили, подписки, блокировки или расширенный доступ к данным аккаунта.
3. Feed media pipeline и storage полностью отделены от Chat/MLS. Не менять MLS, чатовые вложения, room membership и существующий /files API ради Feed.
4. Все операции авторизации выполняются на сервере. UI, скрытые кнопки, ID и URL не являются механизмом доступа.
5. Автор определяется только активной authenticated device session. В Feed DTO не выдавать внутренние user/account/device/session IDs, email, телефон и приватные поля профиля.
6. Каждый media read заново проверяет активную сессию, состояние публикации и связь media → post. Долгоживущие публичные ссылки запрещены.
7. READY разрешён только через атомарную финализацию с актуальным fencing token. Потеря lease/cancellation должна остановить worker и исключить финализацию устаревшим процессом.
8. Decoder работает отдельным изолированным worker. Он не получает DB credentials, Feed encryption keys, Chat/MLS mounts или доступ к сети.
9. Не придумывать production image digest, codec policy, renditions, CPU/RAM/time limits или storage limits. Они должны быть измерены и утверждены.
10. Свести существующий POST /feed/media и draft API proposal к одному версионированному контракту. Не создавать параллельный upload API без необходимости.

## 3. Минимальный результат Beta 1.0

Пользователь должен иметь возможность:
- открыть Feed в нативном мобильном приложении;
- выбрать фото или видео и добавить необязательную подпись;
- загрузить медиа и видеть состояние обработки;
- опубликовать материал после успешной обработки вложений;
- увидеть пост в общей ленте и списке собственных публикаций;
- открыть пост и просмотреть медиа;
- изменить подпись или удалить свою публикацию;
- обновить ленту и получить согласованное состояние на другом устройстве;
- получить понятную ошибку при неподдерживаемом файле, потере сети, истечении сессии или отказе обработки.

Единый API/product contract должен закрепить обязательность медиа, формат подписи, количество вложений, правила общей видимости, статусы и лимиты. Текущий API proposal имеет статус DRAFT, поэтому все его неутверждённые продуктовые детали требуют фиксации до реализации.

### Не включать в первый релиз без отдельного решения владельца

Комментарии, реакции/лайки, репосты, подписки/follow, социальный граф, блокировки, новые visibility controls, алгоритмическое ранжирование, stories, scheduled posts, drafts, публичный web Feed и anonymous access.

## 4. Этапы разработки

### Этап 0. Единый API и продуктовый контракт

**Работы**
- Свести upload, upload status, публикацию, общую ленту, собственные посты, post detail, edit, delete и media delivery в один контракт.
- Зафиксировать допустимые типы публикаций, обязательность медиа, caption, количество вложений и статусы upload/media/post.
- Утвердить правила общей ленты и безопасное представление автора.
- Уточнить редактируемые поля, idempotency, revision semantics и error codes.
- Свести текущий POST /feed/media и draft API proposal без дублирования маршрутов.

**Результат:** единый versioned contract, status machine и таблица endpoint → authorization → storage.

**Приёмка:** контракт не противоречит существующему intake и продуктовым решениям; все неутверждённые правила явно помечены.

### Этап 1. Завершить production media worker

**Работы**
- Закончить wiring PostgreSQL job store, heartbeat, fencing, orchestrator, processor adapter и Docker supervisor.
- Передавать heartbeat failure/cancellation до supervisor, подтверждать завершение процесса и выполнять bounded cleanup.
- Выбрать и зафиксировать production decoder stack и поддерживаемые image/video formats.
- Утвердить rendition policy: original, preview/thumbnail и необходимые варианты отображения.
- Определить измеренные finite limits: bytes, dimensions, duration, CPU, RAM, scratch, concurrency и timeout.
- Собрать production worker image из digest-pinned base, выполнить SBOM/vulnerability scan и опубликовать immutable digest.
- Отдельный worker process entrypoint и строгий parser обязательной deployment-конфигурации добавлены в Draft PR #332 (`npm run start:feed-worker`). Осталось подготовить отдельный deployment manifest после утверждения production decoder и лимитов. API server не запускает decoder.
- Подключить отдельные Feed volumes и scratch tmpfs. Родительский worker process получает только необходимые DB credentials и отдельные Feed keyrings; decoder container не получает ни DB credentials, ни Feed encryption keys, ни Chat/MLS mounts.
- Добавить adversarial fixtures: malformed/polyglot, EXIF/GPS stripping, decompression bombs, truncated media, unsupported codecs, timeout/OOM, cancellation и stale fencing.
- Провести real-host acceptance на Linux с Docker/cgroup v2, не ограничиваясь fake spawn/unit tests.

**Результат:** отдельный production worker обрабатывает разрешённые медиа и создаёт проверенные rendition artifacts.

**Приёмка:** immutable image digest зафиксирован; real-host acceptance пройдена; stale worker не может финализировать job; Chat/MLS недоступны worker; retry и cleanup доказаны.

**Gate:** до выполнения требований не активировать production decoder.

### Этап 2. Завершить upload lifecycle

**Работы**
- Сохранить существующий POST /feed/media: active session/device, recovery restrictions, bounded Content-Length, idempotency, quotas и owner/device binding.
- Owner-scoped `GET /feed/media/:mediaId` реализован в PR #335 поверх PR #336; на exact SHA `2759069950d0086a1a01559e8a58703acf7dcf2a` Node suite PASS (539/0/13 DB-gated skips), PostgreSQL suite PASS (276/0/0), P0 PASS и exact-SHA gate PASS (`50953877963`). Test harness sets `INONE_FEED_UPLOAD_ENABLED=true`. DTO не раскрывает job ID, owner/account/device/session IDs, object key, checksum или storage path. Public `failed` vs `rejected` mapping остаётся product gate; PR #335 следует DRAFT proposal только provisional.
- Довести status semantics и проверки revoked session/device; owner-scoped `GET /feed/media/:mediaId` уже реализован в PR #335.
- Связать intake → encrypted quarantine → durable job → отдельный worker dispatch → READY/FAILED; public terminal DTO mapping (`failed` или `rejected`) требует продуктового подтверждения.
- Исключить выдачу quarantine keys/source objects через generic object API.
- Реализовать retry, expiry, terminal retention и orphan cleanup по утверждённой storage policy.
- Обеспечить корректную обработку ambiguous DB commit/write outcomes без потери данных и двойного учёта квоты.
- Проверить fail-closed конфигурацию storage roots, quotas и free-space watermark; symlink/hardlink/path-traversal hardening находится в PR #340.
- Сохранить зелёные Node/PostgreSQL suites с INONE_FEED_UPLOAD_ENABLED=true в тестовом профиле.

**Результат:** пользователь загружает файл и получает устойчивый media ID и достоверный статус обработки.

**Приёмка:** PostgreSQL/worker acceptance доказывает intake → отдельный worker → READY/FAILED; повтор не создаёт дублей; revoked device не продолжает загрузку; quarantine quota и cleanup согласованы; public terminal DTO mapping утверждён отдельно.

### Этап 3. Реализовать публикации

**Работы**
- Добавить миграции для posts, post_media и необходимых reservation/outbox связей.
- Ввести opaque random post IDs, server-owned author/time/status и revision.
- Реализовать POST /posts. Принимать caption и media IDs, не принимать owner IDs, object keys, URLs, timestamps или status от клиента.
- В транзакции проверять активного автора, READY media, принадлежность автору, reservation и idempotency.
- Атомарно создавать post, associations и consumed reservations.
- Реализовать PATCH /posts/:postId только для разрешённых полей, с expectedRevision.
- Реализовать DELETE /posts/:postId: немедленно скрывать пост, помечать media deleting и создавать idempotent cleanup event.
- Добавить безопасные tombstones и cleanup.
- Не допускать публикацию с pending/rejected media или без обязательных вложений.

**Результат:** полный backend lifecycle собственной публикации.

**Приёмка:** create/edit/delete транзакционны; повтор идемпотентен; foreign owner получает non-enumerating 404; concurrent mutation проверяется revision; удалённый пост сразу недоступен для чтения.

### Этап 4. Реализовать чтение Feed и media delivery

**Работы**
- Реализовать GET /feed, GET /posts/:postId, GET /posts/mine и own-profile gallery в рамках утверждённого контракта.
- Использовать keyset pagination с детерминированным порядком и composite cursor, не глубокий OFFSET.
- Подписывать cursor HMAC и проверять scope/version/integrity.
- Возвращать только published и не удалённые записи.
- Формировать author projection из privacy-safe nickname/profile projection.
- Реализовать authenticated media/rendition delivery с повторной проверкой session, post state, media association и rendition.
- Запретить shared/public cache и долгоживущие bearer URLs; учитывать device revocation.
- Добавить индексы и EXPLAIN/load checks после появления реального query path.

**Результат:** API отдаёт общую ленту, собственные посты, детали и защищённые медиа.

**Приёмка:** anonymous/unauthorized reads denied; cursor tampering отклоняется; revoked device не получает новые media responses; конкурентные изменения проверены в рамках документированной pagination semantics.

### Этап 5. Подключить нативный Flutter Feed

**Работы**
- Добавить typed DTO, repository methods и API error mapping.
- Подключить Feed tab вместо placeholder.
- Создать timeline с loading, empty, error, pull-to-refresh и pagination states.
- Создать composer: выбор фото/видео, preview, caption, upload progress и processing state.
- Создать post card/detail с автором, подписью и просмотром медиа.
- Добавить собственные публикации и меню edit/delete.
- Обработать restart приложения, offline, expired session и смену устройства.
- Использовать нативные Flutter/Dart экраны. Не возвращать WebView/HTML и не использовать mock data в production.

**Результат:** полный Flutter → API → PostgreSQL/storage → Flutter сценарий.

**Приёмка:** repository/widget/state tests проходят; данные реальные; upload state восстанавливается с backend; pagination/refresh не дублируют записи; две сессии видят согласованное состояние.

### Этап 6. Security, QA и performance

**Обязательная матрица**
- anonymous, expired session и revoked device;
- cross-account post/media ID substitution;
- foreign edit/delete и foreign media association;
- upload/publish idempotency и conflicting keys;
- concurrent publish/edit/delete и revision conflicts;
- stale lease, worker crash, heartbeat loss, cancellation, retry и READY fencing;
- malformed/polyglot/oversized/decompression-bomb media;
- media deletion concurrent with read;
- quota exhaustion, low disk, retention, orphan cleanup и ambiguous commit;
- cursor tampering, equal timestamps, concurrent inserts/deletes и page traversal;
- отсутствие private account fields/internal identifiers в DTO;
- Chat/MLS/file regression;
- Flutter offline/restart/two-device scenarios.

**CI**
- Включить все Feed unit suites в стандартные Node scripts.
- Включить Feed PostgreSQL suites в обязательный DB job.
- API integration и dedicated worker acceptance jobs добавлены. PR #340 (base PR #336, HEAD `109d11fb...`) усиливает symlink-parent alias rejection через realpath, `O_NOFOLLOW`, hardlink `nlink=1` и path-traversal tests; Email workflow PASS, P0/Native MLS/exact gate ещё выполняются. PR #341 (base PR #332, HEAD `8c17e978...`) очищает uncommitted output artifacts при pre-finalizer abort/stale fencing; его exact-SHA CI выполняется. Ambiguous DB finalizer outcome сохраняет output objects, поэтому durable orphan reconciliation остаётся отдельной задачей.
- Real-host Docker/cgroup acceptance выполнять в подходящей Linux среде.
- Проверять exact head SHA и публиковать PASS/FAIL/BLOCKED/NOT RUN.
- Не считать наличие тестового файла или source review доказательством PASS.

**Результат:** воспроизводимый release evidence pack для конкретного SHA.

### Этап 7. Production deployment и Beta 1.0 gate

**Работы**
- Подготовить отдельный worker deployment и API configuration.
- Проверить Feed volumes, keyrings, permissions, backup/restore.
- Настроить метрики queue depth, oldest job age, processing latency, rejection rate, worker crashes, lease loss, cleanup failures, storage usage и free space.
- Добавить alerts/runbooks для stuck jobs, storage exhaustion, key/config failure и worker outage.
- Подготовить rollback/disable procedure без потери уже опубликованных постов.
- Выполнить deployment smoke test и E2E acceptance на release candidate SHA.
- Получить явное release approval владельца.

**Результат:** Feed включён в Beta 1.0 с наблюдаемостью и проверенным rollback.

**Приёмка:** P0/P1 закрыты; CI и real-host checks зелёные; production config проверена; rollback проверен; нет незакрытых критических security findings.

## 5. Рекомендуемая последовательность PR

| Порядок | Ветка | Результат |
|---|---|---|
| 0 | docs/feed-api-contract-reconciliation | Единый API/product contract |
| 1 | feat/feed-production-worker | Production decoder, entrypoint, supervisor wiring, deployment, acceptance |
| 2 | feat/feed-media-upload-lifecycle | Полный upload → quarantine → job → READY/REJECTED lifecycle |
| 3 | feat/feed-post-lifecycle | Posts schema, associations, create/edit/delete |
| 4 | feat/feed-read-api | Feed/mine/detail API, cursor и authenticated media delivery |
| 5 | feat/flutter-feed-composer | Typed repository, composer, upload/processing states |
| 6 | feat/flutter-feed-timeline | Timeline, post detail, own posts, edit/delete |
| 7 | test/feed-beta1-e2e-acceptance | Security, PostgreSQL, worker, Flutter и E2E evidence |
| 8 | ops/feed-beta1-production-readiness | Deployment, observability, runbooks, rollback |

PR #332 остаётся текущим worker-runtime workstream. Process entrypoint добавлен, но этап 1 не закрыт до появления утверждённого production decoder/image digest, deployment manifest и успешного real-host acceptance.

## 6. Правила исполнения

- Разработка только через GitHub, отдельные feature branches и PR.
- Не менять main напрямую и не сливать PR без отдельного разрешения владельца.
- Не считать внутренний foundation или fake tests завершённой пользовательской функцией.
- Каждый PR содержит тесты, затронутые компоненты, риски и evidence.
- Статусы задач: NOT STARTED / IN PROGRESS / BLOCKED / PASS / NOT ACCEPTED.
- Если тесты ломаются при INONE_FEED_UPLOAD_ENABLED=true в тестовом профиле, исправлять код или test setup, а не выключать флаг ради зелёного CI.
- Флаг в .env.example/CI не означает включения production upload.
- Не запускать acceptance worker или decoder в production.
- Не использовать acceptance-only Docker image как production decoder.
- Не считать зелёный unit suite доказательством real Docker/cgroup, production decoder или E2E acceptance.

## 7. Definition of Done: Feed Beta 1.0

- [ ] Единый API/product contract согласован.
- [ ] Production worker image опубликован и закреплён immutable digest.
- [ ] Реальная обработка поддерживаемых фото/видео доказана на изолированном worker.
- [ ] Upload, job lifecycle, retry, READY/FAILED и cleanup работают сквозным образом; public terminal DTO mapping утверждён.
- [ ] Post create/edit/delete и media associations транзакционны и защищены.
- [ ] Feed, own posts, detail и authenticated media delivery реализованы.
- [ ] Cursor pagination стабильна и проверена.
- [ ] Нативный Flutter Feed подключён к реальному API.
- [ ] Пользователь проходит upload → processing → publish → feed → media view → edit/delete.
- [ ] Сценарий проверен минимум на двух активных устройствах/сессиях.
- [ ] Feed security и Chat/MLS regression matrices пройдены.
- [ ] Все Feed suites включены в обязательный CI.
- [ ] Exact-SHA CI и real-host worker acceptance зелёные.
- [ ] Production observability, alerts, backup/restore и rollback готовы.
- [ ] Владелец принял release checklist.

**Текущий общий статус:** ENGINE FOUNDATION EXISTS / USER-FACING FEED NOT IMPLEMENTED / BETA 1.0 NOT ACCEPTED.

## 8. Связанные документы

- development/decisions/FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md
- development/decisions/FEED-BETA-1.0-WBS-ADDENDUM-1.md
- development/architecture/FEED-BETA1-API-CONTRACT-PROPOSAL.md
- development/architecture/FEED-MEDIA-WORKER-ADR.md
- development/specs/2026-12-13-feed-beta-1-storage-quota-retention-policy.md
- development/FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md
- development/reports/2026-12-21-feed-production-worker-lifecycle-preflight.md
- docs/product-functionality/30-feed-beta1-runtime-integration-and-ci-evidence-stage17.md
- PR #332: https://github.com/vahe210991-cloud/InOne-chat/pull/332
