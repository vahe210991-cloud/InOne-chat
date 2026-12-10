# InOne Calls — архитектурный архив

**Версия:** 1.1-draft  
**Дата:** 2026-12-10  
**Статус:** архитектурная спецификация на основе решений владельца; до реализации требуется техническая верификация  
**Репозиторий:** vahe210991-cloud/InOne-chat  
**Синхронизирован с main:** 3c08114bac5e4d470259ee614a7d7232239cb569
**Исторический исходный снимок compatibility report:** 114e047b400ccbf7b57dfea14cf1fbdd3d068428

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

## DirectConversation V2

Эта архитектура дополняет, но не заменяет Calls ADR и продуктовые границы выше.

1. [DirectConversation V2](DIRECT-CONVERSATION-V2.md) — агрегат, хранилище и границы изоляции.
2. [Native Binding Transport](DIRECT-CONVERSATION-NATIVE-BINDING.md) — приватное разрешение backing binding внутри Rust.
3. [MLS lifecycle routing](DIRECT-CONVERSATION-MLS-LIFECYCLE.md) — Welcome, Commit, inbox/outbox, ACK, sync и восстановление.
4. [Threat model](DIRECT-CONVERSATION-THREATS.md) — угрозы и меры защиты.
5. [Negative test matrix](DIRECT-CONVERSATION-NEGATIVE-TESTS.md) — проверяемые отрицательные сценарии.
6. [Implementation plan](DIRECT-CONVERSATION-IMPLEMENTATION-PLAN.md) — будущие независимые этапы.
7. [Compatibility report](../../reports/2026-12-09-calls-architecture-v2-compatibility.md) — сверка с PR #210 и #232.

Документы DirectConversation описывают целевую архитектуру, а не существующие функции. Реализация, изменение схемы и включение Calls требуют отдельных проверок и разрешений.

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
