# Mandatory development rules — InOne

These rules apply to every human developer, AI agent, automation, and future ChatGPT session that works in this repository. Read them before entering implementation work. They are project operating rules, not optional recommendations.

## 1. GitHub is the only source of truth

1. The canonical repository is `vahe210991-cloud/InOne-chat`.
2. All meaningful files must be committed to GitHub: source code, migrations, tests, configuration, design tokens/assets, scripts, architecture decisions, API contracts, test reports, and handover notes.
3. Never rely on model memory, chat history, personal notes, a local-only folder, or an uncommitted workspace as the only copy of project knowledge.
4. Never say a file is saved unless its commit is visible in GitHub. Report the branch, commit SHA, and PR/URL.
5. Do not store credentials, access tokens, private keys, production secrets, customer data, or real verification codes in GitHub. Use documented secret-management mechanisms and placeholders.

## 2. Работа через GitHub App и GitHub Actions

Перед началом каждой задачи:

1. Прочитать `AGENTS.md`, `development/AI-AGENT-MANDATE.md`, `development/README.md`, этот документ, `BASELINE-2026-11-08.md`, `HANDOVER-CHECKLIST.md`, `SESSION-LOG.md`, затем `docs/continuity/README.md` и актуальные документы состояния, решений и source-of-truth.
2. Получить актуальный SHA целевой ветки и проверить историю, связанные PR, изменяемые файлы и параллельные изменения через установленный GitHub App.
3. Использовать GitHub App как единственный разрешённый интерфейс для чтения и изменения репозитория: просмотр файлов/дерева/коммитов/веток, создание изолированной ветки, создание коммитов и PR, комментарии, а также чтение статусов и результатов GitHub Actions.
4. Не выполнять полный clone репозитория и не создавать локальную рабочую копию в среде агента; не использовать Codespaces, локальный Git CLI или сторонние инструменты для доступа к репозиторию и изменения его содержимого. Запрет не распространяется на `actions/checkout` внутри GitHub Actions runner: checkout там разрешён и необходим для проверок.
5. Все изменения файлов выполнять через GitHub App в отдельной рабочей ветке от точного актуального SHA. Для обновления существующего файла использовать его текущий blob SHA; после записи повторно получать файл и проверять содержимое, commit SHA и ветку.
6. Не изменять `main` напрямую. Исключение возможно только при отдельном явном разрешении владельца на конкретное изменение документации; такое разрешение не распространяется на продуктовый код, force-push, слияние PR или удаление веток.
7. Команды Git, сборки, тесты, генерация артефактов и проверки безопасности выполняются только внутри GitHub Actions runner. Запускать проверки через предусмотренные события `push`/`pull_request` и другие доступные workflow-триггеры; не считать наличие workflow-файла доказательством его выполнения.
8. Если GitHub App не поддерживает конкретную операцию или ни один настроенный триггер не запускает обязательную проверку, остановиться по затронутой операции со статусом `BLOCKED`, указать точную недостающую возможность и не искать обходной канал.

## 3. Обязательная проверка изменений через GitHub Actions

1. Проверить точный исходный и конечный SHA, историю коммитов и принадлежность изменений целевой ветке через GitHub App.
2. Получить полный перечень изменённых, добавленных, удалённых и переименованных файлов; проверить полный diff каждого файла через GitHub App.
3. Выполнить `git status --short --branch`, `git log`, `git diff --stat`, `git diff --name-status` и `git diff --check` внутри GitHub Actions runner. Не заменять эти команды локальным Git или предположениями по API-ответу. Обязательный workflow `.github/workflows/repository-change-integrity.yml` должен завершиться успешно на точном SHA каждого PR.
4. Проверить отсутствие случайно добавленных файлов, секретов, временных данных, артефактов сборки и незакоммиченных изменений средствами workflow.
5. Запустить все обязательные автоматические тесты и проверки проекта на точном SHA кандидата. Проверить завершение каждого применимого job, включая skipped, cancelled, queued, timed out и failed.
6. Зафиксировать результаты, ссылки на запуски Actions, проверенные SHA и обнаруженные проблемы в GitHub. После любого нового коммита повторить проверки на новом точном SHA.

