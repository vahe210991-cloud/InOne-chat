# InOne Calls — архитектурный архив

**Версия:** 1.0-draft  
**Дата:** 2026-12-01  
**Статус:** архитектурная спецификация на основе решений владельца; до реализации требуется техническая верификация  
**Репозиторий:** vahe210991-cloud/InOne-chat  
**Проверенный исходный main:** 1f3dc57443967222b7c15b0a3a9e3eb38254c699

## Назначение

Этот каталог является долговременным источником архитектуры звонков InOne. Он фиксирует границы релизов, протоколы, качество медиа, безопасность, push, запись, роли разработки и критерии приёмки. Он не является свидетельством реализованной или проверенной функции.

## Документы

1. [ADR: границы релизов и продуктовые решения](ADR-CALLS-BETA-BOUNDARIES.md)
2. [ADR: кодеки, качество медиа и деградация сети](ADR-CALLS-MEDIA-QUALITY.md)
3. [ADR: E2EE, signaling и жизненный цикл ключей](ADR-CALLS-E2EE-SECURITY.md)
4. [ADR: push и системное пробуждение](ADR-CALLS-PUSH-WAKEUP.md)
5. [ADR: запись конференций](ADR-CALLS-RECORDING.md)
6. [Модель угроз и критерии безопасности](CALLS-THREAT-MODEL.md)
7. [Дорожная карта Beta 1.0 / 2.0 / 3.0](CALLS-ROADMAP.md)
8. [Ролевые workstreams и ответственность](CALLS-AGENT-WORKSTREAMS.md)
9. [Черновые API и signaling-контракты](CALLS-API-CONTRACTS-DRAFT.md)

## Утверждённые продуктовые границы

- **Beta 1.0:** только личные голосовые и видеозвонки 1:1 из индивидуальных чатов.
- **Beta 2.0:** отдельный продукт InOne Conference: расписание, приглашения, групповые конференции, роли, screen sharing и запись по отдельному режиму.
- **Beta 3.0:** тарифы и коммерческое расширение вместимости конференций.
- В групповых чатах не добавляются обычные групповые голосовые/видеозвонки. Вместо них используется InOne Conference, начиная с Beta 2.0.
- Гостевой вход запрещён. Все участники должны иметь зарегистрированный аккаунт InOne.
- APNs/FCM разрешены только как системное пробуждение. Они не являются signaling или media transport.
- MLS обычных чатов не изменяется в рамках Calls.

## Важные ограничения документации

- В проверенном снимке main не обнаружена готовая реализация WebRTC/Calls; это вывод по статическому поиску дерева и исходников, не доказательство отсутствия во всех ветках.
- В mobile/pubspec.yaml на исходном SHA не обнаружена зависимость Flutter WebRTC. Подключение SDK требует отдельного compatibility/security review.
- Существующая push-система сообщений на FCM/FID сохраняется. VoIP PushKit для iOS должен быть отдельным call-specific delivery path и не должен ломать ADR-004.
- Beta 1.0 использует P2P WebRTC и собственный coturn как relay; SFU не требуется для звонков 1:1. Собственный SFU вводится для конференций Beta 2.0.
- WBS v1.1 и её веса не изменены этим архивом. До начала реализации владелец должен утвердить версионированное дополнение WBS, чтобы Calls получили корректные веса и измеримые критерии.

## Порядок изменения

Новые решения оформляются отдельными ADR или версионированными изменениями. Предложения нельзя выдавать за утверждённые решения. Любая реализация должна сверяться с актуальным main, AGENTS.md, AI-AGENT-MANDATE.md, WORKING-RULES.md и main-first integration policy.

## 2026-12-03 — Beta 1.0 architecture preparation (proposal only)

10. [Calls WBS v1.2 proposal](CALLS-WBS-BETA-1.2-PROPOSAL.md) — owner approval required; WBS v1.1 remains unchanged.
11. [Beta 1.0 acceptance matrix](CALLS-ACCEPTANCE-MATRIX-BETA-1.0.md).
12. [Call Identity protocol draft](CALLS-IDENTITY-PROTOCOL-DRAFT.md).
13. [Call Identity threat model](CALLS-IDENTITY-THREAT-MODEL.md).
14. [Call Control REST/API/state machine draft](CALLS-CONTROL-API-DRAFT.md).
15. [Authenticated WebSocket signaling contract](CALLS-WEBSOCKET-SIGNALING-CONTRACT.md).
16. [Push, TURN and WebRTC SDK compatibility plan](CALLS-PLATFORM-PUSH-TURN-SDK-PLAN.md).
17. [Dated preparation report](../../reports/2026-12-03-calls-beta1-architecture-preparation.md).

All documents above are proposals/drafts. They do not authorize production implementation, change WBS v1.1, or claim E2EE/device compatibility as verified.


## 2026-12-03 — Engine B / Flutter source reconciliation

18. [Engine B / Flutter source reconciliation](../../reports/2026-12-03-calls-engine-b-flutter-source-reconciliation.md) — identifies P0 direct-conversation, signaling, identity and revocation blockers. Calls implementation remains blocked pending resolution of the authoritative personal direct-chat model.

