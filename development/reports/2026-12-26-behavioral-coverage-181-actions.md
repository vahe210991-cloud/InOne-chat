# InOne — аудит реального тестового покрытия пользовательских сценариев

**Дата аудита:** 2026-12-26
**Репозиторий:** `vahe210991-cloud/InOne-chat`
**Целевая ветка:** `main`
**Точный исходный SHA:** `4635398d0f2437edf52d99147b24006817344fd8`
**Рабочая ветка:** `audit/behavioral-coverage-181-actions-2026-12-26`
**Режим:** независимый read-only аудит исходников и тестов; изменения в этом PR только документационные.

## 1. Краткое резюме

Проверены все **181 действий** из `mobile/interaction_coverage/screen-registry.json` на 41 обязательном экране. В реестре 40 экранов с действиями и один API-only экран SC-05 без зарегистрированных действий.

Подтверждено:
- все 181 ссылок на тестовые файлы существуют;
- все 181 `testName` найдены как точные объявления исполняемых `testWidgets`/ `test`, а не только как совпадение строки;
- все 181 `sourcePattern` присутствуют в исходных файлах экранов;
- 10 Flutter test-файлов содержат 116 объявлений тестов и 317 вызовов `expect/expectLater`;
- 181 action-to-test ссылок распределены по 100 уникальным парам `testFile + testName`; 31 тестов повторно используются несколькими действиями;
- в 10 файлах, на которые ссылаются 181 действия, не обнаружены `skip`, `todo`, `testOn` или `@Skip`.

**Итоговая классификация:**
- FULL — 15;
- PARTIAL — 164;
- REFERENCE_ONLY — 2;
- MISSING — 0;
- BLOCKED — 0;
- UNVERIFIED — 0.

Главный вывод: реестр доказывает наличие тестовых деклараций, а не полное прохождение пользовательских сценариев. В 164 случаях тесты подтверждают только widget-level поведение, callback, локальное состояние или fake-session результат. Два действия PS-02 вообще не активируются в назначенном тесте. Полноценного сквозного Flutter → production host → repository → backend → persistence подтверждения для всех 181 действий нет.

Статус FULL здесь присвоен только действиям, чьё заявленное поведение полностью локально для UI (фильтрация, подтверждение/отмена, видимость заблокированных контролов) и полностью проверено видимым результатом. FULL не означает физическую device acceptance или подтверждение backend, если они не являются частью заявленного действия.

## 2. Методология проверки

Для каждого действия выполнено:
1. Проверка существования `testFile` и точного объявления `testName` в файле.
2. Проверка исходного файла экрана и наличия заявленного `sourcePattern`.
3. Чтение тела теста от объявления до закрывающей скобки; проверка, что тест действительно активирует соответствующий control/action.
4. Проверка конкретных assertions и результата: callback payload, UI state, navigation intent, request path, error state, persistence marker.
5. Определение границы теста: локальный widget, injected callback, fake/mock repository, реальный HTTP server, PostgreSQL, native bridge, emulator/device.
6. Сопоставление ожидаемого поведения из реестра с тем, что реально проверяется.
7. Отдельная проверка workflow/script включения и точных SHA результатов GitHub Actions.

Критерий FULL: вся заявленная семантика действия проверяется исполняемым тестом на соответствующей границе. Если действие обещает backend mutation, авторизацию, MLS, устойчивое хранение или native platform behavior, один callback/mock не считается полным сценарием.

Ограничение инструментария: GitHub App использовался как единственный интерфейс чтения/записи. Команды Git, сборки и тесты выполнялись только GitHub Actions. Локальные clone/build/test не выполнялись.

## 3. Сводка 181 действий

| Статус | Количество | Интерпретация |
|---|---:|---|
| FULL | 15 | Полностью проверенное локальное UI-поведение действия |
| PARTIAL | 164 | Есть исполняемая проверка, но не пройдена вся заявленная граница/сценарий |
| REFERENCE_ONLY | 2 | Ссылка на тест существует, но действие не активируется и не утверждается |
| MISSING | 0 | Тестовая ссылка или декларация отсутствует |
| BLOCKED | 0 | Выполнение невозможно из-за внешней зависимости |
| UNVERIFIED | 0 | Доказательств недостаточно для достоверной классификации |
| **Всего** | **181** | |

### Наиболее существенные наблюдения

1. **PS-02.back и PS-02.menu — REFERENCE_ONLY.** В тесте `PS-02 owner can open documents and navigate to decision` передаются пустые callbacks `onBack: () {}` и `onMenu: () {}`; тест нажимает «Открыть» и «Перейти к решению», но не нажимает Back/Menu и не проверяет их callbacks. Assertions теста относятся к `opened == _document` и `decide == 1`, а не к двум указанным действиям.
2. **Остальные 179 действий имеют реальный тестовый body**, но 164 из них не проходят end-to-end boundary. В тестах передаются callback closures, test fixtures, fake sessions или injected repository responses.
3. **15 FULL — только UI-local semantics.** Сюда входят локальные фильтры и проверяемые состояния подтверждения/отмены/недоступности. Они не подтверждают backend.
4. **Все 181 sourcePattern найдены**, но это подтверждает связь реестра с исходной строкой, а не корректность бизнес-операции.

## 4. Подробная таблица по каждому действию

Строки ниже содержат action ID, статус, ожидаемое поведение, исходный handler pattern, точное объявление теста и номера строк assertions. Для общих тестов assertion anchors указывают на assertions внутри одного test body; action-specific отсутствие проверки отдельно помечено.


### PS-01

**Экран:** `mobile/lib/ui_dart_source/screens/admin/ps01_requests_admin_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `PS-01.menu` | PARTIAL | Verified widget behavior: PS-01 menu invokes host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: widget.onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:180`<br>**PS-01 menu invokes host navigation**; assertions: L187; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PS-01.request.open` | PARTIAL | Verified widget behavior: PS-01 status filter changes the visible request set. The test invokes the action and asserts callback payload, resulting state or navigation. | `onTap: () => widget.onOpen(r),` | `mobile/test/interaction/requests_admin_interactions_test.dart:162`<br>**PS-01 status filter changes the visible request set**; assertions: L170, L171, L172, L175, L176, L178; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PS-01.status.filter` | FULL | Verified widget behavior: PS-01 status filter changes the visible request set. The test invokes the action and asserts callback payload, resulting state or navigation. | `onChanged: (v) => setState(() => _filter = v),` | `mobile/test/interaction/requests_admin_interactions_test.dart:162`<br>**PS-01 status filter changes the visible request set**; assertions: L170, L171, L172, L175, L176, L178; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |

### PS-02

**Экран:** `mobile/lib/ui_dart_source/screens/admin/ps02_request_admin_details_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `PS-02.back` | REFERENCE_ONLY | Verified widget behavior: PS-02 owner can open documents and navigate to decision. The test invokes the action and asserts callback payload, resulting state or navigation. | `onBack: widget.onBack,` | `mobile/test/interaction/requests_admin_interactions_test.dart:189`<br>**PS-02 owner can open documents and navigate to decision**; assertions: L201, L202; callback передан как no-op, действие не активируется и отдельного assertion нет |
| `PS-02.menu` | REFERENCE_ONLY | Verified widget behavior: PS-02 owner can open documents and navigate to decision. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: widget.onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:189`<br>**PS-02 owner can open documents and navigate to decision**; assertions: L201, L202; callback передан как no-op, действие не активируется и отдельного assertion нет |
| `PS-02.document.open` | PARTIAL | Verified widget behavior: PS-02 owner can open documents and navigate to decision. The test invokes the action and asserts callback payload, resulting state or navigation. | `onOpen: blocked ? null : () => run(d.id, () => widget.onOpen(d)),` | `mobile/test/interaction/requests_admin_interactions_test.dart:189`<br>**PS-02 owner can open documents and navigate to decision**; assertions: L201, L202; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PS-02.decision.navigate` | PARTIAL | Verified widget behavior: PS-02 owner can open documents and navigate to decision. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPressed: blocked ? null : widget.onDecide` | `mobile/test/interaction/requests_admin_interactions_test.dart:189`<br>**PS-02 owner can open documents and navigate to decision**; assertions: L201, L202; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### PS-03

