# D06 — Notifications: экран уведомлений и интеграция

**Статус:** техническое задание на согласование; реализация API и host wiring не считается разрешённой до утверждения владельцем продукта и backend-контракта.  
**Экран:** `D06` / `InOneNotificationsScreen`  
**Текущий исходник:** `mobile/lib/ui_dart_source/screens/main/inone_notifications_screen.dart`  
**Связанные шесть действий:** `D06.navigation.tab`, `D06.navigation.add`, `D06.settings`, `D06.filter`, `D06.open`, `D06.row.forward`.

## 1. Цель

Подключить D06 как рабочий центр уведомлений InOne: пользователь видит адресованные ему события, различает непрочитанные события и упоминания, открывает исходный объект, переходит к настройкам уведомлений и использует общую навигацию приложения.

Нельзя подменять реальные уведомления демонстрационным массивом, локальными заглушками или синтетическими событиями. UI должен отображать только данные, полученные для текущей авторизованной учётной записи.

## 2. Функциональные требования

### 2.1 Лента уведомлений

- Получать уведомления только текущего пользователя; сервер обязан применять tenant/org и ACL-фильтрацию.
- Поддержать состояния: initial loading, refresh, pagination/loading-more, empty, error с повтором.
- Сохранять стабильный порядок: новые события первыми; использовать серверный cursor, а не локальную сортировку по форматированной строке времени.
- Для строки показывать тип/иконку, заголовок, краткое описание, время, индикатор непрочитанного состояния.
- Не включать в push payload или ленту секреты, содержимое закрытых документов и MLS plaintext.
- Повторная загрузка и повторная доставка одного события не должны создавать дубликаты. Нужен стабильный notification ID.

### 2.2 Фильтры

- **All:** все доступные пользователю уведомления.
- **Unread:** только непрочитанные.
- **Mentions:** только реальные упоминания текущего пользователя, а не все CRM-события. Текущая реализация фильтрует `kind == crm`; это семантически неверно и должно быть заменено явным признаком/типом mention от backend.
- Переключение фильтра обновляет ленту и состояние empty/loading/error. При серверной фильтрации cursor должен быть отдельным для каждого фильтра.
- Выбранный фильтр сохраняется в состоянии экрана при кратковременном уходе и возврате, если это соответствует общей навигационной модели.

### 2.3 Открытие уведомления

- Передавать host полный типизированный объект уведомления или стабильный ID, но не произвольный URL/HTTP path.
- Host проверяет актуальную авторизацию и доступ к целевому объекту перед навигацией.
- Поддержать только типы целей, для которых существуют реальные экраны и контракты (например, чат/комната, задача, календарное событие, CRM-запись). Для неподдерживаемой или удалённой цели показать безопасное состояние «Объект недоступен», не открывать произвольный маршрут.
- При успешном открытии выполнить mark-as-read по утверждённому контракту. Ошибка mark-as-read не должна блокировать переход к доступному объекту; состояние синхронизируется повторно.
- Повторное нажатие и устаревшее уведомление должны обрабатываться идемпотентно.

### 2.4 Настройки

- Кнопка Settings открывает существующий экран/маршрут настроек уведомлений, если он определён и подключён в host.
- Настройки должны явно различать категории событий и каналы доставки (in-app/push/email), если такие каналы поддерживаются продуктом.
- Запрещено создавать новый маршрут или экран настроек по догадке. Если существующего контракта нет, сначала согласовать отдельную задачу и контракт; до этого действие остаётся disabled/hidden с объяснимым состоянием.

### 2.5 Нижняя навигация и Add

- `D06.navigation.tab`: передавать выбранный `InOneTab` в единый host router. Для D06 определить корректное состояние selected; если экран не является вкладкой, не подсвечивать чужую вкладку. Back stack должен возвращать пользователя в ожидаемое место.
- `D06.navigation.add`: использовать только существующий общий add flow приложения и его текущие capability/feature gates. Не создавать отдельный notification-specific объект и не назначать Add действие без утверждённого продуктового назначения. Если общий add flow недоступен в данном контексте, действие скрыто/disabled, а не no-op.
- Host обязан передавать реальные callbacks; тест одного виджета не доказывает host wiring.

