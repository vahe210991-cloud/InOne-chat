# F-01 — Account Identity Root Key: архитектура корня доверия

- Дата: 2026-12-20
- Статус: **CTO-ВЫБРАННАЯ АРХИТЕКТУРНАЯ МОДЕЛЬ / DESIGN ONLY**
- Область: идентичность аккаунта InOne, доверие между устройствами и криптографическая аутентификация устройств Calls Beta 1.0.
- Базовый исходный SHA: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Связанные документы: [ответ на аудит идентичности](CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md), [device-scoped control](CALLS-DEVICE-SCOPED-CONTROL-DESIGN-v1.md), [ADR E2EE Calls](ADR-CALLS-E2EE-SECURITY.md).

> Этот документ выбирает архитектурную модель и границы доверия. Он **не утверждает криптографический алгоритм, wire format или готовность реализации**. Перед production-кодом обязательны независимая криптографическая проверка, точные test vectors и платформенная проверка.

## 1. Решение CTO

Использовать **Account Identity Root Key (AIRK)** с отдельным **Recovery Authority Key (RAK)** и отдельными ключами каждого устройства.

1. AIRK создаётся на первом доверенном устройстве и остаётся только на нём. Закрытый AIRK не копируется на другие устройства и не выгружается в резервную копию.
2. AIRK хранится как аппаратно-защищённый ключ подписи через нативный Android Keystore / iOS Secure Enclave API. Нельзя подменять нативную операцию подписи хранением экспортируемых байтов ключа в generic Keychain/Keystore.
3. RAK создаётся независимо из криптографически случайного секрета восстановления. Пользователь получает резервную мнемоническую фразу. Сервер получает только открытый RAK.
4. Каждое устройство самостоятельно создаёт собственный Device Identity Key (DIK). AIRK подписывает сертификат устройства и версии каталога устройств.
5. Только текущее primary identity device может штатно добавлять/отзывать устройства. Остальные устройства не получают закрытый AIRK и не могут самостоятельно расширять список доверенных устройств.
6. Если primary device потерян, RAK авторизует ротацию AIRK на новом устройстве. Старый закрытый AIRK не восстанавливается и не переносится.
7. Сервер хранит и раздаёт только публичные записи, сертификаты, подписи и контрольные точки. Он не является источником криптографической истины и не может сам назначить новый AIRK или DIK.

**Почему это решение:** оно не размножает главный секрет по всем телефонам, не делает backend доверенным хранителем ключа и оставляет пользователю реальный путь восстановления после потери primary device.

## 2. Иерархия ключей и назначение

| Ключ | Где находится | Назначение | Запрещённое использование |
|---|---|---|---|
| AIRK private | Только primary device, аппаратное хранилище | Подпись сертификатов устройств, каталога и штатной ротации | Не копировать, не синхронизировать, не передавать в Dart/JS, не использовать для MLS |
| RAK private | Только у пользователя в recovery phrase; загружается в память лишь во время recovery | Авторизация аварийной ротации AIRK | Не отправлять серверу, не хранить в backup/cloud, не использовать для обычных звонков |
| DIK private | Только соответствующее устройство, нативное защищённое хранилище | Доказательство владения устройством и подпись call/device statements | Не использовать как MLS, biometric step-up, cleanup или session key |
| AIRK public / RAK public | Публичный identity record | Проверка корневой и recovery-подписи | Не считать полученный от сервера первый ключ автоматически доверенным |

Алгоритм подписи и точная сериализация остаются открытыми до независимого review. Наличие `p256` в текущем Rust crate не является основанием автоматически выбрать P-256.

## 3. Первичная регистрация и bootstrap

На первом доверенном устройстве:

1. Нативный provider создаёт аппаратно-защищённый AIRK. Закрытый материал не покидает системный key provider.
2. Приложение создаёт случайный 256-битный recovery secret и формирует из него версионированную мнемоническую фразу. Точный wordlist, derivation/KDF и encoding фиксируются после криптографического review.
3. Из recovery secret создаётся RAK. Приложение сохраняет только публичный RAK в identity record; recovery secret показывается пользователю один раз.
4. Пользователь подтверждает сохранение фразы повторным вводом контрольных слов. Секрет не попадает в логи, аналитику, crash reports, clipboard history по умолчанию или серверные запросы.
5. Устройство создаёт собственный DIK. AIRK подписывает genesis record и сертификат primary device.
6. Genesis record содержит случайный opaque `identity_subject_id`, публичные AIRK/RAK, root epoch, protocol version и криптографические suite identifiers. Email, телефон, имя, nickname и иные персональные данные в него не включаются.
7. Сервер сохраняет публичную запись и подписанные объекты. Отсутствие записи, ошибка подписи или невозможность безопасно создать AIRK означает видимую ошибку регистрации identity, а не программный fallback на обычный экспортируемый ключ.

