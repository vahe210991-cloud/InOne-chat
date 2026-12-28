## Owner decision — Feed media input/output profile (2026-12-27)

The owner explicitly approved the expanded Feed decoder profile:

- Image inputs: JPEG, PNG, WebP, HEIC and HEIF.
- Video inputs: MP4 containing H.264 or H.265/HEVC video with AAC audio.
- Image limits: 20 MB maximum input.
- Video limits: 100 MB maximum input; 60 seconds maximum duration; maximum 1920×1080 at 30 FPS.
- Image derivatives: WebP preview and thumbnail.
- Video playback derivative: H.264 at up to 720p with AAC audio. H.265 is an accepted input codec, not a required playback codec.
- HEIC/HEIF and H.265 support is decode/transcode support at ingestion. Do not require client-side playback support for HEVC or HEIC.
- Decoder implementation must preserve correct orientation and color handling, including applicable HDR/colour-profile behavior, and must not trust filename extensions or client MIME declarations.
- This approval freezes the product media profile only. It does not approve a decoder image/digest, library versions, production resource ceilings, storage/retention policy, worker deployment, or production activation.
- Keep Feed upload/worker production gates closed until those remaining controls are implemented, pinned, tested and accepted. No default-on flag or test-decoder production use.


## Owner decision — native MLS activation and SMS exclusion (2026-12-27)

- Owner explicitly directed that intentionally disabled in-scope functionality be activated and repaired, while preserving all security/data-integrity guards.
- `INONE_MLS_NATIVE_ENABLED` now defaults to `true` in ordinary Android/iOS builds. Explicit `false` is diagnostic-only. This does not waive SQLCipher, protected platform key storage, durable persistence before ACK, no plaintext/Megolm fallback, recovery, revocation, two-device or physical-device acceptance.
- Calls media must not be activated by removing the current identity gate. It must be replaced by the independently reviewed AIRK/RAK/DIK and signed DTLS transcript protocol, with native call signing and exact per-device authorization.
- SMS is explicitly out of current implementation scope because no production SMS service exists. Keep `INONE_SMS_ENABLED=false`; production configuration now rejects attempts to enable the in-memory sender. When SMS is unavailable, legacy verified-phone recovery must use the verified email recovery path and must not write to the memory SMS outbox.
- Feed publishing is in scope, but the current production decoder/storage/retention acceptance is incomplete. Do not represent a test decoder or placeholder configuration as production-ready. Implement the missing worker/decoder/storage requirements before default activation.
- No production deployment or merge is authorized by this decision. Exact-SHA CI and physical-device acceptance remain required.
# InOne — подтверждённые решения владельца

**Срез:** 2026-11-08 (UTC+3). Новые решения добавлять с датой и ссылкой на обсуждение/PR.

## Новое решение владельца — 2026-12-09

- Владелец разрешил включить `INONE_MLS_NATIVE_ENABLED=true` в отдельной ветке для GitHub Actions/build-проверки без физической установки на устройства.
- Это разрешение относится только к проверочной ветке и не означает приемку Native MLS, готовность Beta 1.0 или разрешение на merge в `main`.
- `main` сохраняет прежнее безопасное значение до отдельного решения после Android/iOS physical-device, two-device, recovery и security acceptance.
- Если native runtime не инициализируется или защищённое хранилище недоступно, сохраняется fail-closed поведение. Plaintext fallback запрещён.

## 1. Продукт и Beta 1.0

- Beta 1.0: Chats, Organizations, Profile, auth/recovery и серверные API для них.
- Tasks, Calendar и Cindy (AI assistant) не входят в Beta 1.0. Это будущие этапы; не включать их в Beta 1.0 navigation/release criteria.
- Пользователь выбирает язык внутри приложения, независимо от языка ОС.
- Первая локализация: Armenian, Russian, English. French, German, Spanish — позже.
- Темы чатов: готовые пресеты и возможность создавать собственные темы. Полный пользовательский редактор можно отложить до beta, но архитектура должна предусматривать расширение.
- В дальнейшем планируются Cindy с выбором AI-модели, обработкой файлов, деловой перепиской, архивом, учётами и финансовыми срезами; задачи/календарь с ролями постановщик/исполнитель/наблюдатель, файлами, комментариями и CRM-номерами. Эти возможности не являются текущей Beta 1.0 scope.

## 2. Идентичность InOne ↔ Propo

