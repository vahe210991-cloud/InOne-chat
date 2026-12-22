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
| Upload intake | HTTP upload → encrypted quarantine → PostgreSQL job → отдельный worker → trusted validation → fenced READY и owner status, плюс terminal REJECTED → durable requeue → second fenced attempt, доказаны test-only acceptance в PR #342 exact HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113` (workflow `50976911054`: PASS). PR #335 API source pinned at `2759069950d0086a1a01559e8a58703acf7dcf2a`. Не production acceptance |
| PostgreSQL leases/fencing | Есть durable lease, fencing и persistence-level READY finalizer |
| Worker runtime | Runtime composition and standalone `feed-worker-main` process in Draft PR #332 (HEAD `de2dba740b2b27d66e7ed789a0a47a58b46bac3c`). Combined real-process PostgreSQL/Docker acceptance, including REJECTED and durable requeue, passes on stacked PR #342 HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113`; no merge or deployment |
| Production decoder | Не готов: нет утверждённого production image digest, согласованной codec/rendition policy и production-decoder acceptance; test-only Docker/cgroup harness уже проходит |
| Post domain | IN PROGRESS: post lifecycle and audience ACL are merged; comments/likes domain is the next social stage and its API contract is pending owner approval |
| Feed API | IN PROGRESS: post lifecycle, authorized Feed reads and protected media delivery are merged; production publishing remains gated; comments/likes API is pending contract approval |
| Flutter | IN PROGRESS: approved UI screens exist, но backend-connected repository/state и production data flow отсутствуют |
| Social interactions | IN PROGRESS: owner-approved comments/likes policy; detailed API contract is DRAFT; source PR #346 is unaccepted and has failing exact-SHA checks |
| End-to-end | Не доказан сценарий upload → process → publish → feed → media read на двух устройствах |

**Текущее evidence PR #332 / stacked acceptance:** PR #332 HEAD is `de2dba740b2b27d66e7ed789a0a47a58b46bac3c`. PR #342 exact HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113` passed workflow `50976911054`: authenticated HTTP upload, encrypted quarantine, PostgreSQL durable job, separate standalone worker, isolated test decoder, trusted validation, fenced READY, owner status, terminal REJECTED, retained quarantine, durable requeue and a second fenced attempt. It also verifies idempotency, quota cleanup, decoder environment allowlist, graceful shutdown and Docker daemon-loss handling. On the same exact HEAD, Backend Node suite is 579 passed / 0 failed / 13 skipped. On that same exact HEAD, the nine required workflows subsequently completed successfully: exact-SHA gate, P0 (including RustSec and PostgreSQL integration), OpenMLS, Native MLS, Email/PostgreSQL, Backend Compose, Dev Container Compose, repository integrity and isolated Feed Docker/cgroup acceptance. No status is borrowed from an earlier SHA. This is test-only integration evidence, not production readiness.

## 2. Продуктовые и архитектурные границы

1. Feed входит в Beta 1.0 согласно SCOPE-001. PR #172 records owner-approved FEED-PRIVACY-001 and WBS v1.2 Feed workstream expansion; the six existing domain weights remain unchanged. PR #172 remains an unmerged draft documentation PR, so its recorded owner decision is referenced explicitly rather than treating the PR as merged.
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

Единый API/product contract должен закрепить обязательность медиа, формат подписи, количество вложений, статусы и лимиты. Ранее утверждённая общая видимость из FEED-PRIVACY-001 уточняется настоящим owner decision: каждая публикация получает явную аудиторию из пяти вариантов, описанных в разделе 11. Anonymous access запрещён; все проверки выполняются сервером при каждом чтении, включая media delivery. Это не делает публичными профили, drafts или приватные данные. Текущий API proposal остаётся DRAFT для остальных неутверждённых деталей, включая author projection и attachment count.

### Не включать в первый релиз без отдельного решения владельца

