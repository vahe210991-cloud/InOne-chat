# InOne — план устранения пробелов реального тестового покрытия

**Основание:** [аудит 181 пользовательского действия](../reports/2026-12-26-behavioral-coverage-181-actions.md)
**Исходный baseline:** `main` / `4635398d0f2437edf52d99147b24006817344fd8`
**Правило:** каждая задача отдельной веткой и отдельным PR; production logic изменяется только в рамках конкретной задачи с собственными acceptance criteria. Все действия должны оставаться видимыми; никаких mock-success вместо отсутствующего backend.

## Последовательность задач

### 1. P1 — Сквозной Auth/Registration/Recovery на Flutter + Engine

- **Ветка:** `test/auth-host-backend-e2e-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/auth_flow_interactions_test.dart`, `mobile/lib/app/inone_mobile_app.dart`, `mobile/lib/core/session/`, `mobile/lib/core/data/inone_repositories.dart`, `inone-development-archive-0.6.0/engine/test/identity.test.js`, `sessions.test.js`, `recovery.test.js`.
- **Задача:** создать интеграционный harness, в котором реальные Flutter host/repository отправляют HTTP в локальный Engine test server; покрыть email registration, login, code confirm/resend, recovery, not-me cancellation, logout, expired/replayed proof, rate limit, server failure и session restart. Provider login не имитировать как реальный Google/Apple flow.
- **Тесты:** positive/negative HTTP flows, enumeration privacy, invalid/expired/replayed code, 4xx/5xx UI state, retry, persisted session and logout.
- **Приёмка:** тест доказывает путь control → host → typed repository → HTTP handler → persisted server state → UI result; account isolation и отсутствие секретов в UI/logs.
- **CI:** Flutter mobile validation; Email delivery and PostgreSQL validation; Validate recovered InOne P0 source; Flutter iOS validation. Все применимые checks PASS на одном SHA.

### 2. P1 — Chat send/receive и durable MLS end-to-end

- **Ветка:** `test/chat-mls-user-journey-e2e-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/remaining_screens_interactions_test.dart`, `mobile/lib/ui_dart_source/screens/main/inone_chat_thread_screen.dart`, `mobile/lib/core/session/mls_session_handoff.dart`, `mobile/rust/`, `inone-development-archive-0.6.0/engine/mobile-mls/mls-client/`, `engine/test/mls-messages.test.js`, `mls-idempotency.test.js`, `sync-ack.test.js`.
- **Задача:** пройти отправку/получение сообщения от UI до Rust/OpenMLS, Engine и durable SQLCipher outbox/inbox. Проверить server ACK только после local durable persist, duplicate delivery, retry, offline, account switch, crash/restart и revoked device.
- **Тесты:** Flutter integration + real Engine HTTP + native Rust bridge; deterministic duplicate/race/error cases; двух-device protocol tests.
- **Приёмка:** текст/ciphertext не теряется, повтор не создаёт дубль, ACK не опережает persistence, неверный account/device не получает данные, ошибка storage закрывает операцию fail-closed.
- **CI:** Flutter mobile validation; OpenMLS client validation; Native MLS client validation; OpenMLS FRB generation; Validate recovered InOne P0 source. Два физических Android/iOS устройства — отдельный acceptance gate.

### 3. P1 — Organization membership, roles, join requests и purge UI-to-backend

- **Ветка:** `test/org-membership-purge-ui-e2e-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/gr04_group_details_interactions_test.dart`, `mobile/test/interaction/remaining_screens_interactions_test.dart`, `mobile/lib/ui_dart_source/screens/main/inone_org_profile_screen.dart`, `inone_group_details_screen.dart`, `inone_organization_purge_coordinator_test.dart`, `inone-development-archive-0.6.0/engine/test/org-management.test.js`, `org-settings.test.js`, `org-access-joins.test.js`.
- **Задача:** связать Flutter host/repositories с настоящими API и проверять owner/admin/member/outsider. Пройти invite, role/capability change, join request, remove member, leave, purge stage/commit/device ACK/confirm и отказ при incomplete proof.
- **Тесты:** positive + unauthorized/cross-account/duplicate/race/rollback cases; UI state при 403/409/timeout; multi-device purge integration.
- **Приёмка:** UI не выдаёт success до server/MLS proof; roster не меняется до завершённого purge; outsider/member не получает owner-only controls или server permission; ошибки видны и retry безопасен.
- **CI:** Flutter mobile validation; Email/PostgreSQL validation; Validate recovered InOne P0 source; Native MLS validation. Physical two-device acceptance обязателен.