Recovery phrase не является паролем аккаунта. Это отдельный высокоэнтропийный секрет восстановления, который пользователь должен хранить офлайн.

## 4. Первое доверие между аккаунтами

Сервер не может надёжно сообщить клиенту, какой AIRK принадлежит собеседнику, если клиент никогда ранее его не проверял: при первом контакте скомпрометированный сервер мог бы подменить публичный ключ.

Поэтому:

- Первый контакт становится **Verified** только после сканирования QR-кода identity fingerprint либо сравнения полного safety number по независимому каналу.
- QR содержит только версию протокола, opaque identity subject и отпечаток публичного AIRK. В нём нет email, телефона, имени, device model или иных персональных данных.
- Без out-of-band проверки контакт остаётся явно **Unverified**. Пользователь может открыть карточку проверки и повторить процедуру позже; UI не скрывается.
- Для Calls E2EE media не включается, пока identity собеседника не подтверждена. Экран и действия звонка остаются видимыми, а пользователь получает точную причину блокировки.
- TOFU допускается только как вспомогательная фиксация непрерывности после первого контакта, но не заменяет первичную проверку и не защищает первый контакт от MITM.

## 5. Подключение нового устройства

1. Новое устройство генерирует собственный DIK и одноразовый enrollment nonce.
2. Primary device передаёт на новое устройство QR bootstrap с публичным AIRK fingerprint и одноразовым pairing context.
3. Новое устройство показывает запрос на подключение с fingerprint DIK, коротким сроком действия и одноразовым nonce. Primary device получает запрос и показывает владельцу подтверждение.
4. Владелец подтверждает добавление на primary device. Одного факта входа, SMS/email-кода или серверной approval-записи недостаточно.
5. AIRK подписывает device certificate, связывающий opaque identity subject, server-assigned opaque device ID, DIK public key, root epoch, назначение ключа, разрешённые capabilities, enrollment nonce и expiry.
6. Сервер проверяет подпись AIRK и proof-of-possession DIK, затем сохраняет сертификат и новую подписанную версию каталога.
7. Новое устройство принимает сертификат только если подпись AIRK совпадает с ключом, полученным при QR bootstrap, nonce не использован, срок не истёк, а root/directory epoch корректны.

Существующий `/approvals` flow может использоваться для доставки запроса и UX, но не является authority: шестизначный код и `pollSecret` не подписывают DIK и не подтверждают AIRK.

Если primary device недоступен, новый телефон не может сам назначить себя доверенным. Пользователь запускает recovery через RAK.

## 6. Каталог устройств и защита от rollback/equivocation

AIRK подписывает каждую полную версию Device Directory. Запись содержит:

- protocol version и root epoch;
- строго возрастающий directory version;
- hash предыдущей версии;
- issue/expiry timestamps;
- полный список активных device certificates и revocation tombstones;
- криптографический hash каталога и domain-separated signature.

Каждый клиент сохраняет в защищённом локальном состоянии максимальные принятые root epoch, directory version и hash.

Клиент обязан отклонить:
- меньшую версию или root epoch;
- ту же версию с другим hash;
- разрыв цепочки previous-hash;
- подпись неизвестного AIRK;
- истёкший каталог;
- сертификат устройства с неверным account subject, purpose, nonce или сроком;
- неизвестную либо неподтверждённую ротацию корня.

**Защита от split-view:** подпись AIRK не позволяет серверу самостоятельно подделать каталог, но скомпрометированный сервер может скрывать новые версии или показывать разные подписанные версии разным клиентам. Для полной защиты F-01 требует append-only transparency log с контрольными точками и независимыми witness-подписями. Сервер InOne не должен быть единственным witness. Клиенты также обмениваются последними checkpoint hashes при установлении доверенных сессий. Топология witness, quorum и протокол consistency proofs должны быть отдельно проверены до реализации.