Подписки/follow, социальный граф, блокировки, алгоритмическое ранжирование, stories, scheduled posts, публичный web Feed и anonymous access. Комментарии, лайки, выбор аудитории и sharing утверждены владельцем и входят в согласованный scope; их реализация описана в этапах 8–10 и разделе 11.

## 4. Этапы разработки

### Этап 0. Единый API и продуктовый контракт

**Статус:** IN PROGRESS. PR #334 records non-binding proposals, explicitly marked NOT PRODUCT DECISIONS: (a) media cardinality recommendation 1–10 image/video items, not enforced pending owner approval; current intake accepts one upload per request, with 20 MiB image and 100 MiB general per-upload limits; (b) minimal author projection `{ nickname }` only; (c) caption-only editing with revision-based optimistic concurrency. No unresolved proposal is silently converted into a product rule.

**Работы**
- Свести upload, upload status, публикацию, общую ленту, собственные посты, post detail, edit, delete и media delivery в один контракт.
- Зафиксировать допустимые типы публикаций, обязательность медиа, caption, количество вложений и статусы upload/media/post.
- Утвердить правила аудитории публикаций, доступа к комментариям/лайкам и безопасное представление автора.
- Уточнить редактируемые поля, idempotency, revision semantics и error codes.
- Свести текущий POST /feed/media и draft API proposal без дублирования маршрутов.

**Результат:** единый versioned contract, status machine и таблица endpoint → authorization → storage.

**Приёмка:** контракт не противоречит существующему intake и продуктовым решениям; все неутверждённые правила явно помечены.

### Этап 1. Завершить production media worker

**Статус:** IN PROGRESS. CI-only isolated worker acceptance is PASS on PR #342 exact HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113`; production decoder and real-host acceptance remain BLOCKED by unapproved image digest, codec/rendition policy, resource limits and deployment configuration.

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

**Статус:** PASS for upload intake/status and test-only worker processing acceptance on exact PR #342 HEAD; NOT ACCEPTED for production decoder/deployment.

**Работы**
- Сохранить существующий POST /feed/media: active session/device, recovery restrictions, bounded Content-Length, idempotency, quotas и owner/device binding.
- Owner-scoped `GET /feed/media/:mediaId` реализован в PR #335 поверх PR #336; на exact SHA `2759069950d0086a1a01559e8a58703acf7dcf2a` Node suite PASS (539/0/13 DB-gated skips), PostgreSQL suite PASS (276/0/0), P0 PASS и exact-SHA gate PASS (`50953877963`). Test harness sets `INONE_FEED_UPLOAD_ENABLED=true`. DTO не раскрывает job ID, owner/account/device/session IDs, object key, checksum или storage path. Durable job `failed` maps to public `rejected`, matching the requested `READY / REJECTED` lifecycle.
- Довести status semantics и проверки revoked session/device; owner-scoped `GET /feed/media/:mediaId` уже реализован в PR #335.
- Связать intake → encrypted quarantine → durable job → отдельный worker dispatch → READY/REJECTED. PR #342 exact HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113` доказывает HTTP `POST /feed/media` → отдельный worker → fenced READY, terminal REJECTED, retained quarantine, durable requeue и повторную fenced attempt (workflow `50976911054`: PASS). Aggregate exact-SHA gate и все независимые required workflows должны завершиться на том же HEAD.
- Исключить выдачу quarantine keys/source objects через generic object API.
- Реализовать retry, expiry, terminal retention и orphan cleanup по утверждённой storage policy.
- Обеспечить корректную обработку ambiguous DB commit/write outcomes без потери данных и двойного учёта квоты.
- Проверить fail-closed конфигурацию storage roots, quotas и free-space watermark; symlink/hardlink/path-traversal hardening находится в PR #340.
- Сохранить зелёные Node/PostgreSQL suites с INONE_FEED_UPLOAD_ENABLED=true в тестовом профиле.

**Результат:** пользователь загружает файл и получает устойчивый media ID и достоверный статус обработки.