Запрещено:
- проверять устаревший SHA и выдавать это за актуальную проверку;
- считать написанный, но не запущенный тест успешным;
- подменять обязательные проверки ручным просмотром файлов или GitHub API-метаданными;
- использовать локальный clone, Codespaces, локальные сборки/тесты или сторонний интерфейс для изменения репозитория;
- сливать изменения при красных, отсутствующих или не завершившихся обязательных проверках.

Если операция недоступна, зафиксировать `BLOCKED` и точное ограничение. GitHub App остаётся единственным разрешённым каналом работы с репозиторием.

## 4. Preserve history and protect the repository

- Never force-push, rewrite shared history, delete branches/tags, reset `main`, or overwrite source with a partial archive unless the owner explicitly approves that exact operation.
- Never merge a product-code PR just because it is mergeable. Require all applicable checks, source review, and release-gate evidence.
- Keep recovery imports, experiments, and unverified code in isolated branches/PRs.
- Never mix incompatible source baselines. Compare commit ancestry, blob hashes, patch applicability, and diffs first.
- Do not apply old patch files to a different baseline without a clean applicability check and review.
- Do not claim tests passed if they were authored but not executed. Use PASS / FAIL / BLOCKED / NOT RUN accurately.

## 5. No hidden work and no memory dependency

1. Do not keep project-specific facts "in memory" as the sole persistence mechanism. The next developer must be able to reconstruct the working context from GitHub alone.
2. At the end of every substantial session, update:
   - `development/SESSION-LOG.md`
   - `development/BASELINE-2026-11-08.md` when source status/checks/refs change
   - `docs/continuity/CURRENT-STATE.md`
   - `docs/continuity/NEXT-SESSION.md`
   - `docs/continuity/SOURCE-OF-TRUTH.md` when artifact inventory changes
3. Include exact links, SHAs, command lines, outcomes, and unresolved blockers. Avoid vague statements such as "fixed", "restored", or "tested" without evidence.
4. A session is not complete until its useful result is committed and visible in GitHub, or the precise external blocker is recorded there.

## 6. Required engineering discipline

- Keep Beta 1.0 scope aligned with approved decisions. Tasks, Calendar, and Cindy are out of Beta 1.0 unless the owner changes scope.
- Beta 1.0 uses an independent InOne backend/database; shared InOne+Propo operational DB is deferred.
- MLS must fail closed. No plaintext fallback.
- Do not ACK an incoming message before durable local persistence.
- Keep secrets out of logs; never log one-time codes or plaintext key material.
- Treat Propo integration as a separate versioned service contract. Do not invent InOne endpoints or assume Propo-side behavior exists.
- Add/update tests for behavior changes and record commands/results.

## 7. If you cannot comply

Stop before making risky edits. Add a concise blocker entry to SESSION-LOG.md and report:
- what exact capability/file/ref is unavailable;
- what was checked;
- what remains untouched;
- what supported next step is needed.

Do not ask the owner to resend an artifact already in GitHub or the shared project Library. Search the repository and documented artifact inventory first.


## Permanent artifact rule — owner P0 bundle

The owner-uploaded `InOne-P0-snapshot-2026-11-08.bundle` must never be requested again as a routine session prerequisite. Its permanent copy is in branch `artifacts/p0-bundles`, path `bundles/owner-upload-2026-11-08/InOne-P0-snapshot-2026-11-08.bundle`, SHA-256 `e76fdd39e2e9698d7f32061e3fd4fb3dbc52ef981bb075c6c252a7cce11f391e`. Read `development/ARTIFACT-RETENTION.md` and retrieve the bundle from GitHub when needed. Never say it is saved unless the branch/path is checked live.


## 8. GitHub App-only work and concurrent agents

**Owner decision — effective 2026-12-14.** The installed GitHub App is the only authorized repository interface. Every agent must use it for repository inspection and content changes, while GitHub Actions runners execute all Git commands, builds, tests, code generation and automated checks. Local clones, working copies, Codespaces and alternate repository-write channels are prohibited.