До появления проверяемой transparency consistency нельзя заявлять абсолютную защиту от split-view. Истёкший или неподтверждённый checkpoint блокирует криптографическую аутентификацию устройства.

## 7. Потеря primary device и восстановление

### Если recovery phrase доступна

1. Пользователь входит в аккаунт на новом устройстве обычным способом. Сессия сама по себе не восстанавливает identity authority.
2. Приложение создаёт новый аппаратно-защищённый AIRK и новый DIK.
3. Пользователь вводит recovery phrase. RAK восстанавливается только в краткоживущей памяти нового устройства.
4. RAK подписывает Root Rotation Statement: старый AIRK fingerprint, новый AIRK public key, следующий root epoch, opaque identity subject, nonce, expiry и reason.
5. Новый AIRK подписывает proof-of-possession и новый genesis/device directory.
6. Проверяется recovery signature по ранее зарегистрированному RAK public key, затем ротация публикуется в transparency log.
7. Пользователь создаёт новую recovery phrase и новый RAK. Старый RAK немедленно считается использованным и отзывается в новом root record.
8. Старый AIRK не переносится и не восстанавливается. Старые устройства требуют повторного enrollment новым primary device.
9. Все контакты получают событие о смене root. До повторной проверки fingerprint/safety number Calls media остаётся fail-closed.

### Если recovery phrase и все доверенные устройства потеряны

Криптографически безопасного способа сохранить прежнюю identity authority больше нет. Пользователь может восстановить доступ к обычному аккаунту по отдельной account recovery policy, но получает **новую криптографическую идентичность**. Контакты должны подтвердить её заново.

Запрещено добавлять скрытый server-admin override, поддержку по email или обычный login как замену RAK: это позволило бы серверу или оператору незаметно захватить идентичность.

## 8. Плановая ротация и отзыв

- Плановая смена primary device: старый AIRK подписывает переход на новый AIRK; новый AIRK подтверждает владение. После подтверждения старый закрытый ключ удаляется из системного хранилища.
- Аварийная смена после потери/компрометации: RAK подписывает переход и увеличивает root epoch. При подозрении на компрометацию старый AIRK не требуется.
- Отзыв обычного устройства: primary device подписывает новую версию каталога с revocation tombstone. Отозванный DIK не может получить новые device/call credentials.
- Если primary device недоступен, отзыв через криптографический контур требует RAK recovery/rotation. Серверная блокировка сессии полезна как оперативная мера, но сама по себе не заменяет подписанный отзыв identity.
- Серверная сессия и криптографическая device identity остаются двумя отдельными уровнями: успешная авторизация не доказывает доверие к DIK.

Для уже установленного P2P-звонка мгновенный отзыв через signaling server невозможен, если peer уже обменивается медиа напрямую. Calls должны использовать короткоживущие device-bound call authorization leases и периодическую проверку актуальности directory/checkpoint. Максимальное время остаточного доступа определяется отдельным threat analysis и физическими тестами; произвольное значение не назначается.

## 9. Границы доверия и защита данных

- Backend хранит только публичные ключи, сертификаты, подписанные каталоги, revocation tombstones и прозрачные контрольные точки.
- Ни AIRK private, ни RAK private, ни DIK private не передаются backend.
- В ключах и сертификатах нет email, телефона, имени, nickname, IP или модели устройства.
- Все identity/device identifiers случайные и opaque; они не выводятся из персональных данных и не являются CUID с вшитой пользовательской информацией.
- Нативные storage aliases должны быть purpose-separated и не раскрывать account/device identifiers.
- AIRK/RAK/DIK полностью отделены от MLS signing keys, MLS group secrets, KeyPackages, biometric step-up key, revoked-device cleanup key, access/refresh tokens, SQLCipher keys и push tokens.
- Private key bytes не пересекают Rust/native trust boundary и не передаются в Dart, Flutter UI, JavaScript, analytics или logs.
- Серверная компрометация может вызвать denial of service и задержку обновления каталога, но не должна позволять подделать подпись AIRK/RAK или создать валидный новый device certificate.

## 10. Логические операции backend (не API-контракт)

Это перечень необходимых операций, а не разрешение изобретать HTTP routes. Реализация допускается только после сверки с canonical Engine B и утверждения версионированного контракта:

- publish/read identity genesis record;
- create/read one-time device enrollment request;
- publish/verify root-signed device certificate;
- publish/read signed directory version and transparency checkpoint;
- publish root rotation and recovery event;
- publish device revocation and short-lived call authorization lease.

