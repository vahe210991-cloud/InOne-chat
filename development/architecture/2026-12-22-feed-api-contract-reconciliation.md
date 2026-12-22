# Feed Beta 1.0: API contract reconciliation

**Дата:** 2026-12-22 (UTC+4)
**Статус:** техническая сверка; не является owner approval продуктовых решений
**Base:** `main` at `2ac67d912790322958aa1d95ac2c2fe4831822b2`
**Связанные workstreams:** PR #332 (worker runtime), PR #333 (roadmap)

## 1. Назначение

Свести фактический backend Feed intake, утверждённые scope/storage решения и DRAFT API proposal до одного проверяемого контракта. Документ фиксирует факты и блокировки. Он не утверждает новые visibility semantics, codec policy, rendition policy, количество вложений или production limits.

## 2. Источники и их статус

| Источник | Статус и область действия |
|---|---|
| `FEED-BETA-1.0-SCOPE-DECISION-2026-12-09.md` | Owner-approved: Feed входит в Beta 1.0; сохраняются текущая приватность, серверная авторизация и release gates |
| `FEED-BETA-1.0-WBS-ADDENDUM-1.md` | Версионированная карта scope; не меняет WBS веса и не означает завершение задач |
| `2026-12-13-feed-beta-1-storage-quota-retention-policy.md` | Approved storage policy и обязательные reservation/retention invariants |
| `FEED-BETA1-API-CONTRACT-PROPOSAL.md` | DRAFT; не считать утверждённым контрактом API, DTO, pagination или media policy |
| `FEED-PROFILE-BETA-1.0-IMPLEMENTATION-PLAN.md` | Канонический implementation backlog; задачи остаются открытыми до exact-SHA evidence и acceptance |
| PR #172 (`docs/feed-beta1-scope-approval-20261126`) | Records owner-approved FEED-PRIVACY-001: published general-feed items are readable by all authenticated accounts; anonymous reads are denied; attachments inherit eligibility and require per-download authorization. PR remains an unmerged draft, but the recorded owner decision is explicit |

## 3. Подтверждённые продуктовые и security constraints

1. Feed входит в Beta 1.0, но не считается принятым или готовым к выпуску.
2. Сохраняется существующая privacy variant В для профилей, drafts, приватных account data и остальных доменов. Узкое исключение, явно утверждённое FEED-PRIVACY-001 в PR #172: опубликованный элемент, намеренно включённый в общую Feed, читается всеми зарегистрированными и аутентифицированными аккаунтами; anonymous access запрещён; вложения наследуют eligibility и повторно авторизуются при каждом скачивании. Это не вводит публичные профили, follow/block, социальный граф или user-controlled visibility settings.
3. Feed storage и media processing должны быть отделены от Chat/MLS storage и cryptographic material.
4. Автор и права доступа определяются сервером по текущей authenticated device session. В Feed DTO не возвращаются внутренние user/account/device/session IDs, email, телефон и приватные поля профиля.
5. READY выставляется только серверной атомарной финализацией с действующим fencing token.
6. Публикация не может ссылаться на pending/rejected media или на media другого владельца.
7. Media delivery должна повторно проверять активную сессию, состояние публикации и media association. Долгоживущие публичные object URLs запрещены.
8. В минимальном пользовательском сценарии пользователь выбирает фото или видео, добавляет необязательную подпись, загружает, ожидает обработки и публикует только после READY. Текстовая публикация без обработанного медиа не входит в описанный сценарий.
9. Comments, reactions/likes, follow, reposts, stories, algorithmic ranking и новые visibility controls не добавляются без отдельного решения.

## 4. Утверждённая storage/quota policy

| Контроль | Утверждённое значение |
|---|---:|
| Upload attempts | 12 на rolling hour на account |
| Upload attempts | 40 на rolling 24 hours на account |
| Один media object | 100 MiB |
| Image object | 20 MiB |
| Aggregate temporary/quarantine storage | 1 GiB на account |
| Retention terminal failure | 72 часа от durable terminal-failure timestamp |

Global storage ceiling и low-disk watermark обязательны, но их production values задаёт оператор исходя из фактического volume capacity. Нельзя подставлять тестовые значения в production configuration.

Тестовый CI профиль может использовать конечные тестовые значения; это не меняет production environment.

## 5. Фактический upload contract на baseline main

### 5.1 Существующий маршрут

В `src/server.js` реализован `POST /feed/media`:

