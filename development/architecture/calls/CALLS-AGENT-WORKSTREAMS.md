# InOne Calls — инженерные роли и дорожные карты исполнителей

- **Дата:** 2026-12-01
- **Статус:** role map approved as planning artifact; actual delegation remains subject to repository mandate
- **Владелец архитектуры:** CTO / ChatGPT

## Правило назначения

Текущий development/AI-AGENT-MANDATE.md закрепляет ChatGPT как единственного фактического исполнителя до отдельного изменения владельцем. Поэтому нижеследующие «агенты» — специализированные инженерные workstreams, а не утверждение, что внешние агенты уже подключены или получили доступ к GitHub.

**Фактическая ответственность сейчас:** ChatGPT ведёт архитектуру, реализацию, интеграцию, проверку и отчётность. Работы разделяются по специализациям, чтобы можно было подключить отдельного исполнителя только после явного назначения владельцем и согласования доступа. Нельзя параллельно поручать нескольким исполнителям один и тот же файл/branch.

## Роли

### Agent 0 — CTO / System Architect / Integration Owner
**Фактический исполнитель сейчас:** ChatGPT.

Ответственность:
- архитектурные решения и ADR;
- release boundaries и WBS addendum;
- API/domain contracts;
- dependency graph и sequencing;
- review всех межсервисных изменений;
- безопасность scope и сохранение существующих InOne lifecycle;
- финальный handover и owner reporting.

Маршрут:
1. Gate 0 architecture audit.
2. Утверждение contracts и acceptance.
3. Разблокировка зависимых workstreams.
4. Интеграция и exact-SHA acceptance.
5. Подготовка owner release decision.

### Agent 1 — Backend / Call Control / Signaling
**Назначение:** не назначен; workstream ведётся ChatGPT до отдельной делегации.

Ответственность:
- Call Control API и PostgreSQL;
- state machine, idempotency, atomic accept;
- authenticated signaling WebSocket;
- device-scoped authorization;
- PushKit/FCM wake-up adapters;
- rate limits, audit, lifecycle cleanup.

Дорожная карта:
- Beta 1.0: личный 1:1 lifecycle, signaling, multi-device race, call wake-up.
- Beta 2.0: conference domain, invite, waiting room, participant roles, conference signaling.
- Beta 3.0: entitlement enforcement, capacity reservations, billing lifecycle.

Выходные артефакты: migrations, OpenAPI/AsyncAPI contracts, backend tests, threat-model updates, operational runbook.

### Agent 2 — Flutter / Native RTC / Mobile Platform
**Назначение:** не назначен; workstream ведётся ChatGPT до отдельной делегации.

Ответственность:
- выбор и интеграция native WebRTC SDK;
- CallManager и typed repositories;
- iOS CallKit/PushKit bridge;
- Android incoming call/Telecom integration;
- audio routing, lifecycle, permissions, camera;
- adaptive video and audio-only UX;
- conference/screen share UI на Beta 2.0.

Дорожная карта:
- Beta 1.0: personal call screens and real 1:1 media.
- Beta 2.0: scheduling, participant grid, waiting room, screen capture and recording UI.
- Beta 3.0: subscription/entitlement presentation; no client-side authority.

Выходные артефакты: Dart/native code, platform capability matrix, device evidence, accessibility and lifecycle tests.

### Agent 3 — Media / Network / RTC Quality
**Назначение:** не назначен; workstream ведётся ChatGPT до отдельной делегации.

Ответственность:
- Opus/H.264/VP8 codec profile;
- WebRTC congestion control;
- TURN/ICE, relay behavior;
- network impairment matrix;
- QoS and telemetry;
- Beta 2.0 SFU capacity and routing.

Дорожная карта:
- Beta 1.0: P2P and coturn, adaptive quality, video-first degradation, audio continuity.
- Beta 2.0: mediasoup SFU, conference load and regional routing.
- Beta 3.0: usage-based capacity/cost reporting.

Выходные артефакты: codec compatibility report, network test plan, TURN/SFU runbooks, metrics and capacity estimates.

### Agent 4 — Cryptography / Application Security
**Назначение:** не назначен; независимый reviewer обязателен до security acceptance.

Ответственность:
- device identity and DTLS fingerprint binding;
- replay/MITM/downgrade defense;
- call key lifecycle;
- Beta 2.0 frame-level E2EE and membership epochs;
- recorder trust exception;
- abuse and privacy review.

Дорожная карта:
- Beta 1.0: peer-authenticated DTLS-SRTP E2EE and fail-closed setup.
- Beta 2.0: SFU-compatible frame E2EE, key rotation, screen-share E2EE, recorder boundary.
- Beta 3.0: entitlement abuse and billing authorization review.

Выходные артефакты: protocol spec, threat model, cryptographic test vectors, independent security review.

### Agent 5 — QA / Platform Acceptance
**Назначение:** не назначен; workstream ведётся ChatGPT до отдельной делегации.

Ответственность:
- test strategy and traceability;
- Android/iOS real-device matrix;
- two-device and multi-device races;
- network impairment;
- codec quality and call continuity;
- regression and exact-SHA evidence.

Дорожная карта:
- Beta 1.0: 1:1, push wake-up, audio/video, interruptions, revoke, weak network.
- Beta 2.0: conference roles, E2EE, screen sharing, recording notice and lifecycle.
- Beta 3.0: concurrency and billing/entitlement race tests.

Выходные артефакты: test matrix, reproducible evidence, exact-SHA acceptance report. Test source presence is not PASS.

### Agent 6 — DevOps / SRE
**Назначение:** не назначен; workstream ведётся ChatGPT до отдельной делегации.

Ответственность:
- self-hosted coturn;
- Beta 2.0 SFU and recorder infrastructure;
- secrets and credential rotation;
- monitoring, alerting, capacity and incident response;
- backups and retention;
- regional networking and cost model.

Дорожная карта:
- Beta 1.0: coturn deployment design, credentials, monitoring and runbook.
- Beta 2.0: SFU cluster, recording storage and failover.
- Beta 3.0: cost attribution and capacity governance.

Выходные артефакты: infrastructure-as-code, deployment/rollback runbooks, dashboards, SLO and incident playbooks.

## Правила работы всех исполнителей

1. Читать AGENTS.md, mandate, WORKING-RULES, main-first integration policy, approved WBS, последний report и continuity docs.
2. Fetch live main and record exact SHA before work.
3. Любая реализация начинается с owner-approved task/contract/acceptance mapping.
4. Не создавать непроверенные API, не обходить auth/device checks.
5. Каждая роль работает в уникальной task branch после разрешения на branch; не писать параллельно в одни файлы.
6. Не менять MLS chats, baseline UI, release gates или тарифы без соответствующего решения.
7. Тесты и проверки привязывать к exact SHA. NOT RUN/BLOCKED нельзя выдавать за PASS.
8. Все результаты, отчёты и handoff сохранять в GitHub.
9. PR остаётся Draft до review и green exact-SHA checks.
10. Не merge product code без отдельного разрешения владельца.

## Передача между ролями

Backend публикует API/AsyncAPI contract прежде, чем Flutter подключает endpoint. Crypto публикует protocol contract до завершения media integration. Media публикует supported codec/device matrix до утверждения default quality. QA утверждает acceptance matrix до объявления готовности. DevOps подтверждает инфраструктурные ограничения до production rollout. CTO принимает интеграцию только после согласования всех контрактов.