Клиент никогда не передаёт серверу device ID как доказательство полномочий. Идентификатор сессии/device, полученный из `authed(req)`, должен оставаться server-resolved.

## 11. Обязательные негативные и adversarial tests

1. Сервер подменяет AIRK при первом pairing: несовпадение QR fingerprint обнаруживается.
2. Подмена DIK public key или device ID после подтверждения: подпись certificate не проходит.
3. Replay enrollment nonce, просроченный запрос и повторная подпись: отклоняются.
4. Сервер возвращает старый directory version: клиент обнаруживает rollback.
5. Сервер показывает тот же version с другим hash: клиент отклоняет equivocation.
6. Нарушена цепочка previous-hash или transparency consistency proof: каталог не принимается.
7. Recovery phrase неверна, повреждена или повторно использована: root rotation не завершается.
8. Сервер пытается зарегистрировать собственный RAK или заменить recovery public key: операция отклоняется.
9. Root rotation с неверным old-root fingerprint, epoch или подписью: отклоняется.
10. Скомпрометированный старый DIK после revocation: не получает новые credentials и не проходит peer verification.
11. Root/RAK/DIK bytes не появляются в Dart, logs, crash reports, network payloads или analytics.
12. Восстановление после потери всех устройств создаёт новую root epoch; старые контакты получают обязательное состояние re-verification.
13. Параллельные enroll/revoke/rotate операции сериализуются; версия каталога не откатывается и не дублируется.
14. Android/iOS capability reporting отличает hardware-backed, hardware-attested (только при реальном доказательстве) и software-backed. Unsupported hardware не маскируется как secure.
15. Утрата/отказ secure storage не приводит к автоматической генерации нового AIRK для существующего identity subject.

## 12. Acceptance gates и порядок реализации

| Порядок | Пакет | Критерий выхода | Статус |
|---:|---|---|---|
| 1 | Независимая криптографическая проверка модели | Письменный review bootstrap, RAK recovery, root rotation, directory, transparency и threat model | BLOCKED / NOT RUN |
| 2 | Crypto suite и wire format | Выбраны после review; byte-level test vectors Rust/backend/Android/iOS | OPEN |
| 3 | Native key providers | Реальные generate/sign/delete APIs, hardware capability evidence, Android/iOS tests | NOT IMPLEMENTED |
| 4 | Genesis и recovery ceremony | Проверенные QR bootstrap, mnemonic, RAK recovery, root rotation | NOT IMPLEMENTED |
| 5 | Device enrollment/directory | Подписанные сертификаты, monotonic versions, transparency consistency, race/replay tests | NOT IMPLEMENTED |
| 6 | Calls integration | DIK certificate + signed call challenge + actual DTLS fingerprint; media gate | NOT IMPLEMENTED |
| 7 | Physical acceptance | Два и более реальных устройства Android/iOS, lost-device, revoke, ICE restart, network failure | NOT RUN |

## 13. Решения, которые остаются открытыми

CTO выбрал структуру полномочий и recovery model. До реализации независимый криптограф должен проверить и зафиксировать:

- signature suite, curve/algorithm и аппаратную совместимость;
- каноническую сериализацию, domain separation и test vectors;
- точную схему генерации/кодирования recovery phrase и derivation;
- transparency log format, witness independence, quorum и consistency proofs;
- directory/checkpoint TTL, clock skew и call authorization lease duration;
- минимальные версии Android/iOS и критерии аппаратной защиты.

До закрытия этих пунктов документ остаётся design-only. Нельзя включать production media, заявлять E2EE Calls или использовать software fallback без явной маркировки capability.

## 14. Следующие задачи

1. Провести независимую криптографическую проверку этой архитектуры и threat model.
2. Зафиксировать crypto suite, serialization и recovery mnemonic derivation только после review.
3. Подготовить API/data contract для genesis, enrollment, directory, rotation и revocation на основе реального Engine B.
4. Реализовать native AIRK/DIK signing providers без экспорта закрытых ключей.
5. Добавить recovery, transparency, replay, rollback, equivocation и concurrent lifecycle tests.
6. После этого подключить Calls challenge и DTLS fingerprint binding.

**Не является результатом этого этапа:** production-код, миграция БД, криптографическое одобрение, независимый аудит, физические тесты или разрешение на merge.