- требует активную authenticated device session;
- запрещает upload в recovery window;
- требует bounded Content-Length;
- применяет account rate limit;
- требует `Idempotency-Key`;
- передаёт поток в `createFeedUploadIntake`;
- возвращает `202` после сохранения quarantine object и durable job enqueue.

В `src/feed-upload-intake.js` реализованы streaming byte-count verification, basic signature sniffing, SHA-256 receipt, quota reservation, idempotent replay handling, device re-check и cleanup с подтверждением физического удаления.

Отдельного status endpoint для владельца media job в baseline main router не найден. Это историческое состояние на baseline SHA; owner-scoped `GET /feed/media/:mediaId` добавлен позднее в PR #335. Полный HTTP upload → отдельный worker process → READY/REJECTED пока не доказан одним acceptance run.

### 5.2 Несовпадение с DRAFT API proposal

DRAFT proposal описывает другой upload flow:

- `POST /media/uploads`;
- `PUT /media/uploads/:mediaId/content`;
- `POST /media/uploads/:mediaId/complete`;
- `GET /media/uploads/:mediaId`.

Это не совпадает с существующим `POST /feed/media`. Одновременная реализация обоих вариантов создаст два конкурирующих upload API и две поверхности для авторизации, idempotency, quotas и cleanup.

**Техническая рекомендация:** не добавлять второй upload reservation/PUT/complete flow. Сохранить существующий `POST /feed/media` как единственную точку intake и развить его owner-scoped status contract в том же `/feed/media` namespace. Конкретный status route и DTO следует закрепить в versioned API contract до Flutter integration. Это рекомендация по консолидации, не утверждение о завершённом API.

## 6. Обнаруженная блокировка: Feed intake пока использует Chat files object store

На baseline main прослеживается следующая композиция:

1. `src/main.js` создаёт generic `createFsObjectStore(config.filesDir)`.
2. Этот `objectStore` передаётся в `createServer`.
3. `src/server.js` передаёт тот же `objectStore` в `createFeedUploadIntake`.
4. `src/feed-upload-intake.js` пишет quarantine bytes непосредственно в переданный store.
5. `src/feed-cleanup-worker.js` использует тот же store для удаления Feed quarantine objects.

При этом PR #332 добавляет отдельный worker process, который открывает Feed quarantine/output stores из отдельных `INONE_FEED_QUARANTINE_DIR` и `INONE_FEED_OUTPUT_DIR` и отдельных keyrings.

**Следствие на baseline main:** API intake писал исходный объект в generic `INONE_FILES_DIR`, тогда как worker читал отдельный Feed quarantine root. Эти stores не были соединены одним storage contract; Feed envelope encryption и физическое разделение не были доказаны.

**Current status:** PR #336 реализует dedicated encrypted Feed quarantine для существующего `POST /feed/media`, cleanup и worker-side read compatibility. На exact HEAD `e9d5f1847ec71849820dd112c8ad52e4e9a71141` Node (539/0/13 DB-gated skips), PostgreSQL (276/0/0), P0, Email/PostgreSQL, Backend/Dev Container Compose, OpenMLS, Native MLS и exact-SHA gate PASS. PR остаётся открытым и не развёрнутым; этот historical blocker закрыт в коде PR #336, но не означает production activation.

### Требуемое исправление на следующем implementation этапе

- Ввести отдельную Feed quarantine storage configuration для API process.
- Использовать Feed encrypted object-store adapter для upload и cleanup, не generic Chat files object store.
- Согласовать quarantine directory и keyring между API process и standalone worker.
- Сохранить отдельный output directory/keyring для processed renditions.
- Проверять pairwise non-overlap Feed quarantine, Feed output и Chat files roots на startup.
- Не передавать decoder DB credentials, Feed keys или Chat/MLS mounts.
- Добавить integration test, который загружает байты через реальный `POST /feed/media`, подтверждает encrypted object в Feed quarantine root и затем читает его тем же quarantine adapter в isolated worker acceptance path.
- Проверить fail-closed поведение при отсутствующем keyring, совпадающих roots, недоступном storage и ambiguous DB commit.

До завершения этих пунктов нельзя считать upload → worker handoff интегрированным.

## 7. Единый доменный lifecycle: границы, которые нельзя смешивать

| Объект | Значение | Разрешённый переход |
|---|---|---|
| Upload reservation | Временное право зарезервировать quota для одного upload | pending → committed / released / cleaning |
| Media/job | Загруженный объект и durable processing task | queued/processing → ready или terminal failure; детали сверяются с текущими DB constraints |
| READY media | Успешно обработанное и проверенное медиа | Может быть кандидатом для публикации владельцем |
| Post | Отдельная пользовательская публикация | Создаётся только из принадлежащего автору READY media |
| Post deletion | Немедленная логическая недоступность публикации | Асинхронная физическая очистка с подтверждением |