Владелец утвердил:
1. InOne не должен зависеть от доступности backend Propo.
2. Общий identity/identifier reservation между платформами.
3. Раздельные доменные данные и application backends InOne и Propo.
4. Расширяемая архитектура.

Ожидаемая модель:
- Независимый Identity Service + authoritative database.
- Регистрация на любой платформе создаёт canonical identity.
- На платформе регистрации account ACTIVE.
- На второй платформе тот же идентификатор резервируется как RESERVED/inactive; другой пользователь не может занять его.
- Outbox/inbox, idempotency, retry и reconciliation обеспечивают eventual provisioning.
- Если backend Propo недоступен, но Identity Service и его БД доступны, InOne может завершить регистрацию и отметить provisioning Propo как pending_sync.
- Если Identity Service/БД недоступны, регистрация должна завершиться retryable 503 (fail closed); нельзя сообщать, что reservation выполнен.
- Не связывать транзакцию регистрации с синхронной доступностью backend другой платформы.

## 3. Визуальная идентичность и дизайн-система

### Иконка приложения — утверждённая спецификация
- Зелёный фон без белой внешней рамки.
- Точное написание wordmark: `InOne` (без пробела и изменения регистра).
- Чёрные жирные соединённые буквы.
- Белая обводка непосредственно вокруг чёрных букв, не вокруг зелёного фона.
- Многослойная стеклянная эстетика; каждый слой должен выглядеть стеклянным.
- Предложить несколько вариантов app icon, сохраняя эту основную концепцию.

### Сохранение UI design system
- Использовать исходный артефакт `InOne-mobile-design-system-curated.html` из общей Library как эталон, а не восстанавливать дизайн по памяти.
- Не менять tokens, цвета, типографику, размеры, компоненты и экраны без проверки исходного артефакта и согласования.
- Сохранить оригинальный файл как immutable reference. Если в GitHub переносится копия, зафиксировать её SHA-256 и происхождение.
- В найденном HTML есть, среди прочего, цветовые значения `#C9F53F`, `#77B72C`, текст `#171A14`, muted `#A6ADA1`; это не исчерпывающая спецификация. Не делать их единственными tokens без полного извлечения файла.

## 4. Безопасность и MLS

- Никакого plaintext fallback для сообщений.
- MLS должен работать через persistent `mobile-mls/mls-client`, не через in-memory demo bridge.
- Access/refresh tokens — memory-only. После открытия MLS Rust — единый владелец refresh rotation; Flutter делегирует refresh и принимает новую пару токенов.
- SQLCipher DB key — в Android Keystore / iOS Keychain; не передавать его в Dart.
- Incoming event ACK разрешён только после durable local message transaction; deduplicate по eventId.
- При отсутствии native plugin, ошибке storage/key mismatch/recovery — send/decrypt должны оставаться отключёнными.
- `INONE_MLS_NATIVE_ENABLED` должен оставаться false до реализации Android/iOS handlers, Rust library packaging, secure key store и device tests.

## 5. Правила изменения решений

- Новое решение владельца имеет приоритет, но должно быть внесено сюда с датой.
- Не считать техническое предложение утверждённым решением, пока владелец явно его не подтвердил.
- Если документ/ветка расходится с этим списком, зафиксировать расхождение и запросить решение; не угадывать.


## 6. Beta 1.0 database boundary — 2026-11-08

- Owner decision: Beta 1.0 launches with an independent InOne database and backend.
- A unified/shared operational database for InOne + Propo is deferred to the next beta release and must not block Beta 1.0.
- Beta 1.0 should retain stable globally unique identifiers, explicit API/event boundaries, and migration-friendly schema design. It must not introduce runtime dependence on Propo.
- See [ADR-011 — Independent InOne database for Beta 1.0](ADR-011-BETA1-INDEPENDENT-DATABASE.md).

## 7. Product split: InOne and InOne Business — 2026-11-13

**Owner decision (approved 2026-11-13, UTC+3):** The product will be delivered as two separate applications with distinct product purposes.

### InOne — personal and social application
- Personal-use product.
- News feed.
- User publications/posts.
- One-to-one chats.
- Groups and group chats.
- Threads.
- Other personal/social communication and community features.

### InOne Business — professional/work application
- Professional work environment.
- Kanban.
- CRM.
- Leads.
- Deals.
- Wallet.
- Flags.
- Other business and operational tools.
- Integration/interoperation with **Propo Seller Account**.

