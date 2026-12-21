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
10. [Проверенный текущий Engine B API contract и gap register](CALLS-API-CONTRACTS-VERIFIED.md)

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
- WBS v1.1 и её веса не изменены этим архивом. Внутреннее WBS-дополнение Calls Beta 1.0 утверждено владельцем 2026-12-19; см. запись решения ниже.

## Порядок изменения

Новые решения оформляются отдельными ADR или версионированными изменениями. Предложения нельзя выдавать за утверждённые решения. Любая реализация должна сверяться с актуальным main, AGENTS.md, AI-AGENT-MANDATE.md, WORKING-RULES.md и main-first integration policy.


## Текущие versioned proposals — 2026-12-19

- [Calls Beta 1.0 WBS addendum v1](CALLS-WBS-ADDENDUM-PROPOSAL-v1.md) — семь work packages; owner-approved 2026-12-19, внутренний denominator 100%, не изменяет WBS v1.1.
- [Owner approval record](CALLS-WBS-OWNER-APPROVAL-2026-12-19.md) — зафиксированное решение владельца о весах и критериях.
- [Call device identity and DTLS binding protocol proposal v1](CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md) — отдельный call-key lifecycle, signed endpoint binding, mutual transcript confirmation и открытые P0 вопросы; требует независимого cryptographic review.
- [Independent cryptographic review brief v1](CALL-DEVICE-IDENTITY-INDEPENDENT-REVIEW-BRIEF-v1.md) — требования и вопросы независимому аудитору; не является результатом review.
- [WBS/protocol design stage report](../../reports/2026-12-19-calls-wbs-protocol-design-stage.md) — фактический результат и статус приёмки.
- [SDK compatibility and SDP fingerprint-binding spike](../../reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md) — source-based Flutter WebRTC 1.8.0 assessment, 19 parser unit cases and Android native SDP smoke test; native/crypto acceptance remains open.
- [Native call signing provider design v1](CALL-DEVICE-NATIVE-SIGNING-PROVIDER-DESIGN-v1.md) — opaque signing-provider contract for Android Keystore and Apple Secure Enclave; no algorithm selected and not implemented.