READY media не является опубликованным post. Удаление post не должно немедленно освобождать quota до подтверждённого физического удаления соответствующих объектов согласно storage policy.

## 8. Предлагаемый минимальный HTTP contract для дальнейшего согласования

Это target proposal для реализации после фиксации API contract; кроме существующего `POST /feed/media`, перечисленные маршруты не объявляются уже реализованными.

| Method | Route | Назначение | Основная авторизация |
|---|---|---|---|
| POST | `/feed/media` | Единственный streaming upload intake; сохраняет idempotency и quota rules | Active session + bound active device |
| GET | `/feed/media/:mediaId` | Статус media processing для владельца | Active session + media owner |
| POST | `/posts` | Создать post из одного или нескольких READY media IDs и optional caption | Active author; ownership/reservation checked in transaction |
| GET | `/feed` | Общая опубликованная лента | Active authenticated session; published items intentionally included in general Feed are readable by every authenticated account per FEED-PRIVACY-001; anonymous access denied |
| GET | `/posts/mine` | Собственные публикации | Active author |
| GET | `/posts/:postId` | Детали опубликованного post | Active session + post read eligibility |
| PATCH | `/posts/:postId` | Редактирование только согласованных полей | Author + expected revision |
| DELETE | `/posts/:postId` | Немедленное скрытие своей публикации и durable cleanup event | Author |
| GET | `/feed/media/:mediaId/content` | Авторизованный stream оригинала/разрешённой rendition | Active session + published post + association + rendition |

Не возвращать object keys, внутренние owner IDs, session/device IDs, email или телефон. Все media URLs в DTO должны быть относительными authenticated API paths и не работать как bearer credentials.

## 9. Продуктовые решения, которые нельзя выводить из DRAFT

| Вопрос | Текущее состояние | Почему блокирует |
|---|---|---|
| Видимость общей ленты | OWNER DECISION APPROVED в FEED-PRIVACY-001 / PR #172 | Published general-feed items are readable by every registered/authenticated account; anonymous access denied; attachments inherit eligibility and are re-authorized on every download. Profiles, drafts and private account data remain private |
| Число media на post | DRAFT допускает один или несколько | UI request описывает выбор фото или видео; точное cardinality не зафиксировано |
| Editable fields | DRAFT предлагает caption only | Пользовательский scope говорит «разрешённые поля», но allowlist требует закрепления |
| Поддерживаемые форматы/codecs | Не утверждены | Нельзя выпускать decoder policy |
| Rendition variants/quality | Не утверждены | Нельзя объявлять media pipeline product-complete |
| Video duration/resolution и post limits | Не утверждены | Нужны измерения и owner approval |
| Pagination page-size maximum и snapshot semantics | DRAFT предлагает значения, часть помечена pending load test | Нельзя выдавать proposal за контракт |
| Public terminal media state | `READY / REJECTED` per requested upload lifecycle; PR #335 maps durable job `failed` to public `rejected` | Keep internal job failure details private; expose only the allowlisted public status DTO. Do not leak internal job/error metadata |

Engineering может реализовывать безопасные внутренние primitives и тесты, не фиксируя эти продуктовые значения. Публичные DTO, пользовательское поведение и Flutter integration не должны кодировать неподтверждённые варианты.

## 10. Acceptance gates для Stage 0