**Приёмка:** PR #342 exact-head acceptance доказывает HTTP intake → encrypted quarantine → отдельный worker → READY/REJECTED, owner status, idempotency, durable requeue и второй fenced attempt; unauthenticated status read denied; quota и cleanup согласованы. Decoder fixture остаётся test-only и не является production decoder.

### Этап 3. Реализовать публикации

**Статус:** IN PROGRESS. Draft PR #343 (`feat/feed-post-lifecycle-beta1-2026-12-22`) adds migration 0050, transactional READY-media publication, idempotency, keyset Feed/mine/detail reads, nickname-only DTO and owner delete with durable cleanup outbox. Exact-SHA Node suite on `241a063f91fc6a5fb148256cec9fc835ab6f843f`: 579 passed / 0 failed / 14 skipped. PostgreSQL lifecycle suite and aggregate checks are still running. HTTP edit is intentionally disabled pending owner approval of editable fields; physical cleanup worker remains outstanding.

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

**Статус:** IN PROGRESS. Basic authenticated Feed/mine/detail reads and HMAC keyset cursor are in PR #343. Protected rendition streaming is implemented in PR #343: authenticated GET by media ID + server-owned variant, rechecks active session, READY state and published-post association per request, streams with `private, no-store`, and never exposes object keys. Under exact-SHA CI validation.

**Работы**
- Реализовать GET /feed, GET /posts/:postId, GET /posts/mine и own-profile gallery в рамках утверждённого контракта.
- Добавить server-side audience authorization для All / Contacts / Organization / Group / Only me; не доверять audience/member IDs из клиента.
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
- Создать post card/detail с автором, подписью, индикатором аудитории и просмотром медиа.
- Добавить выбор аудитории в composer и корректное отображение/изменение её при редактировании согласно серверной политике.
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
- Audience matrix: owner/non-owner, contact/non-contact, organization member/non-member, group member/non-member, Only me, removed membership and revoked device.
- Comment/like authorization, concurrency, idempotency, pagination, deletion and notification delivery.
- Share reference cannot widen audience; recipient without permission receives non-enumerating denial.