### Product boundary and implementation rules
- Treat InOne and InOne Business as two separate applications/products, not as one application with a single combined navigation.
- Product scope, screen inventory, navigation, release criteria, and UX flows must be classified against the correct application.
- Social/personal capabilities belong to InOne; professional workflow and business-management capabilities belong to InOne Business unless the owner explicitly changes the boundary.
- Propo Seller Account integration is an explicit part of the InOne Business direction.
- This decision establishes the product split. It does **not**, by itself, decide whether the applications share identity, backend services, databases, repositories, infrastructure, or common UI components. Preserve existing approved identity/database/security decisions until a separate technical decision is recorded.
- Existing InOne Beta 1.0 work and approved UI must not be silently rebranded or moved between products. Audit current screens and APIs against this split and propose a migration/classification plan before changing implementation.
- Do not expand InOne Business scope by assuming that every Propo Seller Account capability is already specified; define and version the integration contract separately.


## 8. Free-first growth, monetization and Creator Economy — 2026-11-25

**Owner decision (approved 2026-11-25):** InOne's commercial strategy is based on acquiring and retaining a large active Free audience first, then monetizing optional expansion, creator/business growth tools and commercial transactions. Free is the primary growth tier, not a crippled trial.

### Strategic principles

- Adopt **Free-first + Creator Economy + Business Growth**.
- Keep baseline personal communications, private chats, encryption and core security free.
- Do not use private-message, call or encrypted content for advertising, targeting or commercial profiling.
- Free users must be able to publish, build communities and qualify for creator earning opportunities without first buying a subscription.
- Paid tiers and one-time purchases sell additional capacity, productivity, analytics, promotion and business expansion, not access to baseline privacy or communication.
- Organic distribution must remain meaningful; paid promotion must be disclosed and must not guarantee outcomes.
- Commercial analytics should rely on minimized product events and aggregate usage signals, never private communication content.

### Free personal entitlement hypothesis

- Personal chats free.
- Up to 10 created groups.
- Up to 5 pinned chats.
- Up to 5 stories per day.
- 1 owned channel.
- Publications/posts available.
- Free reading, discovery, channel subscriptions and participation in public communities.

### Free Business starter entitlement hypothesis

- Personal chats free.
- 1 organization.
- Up to 5 internal company chats.
- Up to 2 business stories per day.
- 1 company channel.
- Up to 5 workers with role-based access.
- Up to 10 active Kanban tasks.
- Up to 10 active CRM cards/records.
- Basic contacts and analytics; optional separately paid promotion.

Business capabilities remain within the previously approved **InOne Business** product boundary. This decision does not merge InOne and InOne Business applications.

### Tariffs and price anchors

| Tier | Indicative price | Role |
|---|---:|---|
| Free | $0 | Largest audience and starter usage |
| Plus | $9.99/month | Main mass paid tier |
| Smart | $14.99/month | Advanced creator/professional tier |
| Enterprise | From $60/month per organization | Organization-level tier |

The owner's initial anchors were $10 / $15 / $60. Prices shown above are provisional test anchors, not globally fixed or commercially validated. Initial Enterprise hypothesis: up to 5 included seats, then approximately $6 per additional seat/month, subject to pilot validation. Plus and Smart are personal/creator tiers; Enterprise is organization-level. Free Business is the organization starter tier.

### Optional purchases

Explore one-time or time-limited add-ons for extra stories, channels, pinned chats, group capacity, publication/channel promotion and additional business capacity. Initial hypotheses include +5 stories/day for $0.49, +20 for $1.49, +50 for $2.99, extra channel/30 days for $1.49, +10 pinned chats/30 days for $0.99, publication promotion from $1 and channel promotion from $2. All require demand, unit-economics and user-experience validation.

### Creator Economy

- Paid channel subscriptions and premium content.
- Voluntary creator support/tips.
- Qualified referral rewards based on sustained genuine activity, not raw registrations.
- Clearly labelled sponsored creator placements.
- Professional services marketplace in a later stage.
- Initial commission hypotheses: 10–15% for creator subscriptions/tips; illustrative sponsored placement split 80% creator / 20% platform. Not final promises or contracts.
- Keep non-cash **InOne Points** separate from real-money creator earnings. Real-money payouts require payment, fraud, tax and jurisdictional compliance review.