### 8.1. Единственный интерфейс работы с репозиторием: GitHub App

1. GitHub App является единственным разрешённым интерфейсом для чтения и изменения репозитория InOne.
2. Через GitHub App разрешены и ожидаются: чтение файлов и дерева, проверка SHA/истории/веток/PR, создание рабочих веток, добавление и обновление файлов, создание коммитов и PR, комментарии и получение результатов GitHub Actions.
3. Все записи выполняются в отдельной задаче/ветке, созданной от точного актуального SHA. Запись в `main` запрещена, кроме конкретного изменения документации, на которое владелец дал отдельное явное разрешение.
4. Полный clone, локальная рабочая копия, Codespaces, Git CLI вне GitHub Actions и сторонние каналы доступа/записи запрещены.
5. GitHub Actions runner является единственной средой для команд Git, сборок, тестов, генерации и технических проверок. GitHub App используется для управления репозиторием и запуска событийных workflow через поддерживаемые GitHub события.
6. Не предполагать наличие `workflow_dispatch` или иной операции запуска. Использовать только реально доступные триггеры workflow. Если обязательную проверку невозможно запустить предусмотренным способом, указать `BLOCKED` и конкретную недостающую операцию.
7. Запрещено обходить ограничение через локальный clone, GitHub API вне установленного GitHub App, браузерную ручную запись, сторонние среды или альтернативные инструменты.

### 8.2. Проверка целостности и синхронизация изменений

1. Перед началом работы установить актуальный SHA целевой ветки и проверить историю коммитов через GitHub App.
2. Перед публикацией изменений проверить, что рабочая ветка не получила новых коммитов, которые могут сделать результат устаревшим.
3. Если ветка отстаёт от актуального `main` не более чем на 200 коммитов включительно, синхронизировать её с актуальным `main` автоматически, без дополнительного согласования с владельцем.
4. Если отставание составляет от 201 до 700 коммитов включительно, использовать отдельную интеграционную ветку, созданную от актуального `main`. Перенести в неё необходимые изменения, выполнить автоматические проверки и только после их успешного завершения интегрировать результат в `main`.
5. Если отставание превышает 700 коммитов, остановиться и запросить отдельное решение владельца проекта.
6. При конфликтах определить их причины, устранить конфликты, повторно выполнить все проверки и не терять существующие изменения.
7. После синхронизации повторно проверить полный diff, историю коммитов, `git status` и `git diff --check` внутри GitHub Actions runner.
8. Устаревшие PR, полностью заменённые новой интеграцией, закрывать с указанием причины и ссылки на актуальный PR. Не удалять исходные ветки без отдельного разрешения владельца.
9. Нельзя считать синхронизацию завершённой, пока GitHub Actions не подтвердили успешное выполнение обязательных проверок на итоговом точном SHA.

### 8.3. Canonical files and hand-back

1. GitHub `main` and approved branches are the shared durable repository. Before editing, use GitHub App to fetch the latest target branch and exact file/blob SHA.
2. Make edits against the latest file content. For GitHub App updates, use the current blob SHA as the update precondition; after each successful write, re-fetch before any subsequent update to the same file.
3. After writing, fetch the file again through GitHub App and verify its contents, commit SHA and branch. Report the exact URL and SHA.
4. Never tell the owner that a change is available until it is retrievable from GitHub.
5. All repository content changes are authored and committed through GitHub App. No local-prepared changes or alternate upload/push channel is permitted.

### 8.4 Multiple agents and collision prevention