## 3. Контракт данных и backend — обязательное согласование

В текущем `mobile/API-CONTRACTS-BETA-1.md` нет утверждённого контракта notification feed. Поэтому ниже перечислены **требования к контракту, а не существующие маршруты**. Не реализовывать эти URL до решения backend-владельца.

Backend должен утвердить:

1. Авторизованное чтение ленты с cursor pagination и серверной фильтрацией (`all/unread/mentions`).
2. Схему notification DTO: стабильный ID, type, title/body или безопасные локализуемые ключи, createdAt, readAt/unread, mention flag/type, targetType, targetId, безопасные display metadata.
3. Идемпотентную операцию mark-as-read (одиночную и, если требуется, bulk).
4. Счётчик непрочитанных/синхронизацию изменений, включая события, пришедшие во время открытого экрана.
5. Политику retention, удалённых/недоступных target объектов, дедупликации, rate limits и максимального размера страницы.
6. Авторизацию на чтение и изменение: пользователь видит только собственные уведомления; все проверки доступа к target повторяются при открытии.
7. Семантику mentions: точное определение упоминания, actor, source entity и поведение при удалении/редактировании исходного комментария.

Backend должен предоставить OpenAPI/типизированные схемы, примеры success/error и тесты ACL/tenant isolation. Не выводить контракт из названий UI-моделей и не использовать push как источник истины для ленты.

## 4. Архитектура Flutter

- Добавить typed notification DTO/repository методы только после утверждения контракта.
- Отделить feed state от виджета: выбранный фильтр, cursor, загрузка, ошибка, элементы, unread count.
- Защититься от гонок: ответ старого фильтра не должен перезаписать новый; refresh инвалидирует старый cursor; параллельные load-more запрещены.
- При logout/account switch очистить пользовательский feed cache и отменить незавершённые запросы.
- Кэшировать только в рамках текущего аккаунта с учётом срока актуальности; не смешивать данные разных аккаунтов/организаций.
- Не помещать секретные тела сообщений или MLS plaintext в notification storage/logs/analytics.
- Сохранить текущую визуальную систему InOne и доступность: semantic labels, tap targets, контраст, screen reader labels и локализация hy/ru/en.

## 5. Разблокировка шести действий реестра

| Action ID | Требуемое поведение | Условие снятия блокировки |
|---|---|---|
| `D06.navigation.tab` | Host принимает выбранный tab и выполняет корректную навигацию | Утверждённая схема вкладок + host callback + интеграционный тест |
| `D06.navigation.add` | Вызов общего Add flow | Утверждённое назначение Add в D06 + существующий доступный host flow + тест capability gates |
| `D06.settings` | Переход к настройкам уведомлений | Подтверждённый существующий settings route/screen и контракт настроек + тест |
| `D06.filter` | All/Unread/Mentions дают точные наборы | Утверждённая семантика mentions + unit/widget tests для каждого фильтра |
| `D06.open` | Открытие соответствующей сущности с проверкой ACL | Утверждённая targetType→route таблица + backend ACL + host navigation tests |
| `D06.row.forward` | Строка передаёт выбранное уведомление ровно один раз | Типизированный callback/ID + тест строки и host integration |

Реестр можно переводить из `blocked_route` в проверяемое состояние только после реализации и доказательства соответствующего поведения. Не менять disposition вручную ради зелёного аудита.

## 6. Обязательные тесты