### Analytics and monetization governance

- Create a future **InOne Growth Intelligence** capability to recommend purchases when measured product usage demonstrates need.
- Compare subscription value with one-time purchase value; frequency-cap offers and measure retention/complaints as well as conversion.
- Measure acquisition, activation, D1/D7/D30 retention, DAU/MAU, content supply, channel growth, Free-to-Plus/Smart conversion, add-on purchases, creator earnings, organizations/seats, CAC, LTV, margins and cost per MAU.
- Any user-mix, conversion, price, commission or revenue-share figure is a scenario assumption until validated by cohorts and pilots.

### Staged rollout

1. Audience foundation: useful Free experience, organic content/community, referrals and retention/cost analytics.
2. First monetization: Plus, Smart, optional add-ons and controlled promotion tests.
3. Creator Economy: paid channels, tips, creator analytics and qualified referrals.
4. Business monetization: Enterprise, seats, CRM/Kanban capacity, integrations and support.
5. Commercial ecosystem: Marketplace, creator sponsorships, APIs and additional services.

### Scope guardrails

This decision is strategic and does not authorize changes to Beta 1.0 code, APIs, database, migrations, approved UI, WBS or release scope. Billing, advertising, promotion, points, wallets, payouts and Marketplace require separate product/technical/legal specifications and explicit implementation approval. Existing identity, MLS, encryption, security and privacy decisions remain unchanged.

Canonical details:
- [ADR-005 — Free-first growth, monetization and Creator Economy](../../development/architecture/ADR-005-FREE-FIRST-MONETIZATION-AND-CREATOR-ECONOMY.md)
- [InOne Monetization & Growth Strategy v2.0](../../development/roadmaps/2026-11-25-inone-monetization-growth-strategy-v2.md)


## 9. InOne Calls release sequence and architecture — 2026-12-01

**Owner decisions (approved 2026-12-01):**

- **Beta 1.0:** voice and video calls 1:1 from individual chats only.
- **Beta 2.0:** separate InOne Conference product with scheduled conferences, invitations and group conferencing.
- **Beta 3.0:** commercial tariffs and paid conference capacity expansion.
- Ordinary group voice/video calls are not implemented in group chats; group communication uses InOne Conference from Beta 2.0.
- Conference capacity counts the organizer.
- Planned total capacities including organizer: Basic 5, Plus 10, Smart 25, Enterprise 50. Paid tiers are not enabled before Beta 3.0.
- Guest/anonymous conference admission is prohibited; all participants must have a registered InOne account.
- Organizer may start conference recording after participants are notified. Applicable legal requirements may require additional consent or prohibit recording; regional policy must fail closed.
- APNs and FCM are permitted only for system wake-up. They must not carry media, keys, SDP, ICE candidates or conversation content.
- Calls use a separate cryptographic lifecycle. Do not modify MLS chat protocol or reuse chat secrets.
- Beta 1.0 targets P2P WebRTC with InOne signaling and self-hosted coturn. SFU is deferred to Beta 2.0 conferences.
- Codec design baseline: Opus audio; negotiate H.264 Constrained Baseline / VP8 video; adapt video bitrate/FPS/resolution before degrading audio; allow audio-only fallback.
- The repository architecture archive is under development/architecture/calls/.

**WBS note:** These decisions establish feature scope and sequence. They do not retroactively change WBS v1.1 weights or percentages. Before implementation, create a versioned owner-approved WBS addendum and acceptance mapping.

## Owner decision — reconcile native MLS rollout gate (2026-12-24)

- The 2026-12-09 authorization to set `INONE_MLS_NATIVE_ENABLED=true` applied to a separate CI/build-validation branch only. It did not authorize a default-enabled production/main build.
- Ordinary builds on `main` must default `INONE_MLS_NATIVE_ENABLED=false` until Android/iOS physical runtime, SQLCipher/Keychain/Keystore persistence and recovery, two-device MLS, revocation/purge and security acceptance are complete.
- CI may opt in explicitly with `--dart-define=INONE_MLS_NATIVE_ENABLED=true` for isolated native compilation/integration investigation. A successful build or CI run is not acceptance and does not authorize release enablement.
- No plaintext or Megolm fallback is permitted. Any missing native runtime or protected-storage failure remains fail-closed.
- This decision reconciles the current source default with the standing mandate and preserves the earlier validation-only authorization; it does not approve merging an enabled-by-default configuration.