### 4. P1 — Calls full native user journey

- **Ветка:** `test/calls-two-device-native-e2e-2026-12-27`
- **Файлы/компоненты:** `mobile/test/core/calls/dtls_fingerprint_test.dart`, `mobile/test/ui_dart_source/screens/inone_calls_navigation_test.dart`, `mobile/integration_test/calls_webrtc_fingerprint_test.dart`, `mobile/lib/ui_dart_source/screens/inone_audio_call_screen.dart`, Calls native adapters, Engine `calls-*.test.js`.
- **Задача:** пройти create → incoming → answer → offer/answer → ICE → DTLS identity binding → media → reconnect → end/revoke. Добавить тесты, доказывающие связь identity/device binding с конкретным native peer connection; callback/fingerprint parser tests не считать достаточными.
- **Тесты:** two-device Android/iOS integration, signaling replay, duplicate start/answer, concurrent answer, device revocation, background/resume, network loss.
- **Приёмка:** чужое устройство не может ответить на call; повтор не создаёт второй call; revoke закрывает session/call; media не запускается без доверенной identity binding; fingerprint/identity evidence проверяется на реальном peer connection.
- **CI:** Flutter mobile validation; Flutter iOS validation; Email/PostgreSQL validation; Validate recovered InOne P0 source. Physical Android+iOS devices required.

### 5. P1 — Feed timeline/detail UI-to-real-Engine E2E

- **Ветка:** `test/feed-ui-engine-e2e-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/inone_feed_screen_test.dart`, `mobile/lib/approved_ui/inone/screens/feed/inone_feed_screen.dart`, `mobile/lib/ui_dart_source/screens/main/inone_feed_post_detail_screen.dart`, `mobile/lib/core/data/inone_repositories.dart`, Engine `feed-comments-likes.test.js`, `feed-post-audience-acl.test.js`, `feed-upload-api.test.js`, `feed-worker-*.test.js`.
- **Задача:** заменить fake-session только в отдельном integration suite на настоящий Engine HTTP + PostgreSQL test server; пройти timeline, pagination, retry, like/unlike, comment create/edit/delete, ACL, idempotency and server error mapping. Upload/worker only within approved feature gates.
- **Тесты:** cross-account audience ACL, comment ownership, stale revision, idempotency replay/conflict, duplicate pagination requests, retry after 4xx/5xx, persisted count after reload.
- **Приёмка:** UI result equals server state after reload; outsider cannot read/mutate; duplicate requests are safe; no unsupported audience/upload success is faked.
- **CI:** Flutter mobile validation; Email/PostgreSQL validation; Backend Compose acceptance; Feed worker cgroup acceptance when worker paths change. Physical file-picker acceptance is separate.

### 6. P2 — Исправить PS-02 Back/Menu REFERENCE_ONLY

- **Ветка:** `test/ps02-admin-details-back-menu-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/requests_admin_interactions_test.dart`, `mobile/lib/ui_dart_source/screens/admin/ps02_request_admin_details_screen.dart`, `mobile/interaction_coverage/screen-registry.json`.
- **Задача:** добавить отдельные taps на Back и Menu, callbacks с независимыми counters/typed navigation payload, assertions на каждый; не переиспользовать тест документов/решения как доказательство Back/Menu.
- **Тесты:** back dispatch, menu dispatch, disabled/busy state where applicable.
- **Приёмка:** оба действия имеют собственный assertion anchor; удаление одного tap или callback ломает соответствующий test.
- **CI:** Flutter mobile validation; repository change integrity; screen interaction audit.

### 7. P2 — Сделать interaction coverage gate семантическим