- [x] Фактический `POST /feed/media` найден и сопоставлен с intake implementation.
- [x] Approved scope, quota/retention policy и DRAFT API proposal разделены по authority.
- [x] Конфликт upload route naming зафиксирован; второй upload API не добавлен.
- [x] Обнаружено несоответствие между API intake storage root и worker Feed quarantine root.
- [x] Owner/product contract утверждает общую Feed visibility rule (FEED-PRIVACY-001, PR #172; PR remains draft/unmerged).
- [ ] Owner/product contract утверждает media cardinality per post.
- [ ] Owner/product contract утверждает editable-field allowlist.
- [ ] Versioned API contract фиксирует DTO, statuses, idempotency, revision, errors и pagination semantics.

**Stage 0 disposition: PARTIALLY COMPLETE / BLOCKED only on explicit product contract decisions.** Storage handoff correction is implemented in PR #336 and test-only end-to-end HTTP → encrypted quarantine → PostgreSQL → standalone worker acceptance passes in PR #342. Remaining Stage 0 blockers: media cardinality per post, editable-field allowlist, author projection, and the versioned DTO/status/idempotency/revision/error/pagination contract. Do not encode these unresolved choices into public APIs or Flutter.


---

## Addendum 2026-12-22: current implementation PRs

The baseline findings above remain accurate for the referenced `main` SHA. The following open PRs now carry the next implementation slices; they are not merged or accepted:

- **PR #336** implements the existing `POST /feed/media` intake and Feed cleanup against the dedicated encrypted Feed quarantine object store, using the quarantine root/keyring contract shared with the standalone worker. This addresses the historical Chat-files-store vs Feed-quarantine mismatch identified in section 6. On exact HEAD `e9d5f1847ec71849820dd112c8ad52e4e9a71141`, Node/PostgreSQL, P0, Email/PostgreSQL, Compose, OpenMLS, Native MLS and exact-SHA gate all PASS. PR remains open and production upload remains default-disabled.
- **PR #335** adds the owner-scoped `GET /feed/media/:mediaId` route in the existing `/feed/media` namespace. It reads `feed_media` and `feed_media_jobs` from PostgreSQL, derives owner from the active device session, returns the same 404 for unknown and foreign-owner media, and exposes only an allowlisted status DTO. It does not create a second upload API.
- PR #335's PostgreSQL test drives queued → processing → READY through the trusted lease/finalizer path. This validates status projection, not decoder/output-object acceptance. On exact head `2759069950d0086a1a01559e8a58703acf7dcf2a`, Node (539/0/13 DB-gated skips), PostgreSQL (276/0/0), P0, Email/PostgreSQL, Backend/Dev Container Compose, Contact Card, OpenMLS, Native MLS and exact-SHA gate all PASS. Both full-suite scripts set `INONE_FEED_UPLOAD_ENABLED=true`.

### Public status projection

The requested upload lifecycle exposes `READY / REJECTED`; PR #335 maps durable job `failed` to public `rejected`. PR #335 returns READY only when both the durable job and media row are READY and a committed `ready_at` timestamp exists. Internal job identifiers, owner/account/device/session identifiers, quarantine keys, checksums, encryption details and filesystem paths are not part of the public DTO.

The DRAFT API proposal's `GET /media/uploads/:mediaId` route is not being added. The implementation retains the existing `POST /feed/media` and uses `GET /feed/media/:mediaId` for owner status, avoiding a parallel upload namespace. The public state projection `failed` → `rejected` follows the requested READY/REJECTED lifecycle. Other routes in section 8 remain target proposals until separately implemented and accepted.

### Current disposition

- Storage handoff: exact-SHA PASS in PR #336; encrypted-at-rest and worker-side read compatibility are covered. PR remains open; production upload stays disabled.
- Owner status endpoint: exact-SHA PASS in PR #335; owner-scoped and non-enumerating. Public DTO contains no internal IDs or storage secrets.
- PR #340 exact-SHA PASS covers symlink/hardlink/path-traversal storage alias defenses.
- PR #341 adds cleanup of uncommitted output artifacts after abort/stale fencing and top-level cleanup-error aggregation. On exact HEAD `8526a045f9e2684616d72100991380f59450649c`, Node (573/0/13), PostgreSQL (276/0/0), P0, Email/PostgreSQL, Docker/cgroup, Compose, OpenMLS, Native MLS, repository integrity and exact-SHA gate PASS. Ambiguous DB commit outcomes still need durable orphan reconciliation.
- PR #342 exact HEAD `4fb1d1ef12f1b5d2afdcbb87175cd96eaa16c113` passes test-only authenticated HTTP `POST /feed/media` → encrypted Feed quarantine → PostgreSQL job → separate worker process → isolated fixture decoder → trusted validation → fenced READY → owner-scoped status read, plus terminal REJECTED → retained quarantine → durable requeue → second fenced attempt (workflow `50976911054`). Idempotent replay, ciphertext at rest, no Chat object-store leakage, quota release, public DTO allowlist, decoder env isolation, graceful shutdown and Docker daemon-loss acceptance are verified. This is test-only harness evidence, not production acceptance. Feed worker isolated Docker/PostgreSQL acceptance is PASS on this exact HEAD; Backend Node/PostgreSQL full suites, P0/MLS and aggregate exact-SHA validation remain IN PROGRESS.
- General-feed visibility is owner-approved in PR #172; author projection, media cardinality and editable-field allowlist remain open contract details.
- Post lifecycle, Feed read API and Flutter remain later implementation stages.

This addendum records implementation progress only. It does not approve production decoder deployment, new visibility semantics or the DRAFT API proposal as a whole.