## Owner decisions — first-contact block scope and Provider administration (2026-12-24)

### First-contact and blocking policy
- The first message from a user who is not in the recipient's contacts is still delivered. The recipient sees **Accept** and **Block** beside the sender in the conversation header/first-contact UI.
- Accept adds the sender to the recipient's contacts and removes the pending first-contact actions.
- Block prevents direct personal messages and 1:1 voice/video calls between the two users, in both directions, while the block is active.
- Blocking does not change group chats, group membership, group messages, Feed visibility/interactions, discovery/search, organization membership, or any other product behavior. A block is not a global ban and does not silently remove either user from shared groups.
- The server is authoritative: message send, message delivery/notification, call invitation, call answer and signaling authorization must all enforce the active block. Client-side hiding is not sufficient.
- Unblock semantics are not expanded by this decision; implement only if an existing approved contacts contract defines it, otherwise keep it out of scope and request a separate decision.

### Provider configuration belongs to the physical InOne admin panel
- Google and Apple provider configuration must be managed through dedicated, real screens in the InOne platform-administration UI, not by editing source code or asking an operator to change environment variables for routine setup.
- The provider administration screen must show each provider's state: **Test stub (temporary)**, **Configured**, **Disabled**, or **Configuration error**. Any stub must carry a persistent, prominent warning: "TEST STUB — replace with real Google/Apple credentials in the InOne Admin Panel before production."
- Test stubs may support only a clearly marked non-production test flow and synthetic test identities. They must never accept arbitrary tokens, impersonate arbitrary users, or be enabled in production. A successful stub test must not be presented as a real Google/Apple authentication.
- Real credentials must be entered and stored server-side using secret storage/encryption, with masked display, role-gated read/update, audit logging, validation/test action, and no credential values returned to mobile clients or ordinary API responses.
- The admin screen must allow platform owner/admin roles according to a server-enforced permission matrix; the backend remains authoritative. No provider secret or client secret is embedded in Flutter/mobile source or committed to Git.
- Production readiness requires real provider credentials, verified callback/client IDs, provider validation, native Google/Apple SDK callback integration, and end-to-end device testing. The stub is not a release fallback.
- Existing provider audience configuration through environment variables is transitional only. The implementation must migrate its source of truth to an admin-managed backend configuration store without exposing secret values or weakening fail-closed behavior.

## Owner decision — Feed image rendition and HDR policy (2026-12-27)

The owner explicitly approved the following image-processing parameters for Feed:

- Preview: WebP, 2048 px maximum long edge, encoder quality 82.
- Thumbnail: WebP, 512 px maximum long edge, encoder quality 76.
- HDR HEIC/HEIF: tone-map to SDR before producing WebP derivatives. The output must preserve correct orientation and color interpretation; tone mapping must be deterministic and covered by fixture tests.
- Preserve the uploaded original separately in encrypted Feed storage. The original is not a client playback derivative and remains subject to the separately approved storage/retention policy.
- Strip privacy-sensitive metadata from published derivatives, including GPS/location metadata. Do not silently strip the source original's metadata when preserving it; original access remains private and retention-controlled.

This is a product rendition decision only. It does not approve a specific decoder library/version, libvips/FFmpeg build, base image, resource ceilings, storage retention duration, worker image digest, deployment or production activation. Feed remains fail-closed until these are independently implemented and accepted.

## Owner decision — OpenH264 experimental H.264 encoder evaluation (2026-12-27)

- Owner approved OpenH264 as the first experimental H.264 encoder candidate for Feed playback derivatives.
- This authorizes evaluation and comparative benchmarking only. It does not select OpenH264 for production, approve its binary distribution/licensing, authorize libx264 fallback, or enable Feed uploads/worker deployment.
- The initial compatibility target is H.264 Constrained Baseline, Level 3.1 or lower, 8-bit 4:2:0, up to 1280×720 at 30 FPS. The actual output bitstream must be independently inspected; CLI flags alone are not acceptance.
- AAC-LC remains a separate audio encoding step; OpenH264 handles video only.
- A non-shipping libx264 reference build may be used for matched-bitrate quality comparisons only. Any production alternative requires a separate owner decision after technical, security and legal review.
- Canonical experiment plan: `development/reports/2026-12-27-feed-openh264-experiment-plan.md`.