### Repository/backend contract
- Только уведомления текущего пользователя; межпользовательская и межорганизационная изоляция.
- Cursor pagination без пропусков/дубликатов при одновременном поступлении новых событий.
- Фильтры all/unread/mentions, включая случай CRM-события без mention.
- Mark-as-read идемпотентен; запрещено менять чужое уведомление.
- Удалённая/недоступная целевая сущность не раскрывает данные.
- Ошибки 401/403/404/409/429 и transient 5xx корректно представлены клиенту.

### Flutter
- Loading/empty/error/retry/refresh/load-more.
- Точные наборы All/Unread/Mentions.
- Переключение фильтра во время сетевого запроса и защита от stale response.
- Открытие каждого поддерживаемого target type и безопасная обработка неизвестного.
- Mark-as-read и синхронизация unread state.
- Settings/Add/tab вызывают только реальные host callbacks.
- Account switch/logout очищает данные.
- Accessibility и локализация.

### Host / end-to-end
- Вход в D06 из реальной навигации, возврат назад, повторное открытие.
- Получение нового события при активном приложении и после resume.
- Уведомление открывает правильный объект только при наличии доступа.
- Проверка на Android и iOS; push delivery и in-app feed проверяются как отдельные каналы.

## 7. План выполнения

1. Product owner утверждает назначение D06, Add, Settings и карту типов уведомлений.
2. Backend owner публикует API/OpenAPI контракт и ACL/изоляционные тесты.
3. Flutter реализует DTO/repository/state management и тесты.
4. UI подключает реальную ленту, фильтры, строки и состояния.
5. Host подключает tab/add/settings/open callbacks и безопасную маршрутизацию.
6. Выполняются backend, Flutter, host integration, Android/iOS и exact-SHA CI проверки.
7. После доказательств обновляются шесть action entries в screen registry и отчёт покрытия.

## 8. Критерии приёмки

- Все шесть действий работают через реальный host, не только в изолированном widget test.
- Лента показывает серверные уведомления текущего пользователя; нет mock/fallback данных.
- Mentions означает именно упоминания.
- Доступ к target повторно проверяется; неизвестный target не открывает произвольный URL.
- Пагинация, фильтры, unread и mark-as-read согласованы с backend.
- Нет утечки данных между аккаунтами/организациями.
- Flutter analyze/tests, backend tests, интеграционные тесты и все обязательные exact-SHA workflows проходят.
- Только после этого шесть D06 actions переводятся в `tested`; PR #293 остаётся Draft до отдельного решения о приёмке и слиянии.


## 9. Historical pre-approval checkpoint — 2026-12-14

> This checkpoint records the state before the owner approved the API baseline. Its statements that D06 is unreachable and the proposal is not approved were superseded by section 10.

- Added an explicit `mention` property to the UI notification model. It defaults to false; CRM category alone is no longer interpreted as a mention.
- Updated the D06 Mentions filter to use the explicit flag.
- Expanded the widget interaction test with a CRM notification that is not a mention, proving that it is excluded from Mentions. This is source-level/widget coverage only; the test has not yet been confirmed by an exact-SHA CI run.
- Added `mobile/NOTIFICATIONS-FEED-CONTRACT-PROPOSAL.md` with a proposed DTO, feed/read/unread operations, privacy/ACL semantics and required backend tests. The proposal is NOT APPROVED and its route names are not implemented.
- D06 is still not reachable from the production host. No notification-feed repository/API is connected; the current ST-01 screen is device push settings, not an in-app notification feed.
- All six D06 registry actions therefore remain `blocked_route`. Do not convert them to `tested` until backend contract approval, real data integration, host routing and exact-SHA tests are complete.


## 10. Owner approval and backend/client implementation checkpoint — 2026-12-14