**CI**
- Включить все Feed unit suites в стандартные Node scripts.
- Включить Feed PostgreSQL suites в обязательный DB job.
- API integration and worker acceptance slices are tracked separately. PR #340 (base PR #336, HEAD `109d11fb...`) hardens realpath/O_NOFOLLOW/hardlink/path-traversal; its exact-SHA P0, Email/PostgreSQL, Compose, OpenMLS, Native MLS and gate are PASS. PR #341 (base PR #332, HEAD `8526a045f9e2684616d72100991380f59450649c`) cleans uncommitted output artifacts after abort/stale fencing and flattens cleanup causes; Node 573/0/13, PostgreSQL 276/0/0, P0, Email/PostgreSQL, Docker/Compose, OpenMLS, Native MLS, repository integrity and exact-SHA gate all PASS. PR #342 (base PR #341, HEAD `54c3a244724d7dc3bf810be7d3c436f0a6607fb4`) passes isolated Docker/cgroup + PostgreSQL + HTTP upload/worker/owner-status acceptance (`50974248379`). P0, Email/PostgreSQL, Dev Container, OpenMLS, Native MLS and exact-SHA gate for PR #342 remain in progress. Ambiguous DB finalizer outcomes can still leave unreferenced output objects, so durable orphan reconciliation remains a production requirement.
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
| 8 | feat/feed-audience-authorization | Five audience scopes, server-side policy and membership checks |
| 9 | feat/feed-comments-likes | Audience-scoped comments and likes, counts, pagination and notifications |
| 10 | feat/feed-chat-sharing | Share post reference and safe preview through existing Chat/MLS |
| 11 | ops/feed-beta1-production-readiness | Deployment, observability, runbooks, rollback |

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
- [x] HTTP upload → encrypted quarantine → durable job → separate worker → trusted validation → fenced READY → owner status read passes in test-only E2E (PR #342, run `50974248379`).
- [ ] Rejected/retry terminal path is not yet proven in the same HTTP-to-worker E2E.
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
- PR #172: https://github.com/vahe210991-cloud/InOne-chat/pull/172 (owner-approved Feed publication privacy decision; draft/unmerged)
- PR #332: https://github.com/vahe210991-cloud/InOne-chat/pull/332
- PR #335: https://github.com/vahe210991-cloud/InOne-chat/pull/335
- PR #336: https://github.com/vahe210991-cloud/InOne-chat/pull/336
- PR #340: https://github.com/vahe210991-cloud/InOne-chat/pull/340
- PR #341: https://github.com/vahe210991-cloud/InOne-chat/pull/341
- PR #342: https://github.com/vahe210991-cloud/InOne-chat/pull/342


## 8. Текущий exact-SHA статус (2026-12-22)

PR #342 HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113`: Feed isolated Docker/PostgreSQL acceptance PASS (`50976911054`), Node 579 passed / 0 failed / 13 skipped, and all nine required workflows completed `success` on this SHA. PostgreSQL full suite, RustSec, P0, Native MLS, OpenMLS, Backend Compose, Dev Container Compose, repository integrity and aggregate exact-SHA gate are PASS. This does not approve production deployment or establish production codec support.

Post lifecycle, Feed read API, authenticated rendition delivery, Flutter production integration and two-session Feed E2E remain NOT STARTED / IN PROGRESS. Do not report Feed Beta 1.0 as accepted.


## 9. Post Lifecycle current evidence (2026-12-22)

PR #343 is a draft stacked on PR #342. Current HEAD `241a063f91fc6a5fb148256cec9fc835ab6f843f`. Node suite PASS (579/0/14). Backend Compose, Feed isolated Docker acceptance, Contact Card canonical authorization and repository integrity are PASS on this exact SHA. PostgreSQL integration, P0, OpenMLS, Native MLS, Dev Container and aggregate exact-SHA gate are pending. The previous HEAD `b29a39d0e8d2c74446588f5f25174def05cb161a` exposed a migration registry/version mismatch; this was fixed by registering migration 0050, updating `SCHEMA_VERSION` and including migration 0050 in `src/schema.sql`. The corrected schema has passed Node migration-integrity tests. Do not mark PR #343 accepted until its latest exact HEAD completes all required checks.

The PR deliberately does not claim media rendition delivery or physical post artifact cleanup. HTTP editing remains disabled pending owner approval of the editable-field contract. Media maximum cardinality remains unapproved and unenforced.


## 10. Protected media delivery update (2026-12-22)

PR #343 latest HEAD `3e0913fb23520da60025f6fa3584c81d1a58b108` adds authenticated rendition streaming. The service validates the stored artifact manifest and resolves opaque object IDs only on the server. Every request rechecks the active device session and that the READY media remains attached to a published post. Responses are non-cacheable and do not expose object keys or long-lived public URLs. Tests cover anonymous denial, authorized cross-account viewing of published media, and access revocation after post deletion. CI for this exact SHA is running; do not mark it PASS until complete.

Post artifact physical cleanup remains incomplete: delete writes a durable cleanup outbox and immediately hides the post, but no post cleanup worker consumes that outbox yet. Post editing remains disabled pending owner approval. Media cardinality remains unapproved and unenforced.


## 11. Owner-approved social Feed policy (2026-12-22)

**Статус:** PRODUCT POLICY APPROVED BY OWNER. Реализация ещё не считается выполненной; требуется отдельная схема, API, Flutter и acceptance work.

### 11.1 Аудитория публикации

При создании публикации автор выбирает ровно один режим:

| Значение | Правило доступа |
|---|---|
| `ALL` / «Все» | Любой зарегистрированный и аутентифицированный аккаунт InOne. Anonymous access запрещён. |
| `CONTACTS` / «Контакты» | Автор и пользователи, являющиеся контактами автора согласно существующему каноническому состоянию контактов InOne. |
| `ORGANIZATION` / «Организация» | Автор и действующие участники организации, к которой публикация привязана. Организация выбирается из доступных автору организаций; membership проверяется сервером. |
| `GROUP` / «Группа» | Автор и действующие участники выбранной группы. Группа выбирается из доступных автору групп; membership проверяется сервером. |
| `ONLY_ME` / «Только я» | Только автор. |

Требования реализации:
- Сохранять audience type и server-resolved organization/group scope как часть post record. Не принимать от клиента owner, membership или произвольный scope identifier без проверки.
- Для `ORGANIZATION` и `GROUP` требовать ровно один валидный scope соответствующего типа; для остальных режимов scope должен отсутствовать.
- Автор всегда сохраняет доступ к собственной публикации, пока она существует.
- Проверять доступ при каждом post read, Feed listing, comment/like operation и media request. Скрытая кнопка или ранее выданный post/media ID не дают доступа.
- Membership/contact eligibility вычислять по актуальному каноническому состоянию при запросе, а не доверять устаревшему клиентскому кэшу. Удаление контакта, выход из организации/группы или отзыв device session немедленно лишает соответствующего доступа к новым запросам.
- Не кэшировать ответы между пользователями и не создавать публичные/долгоживущие media URLs.
- Аудитория выбирается только при создании публикации и после публикации неизменяема. Автор не может изменить, расширить или сузить круг получателей. После публикации разрешены только редактирование описания и удаление публикации. Запрет изменения аудитории должен обеспечиваться серверным контрактом и API (не только отсутствием кнопки в UI). Смена аудитории не должна раскрывать данные в ранее созданных уведомлениях или share previews.
- При выборе «Организация» или «Группа» интерфейс предлагает только доступные автору scope. Сервер повторно валидирует scope при создании и каждом чтении.
- «Все» означает все аутентифицированные аккаунты, а не доступ без входа.

### 11.2 Комментарии

- Комментировать может любой пользователь, который в момент операции имеет доступ к публикации по её текущей аудитории.
- Автор публикации также может комментировать собственную публикацию.
- Комментарии не имеют самостоятельной более широкой аудитории: каждый read/write/edit/delete проходит post audience authorization.
- Начальная версия: обычный текст без вложений и без вложенных веток/replies.
- Поддержать создание, чтение с пагинацией, редактирование и удаление собственного комментария; сервер назначает автора и время.
- При изменении аудитории или membership комментарии автоматически наследуют новую доступность публикации.
- Удаление публикации немедленно скрывает её комментарии и запрещает дальнейшие операции.
- Реализовать счётчик комментариев, устойчивую сортировку, idempotency создания и защиту от конкурентных изменений.
- Уведомления о новых комментариях отправлять через существующую notification architecture с учётом privacy/access checks; не раскрывать текст комментария или сам факт закрытой публикации пользователям без доступа.

### 11.3 Лайки

- Лайки и их количество видны всем пользователям, имеющим доступ к публикации по её текущей аудитории.
- Один пользователь может иметь не более одного активного лайка на публикацию.
- Поддержать add/remove, idempotency, защиту от гонок и согласованный счётчик.
- Feed/post DTO возвращает count и состояние текущего пользователя (`likedByMe`) только после успешной audience authorization.
- Если будет список пользователей, поставивших лайк, он подчиняется той же аудитории и не раскрывает внутренние user/account/device/session IDs.
- После удаления публикации лайки скрываются и дальнейшие операции запрещаются.

### 11.4 Поделиться публикацией через контакты

- Sharing выполняется через существующий InOne Chat/MLS, не через новый транспорт и не через копирование медиа.
- В чат отправляется opaque post reference и минимальная safe preview card. Не включать приватные поля автора, storage keys, media URLs или содержимое, которое может быть видно за пределами исходной аудитории.
- Share не меняет аудиторию и не предоставляет получателю дополнительных прав.
- При открытии ссылки Feed заново проверяет текущую аудиторию и membership. Получатель без доступа получает безопасный non-enumerating отказ; удалённая публикация не открывается.
- Если доступ есть только у части участников чата, это не должно приводить к утечке preview в общий чат. До отправки UI/API должны либо проверить доступ всех адресатов, либо отправлять share только в допустимый персональный диалог/контекст. Конкретная UX-модель группового чата должна быть закреплена в реализации без ослабления ACL.
- Не менять MLS, room membership, chat attachment model или общий /files API ради Feed sharing.

### 11.5 Acceptance gates для social scope

- Полная матрица пяти аудиторий для Feed list, post detail, comments, likes и media.
- Проверка потери доступа после contact removal, organization/group membership removal, audience change и post deletion.
- Аудитория неизменяема после публикации. Проверить невозможность изменить её через API, повторный запрос, подмену полей и конкурентные запросы. Редактирование описания не должно менять audience или scope.
- Неавторизованный пользователь не может получить сведения о существовании закрытого поста через IDs, pagination, counts, comments, likes, notifications или share previews.
- Race/idempotency tests для повторного like/unlike и comment create/edit/delete.
- Два и более независимых аккаунта и устройства подтверждают ожидаемую видимость и отсутствие утечек.
- Sharing через Chat/MLS сохраняет исходную ACL; получатель без доступа не видит содержимое.
- Feed/Chat/MLS regression suite остаётся зелёным.

### 11.6 Обновлённая последовательность реализации

1. Завершить и принять базовый Feed foundation: upload/worker, post lifecycle, read/media, Flutter timeline/composer.
2. Audience schema/API и central authorization policy. Это prerequisite для social endpoints, а не UI-only feature.
3. Flutter audience picker только при создании публикации. В режиме редактирования показывать текущую аудиторию как неизменяемое значение; доступны только описание и удаление.
4. Comments API + Flutter comments UI + notifications.
5. Likes API + Flutter like state/count/list.
6. Chat/MLS share reference + safe preview + authorization checks.
7. Расширить E2E/security/performance matrix и пройти Beta release gate.

Социальные функции не должны маскировать незавершённость базового Feed. Production readiness, worker isolation и release gates из предыдущих разделов остаются обязательными.


## 12. Comments and likes API contract status — 2026-12-23

The product behavior for comments and likes is approved by the owner in §11.2–11.3 above. The canonical task FEED-INTERACTION-001 is therefore Beta 1.0 / P1; this does not approve unspecified HTTP routes, numeric limits, notification recipients or liker-list behavior.

A separate DRAFT contract is published at `development/architecture/FEED-COMMENTS-LIKES-API-CONTRACT-PROPOSAL-v1.md`. Runtime routes, migrations and Flutter wiring remain BLOCKED until the owner approves that contract. Do not treat source PR #346 as an approved API contract or accepted implementation.

### Source candidate audit: PR #346

- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/346
- Branch/head: `feat/feed-comments-beta1-2026-12-22-v2` / `766a111ffe170b86f158b3a2b89d45125f88d1c4`
- Compared with live main `8de7802c400235534d80d7edc065ae3c5ce50d1f`: diverged, 35 commits ahead / 1 behind; merge base `fc8dcbdda1d93316edb5eb959cc5ee9899b85c3c`. It is not a safe integration base.
- Exact-head checks: 6/10 workflows succeeded; PostgreSQL/Email and recovered-P0 workflows failed on the comment pagination test; Native MLS had a cancelled iOS Keychain job; exact-SHA gate failed. See report `development/reports/2026-12-23-feed-comments-likes-api-contract-stage.md`.
- The pagination regression is at `engine/test/feed-comments.test.js:78` (expected one second-page item, received two). Source audit also found a decodable `viewerId` in the cursor payload and a potential post-delete race in comment update/delete due to missing parent-post row locking.
- No code from PR #346 is accepted or ported in this documentation stage. Keep PR #346 open as a preserved, unaccepted source candidate until a contract-approved successor accounts for its unique changes.

No WBS v1.1 weights or progress percentages are changed by this status update.