The source reconciliation addenda are appended to the Calls Control, Identity, threat model, WebSocket, push/TURN/SDK, acceptance matrix and WBS proposal documents. They are review updates only; no production implementation or E2EE acceptance is claimed.


19. [Personal Direct Conversation foundation ADR proposal](CALLS-DIRECT-CONVERSATION-FOUNDATION-ADR-PROPOSAL.md) — prerequisite domain decision; recommends a separate personal-conversation aggregate with explicit MLS mapping, pending owner/backend/MLS approval.

## 2026-12-03 — Direct Conversation owner decision package

20. [Direct Conversation owner decision pack](CALLS-DIRECT-CONVERSATION-OWNER-DECISION-PACK.md) — source-grounded Option B/C comparison, private MLS backing design, legacy-route isolation matrix, migration/rollout/rollback proposal and owner approval gates DC-01..DC-09. Design only; no production implementation authorized.

The source-grounded refinement is also appended to the [Direct Conversation foundation ADR proposal](CALLS-DIRECT-CONVERSATION-FOUNDATION-ADR-PROPOSAL.md). The non-null organization ownership of current rooms and room-ID coupling across MLS tables make this a cross-cutting backend/MLS change, not a standalone table addition.

## 2026-12-03 — Owner-approved DirectConversation direction

The owner approved Option C: first-class personal DirectConversation aggregate with a private explicit MLS backing mapping. This approves the architectural direction only; production implementation and migration remain gated.

21. [Implementation ADR](CALLS-DIRECT-CONVERSATION-IMPLEMENTATION-ADR.md) — owner-approved direction, aggregate, resolver, lifecycle and invariants.
22. [PostgreSQL specification](CALLS-DIRECT-CONVERSATION-POSTGRESQL-SPEC.md) — proposed DDL, pair uniqueness, typed MLS mapping and migration 0036.
23. [REST API and route isolation specification](CALLS-DIRECT-CONVERSATION-API-SPEC.md) — conversation-scoped API, MLS routes and group-only legacy guards.
24. [MLS lifecycle and device protocol](CALLS-DIRECT-CONVERSATION-MLS-LIFECYCLE.md) — bootstrap, KeyPackage/Commit/Welcome, device enrollment and revocation.
25. [Migration, rollout and rollback plan](CALLS-DIRECT-CONVERSATION-MIGRATION-PLAN.md).
26. [Room-ID consumer inventory](CALLS-DIRECT-CONVERSATION-ROOM-ID-CONSUMER-INVENTORY.md) — initial Engine B route/store inventory; DC-07 remains open pending full repository, Flutter, sync and push trace.

The original B/C selection gates are superseded: DC-01 and DC-02 are APPROVED; DC-03 is approved in principle. Contact/block/call eligibility, closure/recovery semantics, full route inventory, migration rehearsal and independent security review remain pending.


## 2026-12-03 — DirectConversation consumer audit stage 1

27. [Repository consumer audit — stage 1](../../reports/2026-12-03-calls-direct-conversation-consumer-audit-stage1.md) — read-only trace of Flutter/Rust room-ID contracts, sync/inbox, push, files and revocation. DC-07 remains open; no implementation or tests.


## 2026-12-03 — DirectConversation consumer audit stage 2

28. [Repository consumer audit — stage 2](../../reports/2026-12-03-calls-direct-conversation-consumer-audit-stage2.md) — canonical Rust MLS lifecycle review, DirectConversation ID leakage paths in rooms list/sync/FCM, file/claim isolation and atomic revoke scheduling. DC-04 partially verified; DC-07 remains open.


## 2026-12-03 — DirectConversation consumer audit stage 3

29. [Repository consumer audit — stage 3](../../reports/2026-12-03-calls-direct-conversation-consumer-audit-stage3.md) — confirms the Flutter offline-restoration backing-ID leak, documents current Engine B cleanup/retention and account-deletion gaps, and adds the consolidated negative route/test matrix. DC-06/DC-07 remain open; no implementation or tests.


## 2026-12-03 — DirectConversation legacy route inventory stage 4

30. [Legacy route inventory — stage 4](../../reports/2026-12-03-calls-direct-conversation-route-inventory-stage4.md) — enumerates exact generic Engine B room, MLS and file/object route handlers with required `direct_internal` rejection and native-only MLS transport constraints. DC-07 remains open; source-only inventory, no tests.


## 2026-12-03 — DirectConversation operational audit stage 5

31. [Operational, backup and native-boundary audit — stage 5](../../reports/2026-12-03-calls-direct-conversation-operational-boundary-audit-stage5.md) — confirms raw MLS room IDs cross the Rust↔Dart FFI boundary, generic push routes expose `roomId`, backups are not encrypted by default and DB/files snapshots are non-atomic. DC-07 remains open; no implementation or tests.


## 2026-12-03 — DirectConversation operational and CI/privacy audit stage 6

32. [Operational and CI/privacy audit — stage 6](../../reports/2026-12-03-calls-direct-conversation-operational-boundary-audit-stage6.md) — audits GitHub Actions logs/artifacts, backup/deployment evidence, support/export and crash/telemetry inventory, exact-SHA CI findings and the required Rust↔Dart FFI v2 contract. DC-07 remains OPEN; no production implementation or dependency changes.