- **Ветка:** `test/interaction-coverage-semantic-gate-2026-12-27`
- **Файлы/компоненты:** `mobile/tool/audit_interaction_coverage.mjs`, `scripts/audit-screen-api-contracts.mjs`, `inone-development-archive-0.6.0/engine/test/screen-api-inventory.test.js`, fixtures для Dart test sources.
- **Задача:** вместо substring search парсить реальные test/testWidgets declarations, test body boundaries, action invocation evidence, assertion anchors и action-specific expectedBehavior; обнаруживать generic boilerplate descriptions (55 из 181 на baseline), пустые callback/no-op, тест с тем же именем в комментарии, тест без action-specific assertion, orphan tests и duplicate mappings. Shared test допускается только при проверяемом action evidence для каждой строки.
- **Тесты:** positive parser fixtures; false-positive fixtures (comment/string/no-op/missing tap/no assertion); malformed Dart fixture; exact 181 inventory check.
- **Приёмка:** PS-02 back/menu fixture fails; действительные shared tests pass; gate выдаёт machine-readable action-level report; no weakening of existing checks.
- **CI:** Flutter mobile validation; Engine npm test; repository change integrity.

### 8. P2 — Group/admin authorization and error-state matrix

- **Ветка:** `test/group-admin-authorization-ui-matrix-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/gr01_group_search_interactions_test.dart`, `gr02_group_create_interactions_test.dart`, `gr04_group_details_interactions_test.dart`, typed repositories, Engine group/room permission tests.
- **Задача:** интеграционно проверить role/capability gating и серверные отказные ответы, а также loading/error/retry/duplicate submit. Не считать скрытый/видимый button заменой серверной авторизации.
- **Тесты:** owner/admin/member/outsider; 401/403/404/409/5xx; stale state, repeated submit, timeout/retry.
- **Приёмка:** server remains authoritative; UI state corresponds to server result; denied action never mutates state.
- **CI:** Flutter mobile validation; Email/PostgreSQL validation; Validate recovered InOne P0 source.

### 9. P2 — Push lifecycle на реальных Android/iOS platform adapters

- **Ветка:** `test/push-native-lifecycle-android-ios-2026-12-27`
- **Файлы/компоненты:** `mobile/test/core/session/inone_push_lifecycle_test.dart`, `mobile/test/interaction/remaining_screens_interactions_test.dart`, native Firebase Messaging adapters, Android/iOS integration tests.
- **Задача:** сохранить unit tests с fakes, дополнить platform integration для permission denial, FID rotation, APNs registration, explicit opt-out, login/resume/background/logout и server DELETE retry.
- **Тесты:** real platform plugin integration; app restart; token refresh; disabled preference prevents PUT; cleanup retry after network recovery.
- **Приёмка:** no auto-registration after opt-out; logout/revoke removes server binding; APNs gating on iOS; no token leakage.
- **CI:** Flutter mobile validation; Flutter iOS validation; physical Android/iOS acceptance.

### 10. P3 — Flutter coverage, semantics and golden evidence

- **Ветка:** `test/flutter-ui-coverage-semantics-2026-12-27`
- **Файлы/компоненты:** `mobile/test/interaction/**`, `mobile/test/ui_dart_source/screens/**`, Flutter workflow.
- **Задача:** добавить `flutter test --coverage` artifact, define measured line/branch coverage scope, semantics/accessibility checks for critical controls, golden tests for loading/empty/error/offline/permission states.
- **Тесты:** coverage artifact validation, semantics labels/keyboard traversal, golden baseline updates only with reviewed source changes.
- **Приёмка:** line coverage and action coverage reported separately; no global percentage inferred from widget test count; critical actions discoverable and accessible on both platforms.
- **CI:** Flutter mobile validation; Flutter iOS validation.

## Общие правила приёмки всех задач

1. Отдельная ветка от точного актуального `main`, никаких изменений `main` напрямую.
2. Не менять бизнес-логику в рамках чисто тестовой задачи, если отдельный bugfix не выделен и не обоснован.
3. Не заменять реальные backend/device checks новыми mocks; mocks допустимы только как отдельный слой и должны быть явно названы.
4. Никаких `skip`, `todo`, ослабления assertions, fake-success или изменения branch protection.
5. Все применимые workflow должны завершиться на одном точном SHA; queued/in-progress/cancelled = не PASS.
6. Physical Android/iOS evidence хранить отдельно от CI evidence.
7. Не менять WBS v1.1 weights/progress без owner-approved evidence.