- The owner approved the three Beta 1.0 operations: `GET /notifications`, `POST /notifications/:notificationId/read`, and `GET /notifications/unread-count`. The canonical contract and initial producer boundary are recorded in `mobile/API-CONTRACTS-BETA-1.md`.
- Added migration `0046-notifications-inbox.sql` and included the inbox table/indexes in fresh `schema.sql`; migration version/legacy marker now advance to 0046.
- PostgreSQL and in-memory stores create account-scoped inbox rows for encrypted room events, excluding the sender. The PostgreSQL insert is in the same transaction as the source room event and deduplicates by recipient/event. Push delivery remains separate.
- Added authenticated list, unread-count and idempotent mark-read handlers. List cursors are signed and bound to account/filter. Maintenance and recovery-window gates apply before these routes.
- Added backend integration coverage for recipient isolation, sender exclusion, non-member exclusion, plaintext absence, unread count, idempotent read, cross-account non-enumeration, filter validation and forged-cursor rejection. Added static contract/migration evidence checks.
- Added typed Flutter notification DTOs and repository methods. The app shell now opens the in-app feed from Workspace, loads unread count for the badge, supports cursor paging, marks items read, and only opens room targets through the existing authenticated/native MLS room path. The D06 settings action remains the existing device push-settings screen.
- This checkpoint records source changes, not passing test evidence. No exact-head CI result has yet been found. The D06 Mentions filter remains based on the explicit server-derived boolean; the initial room-message producer always sets it false. CRM/task/calendar notification producers are out of scope.
- Do not mark all six D06 actions tested yet: the exact-SHA backend/mobile workflows and real target-open integration must be verified first. `D06.row.forward` remains blocked until its product behavior is defined and implemented; no forwarding action was inferred from a notification tap.


## 11. Final source checkpoint — 2026-12-14

- Feed listing, unread count and mark-read now enforce the same access boundary: current room membership, latest room-join sequence, approved organization, direct/active-linked organization membership, and no pending organization purge. A previous membership period cannot make old notifications reappear after rejoining.
- Account-switch/logout guards discard stale feed responses and clear in-memory notification state. Foreground push refreshes the unread badge best-effort.
- Backend tests cover normal and idempotent message producer paths, sender/non-member isolation, safe generic payload, read idempotency, cursor pagination and account/filter cursor binding. Flutter repository and screen pagination tests are added.
- Exact-head CI is not yet accepted. Runs observed on superseded heads were cancelled by workflow concurrency; the current head must complete its own Backend Node, PostgreSQL, Flutter, iOS and exact-SHA acceptance workflows before any D06 registry action is moved to tested.
- D06.row.forward remains blocked pending a defined product action. No retention period is approved; retention/cleanup policy remains a production-readiness gate.
- OR-01 physical-device acceptance remains separate and unpassed. _organizationPurgeReady remains false.
- PR #293 remains Draft and unmerged. No deployment or merge was performed.


## 12. Server-side filter/pagination correction — 2026-12-14

- The first host implementation filtered only the currently loaded page. That was incomplete for a paginated feed: Unread/Mentions could omit matching records on later pages.
- D06 filter changes now request the selected server filter (`all`, `unread`, `mentions`), reset the cursor, and replace the page only when the latest request for the same authenticated account completes.
- Pagination carries the active filter into every subsequent request. Filter changes invalidate older in-flight page requests; account initialization/logout also invalidates stale requests and clears filter state.
- The screen exposes a loading state while the server filter is being applied. Widget coverage asserts the filter callback is forwarded to the host; repository tests already assert the encoded filter/cursor query.
- Exact-head Flutter/backend workflows for the current branch revision are pending. This is implementation evidence, not a test-pass claim.


## 13. Per-account notification rate limit — 2026-12-14

- Added `notificationsPerAccount` to the shared backend rate-limit policy: 120 requests/minute and 3000/hour by default.
- All three authenticated D06 operations consume the same per-account bucket and return HTTP 429 with `code: rate_limited` and `retryAt` when exceeded.
- Added a backend integration test with an injected one-request limit to prove 429 behavior and isolation between authenticated accounts.
- This does not replace infrastructure-level abuse controls; deployment still needs the platform/global ingress limits already required by the backend security baseline.