**Экран:** `mobile/lib/ui_dart_source/screens/admin/ps03_request_decision_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `PS-03.back` | PARTIAL | Verified widget behavior: PS-03 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onBack: widget.onBack,` | `mobile/test/interaction/requests_admin_interactions_test.dart:274`<br>**PS-03 back and menu invoke host navigation**; assertions: L284, L285; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PS-03.menu` | PARTIAL | Verified widget behavior: PS-03 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: widget.onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:274`<br>**PS-03 back and menu invoke host navigation**; assertions: L284, L285; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PS-03.decision.approve` | PARTIAL | Verified widget behavior: PS-03 approval requires confirmation and dispatches approve. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPressed: blocked ? null : () => _decide(InOneDecision.approve),` | `mobile/test/interaction/requests_admin_interactions_test.dart:215`<br>**PS-03 approval requires confirmation and dispatches approve**; assertions: L226, L227, L230, L231; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PS-03.decision.reject` | PARTIAL | Verified widget behavior: PS-03 confirmed rejection dispatches reject. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPressed: blocked ? null : () => _decide(InOneDecision.reject),` | `mobile/test/interaction/requests_admin_interactions_test.dart:248`<br>**PS-03 confirmed rejection dispatches reject**; assertions: L260; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-01

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc01_login_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-01.login.submit` | PARTIAL | Validate required email/password; invoke onSubmit with trimmed email and unchanged password; call onSuccess only after successful callback. | `onPressed: blocked ? null : _submit` | `mobile/test/interaction/sc01_login_interactions_test.dart:50`<br>**SC-01 submits validated credentials and reports success**; assertions: L66, L72, L73, L74; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-01.provider.google` | PARTIAL | Invoke provider callback with InOneAuthProvider.google; invoke provider-success callback only on success. | `onPressed: blocked ? null : () => _provider(InOneAuthProvider.google)` | `mobile/test/interaction/sc01_login_interactions_test.dart:77`<br>**SC-01 dispatches Google provider selection**; assertions: L93, L94; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-01.provider.apple` | PARTIAL | Invoke provider callback with InOneAuthProvider.apple; invoke provider-success callback only on success. | `onPressed: blocked ? null : () => _provider(InOneAuthProvider.apple)` | `mobile/test/interaction/sc01_login_interactions_test.dart:96`<br>**SC-01 dispatches Apple provider selection**; assertions: L112, L113; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-01.navigate.register` | PARTIAL | Invoke the host's registration navigation callback. | `InOneLink(label: 'Գրանցում', onTap: widget.onRegister)` | `mobile/test/interaction/sc01_login_interactions_test.dart:115`<br>**SC-01 registration link invokes registration navigation**; assertions: L127; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-01.navigate.recovery` | PARTIAL | Invoke the host's password-recovery navigation callback. | `InOneLink(label: 'Մոռացել եմ գաղտնաբառը', onTap: widget.onForgotPassword)` | `mobile/test/interaction/sc01_login_interactions_test.dart:130`<br>**SC-01 recovery link invokes recovery navigation**; assertions: L142; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-01.login.keyboard-submit` | PARTIAL | Submitting the password field with the keyboard performs the same required-field validation and repository call as the primary login action. | `onSubmitted: _submit,` | `mobile/test/interaction/sc01_login_interactions_test.dart:145`<br>**SC-01 password keyboard action submits the login form**; assertions: L162; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-02

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc02_register_email_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-02.back` | PARTIAL | Verified widget interaction: SC-02 back and existing-account links invoke host navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onBack: widget.onBack,` | `mobile/test/interaction/auth_flow_interactions_test.dart:54`<br>**SC-02 back and existing-account links invoke host navigation**; assertions: L64, L65; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-02.email.keyboard` | PARTIAL | Verified widget interaction: SC-02 email keyboard action submits registration request. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:299`<br>**SC-02 email keyboard action submits registration request**; assertions: L310; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-02.email.submit` | PARTIAL | Verified widget interaction: SC-02 validates email and submits normalized address. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:35`<br>**SC-02 validates email and submits normalized address**; assertions: L47, L51, L52; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-02.navigate.login` | PARTIAL | Verified widget interaction: SC-02 back and existing-account links invoke host navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onTap: widget.onHaveAccount` | `mobile/test/interaction/auth_flow_interactions_test.dart:54`<br>**SC-02 back and existing-account links invoke host navigation**; assertions: L64, L65; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-03

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc03_email_code_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-03.back` | PARTIAL | Verified widget interaction: SC-03 resend invokes resend operation and back navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onBack: widget.onBack,` | `mobile/test/interaction/auth_flow_interactions_test.dart:86`<br>**SC-03 resend invokes resend operation and back navigation**; assertions: L97, L98; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-03.code.keyboard` | PARTIAL | Verified widget interaction: SC-03 code keyboard action confirms code. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _confirm,` | `mobile/test/interaction/auth_flow_interactions_test.dart:312`<br>**SC-03 code keyboard action confirms code**; assertions: L322; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-03.code.confirm` | PARTIAL | Verified widget interaction: SC-03 confirms trimmed code and invokes completion. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _confirm,` | `mobile/test/interaction/auth_flow_interactions_test.dart:67`<br>**SC-03 confirms trimmed code and invokes completion**; assertions: L79, L83, L84; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-03.code.resend` | PARTIAL | Verified widget interaction: SC-03 resend invokes resend operation and back navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : () => run('resend', widget.onResend),` | `mobile/test/interaction/auth_flow_interactions_test.dart:86`<br>**SC-03 resend invokes resend operation and back navigation**; assertions: L97, L98; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-04

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc04_create_account_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-04.back` | PARTIAL | Verified widget interaction: SC-04 back action invokes host navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onBack: widget.onBack,` | `mobile/test/interaction/auth_flow_interactions_test.dart:117`<br>**SC-04 back action invokes host navigation**; assertions: L125; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-04.phone.keyboard` | PARTIAL | Verified widget interaction: SC-04 phone keyboard action submits registration fields. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:324`<br>**SC-04 phone keyboard action submits registration fields**; assertions: L334; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-04.account.submit` | PARTIAL | Verified widget interaction: SC-04 submits nickname, password and phone with correct normalization. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:100`<br>**SC-04 submits nickname, password and phone with correct normalization**; assertions: L112, L113, L114, L115; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-06

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc06_provider_nickname_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-06.back` | PARTIAL | Verified widget interaction: SC-06 back action invokes host navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onBack: widget.onBack,` | `mobile/test/interaction/auth_flow_interactions_test.dart:145`<br>**SC-06 back action invokes host navigation**; assertions: L153; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-06.nickname.keyboard` | PARTIAL | Verified widget interaction: SC-06 nickname keyboard action submits provider registration. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:336`<br>**SC-06 nickname keyboard action submits provider registration**; assertions: L346; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-06.nickname.submit` | PARTIAL | Verified widget interaction: SC-06 validates and submits provider nickname. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:127`<br>**SC-06 validates and submits provider nickname**; assertions: L138, L142, L143; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-07

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc07_recovery_start_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-07.back` | PARTIAL | Verified widget interaction: SC-07 back action invokes host navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onBack: widget.onBack,` | `mobile/test/interaction/auth_flow_interactions_test.dart:175`<br>**SC-07 back action invokes host navigation**; assertions: L184; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-07.email.keyboard` | PARTIAL | Verified widget interaction: SC-07 email keyboard action starts recovery. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:348`<br>**SC-07 email keyboard action starts recovery**; assertions: L358; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-07.recovery.submit` | PARTIAL | Verified widget interaction: SC-07 sends recovery request and reveals privacy-preserving next step. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:155`<br>**SC-07 sends recovery request and reveals privacy-preserving next step**; assertions: L166, L170, L171, L173; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-07.navigate.code` | PARTIAL | Verified widget interaction: SC-07 sends recovery request and reveals privacy-preserving next step. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: widget.onEnterCode,` | `mobile/test/interaction/auth_flow_interactions_test.dart:155`<br>**SC-07 sends recovery request and reveals privacy-preserving next step**; assertions: L166, L170, L171, L173; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-08

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc08_recovery_confirm_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-08.recovery.confirm` | PARTIAL | Verified widget interaction: SC-08 confirmation calls endpoint and advances only on success. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : () => run('confirm', widget.onConfirm, onSuccess: widget.onDone),` | `mobile/test/interaction/auth_flow_interactions_test.dart:186`<br>**SC-08 confirmation calls endpoint and advances only on success**; assertions: L195, L196; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-09

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc09_new_password_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-09.pin.keyboard` | PARTIAL | Verified widget interaction: SC-09 PIN keyboard action completes password reset. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:360`<br>**SC-09 PIN keyboard action completes password reset**; assertions: L369; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-09.password.submit` | PARTIAL | Verified widget interaction: SC-09 submits recovery code, password and optional PIN. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:198`<br>**SC-09 submits recovery code, password and optional PIN**; assertions: L210, L219, L220, L221, L222; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-10

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc10_not_you_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-10.back` | PARTIAL | Verified widget interaction: SC-10 back action invokes host navigation. Assert callback arguments and/or resulting state/navigation in the named test. | `onBack: widget.onBack,` | `mobile/test/interaction/auth_flow_interactions_test.dart:240`<br>**SC-10 back action invokes host navigation**; assertions: L248; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-10.code.keyboard` | PARTIAL | Verified widget interaction: SC-10 code keyboard action cancels recovery attempt. Assert callback arguments and/or resulting state/navigation in the named test. | `onSubmitted: _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:371`<br>**SC-10 code keyboard action cancels recovery attempt**; assertions: L381; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-10.recovery.cancel` | PARTIAL | Verified widget interaction: SC-10 submits email and code to cancel an unrecognized recovery. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/auth_flow_interactions_test.dart:224`<br>**SC-10 submits email and code to cancel an unrecognized recovery**; assertions: L236, L237, L238; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-11

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc11_login_waiting_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-11.login.recheck` | PARTIAL | Verified widget interaction: SC-11 rechecks login and invokes success transition. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : () => run('recheck', widget.onRecheck, onSuccess: widget.onDone),` | `mobile/test/interaction/auth_flow_interactions_test.dart:250`<br>**SC-11 rechecks login and invokes success transition**; assertions: L261, L262; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-11.recovery.not-me` | PARTIAL | Verified widget interaction: SC-11 not-me action opens recovery cancellation flow. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: widget.onNotMe,` | `mobile/test/interaction/auth_flow_interactions_test.dart:264`<br>**SC-11 not-me action opens recovery cancellation flow**; assertions: L273; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-12

**Экран:** `mobile/lib/ui_dart_source/screens/auth/sc12_logout_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-12.session.logout` | PARTIAL | Verified widget interaction: SC-12 logout invokes revocation and success transition. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: blocked ? null : () => run('logout', widget.onLogout, onSuccess: widget.onDone),` | `mobile/test/interaction/auth_flow_interactions_test.dart:275`<br>**SC-12 logout invokes revocation and success transition**; assertions: L285, L286; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-12.navigation.cancel` | PARTIAL | Verified widget interaction: SC-12 cancel preserves session and returns to previous screen. Assert callback arguments and/or resulting state/navigation in the named test. | `onPressed: widget.onCancel,` | `mobile/test/interaction/auth_flow_interactions_test.dart:288`<br>**SC-12 cancel preserves session and returns to previous screen**; assertions: L296, L297; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### CH-02

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_chat_thread_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `CH-02.back` | PARTIAL | Return from the active conversation to the Messages list. | `onTap: widget.onBack,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.call` | PARTIAL | Call action is not available in the active host; component behavior remains separately testable. | `onTap: widget.onCall)` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.more` | PARTIAL | Open the active MLS room details action. | `onTap: widget.onMore)` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.download.forward` | PARTIAL | Forward the host attachment-download handler to each thread item. | `onDownloadAttachment: widget.onDownloadAttachment,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.project.view` | PARTIAL | Project banner action is not available in the active host; component behavior remains separately testable. | `onTap: widget.onViewProject,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.attach` | PARTIAL | Open the native attachment picker and send flow. | `onTap: widget.onAttach,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.send.keyboard` | PARTIAL | Submit trimmed non-empty message text from the keyboard action. | `onSubmitted: (_) => unawaited(_send()),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:124`<br>**CH-02 keyboard send action dispatches the trimmed message**; assertions: L135; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.send.button` | PARTIAL | Submit trimmed non-empty message text and clear only after host acceptance. | `onTap: () => unawaited(_send()),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:68`<br>**CH-02 sends trimmed text, clears only after accepted send**; assertions: L79, L80; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-02.download.tap` | PARTIAL | Pass the selected file identifier to the host download callback. | `onTap: item.fileId == null \|\| onDownloadAttachment == null` | `mobile/test/interaction/remaining_screens_interactions_test.dart:99`<br>**CH-02 header, attachment, project and file actions dispatch callbacks**; assertions: L116, L117, L118, L119, L120, L121; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### B2-CRM-DEAL-DETAIL

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_deal_detail_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `B2-CRM-DEAL-DETAIL.back` | PARTIAL | Dispatch the deal-detail back navigation callback. | `onTap: onBack,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:541`<br>**B2-CRM-DEAL-DETAIL header, contact and deal actions dispatch callbacks**; assertions: L561, L562, L563, L564, L565, L566; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEAL-DETAIL.more` | PARTIAL | Dispatch the deal-detail overflow menu callback. | `onTap: onMore),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:541`<br>**B2-CRM-DEAL-DETAIL header, contact and deal actions dispatch callbacks**; assertions: L561, L562, L563, L564, L565, L566; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEAL-DETAIL.add-note` | PARTIAL | Invoke the add-note action for the current deal. | `onPressed: onAddNote),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:541`<br>**B2-CRM-DEAL-DETAIL header, contact and deal actions dispatch callbacks**; assertions: L561, L562, L563, L564, L565, L566; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEAL-DETAIL.move-stage` | PARTIAL | Invoke the move-stage action for the current deal. | `onPressed: onMoveStage)),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:541`<br>**B2-CRM-DEAL-DETAIL header, contact and deal actions dispatch callbacks**; assertions: L561, L562, L563, L564, L565, L566; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEAL-DETAIL.contact-action` | PARTIAL | Dispatch the selected contact action (call or email). | `onTap: onTap,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:541`<br>**B2-CRM-DEAL-DETAIL header, contact and deal actions dispatch callbacks**; assertions: L561, L562, L563, L564, L565, L566; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### B2-CRM-DEALS-BOARD

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_deals_board_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `B2-CRM-DEALS-BOARD.back` | PARTIAL | Dispatch navigation back from the deals board. | `onTap: onBack, size: 28),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:518`<br>**B2-CRM-DEALS-BOARD back, search, filter and deal card actions dispatch callbacks**; assertions: L536, L537, L538, L539; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEALS-BOARD.search` | PARTIAL | Open the deals-board search action. | `onTap: onSearch),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:518`<br>**B2-CRM-DEALS-BOARD back, search, filter and deal card actions dispatch callbacks**; assertions: L536, L537, L538, L539; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEALS-BOARD.filter` | PARTIAL | Open the deals-board filter action. | `onTap: onFilter),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:518`<br>**B2-CRM-DEALS-BOARD back, search, filter and deal card actions dispatch callbacks**; assertions: L536, L537, L538, L539; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-DEALS-BOARD.open-deal` | PARTIAL | Pass the selected deal card to the host navigation callback. | `onTap: () => onOpenDeal(card),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:518`<br>**B2-CRM-DEALS-BOARD back, search, filter and deal card actions dispatch callbacks**; assertions: L536, L537, L538, L539; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SHARED-EMPTY-STATES

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_empty_states_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SHARED-EMPTY-STATES.start-chat` | PARTIAL | Invoke navigation to start a new chat from the empty state. | `onTap: onStartChat)]` | `mobile/test/interaction/remaining_screens_interactions_test.dart:568`<br>**SHARED-EMPTY-STATES start chat, clear search and view all actions dispatch callbacks**; assertions: L582, L583, L584; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SHARED-EMPTY-STATES.clear-search` | PARTIAL | Clear the active search/filter state from the empty state. | `onTap: onClearSearch, style:` | `mobile/test/interaction/remaining_screens_interactions_test.dart:568`<br>**SHARED-EMPTY-STATES start chat, clear search and view all actions dispatch callbacks**; assertions: L582, L583, L584; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SHARED-EMPTY-STATES.view-all` | PARTIAL | Navigate to the complete chat list from the empty state. | `onTap: onViewAllChats, style:` | `mobile/test/interaction/remaining_screens_interactions_test.dart:568`<br>**SHARED-EMPTY-STATES start chat, clear search and view all actions dispatch callbacks**; assertions: L582, L583, L584; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SCREEN-195

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_leave_organization_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `OR-01.leave.dialog.cancel` | FULL | Cancel the confirmation dialog without invoking the leave operation. | `onPressed: () => Navigator.of(dialogContext).pop(false),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:164`<br>**OR-01 cancelling leave confirmation does not invoke purge**; assertions: L175; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `OR-01.leave.dialog.confirm` | FULL | Confirm the leave operation only after explicit user consent. | `onPressed: () => Navigator.of(dialogContext).pop(true),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:149`<br>**OR-01 leave requires confirmation before invoking purge**; assertions: L158, L159, L162; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `OR-01.navigation.tab` | PARTIAL | Forward the selected bottom-navigation tab to the host. | `onSelected: widget.onTab,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:177`<br>**OR-01 back and bottom navigation dispatch selected tab**; assertions: L187, L188; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.navigation.back` | PARTIAL | Return to the organization profile when not submitting. | `onTap: _submitting ? () {} : widget.onBack,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:177`<br>**OR-01 back and bottom navigation dispatch selected tab**; assertions: L187, L188; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.leave.submit` | FULL | Keep the leave control disabled until cross-device organization purge is ready. | `onPressed: _submitting \|\| !widget.purgeReady ? null : _confirmAndLeave,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:137`<br>**OR-01 leave action remains disabled until purge is ready**; assertions: L145, L146, L147; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |

### SHARED-LOADING-ERROR

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_loading_error_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SHARED-LOADING-ERROR.retry` | PARTIAL | Invoke the host retry callback after a connection error. | `onTap: onRetry)]` | `mobile/test/interaction/remaining_screens_interactions_test.dart:586`<br>**SHARED-LOADING-ERROR retry action dispatches callback**; assertions: L593; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SCREEN-190

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_my_organizations_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `OR-01.organizations.tab` | PARTIAL | Forward selected bottom-navigation tab to the host. | `onSelected: onTab,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:190`<br>**OR-01 organization picker selects the chosen organization**; assertions: L203, L204, L205; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.organizations.back` | PARTIAL | Return to the workspace picker parent. | `onTap: onBack,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:190`<br>**OR-01 organization picker selects the chosen organization**; assertions: L203, L204, L205; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.organizations.select` | PARTIAL | Pass the exact selected organization record to the host. | `onTap: () => onSelect(organization),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:190`<br>**OR-01 organization picker selects the chosen organization**; assertions: L203, L204, L205; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### D06

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_notifications_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `D06.navigation.tab` | PARTIAL | Forward the selected bottom-navigation tab from the D06 feed. | `onSelected: widget.onTab` | `mobile/test/interaction/remaining_screens_interactions_test.dart:251`<br>**D06 notification navigation and add action dispatch callbacks**; assertions: L261, L262; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D06.navigation.add` | PARTIAL | Invoke the feed add action only through the supplied host callback. | `onAdd: widget.onAdd` | `mobile/test/interaction/remaining_screens_interactions_test.dart:251`<br>**D06 notification navigation and add action dispatch callbacks**; assertions: L261, L262; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D06.settings` | PARTIAL | Open notification settings through the host callback. | `onTap: widget.onSettings` | `mobile/test/interaction/remaining_screens_interactions_test.dart:207`<br>**D06 notification feed filters unread and opens selected item**; assertions: L219, L220, L223, L224, L227, L228, L229, L234, L235, L236; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D06.filter` | FULL | Change the selected notification filter and rebuild the visible feed. | `onChanged: (i) {` | `mobile/test/interaction/remaining_screens_interactions_test.dart:207`<br>**D06 notification feed filters unread and opens selected item**; assertions: L219, L220, L223, L224, L227, L228, L229, L234, L235, L236; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `D06.open` | PARTIAL | Pass the selected notification record to the host open callback. | `onTap: () => widget.onOpen(items[i]),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:207`<br>**D06 notification feed filters unread and opens selected item**; assertions: L219, L220, L223, L224, L227, L228, L229, L234, L235, L236; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D06.row.forward` | PARTIAL | Forward notification row activation to the selected notification callback. | `onTap: onTap,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:207`<br>**D06 notification feed filters unread and opens selected item**; assertions: L219, L220, L223, L224, L227, L228, L229, L234, L235, L236; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D06.loadMore` | PARTIAL | Request the next notification page through the host callback and disable the action while loading. | `onPressed: widget.loadingMore ? null : widget.onLoadMore,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:266`<br>**D06 cursor pagination dispatches load-more and disables while loading**; assertions: L279, L290, L291, L292; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### OR-01

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_org_profile_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `OR-01.profile.tab` | PARTIAL | Forward selected bottom-navigation tab to the host. | `onSelected: onTab,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.add-shortcut` | PARTIAL | The active host supplies the shared protected MLS room-creation action when a native MLS session is available; otherwise the shortcut is hidden. | `onAdd: onAdd` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.back` | PARTIAL | Return from the organization profile to the workspace. | `onTap: onBack,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.more` | PARTIAL | Open organization settings from the More action. | `onTap: onMore),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.contact-card` | PARTIAL | Open the organization contact-card preview when enabled. | `onPressed: onOpenOrganizationContactCard,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.edit-cover.forward` | PARTIAL | The active host passes null; cover editing is not available. | `onEdit: onEditCover` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.add-member` | PARTIAL | Invoke the host add-member flow when current-user permissions allow it. | `onPressed: onAddMember,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.change-role` | PARTIAL | Send the selected role and exact member user ID to the host. | `onChanged: (role) {` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.remove-member` | PARTIAL | Owner/admin can confirm member removal through the typed DELETE repository; the server and MLS purge coordinator verify room membership before the roster changes, and target devices must complete local purge. | `onPressed: () => onRemoveMember!(member.userId),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `OR-01.profile.edit-cover.tap` | PARTIAL | The active host passes null to the cover editor; no edit gesture is available. | `onTap: onEdit,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:294`<br>**OR-01 organization profile dispatches header and member actions**; assertions: L340, L341, L342, L343, L344, L345, L346, L347, L348, L349; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### PR-01

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_profile_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `PR-01.profile.tab` | PARTIAL | Forward the selected bottom-navigation tab to the host. | `onSelected: onTab,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PR-01.profile.add-shortcut` | PARTIAL | The active host supplies the shared protected MLS room-creation action when a native MLS session is available; otherwise the shortcut is hidden. | `onAdd: onAdd` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PR-01.profile.theme` | PARTIAL | Toggle the active app theme state. | `onTap: onToggleTheme,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PR-01.profile.avatar` | PARTIAL | Avatar editing is not available because the active host passes null. | `onTap: onEditAvatar,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PR-01.profile.contact-card` | PARTIAL | When Contact Card is enabled (default true), navigate to the personal Contact Card preview. | `onTap: onOpenMyContactCard,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PR-01.profile.contact-settings` | PARTIAL | When Contact Card is enabled (default true), navigate to personal Contact Card settings. | `onTap: onOpenContactCardSettings,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `PR-01.profile.menu-item` | PARTIAL | Invoke the selected profile menu item's host navigation/action callback. | `onTap: item.onTap,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:351`<br>**PR-01 profile dispatches theme, avatar, contact card and menu actions**; assertions: L370, L371, L372, L373, L374, L375, L376; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SC-00

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_workspace_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SC-00.workspace.tab` | PARTIAL | Forward the selected bottom-navigation tab to the host. | `onSelected: onTab,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:378`<br>**SC-00 workspace dispatches switch, notifications, module and section actions**; assertions: L407, L408, L409, L410, L411, L412, L413, L414; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-00.workspace.add-shortcut` | PARTIAL | The active host supplies the shared protected MLS room-creation action when a native MLS session is available; otherwise the shortcut is hidden. | `onAdd: onAdd` | `mobile/test/interaction/remaining_screens_interactions_test.dart:378`<br>**SC-00 workspace dispatches switch, notifications, module and section actions**; assertions: L407, L408, L409, L410, L411, L412, L413, L414; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-00.workspace.switch` | PARTIAL | Open the organization/workspace picker. | `onTap: onSwitchWorkspace,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:378`<br>**SC-00 workspace dispatches switch, notifications, module and section actions**; assertions: L407, L408, L409, L410, L411, L412, L413, L414; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-00.workspace.notifications` | PARTIAL | Open the authenticated in-app notifications feed through InOneMobileApp._openNotifications; the host callback is connected and the widget dispatch test verifies the notification tap. | `onTap: onNotifications,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:378`<br>**SC-00 workspace dispatches switch, notifications, module and section actions**; assertions: L407, L408, L409, L410, L411, L412, L413, L414; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-00.workspace.section-action` | PARTIAL | Customize/See all actions are not available because the active host passes null for both callbacks. | `onTap: onAction,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:378`<br>**SC-00 workspace dispatches switch, notifications, module and section actions**; assertions: L407, L408, L409, L410, L411, L412, L413, L414; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SC-00.workspace.module` | PARTIAL | Invoke the selected active workspace module's host navigation callback. | `onTap: m.onTap,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:378`<br>**SC-00 workspace dispatches switch, notifications, module and section actions**; assertions: L407, L408, L409, L410, L411, L412, L413, L414; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### CH-01

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_messages_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `CH-01.filter.select` | FULL | Update the selected filter and rebuild the visible chat list using unread/group semantics; the filtered rows must change accordingly. | `onChanged: (i) => setState(() => _filter = i),` | `mobile/test/interaction/ch01_messages_interactions_test.dart:44`<br>**CH-01 group and unread filters change the visible chat rows**; assertions: L52, L53, L57, L58, L62, L63; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `CH-01.chat.open` | PARTIAL | Pass the selected chat preview to the host open-chat callback. | `onTap: () => widget.onOpenChat(chats[i]),` | `mobile/test/interaction/ch01_messages_interactions_test.dart:66`<br>**CH-01 tapping a chat row opens that exact chat preview**; assertions: L78, L79; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-01.chat.open.forward` | PARTIAL | Forward the row tap to the selected chat callback without changing the selected chat identity. | `onTap: onTap,` | `mobile/test/interaction/ch01_messages_interactions_test.dart:66`<br>**CH-01 tapping a chat row opens that exact chat preview**; assertions: L78, L79; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-01.search.header` | PARTIAL | Invoke the host search callback from the header search action. | `semanticLabel: 'Search', onTap: widget.onSearch` | `mobile/test/interaction/ch01_messages_interactions_test.dart:82`<br>**CH-01 header search action invokes the search callback**; assertions: L94; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-01.search.bar` | PARTIAL | Invoke the host search callback from the search-bar surface. | `InOneSearchBar(hint: 'Find public groups', onTap: widget.onSearch)` | `mobile/test/interaction/ch01_messages_interactions_test.dart:97`<br>**CH-01 search bar invokes the same search callback**; assertions: L109; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-01.navigation.profile` | PARTIAL | Pass the selected profile tab to the host navigation callback. | `onSelected: widget.onTab` | `mobile/test/interaction/ch01_messages_interactions_test.dart:112`<br>**CH-01 profile navigation selects the profile tab**; assertions: L124; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-01.chat.add.header` | PARTIAL | Invoke the same protected-chat creation callback from the header shortcut when enabled. | `semanticLabel: 'New protected chat', onTap: widget.onAdd` | `mobile/test/interaction/ch01_messages_interactions_test.dart:127`<br>**CH-01 add action invokes the protected-chat host callback**; assertions: L140; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `CH-01.filter.toggle-header` | FULL | Toggle the first alternate filter from the header and update visible chat rows to the corresponding unread/group view. | `semanticLabel: 'Toggle group filter', onTap: () => setState(() => _filter = _filter == 0 ? 1 : 0)` | `mobile/test/interaction/ch01_messages_interactions_test.dart:143`<br>**CH-01 header filter action toggles the visible unread chat list**; assertions: L153, L154, L158, L159; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |

### B2-CRM-LEADS

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_leads_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `B2-CRM-LEADS.back` | PARTIAL | Navigate back from the Leads screen. | `onTap: widget.onBack, size: 28),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:487`<br>**B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks**; assertions: L507, L508, L513, L514, L515, L516; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-LEADS.filter` | PARTIAL | Invoke the host filter action for the Leads screen. | `onTap: widget.onFilter),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:487`<br>**B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks**; assertions: L507, L508, L513, L514, L515, L516; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-LEADS.filter-chips` | FULL | Update the selected lead-status filter and the visible lead list. | `onChanged: (i) => setState(() => _filter = i),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:487`<br>**B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks**; assertions: L507, L508, L513, L514, L515, L516; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `B2-CRM-LEADS.open-lead` | PARTIAL | Pass the selected lead record to the host navigation callback. | `onTap: () => widget.onOpenLead(leads[i])),` | `mobile/test/interaction/remaining_screens_interactions_test.dart:487`<br>**B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks**; assertions: L507, L508, L513, L514, L515, L516; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-LEADS.add-lead` | PARTIAL | Invoke the host add-lead action. | `onPressed: widget.onAddLead,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:487`<br>**B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks**; assertions: L507, L508, L513, L514, L515, L516; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `B2-CRM-LEADS.card-tap` | PARTIAL | Dispatch the lead-card tap to its configured open-lead callback. | `onTap: onTap,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:487`<br>**B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks**; assertions: L507, L508, L513, L514, L515, L516; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### RQ-01

**Экран:** `mobile/lib/ui_dart_source/screens/organizations/rq01_new_request_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `RQ-01.back` | PARTIAL | Verified widget behavior: RQ-01 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onBack: widget.onBack,` | `mobile/test/interaction/requests_admin_interactions_test.dart:56`<br>**RQ-01 back and menu invoke host navigation**; assertions: L65, L66; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-01.menu` | PARTIAL | Verified widget behavior: RQ-01 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: widget.onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:56`<br>**RQ-01 back and menu invoke host navigation**; assertions: L65, L66; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-01.name.keyboard` | PARTIAL | Verified widget behavior: RQ-01 name keyboard action submits the request. The test invokes the action and asserts callback payload, resulting state or navigation. | `onSubmitted: _submit,` | `mobile/test/interaction/requests_admin_interactions_test.dart:262`<br>**RQ-01 name keyboard action submits the request**; assertions: L272; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-01.request.submit` | PARTIAL | Verified widget behavior: RQ-01 rejects a one-character name and submits a normalized request. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPressed: blocked ? null : _submit,` | `mobile/test/interaction/requests_admin_interactions_test.dart:38`<br>**RQ-01 rejects a one-character name and submits a normalized request**; assertions: L49, L53, L54; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### RQ-02

**Экран:** `mobile/lib/ui_dart_source/screens/organizations/rq02_request_documents_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `RQ-02.back` | PARTIAL | Verified widget behavior: RQ-02 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onBack: widget.onBack,` | `mobile/test/interaction/requests_admin_interactions_test.dart:104`<br>**RQ-02 back and menu invoke host navigation**; assertions: L116, L117; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-02.menu` | PARTIAL | Verified widget behavior: RQ-02 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: widget.onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:104`<br>**RQ-02 back and menu invoke host navigation**; assertions: L116, L117; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-02.document.type` | PARTIAL | Verified widget behavior: RQ-02 picker, document type and upload dispatch selected type. The test invokes the action and asserts callback payload, resulting state or navigation. | `onChanged: (v) => setState(() => _type = v),` | `mobile/test/interaction/requests_admin_interactions_test.dart:68`<br>**RQ-02 picker, document type and upload dispatch selected type**; assertions: L81, L82, L86, L87, L88; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-02.document.download` | PARTIAL | Verified widget behavior: RQ-02 download action passes the selected document. The test invokes the action and asserts callback payload, resulting state or navigation. | `onDownload: blocked ? null : () => run(d.id, () => widget.onDownload(d)),` | `mobile/test/interaction/requests_admin_interactions_test.dart:90`<br>**RQ-02 download action passes the selected document**; assertions: L102; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-02.file.pick` | PARTIAL | Verified widget behavior: RQ-02 picker, document type and upload dispatch selected type. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPick: blocked ? null : _pick,` | `mobile/test/interaction/requests_admin_interactions_test.dart:68`<br>**RQ-02 picker, document type and upload dispatch selected type**; assertions: L81, L82, L86, L87, L88; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-02.document.upload` | PARTIAL | Verified widget behavior: RQ-02 picker, document type and upload dispatch selected type. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPressed: blocked ? null : _upload,` | `mobile/test/interaction/requests_admin_interactions_test.dart:68`<br>**RQ-02 picker, document type and upload dispatch selected type**; assertions: L81, L82, L86, L87, L88; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### RQ-03

**Экран:** `mobile/lib/ui_dart_source/screens/organizations/rq03_my_requests_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `RQ-03.menu` | PARTIAL | Verified widget behavior: RQ-03 opens the selected request and starts a new request. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:119`<br>**RQ-03 opens the selected request and starts a new request**; assertions: L132, L133, L134; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-03.request.open` | PARTIAL | Verified widget behavior: RQ-03 opens the selected request and starts a new request. The test invokes the action and asserts callback payload, resulting state or navigation. | `onTap: () => onOpen(r),` | `mobile/test/interaction/requests_admin_interactions_test.dart:119`<br>**RQ-03 opens the selected request and starts a new request**; assertions: L132, L133, L134; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-03.request.new` | PARTIAL | Verified widget behavior: RQ-03 opens the selected request and starts a new request. The test invokes the action and asserts callback payload, resulting state or navigation. | `onPressed: blocked ? null : onNew` | `mobile/test/interaction/requests_admin_interactions_test.dart:119`<br>**RQ-03 opens the selected request and starts a new request**; assertions: L132, L133, L134; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### RQ-04

**Экран:** `mobile/lib/ui_dart_source/screens/organizations/rq04_request_details_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `RQ-04.back` | PARTIAL | Verified widget behavior: RQ-04 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onBack: widget.onBack,` | `mobile/test/interaction/requests_admin_interactions_test.dart:149`<br>**RQ-04 back and menu invoke host navigation**; assertions: L159, L160; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-04.menu` | PARTIAL | Verified widget behavior: RQ-04 back and menu invoke host navigation. The test invokes the action and asserts callback payload, resulting state or navigation. | `onMenu: widget.onMenu,` | `mobile/test/interaction/requests_admin_interactions_test.dart:149`<br>**RQ-04 back and menu invoke host navigation**; assertions: L159, L160; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `RQ-04.document.download` | PARTIAL | Verified widget behavior: RQ-04 downloads the chosen request document. The test invokes the action and asserts callback payload, resulting state or navigation. | `onDownload: blocked ? null : () => run(d.id, () => widget.onDownload(d)),` | `mobile/test/interaction/requests_admin_interactions_test.dart:136`<br>**RQ-04 downloads the chosen request document**; assertions: L147; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### ST-01

**Экран:** `mobile/lib/ui_dart_source/screens/settings/st01_notifications_settings_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `ST-01.push.menu` | PARTIAL | Return from the push-settings screen to its host navigation destination. | `onMenu: widget.onMenu,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:416`<br>**ST-01 notification setting enables and disables push with FCM provider**; assertions: L427, L430, L431, L434, L435, L437; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `ST-01.push.toggle` | PARTIAL | Persist the user's opt-out before unregistering, retry server cleanup after login/resume, and never auto-register while disabled. | `onChanged: disabled ? null : _toggle,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:416`<br>**ST-01 notification setting enables and disables push with FCM provider**; assertions: L427, L430, L431, L434, L435, L437; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### ST-02

**Экран:** `mobile/lib/ui_dart_source/screens/settings/st02_system_status_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `ST-02.system.menu` | PARTIAL | Return from system status to the host navigation destination. | `onMenu: onMenu,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:453`<br>**ST-02 system status menu action is dispatched**; assertions: L460, L461, L463; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### ST-03

**Экран:** `mobile/lib/ui_dart_source/screens/settings/st03_banners_states_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `ST-03.reference.menu` | PARTIAL | Open the shared Banners and states reference catalog from Workspace and return to Workspace through the screen menu. | `onMenu: onMenu,` | `mobile/test/interaction/remaining_screens_interactions_test.dart:480`<br>**ST-03 banner catalog menu action is dispatched**; assertions: L484, L486; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### SR-01

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_people_search_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `SR-01.navigation.back` | PARTIAL | Return to the active Workspace screen. | `onMenu: widget.onBack,` | `mobile/test/interaction/sr01_people_search_interactions_test.dart:27`<br>**SR-01 back action returns to workspace**; assertions: L35; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SR-01.search.submit` | PARTIAL | Submit the validated nickname to the typed GET /users/search repository and render the matching result or documented state. | `onPressed: _loading ? null : _search,` | `mobile/test/interaction/sr01_people_search_interactions_test.dart:37`<br>**SR-01 search button submits a nickname and renders the matching user**; assertions: L47, L48, L49; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SR-01.search.keyboard` | PARTIAL | Submit the same validated nickname when the keyboard search action is used. | `onSubmitted: _search,` | `mobile/test/interaction/sr01_people_search_interactions_test.dart:51`<br>**SR-01 keyboard submit runs the same nickname search**; assertions: L61, L62; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `SR-01.result.open-chat` | PARTIAL | When native MLS is active, forward the exact matched user ID to the existing protected-room creation/invite flow; otherwise keep the action disabled. | `onPressed: widget.onOpenChat == null` | `mobile/test/interaction/sr01_people_search_interactions_test.dart:64`<br>**SR-01 result action forwards the exact user ID to the MLS host callback**; assertions: L76; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### GR-01

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_group_search_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `GR-01.navigation.back` | PARTIAL | Return from public group discovery to Messages. | `onBack: widget.onBack,` | `mobile/test/interaction/gr01_group_search_interactions_test.dart:21`<br>**GR-01 screen back callback is available**; assertions: L31; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-01.search.button` | PARTIAL | Validate a 2–50 character query and render the server-filtered public group results. | `onPressed: _loading ? null : _search,` | `mobile/test/interaction/gr01_group_search_interactions_test.dart:33`<br>**GR-01 search validates the query and renders public groups**; assertions: L49, L50, L56, L57, L58, L59; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-01.search.keyboard` | PARTIAL | Submit the same normalized query from the keyboard search action. | `onSubmitted: _search,` | `mobile/test/interaction/gr01_group_search_interactions_test.dart:61`<br>**GR-01 keyboard search submits the normalized query**; assertions: L77, L78; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-01.join.open-or-request` | PARTIAL | Dispatch the exact selected room ID; distinguish joined from approval-requested and refresh rooms only after an open join. | `onPressed: _joiningRoomId.isNotEmpty` | `mobile/test/interaction/gr01_group_search_interactions_test.dart:80`<br>**GR-01 open join dispatches the exact room and refreshes rooms**; assertions: L100, L101, L102; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### GR-02

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_group_create_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `GR-02.navigation.back` | PARTIAL | Return to Messages without creating a group. | `onBack: widget.onBack,` | `mobile/test/interaction/gr02_group_create_interactions_test.dart:9`<br>**GR-02 screen back callback is available**; assertions: L18; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-02.create.submit` | PARTIAL | Validate the initial invitee ID before dispatching personal-only native MLS group creation. | `onPressed: _submitting ? null : _create,` | `mobile/test/interaction/gr02_group_create_interactions_test.dart:20`<br>**GR-02 validates invitee and dispatches valid ID to native MLS host**; assertions: L33, L34, L40, L41; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-02.create.keyboard` | PARTIAL | Run the same validated native MLS creation action from the keyboard Done action. | `onSubmitted: _create,` | `mobile/test/interaction/gr02_group_create_interactions_test.dart:43`<br>**GR-02 keyboard action dispatches the same create callback**; assertions: L58; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### GR-04

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_group_details_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `GR-04.navigation.back` | PARTIAL | Return from group settings to the protected conversation. | `onBack: widget.onBack,` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:47`<br>**GR-04 screen back callback is available**; assertions: L52; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.settings.save` | PARTIAL | Save only the changed name/settings permitted by the current member capabilities. | `onPressed: _saving ? null : _saveSettings,` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:54`<br>**GR-04 owner saves the permitted group name**; assertions: L66; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.settings.visibility` | PARTIAL | Stage a visibility change in local screen state and require confirmation before saving it to the server. | `onChanged: _saving ? null : _changeVisibility,` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:68`<br>**GR-04 owner updates visibility and join policy settings**; assertions: L111, L112; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.settings.visibility.cancel` | FULL | Cancel a visibility transition without sending a settings mutation. | `onPressed: () => Navigator.of(dialogContext).pop(false),` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:114`<br>**GR-04 owner can cancel a visibility change**; assertions: L131; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `GR-04.settings.visibility.confirm` | FULL | Confirm a visibility transition before submitting the settings mutation. | `onPressed: () => Navigator.of(dialogContext).pop(true),` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:68`<br>**GR-04 owner updates visibility and join policy settings**; assertions: L111, L112; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `GR-04.settings.join-policy` | PARTIAL | Stage the open-versus-approval join policy and persist it through the capability-checked settings repository. | `onChanged: _saving ? null : _changeJoinPolicy,` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:68`<br>**GR-04 owner updates visibility and join policy settings**; assertions: L111, L112; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.member.role` | PARTIAL | Dispatch owner-authorized member role changes to the host and reload server state. | `onSelected: (role) => _memberAction(` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:133`<br>**GR-04 owner changes a member role through the host callback**; assertions: L162, L163; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.member.capabilities` | PARTIAL | Open owner-only capability editing for the exact member and refresh server state afterward. | `onPressed: _saving ? null : () => _editCapabilities(memberId),` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:165`<br>**GR-04 owner opens member capability editing**; assertions: L182, L183; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.member.remove` | PARTIAL | Request member removal through the native MLS host flow, never a direct server-only delete. | `onPressed: _saving ? null : () => _removeMember(memberId),` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:185`<br>**GR-04 owner invokes MLS member removal callback**; assertions: L198; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.member.invite` | PARTIAL | Expose invitation only to members with invite_members and an active native MLS session. | `onPressed: _saving ? null : _inviteMember,` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:200`<br>**GR-04 invite and join-request actions are shown to authorized members**; assertions: L215, L216; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `GR-04.join-requests` | PARTIAL | Open the server-authorized join-request queue only for members with invite_members. | `onPressed: _saving ? null : _openJoinRequests,` | `mobile/test/interaction/gr04_group_details_interactions_test.dart:200`<br>**GR-04 invite and join-request actions are shown to authorized members**; assertions: L215, L216; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### D100

**Экран:** `mobile/lib/approved_ui/inone/screens/feed/inone_feed_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `D100.navigation.tab` | PARTIAL | Dispatch the selected main-navigation tab through the host callback. | `onSelected: widget.onTab` | `mobile/test/interaction/inone_feed_screen_test.dart:65`<br>**D100 Feed dispatches navigation and notification actions**; assertions: L83, L85; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D100.publishing.disabled` | FULL | Keep publishing behind the approved production media pipeline gate and show the disabled-state notice. | `onAdd: widget.onAdd` | `mobile/test/interaction/inone_feed_screen_test.dart:31`<br>**Feed timeline renders server data and keeps publishing disabled**; assertions: L50, L51, L52, L53, L55, L58, L62; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `D100.search.disabled` | FULL | Search is hidden until a Feed search API contract is implemented. | `onTap: widget.onSearch` | `mobile/test/interaction/inone_feed_screen_test.dart:88`<br>**D100 hides unsupported search and filters**; assertions: L103, L104, L105, L106; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `D100.notifications` | PARTIAL | Open the authenticated in-app notifications screen from the Feed header. | `onTap: widget.onNotifications` | `mobile/test/interaction/inone_feed_screen_test.dart:65`<br>**D100 Feed dispatches navigation and notification actions**; assertions: L83, L85; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `D100.filters.disabled` | FULL | Audience filters remain hidden until each filter has a supported API contract. | `onChanged: (index) {` | `mobile/test/interaction/inone_feed_screen_test.dart:88`<br>**D100 hides unsupported search and filters**; assertions: L103, L104, L105, L106; тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `D100.retry` | PARTIAL | Retry the authenticated timeline request after a loading failure. | `onPressed: widget.onRetry` | `mobile/test/interaction/inone_feed_screen_test.dart:109`<br>**D100 retry action reloads the authenticated timeline**; assertions: L127, L130, L131; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |

### FEED-DETAIL

**Экран:** `mobile/lib/ui_dart_source/screens/main/inone_feed_post_detail_screen.dart`

| Действие | Статус | Заявленное поведение | Реализация | Тест и assertions |
|---|---|---|---|---|
| `FEED-DETAIL.edit-dialog.cancel` | FULL | Close the edit dialog without changing the persisted comment. | `onPressed: () => Navigator.of(context).pop(),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `FEED-DETAIL.edit-dialog.save` | PARTIAL | Submit the edited comment text to the revision-checked API. | `onPressed: () => Navigator.of(context).pop(_controller.text),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.delete-dialog.cancel` | FULL | Cancel comment deletion and preserve the comment. | `onPressed: () => Navigator.of(context).pop(false),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); тест полностью проверяет заявленное локальное UI-состояние/подтверждение |
| `FEED-DETAIL.delete-dialog.confirm` | PARTIAL | Confirm deletion through the author-only comment delete API. | `onPressed: () => Navigator.of(context).pop(true),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.navigation.tab` | PARTIAL | Forward bottom-navigation selection to the authenticated app host. | `onSelected: widget.onTab` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.navigation.back` | PARTIAL | Return to the Feed timeline through the host callback. | `onTap: widget.onBack` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.retry` | PARTIAL | Retry the authenticated post and comment reads after a temporary failure. | `onRetry: _load` | `mobile/test/interaction/inone_feed_screen_test.dart:232`<br>**Feed post detail retries when the post read is temporarily unavailable**; assertions: L247, L250; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.like` | PARTIAL | Apply an idempotent like/unlike mutation and update the displayed server count. | `onPressed: _likeBusy ? null : _toggleLike,` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.comments.pagination` | PARTIAL | Load the next oldest-first comment page while preventing duplicate concurrent requests. | `onPressed: _loadingMoreComments ? null : _loadMoreComments,` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.comments.edit-dispatch` | PARTIAL | Open the edit flow only for comments marked as owned by the authenticated viewer. | `onEdit: () => _editComment(comment),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.comments.create` | PARTIAL | Create a comment with an idempotency key and preserve server validation. | `onPressed: _sendingComment ? null : _sendComment,` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.comments.edit` | PARTIAL | Invoke the comment edit callback from the owned comment row. | `TextButton(onPressed: onEdit, child: const Text('Изменить')),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.comments.delete` | PARTIAL | Invoke the comment delete callback from the owned comment row. | `TextButton(onPressed: onDelete, child: const Text('Удалить')),` | `mobile/test/interaction/inone_feed_screen_test.dart:134`<br>**Feed post detail supports comments, likes and owner comment controls**; assertions: L151, L152, L153, L154, L157, L161, L162, L166, L171, L172 (+7); проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |
| `FEED-DETAIL.error.retry` | PARTIAL | Expose a retry action when the post is inaccessible or a read fails temporarily. | `FilledButton(onPressed: onRetry, child: const Text('Повторить')),` | `mobile/test/interaction/inone_feed_screen_test.dart:232`<br>**Feed post detail retries when the post read is temporarily unavailable**; assertions: L247, L250; проверка ограничена widget/callback/fake-session boundary, host/backend journey не пройдена |


## 5. Качество assertions и ложное ощущение покрытия

### 5.1 Что реально есть

- 116 исполняемых объявлений в 10 mapped Flutter test-файлах.
- 317 вызовов `expect/expectLater` в этих файлах. Это число assertions, а не количество уникальных проверяемых требований.
- Все 181 mapped test names совпали с точными test declarations.
- Все 181 source patterns обнаружены в 40 screen source files.
- В 10 mapped files не найдено условно пропущенных или отключённых тестов.

### 5.2 Формальный gate не проверяет семантику теста

В `mobile/tool/audit_interaction_coverage.mjs` функция проверки named test использует `testSource.includes(action.testName)` (строка 26). В `scripts/audit-screen-api-contracts.mjs` используется такой же substring-подход (строка 65). `engine/test/screen-api-inventory.test.js` фиксирует число mapped actions = 181 и testFileCount = 10, но не анализирует тело теста и не проверяет action-specific assertions.

Это не означает, что все ссылки ложные: в текущем ручном проходе все 181 имени действительно найдены как test declarations. Но такой gate может пропустить комментарий/строку с тем же именем, тест без взаимодействия, тест без assertion или test case, который покрывает другое действие.

### 5.3 Подтверждённые слабые места

- **55 из 181 `expectedBehavior` описаний являются boilerplate.** Они начинаются с шаблона `Verified widget behavior/interaction` и не задают уникальный результат действия. Например, `PS-01.request.open` описан текстом про status filter, а `PS-02.back/menu` — текстом про открытие документов и переход к решению. Наличие настоящего test body не исправляет неверную/неуникальную acceptance statement.

- PS-02 Back/Menu — назначенный тест не активирует эти controls.
- Shared test bodies часто покрывают 2–10 callbacks одним тестом. Это допустимо, если каждый control действительно активирован и соответствующий результат asserted; сам факт общей ссылки ничего не доказывает.
- В `FEED-DETAIL.comments.pagination` проверяется отображение следующей страницы, но не доказано предотвращение двух конкурентных load-more запросов.
- Feed Flutter tests используют `_FeedSession` / `_FeedDetailSession`, а не живой Engine.
- Auth, request admin, group screens, workspace/profile и chat-thread tests в основном используют callback closures и локальные fixtures. Они проверяют UI contract, а не реальный host route, repository, server authorization или durable state.
- ST-01 widget test проверяет switch и вызов `onEnable/onDisable`; отдельные push lifecycle tests проверяют persistence/registration logic через fake messaging/session/preferences, а не реальный FCM/APNs delivery.
- CH-02 send test проверяет trimmed text и callback result, но не подтверждает реальную MLS отправку/ACK/persistence в одном Flutter scenario.

### 5.4 Что не обнаружено

В mapped 10 test files не обнаружены `skip`, `todo` или отключённые test declarations. Это не распространяется на остальные Engine/Flutter test suites, где есть условные PostgreSQL skips; они описаны в разделе CI.

## 6. CI и фактический запуск на исходном SHA

### 6.1 Команды и триггеры

| Набор | Команда/step | Где запускается | Триггер |
|---|---|---|---|
| Engine Node | `npm test` (118 явно перечисленных test files) | `.github/workflows/flutter-mobile.yml`, `.github/workflows/email-delivery-validation.yml`, P0 workflow | PR при изменении mobile/engine/scripts; соответствующие workflow |
| Engine PostgreSQL | `npm run test:db` (52 test files, concurrency=1) | Email/PostgreSQL и P0 validation jobs | PR/изменения engine |
| Flutter static analysis | `flutter analyze lib test integration_test` | Flutter mobile и iOS workflows | PR при изменении mobile/engine/scripts |
| Flutter widget tests | `flutter test` | Flutter mobile workflow | PR при изменении mobile/engine/scripts |
| Screen interaction gate | `node tool/audit_interaction_coverage.mjs --enforce` | Flutter mobile workflow | Всегда в mobile job; report artifact загружается с `if: always()` |
| Rust/FRB | `cargo check/test`, `node tool/frb_ci.mjs` | Flutter mobile, OpenMLS client, P0 validation | PR по mobile/engine |
| Android integration smoke | `flutter drive ... mls_secure_store_test.dart` и `calls_webrtc_fingerprint_test.dart` | Android runtime smoke в Flutter mobile workflow | PR по mobile/engine |
| iOS integration smoke | `flutter drive ... calls_webrtc_fingerprint_test.dart` | Flutter iOS workflow | PR по mobile/engine |
| Feed isolated worker | Docker/cgroup acceptance harness | `feed-worker-cgroup-acceptance.yml` | Только при изменении feed worker/test/acceptance paths |

### 6.2 Точные результаты GitHub Actions

Все перечисленные ниже запуски относятся к исходному SHA `4635398d0f2437edf52d99147b24006817344fd8`, а не к предыдущему PR head.

| Workflow / run | Результат | Фактические сведения |
|---|---|---|
| [Email delivery and PostgreSQL validation #3493](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776149) | PASS | `npm test`: 683 tests, 667 pass, 16 skipped, 0 fail, 0 cancelled, 0 todo. `npm run test:db`: 282 tests, 282 pass, 0 skipped, 0 fail, 0 todo. |
| [Validate recovered InOne P0 source #5312](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776158) | PASS | Backend Node, PostgreSQL, OpenMLS client, Rust format, Rust bridge, P0 room-list, SBOM and lockfile jobs succeeded. |
| [OpenMLS client validation #1288](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776210) | PASS | Rust client + real Engine integration test job succeeded. |
| [Backend Docker Compose acceptance #2885](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776178) | PASS | Compose build, PostgreSQL migrations, HTTP health/config smoke passed. |
| [Dev Container runtime validation #2894](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776152) | PASS | Compose services, migrations and backend HTTP smoke passed. |
| [Flutter mobile validation #4555](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776174) | PASS | `flutter analyze`, `flutter test`, mandatory screen interaction coverage gate, Android preview APK build and Android emulator Keystore/SQLCipher lifecycle smoke all succeeded. |
| [Flutter iOS validation #3192](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/51911776142) | PASS | `flutter analyze`, unsigned iOS simulator build, native WebRTC SDP fingerprint runtime smoke and unsigned iOS device build all succeeded. |

**Important:** the 116 mapped Flutter test declarations are included in the successful `flutter test` step on this exact SHA. The separate mandatory interaction coverage gate also passed. Both platform workflows subsequently completed successfully: Android APK build and emulator Keystore/SQLCipher lifecycle smoke passed; iOS simulator and device builds plus native WebRTC SDP fingerprint smoke passed. `flutter test` does not execute the `integration_test/` directory; those tests are run by the platform-specific `flutter drive` smoke scripts.

### 6.3 Conditional skips

The Engine Node run reports 16 skipped tests. The PostgreSQL suite on the same SHA reports 282/282 passed and 0 skipped. The log confirms that key DB-conditional cases skipped in `npm test` then executed in `npm run test:db`, including:
- Feed comments/likes live ACL and idempotency;
- Feed audience ACL;
- authenticated Feed upload API;
- organization join/revocation race;
- organization-link invite/message/revocation and audit rollback races;
- PostgreSQL cleanup cases.

Therefore those 16 skips are not automatically missing coverage. The separate DB suite is required evidence. No TODO tests were reported in either Node or PostgreSQL summary.

### 6.4 Test inventory versus execution

| Metric | Value | Meaning |
|---|---:|---|
| Flutter `mobile/test` files | 51 | Source inventory |
| Flutter `mobile/integration_test` files | 2 | Device/emulator integration source |
| Mapped interaction test files | 10 | Files referenced by 181 actions |
| Mapped test declarations | 116 | Actual declared test cases |
| Engine `npm test` file entries | 118 | Explicit script list, not test case count |
| Engine `test:db` file entries | 52 | Explicit DB script list, not test case count |
| Engine Node executed tests | 683 | Runtime test cases on exact SHA |
| Engine PostgreSQL executed tests | 282 | Runtime DB test cases on exact SHA |

No Flutter code coverage percentage was available from these workflow commands; `flutter test` is not invoked with `--coverage`. No test-count figure is a code coverage percentage.

## 7. Отдельные результаты: Engine, Flutter, Rust/MLS, Calls, Feed

### Engine

- `npm test` includes 118 explicit test-file entries; `test:db` includes 52.
- Node tests use `createServer` and real HTTP requests in multiple test files; database-backed tests use PostgreSQL when `DATABASE_URL` is configured.
- The 16 Node skips are expected for DB-only cases without a database; the exact-SHA PostgreSQL run passed 282 tests with zero skips.
- This is strong backend test evidence, but does not prove Flutter invokes the same handlers in the tested user journey.

### Flutter

- 51 test files and two integration-test files exist.
- The 10 mapped interaction files declare 116 tests. Most test injected callbacks, fixture data or fake sessions.
- `mobile/test/core/session/inone_push_lifecycle_test.dart` contains 10 tests for FID registration, persisted opt-out, logout and resume behavior; its messaging/session/preferences are fakes.
- `mobile/test/core/session/mls_session_handoff_test.dart` contains 15 tests and 110 assertions for native-session adoption, durable outbox/history ordering, concurrency, restart and fail-closed behavior; the native Rust bridge is a fake.
- These tests provide meaningful component/service contracts but are not equivalent to live Firebase, actual native MLS or backend end-to-end tests.

### Rust / MLS

- OpenMLS client validation, Rust bridge tests and Rust formatting passed on the exact source SHA.
- Flutter mobile workflow also defines `cargo check/test` and deterministic FRB generation, but the Flutter run was still in progress at the evidence capture.
- `mobile/integration_test/mls_secure_store_test.dart` verifies native platform-store/SQLCipher key persistence across close/resume and purge on logout; Android runtime smoke is configured to run it on an emulator.
- The mobile MLS handoff unit tests use a fake native bridge. CI success does not replace two-physical-device MLS membership, revocation, purge and recovery acceptance.

### Calls

- Four Engine files cover call concurrency, device revocation, idempotency and signaling reconnect (eight declared test cases in those files). They use real HTTP against `createServer`; PostgreSQL-backed execution is provided by the DB suite.
- Backend assertions cover duplicate call creation, cross-device idempotency mismatch, simultaneous answers from two devices, revocation/session invalidation and signaling cursor resume without gaps/duplicate replay.
- Flutter calls navigation test checks only tab dispatch. `calls_webrtc_fingerprint_test.dart` checks native WebRTC SDP fingerprint access on Android/iOS. It does not establish a full real peer-to-peer call, DTLS identity trust, audio/video media flow, or signed call-identity acceptance on two physical devices.

### Feed

- Engine has dedicated Feed suites for ACL, comments/likes, lifecycle, idempotency, upload, encrypted object storage, worker orchestration, lease fencing, cleanup and media adapters.
- DB-conditional Feed comments/likes, audience ACL and upload API tests were skipped in Node but passed in the PostgreSQL run on this SHA.
- The Flutter Feed timeline/detail tests use `_FeedSession` / `_FeedDetailSession` fake HTTP sessions. They assert request paths and local result changes, not a live Flutter-to-Engine journey.
- The dedicated `feed-worker-cgroup-acceptance.yml` workflow was not present in the exact-SHA push run list; no cgroup/daemon-loss acceptance is claimed for this SHA.

## 8. Пробелы и приоритеты

### P0 — 0 подтверждённых проблем

В этом аудите не доказана конкретная уязвимость, потеря данных или обход авторизации. Это не означает, что таких проблем нет: аудит тестового покрытия не является penetration test или production security certification.

### P1 — 5 системных пробелов

1. **Нет сквозного подтверждения Flutter host → repository → backend для зарегистрированных действий.** 164 действия имеют только частичное widget/callback/fake-session покрытие; их критический путь должен проверяться на интеграционном стенде.
2. **Auth/registration/recovery:** widget tests проверяют в основном callbacks и поля. Нужен единый сценарий с реальным Engine HTTP, session lifecycle, rate-limit/error/enumeration behavior и app restart.
3. **Chat/MLS:** callback отправки не доказывает durable MLS send/receive/ACK. Нужны Flutter + native bridge + Engine + SQLCipher сценарии с повтором, offline, crash/restart и двумя устройствами.
4. **Calls:** backend race/revocation покрыты, но полноценная native media/DTLS identity journey не подтверждена. Нужны два устройства, реальный signaling/ICE/DTLS и отзыв устройства.
5. **Feed:** backend suites содержат хорошие DB assertions, но Flutter Feed tests используют fake sessions; нужна реальная UI→API→PostgreSQL journey и отдельное подтверждение worker/cgroup acceptance.

### P2 — 6 конкретных проблем

1. **PS-02.back/menu — REFERENCE_ONLY.** Добавить прямые taps и assertions на оба callback.
2. **Substring-only coverage gate.** Изменить будущую задачу так, чтобы audit парсил реальные test declarations и action-specific body/assertions, а не только `String.includes`.
3. **Group/admin authorization journey.** Widget tests подтверждают callbacks; backend permission tests отдельны. Нужен единый UI + server negative matrix для owner/admin/member/outsider и revoked/pending states.
4. **Ошибки и гонки в UI.** Отдельно проверять повторные запросы, double tap, duplicate submit, concurrent pagination, timeout, server 4xx/5xx, retry и сохранение предыдущего состояния.
5. **Push lifecycle на платформе.** Service tests проверяют persisted opt-out через fakes; нужна Android/iOS проверка FCM/APNs permission, token rotation, logout, background/resume и запрета повторной регистрации после opt-out.
6. **55 generic expectedBehavior записей.** Переписать acceptance text так, чтобы он описывал отдельное действие и его наблюдаемый результат; не использовать общий текст о том, что тест якобы проверяет callback.

### P3 — 3 улучшения

1. Добавить Flutter code coverage collection и trend; не смешивать line coverage с action coverage.
2. Добавить golden/semantics/accessibility/localization проверки для критичных экранов и действий.
3. Разбить самые широкие shared test cases на action-focused tests там, где это улучшит traceability и локализацию падений.

## 9. Сценарии, требующие физических Android/iOS устройств

CI emulator/simulator smoke не считается физическим устройством. До release acceptance остаются:
- два реальных устройства: MLS group creation, send/receive, epoch update, offline recovery, local SQLCipher persistence, ACK ordering, device revocation и organization purge;
- реальный Android Keystore и iOS Keychain lifecycle при app restart/upgrade, backup/restore и logout;
- Calls: реальные peer devices, native WebRTC media, ICE reconnect, DTLS fingerprint/trust binding, call revocation и background/foreground;
- Google/Apple native auth callback, nonce-bound token exchange, redirect/capabilities и реальные platform credentials;
- FCM/APNs permission/token lifecycle, background delivery, app resume, logout и explicit opt-out;
- Feed file-picker/upload path, encrypted storage and worker processing on supported devices, когда upload/worker feature gate будет открыт;
- реальная проверка доступности экранов, keyboard/back navigation, safe-area, permissions и accessibility semantics на обеих платформах.

## 10. Рекомендации по устранению

1. Сначала закрыть два REFERENCE_ONLY действия PS-02 и исправить semantic coverage gate.
2. Затем строить отдельные host/backend E2E harnesses для auth, chat/MLS, organization/admin, Calls и Feed.
3. Каждый E2E сценарий должен фиксировать точный HTTP method/path, response/error code, persisted state, retry/idempotency и account/device isolation.
4. DB-dependent tests запускать в выделенном PostgreSQL job с доказанным DATABASE_URL и нулём неожиданных skips.
5. Native/physical-device tests хранить как отдельный acceptance matrix; не считать emulator smoke их заменой.
6. После каждого исправления обновлять action registry только при наличии соответствующего теста и assertions. Не менять expected behavior ради совпадения с существующим тестом.

Подробные самостоятельные задачи находятся в [плане исправлений](../roadmaps/2026-12-26-behavioral-coverage-remediation-plan.md).

## 11. Ограничения и недоказанные предположения

- Исходный SHA — `4635398d0f2437edf52d99147b24006817344fd8`; audit PR не изменяет бизнес-логику.
- Flutter mobile/iOS workflows были IN PROGRESS на момент фиксации evidence; результат их последующих шагов не приписывается этому снимку.
- Тестовый код и source review не доказывают production runtime, реальную сеть, физическое устройство или пользовательскую приёмку.
- В этой работе не измерялись line/branch coverage, mutation score и реальное распределение всех production paths.
- Не проверялась вся поверхность 92 approved screen classes по action registry: объектом аудита были ровно 181 зарегистрированное действие на 41 экране.
- Не выполнялся penetration test; отсутствие P0 finding не является сертификатом безопасности.
- Не менялись тесты, бизнес-логика, CI rules, branch protection или production flags.
- WBS v1.1 и её веса/проценты не изменялись.

## 12. Изменённые артефакты

- `development/reports/2026-12-26-behavioral-coverage-181-actions.md` — этот отчёт.
- `development/roadmaps/2026-12-26-behavioral-coverage-remediation-plan.md` — отдельные задачи следующей разработки.