1. Every independent task or agent must use its own uniquely named task branch, created from the latest intended base. Do not have two agents edit the same branch concurrently.
2. Before editing a file, check whether another open PR/branch is changing that path. If so, coordinate: either wait, split ownership by file, or rebase/reconcile in a separate task branch. Never overwrite another agent's newer work.
3. Use file SHA / expected-head checks for GitHub App writes. If GitHub reports a SHA conflict, re-fetch and review the new content; do not retry by forcing the old content.
4. Keep commits small and logically scoped. One task should not bundle unrelated cleanup, feature work, and security fixes.
5. Integrate through reviewable PRs by default. Direct commits to `main` are permitted only for narrowly scoped documentation/rule corrections when the owner explicitly authorizes direct-main documentation changes. This owner clarification grants that authorization for this rule update only; it is not blanket permission for future direct-main product-code changes.
6. Never merge a PR, delete a shared branch, force-update a ref, or overwrite another agent's work without explicit owner approval for that operation.

### 8.5 File cleanup and deletion

1. Do not delete files based only on age, filename, apparent duplication, or absence of recent references.
2. Before deleting, inspect the file's content, Git history/provenance where available, references from code/tests/workflows/docs, and whether it is an intentionally retained archive or source-of-truth artifact.
3. Preserve owner uploads, source bundles, original design archives, migrations, lockfiles, test fixtures, audit/security evidence, and historical reports unless their replacement and retention policy are proven.
4. Prefer a dedicated cleanup branch/PR with a manifest of every deletion and its reason. Verify all references and run applicable tests before requesting merge.
5. If the repository interface cannot inspect the complete tree or history needed to prove a deletion safe, do not delete that file. Continue with independently verifiable candidates and list uncertain files as retained.

### 8.6 Required hand-back format

Every agent reports:
- repository interaction channel (GitHub App);
- base branch and exact starting SHA;
- task branch and resulting commit SHA(s);
- exact paths changed/added/deleted;
- files or paths concurrently modified by other agents and how conflicts were avoided;
- verification performed, with PASS / FAIL / BLOCKED / NOT RUN;
- exact GitHub links to the resulting files/commit/PR;
- confirmation that no local-only required changes remain.

This section replaces the 2026-11-11 repository-native/clone workflow. GitHub App is the only repository interface; GitHub Actions is the only execution environment for Git commands and automated checks. All other source-integrity, review, security, concurrency and no-merge safeguards remain in force.


## 10. Screen API integration and backend receipt evidence

1. A screen's API string in a manifest/catalog is a requirement declaration, not proof of a request.
2. A `data-api` HTML attribute is not proof of Flutter dispatch. Flutter dispatch requires an explicit typed route and screen-scoped allowlist entry.
3. A route handler in `server.js` is not proof the request was received. Backend receipt requires a real HTTP integration test or runtime trace.
4. A mocked Dart HTTP test proves client serialization/handling only; it does not prove a Node backend received the request.
5. A backend Node test using `createServer` and actual HTTP fetch proves backend route receipt/response for that test case, but does not prove the Flutter bridge invoked it.
6. Full screen acceptance requires the chain: stable screen ID → HTML action → typed bridge allowlist → Flutter request → backend handler receipt → DTO/auth/permission outcome → response mapped to UI state. Record each link separately.
7. Never expose registration tickets, access/refresh tokens, MLS keys, or private response fields to WebView. One-time credentials remain in host memory and are sent only by the trusted host client.
8. Do not widen a global route allowlist without screen-scoped authorization, DTO validation and negative tests.
9. Do not route plaintext message sends through legacy room-event APIs. CH-02 uses the MLS protocol path; backend ciphertext remains opaque.


## 11. Mandatory historical test evidence reuse

This owner instruction is mandatory for every future ChatGPT session and contributor.

1. Before planning checks, read `development/reports/2026-11-12-historical-test-evidence-baseline.md` and the linked P0/Stage 3 acceptance reports.
2. Compare the exact target SHA, changed source paths, test files, workflows and material toolchain changes against the historical tested SHAs.
3. Reuse historical evidence for unchanged source/test scope. A context reset is never a reason by itself to repeat broad code exploration or rerun unchanged tests.
4. Rerun only justified deltas, missing/contradictory evidence, material environment changes, or an explicit exact-SHA release acceptance gate.
5. A test file, proposed command, or workflow that failed before steps is never PASS.
6. Every substantial task creates a dated report and updates SESSION-LOG, CURRENT-STATE and NEXT-SESSION with exact SHAs, run IDs, outcomes, scope and blockers.
7. Use PASS / FAIL / BLOCKED / NOT RUN / IN PROGRESS precisely. Historical PASS applies only to its recorded SHA and scope.


