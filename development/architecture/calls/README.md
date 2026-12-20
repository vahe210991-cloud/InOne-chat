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

- [Calls device-scoped control design v1](CALLS-DEVICE-SCOPED-CONTROL-DESIGN-v1.md) — additive backend plan for caller/callee device binding, atomic first-device Answer, per-device signaling and revocation; not cryptographic peer authentication.

- [Independent device identity review (verbatim)](../../reports/2026-12-19-independent-review-calls-device-identity-v1.md) — owner-uploaded Claude preliminary review, preserved with source SHA-256; not a signed cryptographer report.
- [Device identity review response and revised work plan](CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md) — finding-by-finding disposition, trust-anchor questions and implementation gates; proposal only, not cryptographic approval.

- [F-01 Account Identity Root Key architecture](ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md) — CTO-selected root/recovery/device authority model; design-only pending independent cryptographic review.

- [F-01 Engine B integration design](ACCOUNT-IDENTITY-ENGINE-B-INTEGRATION-DESIGN-v1.md) — source-backed map of existing identity/device storage, approval, revocation and the required backend contract; design-only.


- [F-01 Engine B API contract (OpenAPI draft)](account-identity.openapi.yaml) — proposed REST operations and error/security boundaries; routes are not implemented.
- [F-01 SQL schema contract v0.1](ACCOUNT-IDENTITY-SQL-SCHEMA-CONTRACT-v0.1.md) — logical tables, constraints and transaction boundaries; not executable DDL.

- [F-01 AIRK/RAK independent cryptographic review brief](F-01-AIRK-RAK-INDEPENDENT-CRYPTO-REVIEW-BRIEF-v1.md) — targeted adversarial review request covering root/recovery trust, API/SQL contracts, transparency and Calls DTLS binding; not a review result.
- [F-01 independent review package report](../../reports/2026-12-20-f01-independent-crypto-review-package.md) — preparation status and remaining gates.