## 12. Mandatory unified task completion and evidence rule

**Owner instruction — effective 2026-11-26.** Every AI agent, AI developer, automation, reviewer, and human contributor must follow `development/UNIFIED-TASK-COMPLETION-RULES.md`. It applies immediately to AUTH, CHATS, GROUPS, FEED, PROFILE, and every future InOne functional block.

1. The canonical plan in `development/` for each functional block is the single shared task/status/history record. Read it before starting or continuing work; do not maintain a competing private checklist.
2. No contributor may declare a task, stage, or functional block complete merely because code was written or local checks passed.
3. A task remains an unchecked, uncrossed item until implementation, required automated tests, applicable checks on the exact SHA, independent review, PR merge, and evidence recording are all complete.
4. Only then may it be marked `- [x] ~~TASK-ID. Title~~` in the canonical plan. Record PR, merge commit SHA, date, check results/run links, implementer, and independent reviewer directly below it.
5. Never delete completed tasks or their evidence. If a defect/regression is found, remove the strike-through, reopen the checkbox, record the reason, and preserve the prior completion evidence.
6. Every session hand-back must identify task IDs, exact SHAs, PRs, tests and outcomes, review/merge state, updated plan paths, and remaining blockers. Unsupported claims of completion are not accepted.
7. All active agents must use the same current GitHub instructions and plans. Coordinate overlapping paths and use separate task branches; never overwrite another agent's work.

This rule is mandatory and cannot be waived by an individual agent. If evidence is incomplete or contradictory, the task stays open.

## 13. Mandatory pull-request lifecycle and supersession cleanup

**Owner instruction — effective 2026-12-10.** This applies to every human developer, AI agent, automation, reviewer, and future session. The authoritative procedure is `development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md`; read it before creating or updating any PR.

1. The author of a continuation/replacement PR is responsible for identifying and closing predecessor PRs that the new PR fully supersedes. Do not leave obsolete predecessor PRs open by default.
2. Before closure, compare complete patches, changed paths, ancestry, base/head SHAs, comments, reviews and CI against live `main` and the successor. Account for every meaningful predecessor change.
3. Preserve unique code, tests, migrations, assets, docs, reports, owner instructions and binaries in the successor or a verified retained GitHub ref. Record exact paths, SHAs/checksums and links. Never claim preservation without checking it.
4. Add a closeout comment linking the successor and explaining what was carried forward, what was already in main, what was intentionally omitted, and any retained artifacts. Close only when all predecessor scope is dispositioned.
5. If any predecessor work remains outstanding, keep it open or create a separately tracked follow-up. Do not close unrelated PRs or another contributor's PR without authority and documented evidence.
6. Verify the final GitHub state and record predecessor/successor PR numbers, exact SHAs, comment links, state and timestamp in the session report.
7. PR closure is not merge, acceptance, or branch deletion. Never merge, delete branches/tags, force-push, or rewrite history as part of lifecycle cleanup.
8. If safe closure is not permitted or possible, leave the PR open, document the exact blocker and notify the owner. Do not report successful cleanup.


## 9. Owner decision: no hidden screens or functions (effective 2026-12-18)

Read and follow [development/FEATURE-INTEGRATION-DEFAULTS.md](FEATURE-INTEGRATION-DEFAULTS.md). Every approved screen must be reachable and every approved function must expose its real test path in development, CI, QA and physical-device builds, even when incomplete or failing. Do not hide screens, omit routes, disable controls, or use default-off feature flags to conceal unfinished work. Missing dependencies/contracts must appear as explicit observable error/blocked states and remain in the complete coverage inventory. Keep all authorization, MLS, privacy, purge and data-integrity guards fail-closed: visibility never authorizes an operation and testability never permits bypassing a guard.
