// ============================================================================
// Канонический HTTP backend InOne. В production состояние хранится в PostgreSQL;
// Email Delivery подключается через durable mailer, тестовый fallback остаётся in-memory.
//
// Что проверяется здесь:
//  - вход по паролю; токен привязан к устройству;
//  - вход с нового устройства подтверждается кодом с существующего устройства;
//  - PIN: хранится хэшем с секретным перцем, блокируется после неверных попыток;
//  - отключение устройства: его токены и ключи перестают работать;
//  - восстановление после кражи: код на почте, задержка 48 часов,
//    отмена с любого устройства, PIN (если задан), отключение всех устройств;
//  - в беседах принимаются только зашифрованные события.
// ============================================================================
import { parseKeyPackages, parseCommitRequest, parseApplicationRequest, MLS_UNUSED_MAX } from './mls-rules.js';
import { readPrivateMessageHeader } from './mls-wire.js';
import { normalizeRoomName } from './room-names.js';
import { hashPassword, checkPassword, MIN_PASSWORD_LENGTH, newUserId } from './account-rules.js';
import { ALLOWED_CONTENT_TYPES, MAX_STICKERS_PER_GROUP, assetMatchesVisibility, assetVisibleTo, createAssetId, validateAppearance, validateAssetUpload } from './group-appearance.js';
import QRCode from 'qrcode';
import { createInviteId, createInviteToken, hashInviteToken, inviteUsable, validateInviteOptions } from './room-rules.js';
import { deleteWindowClosed, editWindowClosed, readByOthers, validateRoomSettings } from './room-rules.js';
import { MESSAGE_KINDS, effectiveCapabilities, hasCapability, normalizeCapabilities } from './room-permissions.js';
import { createFsObjectStore, createMemoryObjectStore } from './object-store.js';
import { effectiveFlags, publicFlags, validateFlag } from './flags.js';
import http from 'node:http';
import { isIP } from 'node:net';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { readFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual, createPublicKey, createVerify } from 'node:crypto';
import { createMemoryStore } from './store-memory.js';
import { LOGIN_POLICY } from './login-throttle.js';
import { windowOpen, requestCode, confirmLink, checkCode, completeRecovery, cancelWindow, issueIdentity, checkIdentity, closeWindowIfDue } from './recovery-rules.js';
import { createMemorySms } from './sms.js';
import { isPhone, requestPhoneCode, checkPhoneCode } from './phone-rules.js';
import { normalizePhone } from './phone-international.js';
import { DEFAULT_RATE_LIMITS } from './rate-limit.js';
import { createFeedUploadIntake } from './feed-upload-intake.js';
import { normalizeEmail, isEmail, validateNickname } from './identity-rules.js';
import { requestEmailCode, checkEmailCode, useEmailToken } from './email-code-rules.js';
import { createProviderVerifier, fetchProviderKeys } from './provider-auth.js';
import { renderEmailTemplate } from './email-templates.js';
import { createContactCardRuntime } from './contact-card/runtime.js';

export const RECOVERY_DELAY_MS = 48 * 60 * 60 * 1000;
// POST, разрешённые в окне восстановления: чтение чужих ключей и отмена (право отмены проверяет маршрут, D8).
const WINDOW_POST_OK = new Set(['/keys/query', '/recovery/cancel']);
export const APPROVAL_TTL_MS = 10 * 60 * 1000;
export const MAX_APPROVAL_CODE_ATTEMPTS = 3;
export const MAX_PENDING_APPROVALS = 3;
export const FREE_PIN_ATTEMPTS = 5;
export const TO_DEVICE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // недоставленная очередь хранится не дольше 30 дней (спецификация)
const MAX_TO_DEVICE_RECIPIENTS = 100;
const MAX_TO_DEVICE_MESSAGES = 200;
const MAX_TO_DEVICE_ITEM_BYTES = 256 * 1024;
const MAX_TO_DEVICE_TOTAL_BYTES = 1024 * 1024;
const MAX_TO_DEVICE_QUEUE = 500;
const SEND_DEDUP_MS = 7 * 24 * 60 * 60 * 1000;             // повтор отправки с тем же номером считается дублем 7 дней
const MAX_LOCK_MS = 24 * 60 * 60 * 1000;
const EMAIL_LOCALES = new Set(['hy', 'ru', 'en']);
const resolveEmailLocale = (value) => value === undefined ? 'hy' : EMAIL_LOCALES.has(value) ? value : null;

const sha = (v) => createHash('sha256').update(v).digest('hex');
const mlsCommitFingerprint = (roomId, senderId, deviceId, request) => {
  const welcomes = request.welcomes
    .map((w) => ({ userId: w.userId, deviceId: w.deviceId, welcome: w.welcome.toString('base64') }))
    .sort((a, b) => a.userId.localeCompare(b.userId) || a.deviceId.localeCompare(b.deviceId) || a.welcome.localeCompare(b.welcome));
  return sha(JSON.stringify({
    version: 1, roomId, senderId, deviceId,
    clientOperationId: request.clientOperationId,
    keyPackageClaimId: request.keyPackageClaimId,
    joinRequestUserId: request.joinRequestUserId,
    epoch: request.epoch,
    commit: request.commit.toString('base64'),
    changes: {
      adds: [...request.changes.adds].sort(),
      removes: [...request.changes.removes].sort(),
      removeDevices: [...request.changes.removeDevices].sort(),
    },
    welcomes,
  }));
};
/** Ключевой хэш (HMAC с секретным перцем). Без перца значение из базы не проверить и не подобрать (C-08). */
const keyedHash = (pepper, label, value) => createHmac('sha256', pepper).update(`${label}|${value}`).digest('hex');
const sameHex = (a, b) => {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
};
const DOCUMENT_TYPES = new Map([
  ['application/pdf', (bytes) => bytes.subarray(0, 5).toString('ascii') === '%PDF-'],
  ['image/jpeg', (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff],
  ['image/png', (bytes) => bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['application/octet-stream', () => true],
]);

function normalizeDocumentMetadata(filename, mimeType, bytes) {
  const rawName = typeof filename === 'string' ? filename.normalize('NFC').replace(/\\/g, '/') : 'document.bin';
  const safeName = rawName.split('/').at(-1).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!safeName || safeName === '.' || safeName === '..' || Buffer.byteLength(safeName, 'utf8') > 180) return null;
  const type = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : 'application/octet-stream';
  const verify = DOCUMENT_TYPES.get(type);
  if (!verify || !verify(bytes)) return null;
  return { filename: safeName, mimeType: type };
}

const normalizeProxyIp = (value) => String(value).trim().toLowerCase().replace(/^::ffff:/, '');
const SAFE_REQUEST_LOG_ROOTS = new Set([
  'account', 'admin', 'appearance', 'assets', 'auth', 'backup', 'biometric',
  'config', 'contact-cards', 'contacts', 'devices', 'email', 'flags', 'groups', 'healthz', 'invites',
  'keys', 'login', 'logout', 'mls', 'objects', 'operator', 'org-requests',
  'orgs', 'phone', 'profile', 'push', 'readyz', 'recovery', 'register',
  'rooms', 'search', 'sendToDevice', 'stickers', 'sync', 'token', 'users',
]);
const SAFE_LOG_SECOND_SEGMENTS = {
  account: new Set(['email', 'phone', 'providers', 'biometric']),
  auth: new Set(['login', 'nonce', 'provider']),
  token: new Set(['refresh']),
  users: new Set(['search']),
};
function safeRequestLogPath(pathname) {
  const parts = String(pathname || '').split('/').filter(Boolean);
  const first = parts[0] || '';
  if (!SAFE_REQUEST_LOG_ROOTS.has(first)) return '/__other__';
  if (parts.length > 1 && SAFE_LOG_SECOND_SEGMENTS[first]?.has(parts[1])) return `/${first}/${parts[1]}`;
  return `/${first}`;
}

function contentDispositionAttachment(filename) {
  const fallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/[\\\";]/g, '_');
  const encoded = encodeURIComponent(filename).replace(/[!'()*]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase());
  return "attachment; filename=\"" + fallback + "\"; filename*=UTF-8''" + encoded;
}

/** Длительность блокировки PIN: 1, 2, 4… минуты, не больше суток. */
export function lockDurationMs(attempt) {
  const steps = Math.max(0, attempt - FREE_PIN_ATTEMPTS);
  return Math.min(MAX_LOCK_MS, 60_000 * 2 ** Math.min(steps, 20));
}

/** Слабый PIN не принимается. Логика та же, что в основном проекте (pin-lock.service.ts). */
export function weakPinReason(pin) {
  if (!/^\d+$/.test(pin)) return 'PIN must contain digits only';
  if (pin.length < 6 || pin.length > 12) return 'PIN must be 6-12 digits';
  if (/^(\d)\1+$/.test(pin)) return 'PIN is too simple (one repeated digit)';
  const d = [...pin].map(Number);
  const step = d[1] - d[0];
  if ((step === 1 || step === -1) && d.every((x, i) => i === 0 || x - d[i - 1] === step)) {
    return 'PIN is too simple (a straight run of digits)';
  }
  for (let size = 2; size <= pin.length / 2; size++) {
    if (pin.length % size === 0 && pin === pin.slice(0, size).repeat(pin.length / size)) {
      return 'PIN is too simple (a repeating pattern)';
    }
  }
  return null;
}





// Фиктивный хэш для неизвестных логинов: проверка занимает то же время, что и для настоящих (C-04).
const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(16).toString('hex'));

// PIN: сначала HMAC с секретным перцем (он лежит в окружении, не в базе), потом scrypt.
// Так утёкшая база сама по себе не позволяет перебрать PIN.
const pepperedPin = (pepper, pin) => createHmac('sha256', pepper).update(pin).digest();
function hashPin(pepper, pin) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}$${scryptSync(pepperedPin(pepper, pin), salt, 32).toString('base64')}`;
}
function checkPin(pepper, pin, stored) {
  const [saltB64, hashB64] = stored.split('$');
  const expected = Buffer.from(hashB64, 'base64');
  const actual = scryptSync(pepperedPin(pepper, pin), Buffer.from(saltB64, 'base64'), 32);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

// Страница подтверждения восстановления: открытие ссылки ничего не меняет, подтверждает только кнопка (POST).
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const htmlPage = (title, bodyHtml) =>
  `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><h1>${escapeHtml(title)}</h1>${bodyHtml}</body></html>`;

// Тестовый экран (шаг 5.9): только при testUi, только файлы из списка; в продакшене выключен.
const TEST_UI_FILES = {
  'orgs.html': { dir: 'client-test-ui', name: 'orgs.html', type: 'text/html; charset=utf-8' },
  'org-picker.mjs': { dir: 'client-test-ui', name: 'org-picker.mjs', type: 'text/javascript; charset=utf-8' },
  'auth/index.html': { dir: 'client-screens', name: 'auth/index.html', type: 'text/html; charset=utf-8' },
  'auth/screens.mjs': { dir: 'client-screens', name: 'auth/screens.mjs', type: 'text/javascript; charset=utf-8' },
  'auth/flow.mjs': { dir: 'client-screens', name: 'auth/flow.mjs', type: 'text/javascript; charset=utf-8' },
  'common/api.mjs': { dir: 'client-screens', name: 'common/api.mjs', type: 'text/javascript; charset=utf-8' },
  'common/state.mjs': { dir: 'client-screens', name: 'common/state.mjs', type: 'text/javascript; charset=utf-8' },
  'common/device.mjs': { dir: 'client-screens', name: 'common/device.mjs', type: 'text/javascript; charset=utf-8' },
};
export function createServer({ pinPepper, mailer: externalMailer, store, feedJobStore = null, feedObjectStore = null, feedOutputStore = null, feedPostStore = null, feedPostEditingEnabled = true, feedUploadEnabled = false, feedStorageMaxBytes = null, feedStorageMinFreeBytes = null, trustProxy = false, trustedProxyIps = [], sms, requirePhone = false, registrationMode = 'verified', sessionTtl = {}, objectStore, objectSecret = randomBytes(32).toString('hex'), filesDir = null, quotaBytes = null, pushDelivery = null, docsSecret = null, defaultOrgAutoJoin = false, testUi = false, providers = {}, providerKeysSource = null, publicUrl = 'https://inone.test', rateLimits = {}, bodyLimit = 4 * 1024 * 1024, documentBodyLimit = 7 * 1024 * 1024, logger = null, wireLogLimit = 2000, smsEnabled = true, phoneBlockedCountries = [], phoneAllowedCountries = [], devEmailCode = '', contactCardPool = null, contactCardEnabled = false, providerTestStubEnabled = false, providerConfigService = null, production = false, nodeEnv = 'development' } = {}) {
  // Аккаунты и PIN: в базе (store.js) или в памяти по умолчанию (store-memory.js).
  const storage = store ?? createMemoryStore({ pinPepper });
  // SMS-поставщик подключается снаружи; по умолчанию сообщения складываются в список (для тестов).
  const smsSender = sms ?? createMemorySms();
  // Лимиты запросов (D5): регистрация с адреса, восстановление с адреса, SMS на один номер. Окна хранятся в базе.
  const limitTable = { ...DEFAULT_RATE_LIMITS, ...rateLimits };
  const checkRate = async (name, key) => {
    let allowed = true;
    let retryAt = null;
    for (const { windowMs, limit } of limitTable[name]) {
      const hit = await storage.rateHit(`${name}|${key}|${windowMs}`, now(), windowMs, limit);
      if (!hit.allowed) {
        allowed = false;
        retryAt = retryAt === null ? hit.retryAt : Math.max(retryAt, hit.retryAt);
      }
    }
    return { allowed, retryAt };
  };
  // X-Forwarded-For доверяется только от непосредственного peer из явного allowlist.
  // Цепочка обходится справа налево: первый недоверенный адрес считается клиентом.
  const trustedProxySet = new Set(trustedProxyIps.map(normalizeProxyIp).filter((ip) => isIP(ip) !== 0));
  const clientIp = (req) => {
    const remote = normalizeProxyIp(req.socket.remoteAddress || 'unknown');
    if (!trustProxy || !trustedProxySet.has(remote)) return remote;
    const raw = req.headers['x-forwarded-for'];
    if (typeof raw !== 'string' || raw.length > 2048) return remote;
    const chain = raw.split(',').map(normalizeProxyIp);
    if (!chain.length || chain.some((ip) => isIP(ip) === 0)) return remote;
    let candidate = remote;
    for (let i = chain.length - 1; i >= 0 && trustedProxySet.has(candidate); i -= 1) candidate = chain[i];
    return candidate;
  };
  const enforceCallRate = async (res, req, d, deviceLimit, addressLimit) => {
    const device = await checkRate(deviceLimit, key(d.userId, d.deviceId));
    if (!device.allowed) {
      send(res, 429, { error: 'call request rate limit exceeded for this device', code: 'call_device_rate_limited', retryAt: new Date(device.retryAt).toISOString() });
      return true;
    }
    const address = await checkRate(addressLimit, clientIp(req));
    if (!address.allowed) {
      send(res, 429, { error: 'call request rate limit exceeded for this IP address', code: 'call_ip_rate_limited', retryAt: new Date(address.retryAt).toISOString() });
      return true;
    }
    return false;
  };
  if (production && providerTestStubEnabled) {
    throw new Error('Provider TEST_STUB mode is forbidden in production');
  }
  if (providerTestStubEnabled && !['development', 'test'].includes(nodeEnv)) {
    throw new Error('Provider TEST_STUB mode is allowed only in development or test');
  }
  if (!pinPepper || pinPepper.length < 32) {
    // Без перца сервер не запускается: иначе PIN легко перебрать после утечки базы.
    throw new Error('PIN_PEPPER обязателен и не короче 32 символов');
  }

  let offset = 0;                                  // сдвиг часов для тестов
  // Правило App Store 4.8: если предложен вход через Google, обязателен и Sign in with Apple.
  if (providers.google?.clientIds?.length && !providers.apple?.clientIds?.length) {
    throw new Error('Sign in with Apple must be enabled together with Google sign-in (App Store guideline 4.8)');
  }
  const verifyProviderToken = createProviderVerifier({
    providers,
    keysSource: providerKeysSource ?? fetchProviderKeys,
    nowMs: () => now(),
  });
  const now = () => Date.now() + offset;
  // Stable, environment-scoped synthetic identities are derived with a domain-separated HMAC.
  // Callers cannot choose subject/email; the server-only PIN pepper never leaves this process.
  // This route is unreachable unless the runtime config explicitly enables non-production TEST_STUB mode.
  const providerTestStubIdentities = providerTestStubEnabled === true
    ? Object.fromEntries(['google', 'apple'].map((provider) => {
      const id = createHmac('sha256', pinPepper)
        .update(`inone-provider-test-stub-v1|${publicUrl}|${provider}`)
        .digest('hex');
      return [provider, {
        provider,
        sub: `inone-test-stub:${provider}:${id}`,
        email: `${provider}-${id}@test.invalid`,
        relay: false,
      }];
    }))
    : null;
  const contactCardRuntime = contactCardEnabled === true
    ? createContactCardRuntime({ enabled: true, pool: contactCardPool, storage, publicUrl, pinPepper, now: () => Date.now() + offset })
    : null;

  const outbox = [];               // письма (в продакшене — почтовый сервис)
  const wireLog = [];              // что пришло на сервер, с замазанными секретами
  let pinChecks = 0;               // сколько раз реально проверяли PIN (для теста перебора)

  const key = (u, d) => `${u}|${d}`;
  const callFailure = (res, reason) => {
    const status = reason === 'not_found' ? 404 : reason === 'invalid_role' ? 403 : reason === 'signal_limit' ? 429 : reason === 'inactive_device' ? 401 : 409;
    const code = ({ idempotency_conflict: 'call_idempotency_conflict' })[reason] ?? `call_${reason}`;
    return send(res, status, { error: reason, code });
  };
  const send = (res, status, obj) => {
    res.writeHead(status, { 'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    res.end(JSON.stringify(obj));
  };
  // Устройства лежат в хранилище. Сервер не знает, с каким устройством какой собеседник общается,
  // поэтому сообщает всем активным устройствам, что список устройств изменился.
  const markChanged = async (userId) => {
    for (const rec of await storage.activeDevices()) {
      await storage.enqueue(key(rec.userId, rec.deviceId), 'device_list', { userId }, userId, now() + TO_DEVICE_TTL_MS);
    }
  };
  const markRoomChanged = async (roomId, userIds) => {
    for (const rec of await storage.activeDevices()) {
      if (userIds.includes(rec.userId)) await storage.enqueue(key(rec.userId, rec.deviceId), 'room', { roomId }, roomId, now() + TO_DEVICE_TTL_MS);
    }
  };
  const alertDevices = async (userId, content) => {
    for (const rec of await storage.devicesOfUser(userId)) {
      if (!rec.revoked) await storage.enqueue(key(rec.userId, rec.deviceId), 'security', { body: content }, null, now() + TO_DEVICE_TTL_MS);
    }
  };
  // SMTP/queue подключается снаружи. Тестовый транспорт хранит письма только в памяти.
  const mailer = externalMailer ?? { send: async ({ to, subject, text, html, templateId, locale }) => { outbox.push({ to, subject, text, html, templateId, locale }); } };
  const mailTo = (to, subject, text, idempotencyKey = null, templateId = null, variables = {}, locale, transactionClient = null) => {
    if (!templateId) throw new Error('email templateId is required');
    if (locale === undefined) throw new Error('email locale is required');
    const resolvedLocale = resolveEmailLocale(locale);
    if (!resolvedLocale) throw new Error('email locale must be hy, ru or en');
    const rendered = renderEmailTemplate(templateId, variables, resolvedLocale);
    const key = idempotencyKey ?? createHash('sha256')
      .update(`${to}\\0${rendered.subject}\\0${rendered.text}\\0${rendered.html}\\0${rendered.templateVersion}\\0${Math.floor(now() / 300_000)}`)
      .digest('hex');
    const message = { to, subject: rendered.subject, text: rendered.text, html: rendered.html, idempotencyKey: key, templateId, variables, locale: resolvedLocale };
    if (transactionClient && typeof mailer.sendInTransaction === 'function') return mailer.sendInTransaction(transactionClient, message);
    return mailer.send(message);
  };
  // Каждый адрес — отдельная delivery. В transaction callback получатели передаются заранее,
  // чтобы не занимать дополнительные pool connections поверх открытой транзакции.
  const mailToRecipients = async (recipients, subject, text, templateId = null, variables = {}, transactionClient = null, locale) => {
    if (locale === undefined) throw new Error('email locale is required');
    const resolvedLocale = resolveEmailLocale(locale);
    if (!resolvedLocale) throw new Error('email locale must be hy, ru or en');
    const uniqueRecipients = [...new Set(recipients.filter(Boolean))];
    const results = await Promise.allSettled(uniqueRecipients.map((recipient) => mailTo(recipient, subject, text, null, templateId, variables, resolvedLocale, transactionClient)));
    const failures = results.filter((result) => result.status === 'rejected');
    if (failures.length) {
      const error = new AggregateError(failures.map((result) => result.reason), 'one or more email deliveries could not be queued');
      if (failures.every((result) => result.reason?.code === 'EMAIL_QUEUE_UNAVAILABLE')) error.code = 'EMAIL_QUEUE_UNAVAILABLE';
      throw error;
    }
  };
  const mail = async (userId, subject, text, templateId = null, variables = {}, transactionClient = null, localeOverride = null) => {
    const profile = await storage.profileGet(userId);
    const backup = await storage.backupEmailGet(userId);
    return mailToRecipients([profile?.email ?? userId, backup?.email], subject, text, templateId, variables, transactionClient, localeOverride ?? profile?.locale ?? 'hy');
  };
  const revokeDevice = async (rec) => {
    const deviceKey = key(rec.userId, rec.deviceId);
    const endedCalls = await storage.revokeDevice(deviceKey, now());
    for (const call of endedCalls ?? []) {
      await notifyCallDevices(call, 'ended');
      await recordCallActivity(call, 'call_ended', 'Audio call ended', 'An audio call ended after a device was revoked');
    }
    await storage.deletePushToken(deviceKey);
    // Отозванное устройство больше не выдаётся как получатель ключевых пакетов и приветствий.
    await storage.mlsDropDevicePackages(rec.userId, rec.deviceId);
    await storage.mlsRecordDeviceRemovals(rec.userId, rec.deviceId, now());
  };
  // Код восстановления хранится только как ключевой хэш; сам код есть лишь в письме (C-08).
  const recoveryCodeHash = (userId, code) => keyedHash(pinPepper, `recovery:${userId}`, code);
  const phoneCodeHash = (userId, code) => keyedHash(pinPepper, `phone:${userId}`, code);
  const recoveryLinkHash = (userId, token) => keyedHash(pinPepper, `recovery-link:${userId}`, token);
  const recoveryCancelHash = (userId, code) => keyedHash(pinPepper, `recovery-cancel:${userId}`, code);
  // Почтовые коды регистрации хранятся только как ключевые хэши; сам код есть лишь в письме.
  const emailCodeHash = (email, code) => keyedHash(pinPepper, `email-code:${email}`, code);
  const emailTokenHash = (email, token) => keyedHash(pinPepper, `email-token:${email}`, token);
  // Внутренний идентификатор аккаунта случайный и непубличный: почта и никнейм его не содержат.
  // Подтверждение действий над провайдерами (этап 2, решения владельца): пока пароль активен — пароль;
  // после привязки Google или Apple пароль отключён полностью — подтверждение кодом с почты, привязанным к действию.
  const STEPUP_ACTIONS = ['link-provider', 'remove-provider', 'set-backup-email', 'remove-backup-email', 'enable-biometric', 'disable-biometric', 'enroll-cleanup-key', 'manage-platform-providers'];
  const stepupKey = (userId) => `stepup|${userId}`;
  const stepupCodeHash = (userId, action, code) => keyedHash(pinPepper, `stepup-code:${userId}:${action}`, code);
  const stepupTokenHash = (userId, action, token) => keyedHash(pinPepper, `stepup-token:${userId}:${action}`, token);
  // Пароль принимается, только пока аккаунт не привязан к внешнему провайдеру.
  const passwordSignInAllowed = async (userId) => (await storage.providerLinksOf(userId)).length === 0;
  const verifyStepUp = async (userId, action, body, deviceId = null) => {
    // Биометрический грант (этап 2б): одноразовый, только для своего действия и своего устройства.
    if (typeof body.bioGrant === 'string' && body.bioGrant !== '') {
      return (await consumeBioGrant(userId, action, body.bioGrant, deviceId)) ? { ok: true } : { ok: false, status: 403, error: 'biometric confirmation invalid' };
    }
    if (await passwordSignInAllowed(userId)) {
      const stored = await storage.accountHash(userId);
      if (typeof body.password === 'string' && checkPassword(body.password, stored)) return { ok: true };
      return { ok: false, status: 403, error: 'password required' };
    }
    const token = typeof body.stepupToken === 'string' ? body.stepupToken : '';
    if (token === '') return { ok: false, status: 403, error: 'email confirmation required' };
    const used = await storage.emailCodeUpdate(stepupKey(userId), (e) => {
      const out = useEmailToken(e, {
        nowMs: now(),
        tokenOk: !!e.tokenHash && sameHex(stepupTokenHash(userId, action, token), e.tokenHash),
      });
      return { next: out.next, result: out.outcome };
    });
    if (used === 'ok') return { ok: true };
    if (used === 'expired') return { ok: false, status: 410, error: 'confirmation expired' };
    return { ok: false, status: 403, error: 'confirmation invalid' };
  };
  // Отложенный вход (решение владельца): аккаунт без активных устройств, только почта — 48 часов;
  // аккаунт с привязкой Google или Apple — сразу.
  const DEVICE_WAIT_MS = 48 * 60 * 60 * 1000;
  const deviceWaitCodeHash = (userId, deviceId, code) => keyedHash(pinPepper, `device-wait:${userId}:${deviceId}`, code);
  // Запасная почта (решение владельца): необязательна; коды подтверждения действий идут на неё, если она задана.
  const backupKey = (userId, email) => `backup|${userId}|${email}`;
  const backupCodeHash = (userId, email, code) => keyedHash(pinPepper, `backup-code:${userId}:${email}`, code);
  const confirmationEmail = async (userId) => {
    const backup = await storage.backupEmailGet(userId);
    if (backup) return backup.email;
    return (await storage.profileGet(userId))?.email ?? userId;
  };
  // Биометрическое подтверждение (этап 2б, решение владельца): ключ устройства защищён биометрией на устройстве;
  // сервер хранит только открытый ключ и проверяет подпись на одноразовом вызове.
  const BIO_ACTIONS = ['link-provider', 'remove-provider', 'set-backup-email', 'remove-backup-email', 'approve-device', 'enable-biometric', 'disable-biometric'];
  const bioMessage = (userId, deviceId, action, nonce) => `inone-stepup-v1|${userId}|${deviceId}|${action}|${nonce}`;
  const verifyBioSignature = (jwk, message, signatureB64) => {
    try {
      return createVerify('SHA256').update(message).verify({ key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'der' }, Buffer.from(signatureB64, 'base64url'));
    } catch {
      return false;
    }
  };
  const CLEANUP_CHALLENGE_TTL_MS = 60_000;
  const cleanupChallengeMessage = ({ purpose, keyId, deviceKey, operationId, nonce, issuedAt, expiresAt }) =>
    JSON.stringify(['inone-org-purge-cleanup-v1', publicUrl, purpose, keyId, deviceKey, operationId, nonce, issuedAt, expiresAt]);
  const verifyCleanupSignature = (jwk, message, signatureB64) => {
    if (typeof signatureB64 !== 'string' || signatureB64.length < 80 || signatureB64.length > 256 || !/^[A-Za-z0-9_-]+$/.test(signatureB64)) return false;
    try {
      return createVerify('SHA256').update(message).verify(
        { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'der' },
        Buffer.from(signatureB64, 'base64url'),
      );
    } catch {
      return false;
    }
  };
  // Грант погашается один раз и только для своего действия и своего устройства.
  const consumeBioGrant = async (userId, action, grant, deviceId) => {
    if (typeof grant !== 'string' || grant === '') return false;
    const spent = await storage.consumeAuthToken('bio-grant', authTokenHash('bio-grant', grant), now());
    if (!spent || spent.userId !== userId) return false;
    const p = JSON.parse(spent.payload);
    return p.action === action && p.deviceId === deviceId;
  };
  // Одноразовые токены этапа 2 (nonce, билет регистрации, подтверждение входа): только ключевые хэши.
  const authTokenHash = (kind, token) => keyedHash(pinPepper, `auth:${kind}`, token);
  const newAuthToken = () => randomBytes(32).toString('base64url');
  // Сводка по аккаунту: уровень 0 — без подтверждённой почты, 1 — почта подтверждена, 2 — ещё и внешний аккаунт («Проверено»).
  const accountLevelInfo = async (userId) => {
    const profile = await storage.profileGet(userId);
    const links = await storage.providerLinksOf(userId);
    const backup = await storage.backupEmailGet(userId);
    const verificationLevel = profile?.emailVerified ? (links.length > 0 ? 2 : 1) : 0;
    return {
      userId,
      nickname: profile?.nickname ?? null,
      email: profile?.email ?? null,
      verificationLevel,
      providers: links.map((l) => l.provider),
      backupEmail: backup ? { email: backup.email, verified: backup.verified } : null,
      securityHints: backup ? [] : ['no_backup_email'],
    };
  };
  // Код подтверждения телефона: не чаще трёх раз в час. outcome: sent | limit (D5).
  const sendPhoneCode = async (userId, phone) => {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const outcome = await storage.phoneUpdate(userId, (p0) => {
      const out = requestPhoneCode(p0, { nowMs: now(), phone, codeHash: phoneCodeHash(userId, code) });
      return { next: out.next, result: out.outcome };
    });
    if (outcome === 'sent') await smsSender.send(phone, `Код: ${code}. Введите его в InOne, чтобы подтвердить номер.`);
    return outcome;
  };
  const identityCodeHash = (userId, code) => keyedHash(pinPepper, `identity:${userId}`, code);
  // Токены и устройства лежат в хранилище; токен там хранится как ключевой хэш (C-08).
  // Через 48 часов после восстановления старые устройства отключаются, если их не отменили (D5, D8).
  // Окно хранится в базе: переживает перезапуск сервера.
  const finalizeRecoveryIfDue = async (userId, localeOverride = null) => {
    const current = await storage.recoveryGet(userId);
    if (current.windowKeyResetAt === null || now() < current.windowKeyResetAt) return;
    const dueSince = await storage.recoveryUpdate(userId, (r) => {
      const out = closeWindowIfDue(r, now());
      return { next: out.next, result: out.dueSince };
    });
    if (dueSince === null) return;
    for (const rec of await storage.devicesOfUser(userId)) {
      if (!rec.revoked && rec.createdAt < dueSince) await revokeDevice(rec);
    }
    await mail(userId, 'Старые устройства отключены', '', 'old_devices_revoked', {}, null, localeOverride);
  };
  const authed = async (req) => {
    const raw = (req.headers.authorization || '').replace('Bearer ', '');
    const dk = raw ? await storage.deviceKeyForToken(raw, now()) : null;
    if (dk) await finalizeRecoveryIfDue((await storage.deviceRecord(dk))?.userId);
    const rec = dk ? await storage.deviceRecord(dk) : null;
    return rec && !rec.revoked ? rec : null;
  };
  if (!objectStore) objectStore = filesDir ? createFsObjectStore(filesDir) : createMemoryObjectStore();
  if (feedUploadEnabled && (!feedJobStore || !feedObjectStore || feedObjectStore === objectStore)) {
    throw new Error('Feed upload requires PostgreSQL and a dedicated encrypted Feed quarantine object store');
  }
  const feedUploadIntake = feedJobStore && feedObjectStore ? createFeedUploadIntake({
    objectStore: feedObjectStore,
    jobStore: feedJobStore,
    globalCeilingBytes: feedStorageMaxBytes,
    minFreeBytes: feedStorageMinFreeBytes,
  }) : null;
  // Документы заявок шифруются на диске сервера (AES-256-GCM); ключ выводится из секрета, который задаёт оператор.
    const docsKey = docsSecret ? createHash('sha256').update(String(docsSecret)).digest() : null;
    const encryptDoc = (plain) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', docsKey, iv);
      const body = Buffer.concat([cipher.update(plain), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), body]);
    };
    const decryptDoc = (blob) => {
      const decipher = createDecipheriv('aes-256-gcm', docsKey, blob.subarray(0, 12));
      decipher.setAuthTag(blob.subarray(12, 28));
      return Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]);
    };
  const ACCESS_TTL_MS = sessionTtl.accessMs ?? 15 * 60_000;           // токен доступа: 15 минут (в тестах можно короче)
  const REFRESH_TTL_MS = sessionTtl.refreshMs ?? 30 * 24 * 3600_000;  // токен обновления: 30 дней, одноразовый, с ротацией
  const issueSession = (dk) => storage.issueSession(dk, now(), ACCESS_TTL_MS, REFRESH_TTL_MS);
  const sessionBody = (s, deviceId) => ({
    token: s.accessToken,
    refreshToken: s.refreshToken,
    expiresAt: new Date(s.accessExpiresAt).toISOString(),
    refreshExpiresAt: new Date(s.refreshExpiresAt).toISOString(),
    deviceId,
  });
  // Окно восстановления: пока оно открыто, любое устройство аккаунта только читает (D5, D8).
  const inRecoveryWindow = async (req) => {
    const raw = (req.headers.authorization || '').replace('Bearer ', '');
    const dk = raw ? await storage.deviceKeyForToken(raw, now()) : null;
    const d = dk ? await storage.deviceRecord(dk) : null;
    if (!d || d.revoked) return false;
    return windowOpen(await storage.recoveryGet(d.userId), now());
  };
  const activeCount = (userId) => storage.activeDeviceCount(userId);

  /**
   * Проверка PIN с блокировкой. Правила и защита от гонок — в хранилище: store.js (PostgreSQL)
   * или store-memory.js. Сервер подставляет время, лимит и функцию проверки хэша.
   */
  const verifyPin = (userId, pin) => storage.verifyPin(userId, pin, {
    now: now(),
    free: FREE_PIN_ATTEMPTS,
    lockDuration: lockDurationMs,
    check: (candidate, stored) => {
      pinChecks += 1;
      return checkPin(pinPepper, candidate, stored);
    },
  });

  const pinError = (res, r) => {
    if (r.reason === 'locked') {
      return send(res, 429, { error: 'too many wrong PIN attempts', retryAt: new Date(r.retryAt).toISOString() });
    }
    if (r.reason === 'no-pin') return send(res, 404, { error: 'no PIN set' });
    return send(res, 403, { error: 'wrong PIN' });
  };

  // ---- Файлы: подписанные адреса, проверки размера и контрольной суммы, доступ только членам комнаты (пункт 9) ----
    const FILE_LIMITS = { avatar: 5 * 1024 * 1024, org_cover: 20 * 1024 * 1024, image: 20 * 1024 * 1024, video: 100 * 1024 * 1024, file: 250 * 1024 * 1024 };
    const PENDING_LIMIT = 20;
    const UPLOAD_TTL_MS = 15 * 60_000;
    const DOWNLOAD_TTL_MS = 5 * 60_000;
    const STALE_UPLOAD_MS = 24 * 3600_000;
    const signFor = (action, fileId, expires, size = '', sha = '', ownerId = '', ownerDeviceId = '') =>
      createHmac('sha256', objectSecret).update(`${action}|${fileId}|${expires}|${size}|${sha}|${ownerId}|${ownerDeviceId}`).digest('hex');
    // Signed download URLs are bound to the live authenticated account and device.
    const signDownloadFor = (fileId, expires, userId, deviceId) =>
      createHmac('sha256', objectSecret).update(`GET|${fileId}|${expires}|${userId}|${deviceId}`).digest('hex');
    const sameSig = (a, b) => {
      const x = Buffer.from(String(a));
      const y = Buffer.from(String(b));
      return x.length === y.length && timingSafeEqual(x, y);
    };
    const absoluteUrl = (req, path) => {
      const scheme = req.socket.encrypted ? 'https' : 'http';
      const localAddress = (req.socket.localAddress || '127.0.0.1').toLowerCase();
      const mappedDotted = localAddress.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
      const mappedHex = localAddress.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      let normalizedAddress = mappedDotted ? mappedDotted[1] : localAddress;
      if (mappedHex) {
        const high = Number.parseInt(mappedHex[1], 16);
        const low = Number.parseInt(mappedHex[2], 16);
        normalizedAddress = [high >> 8, high & 255, low >> 8, low & 255].join('.');
      }
      const isLoopbackAddress = normalizedAddress === '::1' || normalizedAddress.startsWith('127.');
      const requestAuthority = String(req.headers.host || '').toLowerCase();
      let requestHost = '';
      let requestPort = null;
      try {
        const requestUrl = new URL(scheme + '://' + requestAuthority);
        requestHost = requestUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        requestPort = requestUrl.port ? Number(requestUrl.port) : null;
      } catch {
        // Invalid Host values are never reflected into a signed object URL.
      }
      const requestHostIsLoopback = requestHost === 'localhost'
        || requestHost === '::1'
        || requestHost.startsWith('127.');
      if (isLoopbackAddress && requestHostIsLoopback && requestPort === req.socket.localPort) {
        return scheme + '://' + requestAuthority + path;
      }
      return new URL(publicUrl).origin + path;
    };

    async function handleObjectRequest(req, res) {
      const url = new URL(req.url, 'http://localhost');
      const fileId = decodeURIComponent(url.pathname.slice('/objects/'.length));
      const expires = Number(url.searchParams.get('expires'));
      const sig = url.searchParams.get('sig') ?? '';
      const downloadSession = req.method === 'GET' ? await authed(req) : null;
      if (req.method === 'GET' && !downloadSession) return send(res, 401, { error: 'unauthorized' });
      const file = await storage.getFile(fileId);
      if (!file) return send(res, 404, { error: 'not found' });
      if (file.orgId) {
        const accessUserId = req.method === 'GET' ? downloadSession?.userId : file.ownerId;
        if (accessUserId) {
          const accessGate = await orgGate(accessUserId, file.orgId);
          if (accessGate) return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
          const role = await storage.orgRoleOf(file.orgId, accessUserId);
          if (!role) return send(res, 404, { error: 'not found' });
          if (req.method === 'PUT' && !['owner', 'admin'].includes(role)) {
            return send(res, 403, { error: 'organization owner or admin required', code: 'org_role_required' });
          }
        }
      }
      if (file.roomId) {
        const accessUserId = req.method === 'GET' ? downloadSession?.userId : file.ownerId;
        if (accessUserId) {
          const room = await storage.getRoom(file.roomId);
          if (!room || !room.members.includes(accessUserId)) {
            return send(res, 403, { error: 'not a member', code: 'not_member' });
          }
          const orgId = await storage.roomOrg(file.roomId);
          if (orgId) {
            const accessGate = await orgGate(accessUserId, orgId);
            if (accessGate) {
              return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
            }
          }
        }
      }
      if (req.method === 'PUT') {
        if (!expires || !file.ownerDeviceId || !sameSig(sig, signFor('PUT', fileId, expires, file.size, file.sha256, file.ownerId, file.ownerDeviceId))) {
          return send(res, 403, { error: 'upload link is invalid' });
        }
        if (now() > expires) {
          await discardFileUpload(fileId);
          return send(res, 403, { error: 'upload link is expired' });
        }
        const ownerDevice = await storage.deviceRecord(key(file.ownerId, file.ownerDeviceId));
        if (!ownerDevice || ownerDevice.revoked) {
          await discardFileUpload(fileId);
          return send(res, 403, { error: 'uploading device is revoked' });
        }
        if (file.status !== 'pending') return send(res, 409, { error: 'file is not waiting for upload' });
        if (Number(req.headers['content-length']) !== file.size) {
          res.setHeader('Connection', 'close');
          await discardFileUpload(fileId);
          return send(res, 413, { error: 'size does not match the declaration' });
        }
        const activeOwnerDevice = await storage.deviceRecord(key(file.ownerId, file.ownerDeviceId));
        if (!activeOwnerDevice || activeOwnerDevice.revoked) return send(res, 403, { error: 'uploading device is revoked' });
        let received = 0;
        let prefix = Buffer.alloc(0);
        const digest = createHash('sha256');
        const verifier = new Transform({
          transform(chunk, _encoding, callback) {
            received += chunk.length;
            if (received > file.size) {
              const error = new Error('file is larger than declared');
              error.code = 'FILE_TOO_LARGE';
              callback(error);
              return;
            }
            digest.update(chunk);
            if (prefix.length < 12) prefix = Buffer.concat([prefix, chunk.subarray(0, 12 - prefix.length)]);
            callback(null, chunk);
          },
        });
        try {
          await objectStore.putStream(fileId, req, { transform: verifier });
        } catch (error) {
          await discardFileUpload(fileId);
          if (error.code === 'FILE_TOO_LARGE') {
            res.setHeader('Connection', 'close');
            return send(res, 413, { error: 'file is larger than declared' });
          }
          if (received < file.size || error.code === 'ERR_STREAM_PREMATURE_CLOSE') {
            return send(res, 400, { error: 'incomplete body' });
          }
          throw error;
        }
        if (received !== file.size) {
          await discardFileUpload(fileId);
          return send(res, 400, { error: 'incomplete body' });
        }
        if (['avatar', 'org_cover'].includes(file.kind)) {
          const validImage = file.contentType === 'image/jpeg'
            ? prefix.length >= 3 && prefix[0] === 0xff && prefix[1] === 0xd8 && prefix[2] === 0xff
            : file.contentType === 'image/png'
              ? prefix.length >= 8 && prefix.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
              : file.contentType === 'image/webp'
                ? prefix.length >= 12 && prefix.subarray(0, 4).toString('ascii') === 'RIFF' && prefix.subarray(8, 12).toString('ascii') === 'WEBP'
                : false;
          if (!validImage) {
            await discardFileUpload(fileId);
            return send(res, 415, { error: 'image bytes do not match declared contentType', code: 'invalid_image_signature' });
          }
        }

        if (digest.digest('hex') !== file.sha256) {
          await discardFileUpload(fileId);
          return send(res, 422, { error: 'checksum does not match the declaration' });
        }
        if (!(await storage.claimFileUpload(fileId, file.ownerId, file.ownerDeviceId))) {
          res.setHeader('Connection', 'close');
          return send(res, 409, { error: 'upload is already in progress or no longer pending' });
        }
        const stillActiveOwnerDevice = await storage.deviceRecord(key(file.ownerId, file.ownerDeviceId));
        if (!stillActiveOwnerDevice || stillActiveOwnerDevice.revoked) {
          await discardFileUpload(fileId);
          return send(res, 403, { error: 'uploading device is revoked' });
        }
        if (file.roomId) {
          const room = await storage.getRoom(file.roomId);
          if (!room || !room.members.includes(file.ownerId) || !hasCapability(room, file.ownerId, 'send_messages')) {
            await discardFileUpload(fileId);
            return send(res, 403, { error: 'room upload permission was revoked' });
          }
        }
        if (!(await storage.markFileUploaded(fileId))) {
          await discardFileUpload(fileId);
          return send(res, 409, { error: 'upload reservation is no longer active' });
        }
        return send(res, 200, { uploaded: true });
      }
      if (req.method === 'GET') {
        const d = downloadSession;
        if (!expires || now() > expires || !sameSig(sig, signDownloadFor(fileId, expires, d.userId, d.deviceId))) {
          return send(res, 403, { error: 'download link is invalid, expired, or bound to another device' });
        }
        if (file.roomId) {
          const room = await storage.getRoom(file.roomId);
          if (!room || !room.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        } else if (file.orgId) {
          const accessGate = await orgGate(d.userId, file.orgId);
          if (accessGate) return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
        } else if (file.ownerId !== d.userId) {
          return send(res, 403, { error: 'not the owner' });
        }
        if (file.status !== 'ready') return send(res, 404, { error: 'not ready' });
        const stream = await objectStore.getStream(fileId);
        if (!stream) return send(res, 404, { error: 'not found' });
        res.writeHead(200, {
          'content-type': file.contentType ?? 'application/octet-stream',
          'content-length': file.size,
          'content-disposition': 'attachment',
          'x-content-type-options': 'nosniff',
          'cache-control': 'no-store',
        });
        try {
          await pipeline(stream, res);
        } catch (error) {
          if (!res.headersSent) return send(res, 404, { error: 'not found' });
          res.destroy(error);
        }
        return;
      }
      return send(res, 405, { error: 'method not allowed' });
    }

    // Очистка истёкших данных (критерий версии 0.6.0): очередь, токены, одноразовые токены, коды отмены восстановления, брошенные загрузки.
      const REJECTED_REQUEST_RETENTION_MS = 90 * 24 * 3600_000; // отклонённые заявки и их документы — 90 дней после решения
      const sweepExpired = async () => {
        const t = now();
        const removed = await storage.purgeExpired(t);
        const codes = await storage.clearExpiredCodes(t);
        const retired = await storage.purgeRetired(t);
    const docKeys = await storage.purgeRejectedOrgRequests(t - REJECTED_REQUEST_RETENTION_MS);
    for (const k of docKeys) await objectStore.remove(k);
        return { ...removed, ...codes, ...retired, docs: docKeys.length, files: await cleanupFiles() };
      };

    // Единое правило доступа (шаг 5.2): участник комнаты обязан быть участником её одобренной организации.
    // Участник другой организации допускается в комнату только при активной связи между организациями (шаг 5.6).
    const linkedMember = async (userId, orgId) => {
      for (const uo of await storage.listUserOrgs(userId)) {
        if (uo.status === 'approved' && (await storage.activeLinkBetween(uo.orgId, orgId))) return true;
      }
      return false;
    };
    // Видимость между людьми (шаг 5.8): только при общей одобренной организации или активной связи между их организациями.
    const sharesOrgOrLink = async (a, b) => {
      if (a === b) return true;
      const mine = await storage.listUserOrgs(a);
      const theirs = await storage.listUserOrgs(b);
      for (const x of mine) {
        if (x.status !== 'approved') continue;
        for (const y of theirs) {
          if (y.status !== 'approved') continue;
          if (x.orgId === y.orgId) return true;
          if (await storage.activeLinkBetween(x.orgId, y.orgId)) return true;
        }
      }
      return false;
    };
    const orgGate = async (userId, orgId) => {
      const status = await storage.orgStatus(orgId);
      if (status === null) return { status: 404, error: 'organization not found', code: 'org_not_found' };
      if (status !== 'approved') return { status: 403, error: 'organization is not approved', code: 'org_not_approved' };
      if (await storage.orgPurgeForMember(orgId, userId)) return { status: 403, error: 'organization access is being revoked', code: 'org_purge_pending' };
      if (!(await storage.orgRoleOf(orgId, userId)) && !(await linkedMember(userId, orgId))) return { status: 403, error: 'not an organization member', code: 'org_not_member' };
      return null;
    };

    const recordOrgActivity = async (orgId, eventType, title, summary, targetType, targetId, dedupeKey) => {
      const members = await storage.listOrgMembers(orgId);
      for (const member of members) {
        if (await storage.orgPurgeForMember(orgId, member.userId)) continue;
        await storage.activityInsert({
          eventId: randomBytes(16).toString('hex'),
          userId: member.userId,
          eventType,
          title,
          summary,
          targetType,
          targetId,
          dedupeKey,
          createdAt: now(),
        });
      }
    };
    const notifyCallDevices = async (call, state, sequence = null) => {
      for (const userId of [call.callerId, call.calleeId]) {
        for (const device of await storage.devicesOfUser(userId)) {
          if (device.revoked) continue;
          const deviceView = await storage.callGetForUser(call.callId, userId, device.deviceId);
          await storage.enqueue(
            key(userId, device.deviceId),
            'calls',
            { callId: call.callId, roomId: call.roomId, state, deviceStatus: deviceView?.deviceStatus ?? 'unavailable', sequence },
            `call:${call.callId}:${state}:${sequence ?? 'state'}:${device.deviceId}`,
            call.expiresAt,
          );
        }
      }
    };

    const recordCallActivity = async (call, eventType, title, summary) => {
      for (const userId of [call.callerId, call.calleeId]) {
        await storage.activityInsert({
          eventId: randomBytes(16).toString('hex'),
          userId,
          eventType,
          title,
          summary,
          targetType: 'room',
          targetId: call.roomId,
          dedupeKey: `call:${call.callId}:${eventType}:${userId}`,
          createdAt: now(),
        });
      }
    };

    const recordExpiredCallActivity = async (call) => {
      if (call.expiredFromState === 'connecting') {
        await recordCallActivity(call, 'call_ended', 'Audio call ended', 'An audio call session expired');
      } else {
        await recordCallActivity(call, 'call_missed', 'Missed call', 'An audio call was not answered');
      }
    };

    const discardFileUpload = async (fileId) => {
      await storage.markFileDeleting(fileId);
      try {
        await objectStore.remove(fileId);
        await storage.finalizeFileDeletion(fileId);
      } catch (error) {
        logger?.error('failed upload cleanup deferred for retry', { fileId, error: error.message });
      }
    };
    const cleanupFiles = async () => {
      const pending = await storage.purgeStaleFiles(now() - STALE_UPLOAD_MS);
      let removed = 0;
      for (const fileId of pending) {
        try {
          // Keep the metadata tombstone until object deletion succeeds. A later sweep retries it.
          await objectStore.remove(fileId);
          if (await storage.finalizeFileDeletion(fileId)) removed += 1;
        } catch (error) {
          logger?.error('file cleanup failed; deletion will be retried', { fileId, error: error.message });
        }
      }
      return removed;
    };


  // Флаги функций: действующие значения (умолчания, перекрытые оператором); группа без предела по каналам.
    const currentFlags = async () => effectiveFlags(await storage.flagOverrides());
    // Лимит группы: общий (флаг) и лимит организации; действует меньший из них.
    const effectiveMaxMembers = async (roomId) => {
      const flagMax = (await currentFlags())['groups.maxMembers'];
      const orgId = await storage.roomOrg(roomId);
      const s = orgId ? await storage.orgSettings(orgId) : null;
      return s && s.maxGroupMembers !== null ? Math.min(flagMax, s.maxGroupMembers) : flagMax;
    };
    const groupFull = async (roomId) => {
      const kind = typeof storage.roomKind === 'function' ? await storage.roomKind(roomId) : (await storage.getRoom(roomId))?.kind;
      if (kind === 'channel') return false;
      const r = await storage.getRoom(roomId);
      return r.members.length >= (await effectiveMaxMembers(roomId));
    };


  const server = http.createServer(async (req, res) => {
    const startedAt = Date.now();
    const pathOnly = String(req.url || '/').split('?')[0];
    const logPath = safeRequestLogPath(pathOnly);
    if (logger) res.on('finish', () => logger.info('request', {
      method: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].includes(req.method) ? req.method : 'OTHER',
      path: logPath, status: res.statusCode, ms: Date.now() - startedAt,
    }));
    try {
      if (req.method === 'GET' && pathOnly === '/healthz') return send(res, 200, { status: 'ok' });
      if (req.method !== 'GET' && !['/logout', '/token/refresh'].includes(pathOnly) && (await currentFlags())['maintenance.enabled']) return send(res, 503, { error: 'maintenance', code: 'maintenance' });
      if (pathOnly.startsWith('/objects/')) return handleObjectRequest(req, res);
      if (pathOnly === '/feed/media') {
        if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
        if (!feedUploadEnabled || !feedUploadIntake) return send(res, 503, { error: 'Feed upload is disabled until storage quotas and retention are enabled' });
        const d = await authed(req);
        if (!d) {
          res.setHeader('Connection', 'close');
          return send(res, 401, { error: 'unauthorized' });
        }
        if (await inRecoveryWindow(req)) {
          res.setHeader('Connection', 'close');
          return send(res, 403, { error: 'device is restricted during the recovery window' });
        }
        const rawLength = req.headers['content-length'];
        const contentLength = typeof rawLength === 'string' && /^\d+$/u.test(rawLength) ? Number(rawLength) : NaN;
        if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > 100 * 1024 * 1024) {
          res.setHeader('Connection', 'close');
          return send(res, 413, { error: 'invalid or oversized Feed upload length' });
        }
        const rate = await checkRate('feedUploadsPerAccount', d.userId);
        if (!rate.allowed) {
          res.setHeader('Connection', 'close');
          return send(res, 429, { error: 'too many Feed uploads', retryAt: new Date(rate.retryAt).toISOString() });
        }
        try {
          const queued = await feedUploadIntake.upload({
            ownerId: d.userId,
            ownerDeviceId: d.deviceId,
            request: req,
            contentLength,
            idempotencyKey: req.headers['idempotency-key'],
            isOwnerDeviceActive: async (userId, deviceId) => {
              const current = await storage.deviceRecord(key(userId, deviceId));
              return !!current && !current.revoked
                && current.userId === userId && current.deviceId === deviceId;
            },
          });
          return send(res, 202, queued);
        } catch (error) {
          if (error.code === 'FEED_UPLOAD_SIZE') {
            res.setHeader('Connection', 'close');
            return send(res, 413, { error: 'Feed upload exceeds the allowed size' });
          }
          if (error.code === 'FEED_UPLOAD_LENGTH') {
            res.setHeader('Connection', 'close');
            return send(res, 400, { error: 'Feed upload length mismatch' });
          }
          if (error.code === 'FEED_UPLOAD_TYPE') {
            res.setHeader('Connection', 'close');
            return send(res, 415, { error: 'unsupported Feed media format' });
          }
          if (error.code === 'FEED_UPLOAD_DEVICE_REVOKED') {
            res.setHeader('Connection', 'close');
            return send(res, 403, { error: 'uploading device is revoked' });
          }
          if (error.code === 'FEED_UPLOAD_IDEMPOTENCY_REQUIRED') {
            res.setHeader('Connection', 'close');
            return send(res, 400, { error: 'a valid Idempotency-Key header is required' });
          }
          if (error.code === 'FEED_UPLOAD_RESERVATION_INVALID' || error.code === 'FEED_UPLOAD_ALREADY_USED'
            || error.code === 'FEED_UPLOAD_IN_PROGRESS' || error.code === 'FEED_UPLOAD_IDEMPOTENCY_CONFLICT') {
            res.setHeader('Connection', 'close');
            return send(res, 409, { error: 'Feed upload reservation is no longer valid' });
          }
          if (error.code === 'FEED_STORAGE_QUOTA' || error.code === 'FEED_STORAGE_GLOBAL_LIMIT') {
            res.setHeader('Connection', 'close');
            return send(res, 507, { error: 'Feed temporary storage capacity is exhausted' });
          }
          if (error.code === 'FEED_STORAGE_LOW_DISK' || error.code === 'FEED_STORAGE_NOT_CONFIGURED'
            || error.code === 'FEED_STORAGE_RECONCILIATION_REQUIRED') {
            res.setHeader('Connection', 'close');
            return send(res, 503, { error: 'Feed storage is temporarily unavailable' });
          }
          if (error.code === 'ERR_STREAM_PREMATURE_CLOSE' || error.code === 'ECONNRESET') {
            res.setHeader('Connection', 'close');
            return send(res, 400, { error: 'incomplete Feed upload' });
          }
          throw error;
        }
      }

      const feedUploadStatusMatch = /^\/feed\/media\/([a-f0-9]{32})$/u.exec(pathOnly);
      if (feedUploadStatusMatch) {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
        if (!feedUploadEnabled || typeof feedJobStore?.getUploadStatus !== 'function') {
          return send(res, 503, { error: 'Feed media status is unavailable' });
        }
        const status = await feedJobStore.getUploadStatus({ mediaId: feedUploadStatusMatch[1], ownerId: d.userId });
        if (!status) return send(res, 404, { error: 'not found' });
        return send(res, 200, status);
      }
      if (req.method === 'GET' && pathOnly === '/readyz') {
        try {
          await storage.ping();
          return send(res, 200, { status: 'ready' });
        } catch {
          return send(res, 503, { status: 'not ready' });
        }
      }
      const chunks = [];
      let received = 0;
      const isOrganizationDocumentUpload =
        req.method === 'POST' && /^\/org-requests\/[^/]+\/documents$/.test(pathOnly);
      const requestBodyLimit = isOrganizationDocumentUpload ? documentBodyLimit : bodyLimit;
      for await (const c of req) {
        received += c.length;
        if (received > requestBodyLimit) {
          res.setHeader('Connection', 'close');
          return send(res, 413, { error: 'request body too large' });
        }
        chunks.push(c);
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      // Тела сообщений (комнаты и личные) в журнал не пишутся: иначе удалённое осталось бы на сервере.
      const carriesMessage = /^\/(sendToDevice\/|rooms\/[^/]+\/(events|assets)|mls\/)/.test(pathOnly);
      // Журнал в памяти ограничен: без этого он рос бы с каждым запросом.
      if (wireLog.length >= wireLogLimit) wireLog.splice(0, wireLog.length - wireLogLimit + 1);
      const carriesDocument = /^\/org-requests\/[^/]+\/documents/.test(pathOnly);
      wireLog.push(`${req.method} ${logPath} ${carriesMessage ? '[тело сообщения не записывается]' : carriesDocument ? '[тело документа не записывается]' : '[тело запроса не записывается]'}`);

      let body = {};
      const isForm = String(req.headers['content-type'] || '').includes('application/x-www-form-urlencoded');
      try {
        // Форма из браузера (страница подтверждения восстановления) и JSON от приложения.
        body = !raw ? {} : isForm ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
      } catch { return send(res, 400, { error: 'bad json' }); }
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;

      // Preserve the maintenance write lock for Feed mutations without adding a flag read to unrelated routes.
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
        && (p.startsWith('/feed/posts') || p.startsWith('/feed/comments'))
        && (await currentFlags())['maintenance.enabled']) {
        return send(res, 503, { error: 'maintenance', code: 'maintenance' });
      }

      const feedPostError = (error) => {
        if (error?.code === 'FEED_POST_INVALID') return send(res, 400, { error: 'invalid post request', code: 'invalid_post' });
        if (error?.code === 'FEED_AUDIENCE_UNAVAILABLE') return send(res, 409, { error: 'contacts audience is unavailable until canonical contacts are implemented', code: 'audience_unavailable' });
        if (error?.code === 'FEED_AUDIENCE_NOT_AVAILABLE') return send(res, 404, { error: 'audience target not found', code: 'audience_target_not_found' });
        if (error?.code === 'FEED_POST_MEDIA_NOT_READY') return send(res, 409, { error: 'media not ready or unavailable', code: 'media_not_ready' });
        if (error?.code === 'FEED_POST_IDEMPOTENCY_CONFLICT') return send(res, 409, { error: 'idempotency key conflict', code: 'idempotency_conflict' });
        if (error?.code === 'FEED_POST_REVISION_CONFLICT') return send(res, 409, { error: 'post revision is stale', code: 'revision_conflict' });
        if (error?.code === 'FEED_POST_NOT_FOUND') return send(res, 404, { error: 'post not found', code: 'not_found' });
        if (error?.code === 'FEED_COMMENT_INVALID') return send(res, 400, { error: 'invalid comment request', code: 'invalid_comment' });
        if (error?.code === 'FEED_COMMENT_IDEMPOTENCY_CONFLICT') return send(res, 409, { error: 'comment idempotency key conflict', code: 'idempotency_conflict' });
        if (error?.code === 'FEED_COMMENT_REVISION_CONFLICT') return send(res, 409, { error: 'comment revision is stale', code: 'revision_conflict' });
        if (error?.code === 'FEED_COMMENT_NOT_FOUND') return send(res, 404, { error: 'comment not found', code: 'not_found' });
        throw error;
      };
      if (p === '/feed/posts' && req.method === 'POST') {
        if (!feedUploadEnabled) return send(res, 503, { error: 'Feed publishing is disabled until media intake is approved', code: 'feed_unavailable' });
        if (!feedPostStore) return send(res, 503, { error: 'Feed post lifecycle unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        if (await inRecoveryWindow(req)) return send(res, 403, { error: 'device restricted', code: 'device_restricted' });
        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => !['caption', 'mediaIds', 'audience', 'audienceTargetId'].includes(k)) || typeof body.audience !== 'string') return send(res, 400, { error: 'caption, mediaIds and an explicit audience are required', code: 'invalid_post' });
        try {
          const result = await feedPostStore.create({ ownerId: d.userId, caption: body.caption, mediaIds: body.mediaIds, audience: body.audience, audienceTargetId: body.audienceTargetId ?? null, idempotencyKey: req.headers['idempotency-key'] });
          return send(res, result.replayed ? 200 : 201, result.post);
        } catch (error) { return feedPostError(error); }
      }
      if ((p === '/feed' || p === '/feed/posts/mine') && req.method === 'GET') {
        if (!feedPostStore) return send(res, 503, { error: 'Feed read API unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        try { return send(res, 200, await feedPostStore.list({ scope: p === '/feed' ? 'feed' : 'mine', ownerId: d.userId, viewerId: d.userId, cursor: url.searchParams.get('cursor') })); }
        catch (error) { return feedPostError(error); }
      }
      const feedMediaReadMatch = p.match(/^\/feed\/media\/([a-f0-9]{32})\/([a-z][a-z0-9_-]{0,31})$/u);
      if (feedMediaReadMatch) {
        if (req.method !== 'GET') return send(res, 405, { error: 'method not allowed' });
        if (!feedPostStore || !feedOutputStore || feedOutputStore === objectStore) return send(res, 503, { error: 'Feed media delivery unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        let artifact;
        try { artifact = await feedPostStore.getMediaArtifact(feedMediaReadMatch[1], feedMediaReadMatch[2], d.userId); }
        catch { return send(res, 503, { error: 'media storage unavailable', code: 'media_unavailable' }); }
        if (!artifact) return send(res, 404, { error: 'media not found', code: 'not_found' });
        let stream;
        try { stream = await feedOutputStore.getStream(artifact.objectId); }
        catch { return send(res, 503, { error: 'media storage unavailable', code: 'media_unavailable' }); }
        if (!stream) return send(res, 404, { error: 'media not found', code: 'not_found' });
        res.writeHead(200, {
          'content-type': artifact.contentType,
          'content-length': String(artifact.byteLength),
          'content-disposition': 'inline',
          'cache-control': 'private, no-store',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'cross-origin-resource-policy': 'same-origin',
          'accept-ranges': 'none',
        });
        res.on('close', () => { if (!stream.destroyed) stream.destroy(); });
        stream.once('error', (error) => { if (!res.headersSent) send(res, 503, { error: 'media stream failed', code: 'media_unavailable' }); else res.destroy(error); });
        stream.pipe(res);
        return;
      }
      const feedCommentsMatch = p.match(/^\/feed\/posts\/([a-f0-9]{32})\/comments$/u);
      if (feedCommentsMatch) {
        if (!feedPostStore) return send(res, 503, { error: 'Feed comments API unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const rate = await checkRate('notificationsPerAccount', d.userId);
        if (!rate.allowed) return send(res, 429, { error: 'Feed interaction rate limit exceeded', code: 'rate_limited', retryAt: new Date(rate.retryAt).toISOString() });
        const postId = feedCommentsMatch[1];
        if (req.method === 'GET') {
          try { return send(res, 200, await feedPostStore.listComments({ postId, viewerId: d.userId, cursor: url.searchParams.get('cursor') })); }
          catch (error) { return feedPostError(error); }
        }
        if (req.method === 'POST') {
          if (await inRecoveryWindow(req)) return send(res, 403, { error: 'device restricted', code: 'device_restricted' });
          if (!body || typeof body !== 'object' || Array.isArray(body)
            || Object.keys(body).some((key) => key !== 'body') || typeof body.body !== 'string') {
            return send(res, 400, { error: 'body is required', code: 'invalid_comment' });
          }
          try {
            const result = await feedPostStore.createComment({
              postId, authorId: d.userId, body: body.body, idempotencyKey: req.headers['idempotency-key'],
            });
            return send(res, result.replayed ? 200 : 201, result.comment);
          } catch (error) { return feedPostError(error); }
        }
        return send(res, 405, { error: 'method not allowed' });
      }

      const feedCommentMatch = p.match(/^\/feed\/comments\/([a-f0-9]{32})$/u);
      if (feedCommentMatch) {
        if (!feedPostStore) return send(res, 503, { error: 'Feed comments API unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const rate = await checkRate('notificationsPerAccount', d.userId);
        if (!rate.allowed) return send(res, 429, { error: 'Feed interaction rate limit exceeded', code: 'rate_limited', retryAt: new Date(rate.retryAt).toISOString() });
        if (await inRecoveryWindow(req)) return send(res, 403, { error: 'device restricted', code: 'device_restricted' });
        const commentId = feedCommentMatch[1];
        if (req.method === 'PATCH') {
          if (!body || typeof body !== 'object' || Array.isArray(body)
            || Object.keys(body).some((key) => !['body', 'expectedRevision'].includes(key))
            || typeof body.body !== 'string' || !Number.isSafeInteger(body.expectedRevision)) {
            return send(res, 400, { error: 'body and expectedRevision are required', code: 'invalid_comment' });
          }
          try {
            return send(res, 200, await feedPostStore.updateComment({
              commentId, authorId: d.userId, body: body.body, expectedRevision: body.expectedRevision,
            }));
          } catch (error) { return feedPostError(error); }
        }
        if (req.method === 'DELETE') {
          if (Object.keys(body ?? {}).length) return send(res, 400, { error: 'delete accepts no body', code: 'invalid_comment' });
          try { return send(res, 200, await feedPostStore.deleteComment({ commentId, authorId: d.userId })); }
          catch (error) { return feedPostError(error); }
        }
        return send(res, 405, { error: 'method not allowed' });
      }

      const feedLikeMatch = p.match(/^\/feed\/posts\/([a-f0-9]{32})\/like$/u);
      if (feedLikeMatch) {
        if (!feedPostStore) return send(res, 503, { error: 'Feed likes API unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const rate = await checkRate('notificationsPerAccount', d.userId);
        if (!rate.allowed) return send(res, 429, { error: 'Feed interaction rate limit exceeded', code: 'rate_limited', retryAt: new Date(rate.retryAt).toISOString() });
        if (await inRecoveryWindow(req)) return send(res, 403, { error: 'device restricted', code: 'device_restricted' });
        if (Object.keys(body ?? {}).length) return send(res, 400, { error: 'like operations accept no body', code: 'invalid_like' });
        if (req.method !== 'PUT' && req.method !== 'DELETE') return send(res, 405, { error: 'method not allowed' });
        try {
          return send(res, 200, await feedPostStore.setLike({
            postId: feedLikeMatch[1], viewerId: d.userId, liked: req.method === 'PUT',
          }));
        } catch (error) { return feedPostError(error); }
      }

      const feedPostMatch = p.match(/^\/feed\/posts\/([a-f0-9]{32})$/u);
      if (feedPostMatch) {
        if (!feedPostStore) return send(res, 503, { error: 'Feed post API unavailable', code: 'feed_unavailable' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const postId = feedPostMatch[1];
        if (req.method === 'GET') {
          try { const post = await feedPostStore.get(postId, d.userId); return post ? send(res, 200, post) : send(res, 404, { error: 'post not found', code: 'not_found' }); }
          catch (error) { return feedPostError(error); }
        }
        if (req.method === 'PATCH') {
          if (!feedPostEditingEnabled) return send(res, 503, { error: 'post editing contract awaits owner approval', code: 'post_editing_contract_pending' });
          if (await inRecoveryWindow(req)) return send(res, 403, { error: 'device restricted', code: 'device_restricted' });
          if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => !['caption', 'expectedRevision'].includes(k))) return send(res, 400, { error: 'only caption and expectedRevision are accepted', code: 'invalid_post' });
          try { return send(res, 200, await feedPostStore.update({ postId, ownerId: d.userId, caption: body.caption, expectedRevision: body.expectedRevision })); }
          catch (error) { return feedPostError(error); }
        }
        if (req.method === 'DELETE') {
          if (await inRecoveryWindow(req)) return send(res, 403, { error: 'device restricted', code: 'device_restricted' });
          try { return send(res, 200, await feedPostStore.delete({ postId, ownerId: d.userId })); }
          catch (error) { return feedPostError(error); }
        }
        return send(res, 405, { error: 'method not allowed' });
      }

      // Режим обслуживания: записи отключены; чтение, выход, обновление сессии и операторские маршруты работают.
      if (req.method !== 'GET' && !['/logout', '/token/refresh'].includes(p) && (await currentFlags())['maintenance.enabled']) {
        return send(res, 503, { error: 'maintenance', code: 'maintenance' });
      }
      // Токен доступа истёк: клиент получает отдельный ответ и обновит токен по токену обновления.
      const PUBLIC_PATHS = ['/register', '/login', '/token/refresh'];
      if (!PUBLIC_PATHS.includes(p) && req.headers.authorization) {
        const raw = String(req.headers.authorization).replace('Bearer ', '');
        if ((await storage.accessTokenState(raw, now())) === 'expired') return send(res, 401, { error: 'token expired', code: 'token_expired' });
      }
      // Окно восстановления: устройства только читают. Исключения: чтение чужих ключей и отмена (её право проверяет маршрут, D8).
      if (req.method !== 'GET' && !WINDOW_POST_OK.has(p) && (await inRecoveryWindow(req))) {
        return send(res, 403, { error: 'device is restricted during the recovery window' });
      }

      // D06 notification feed: cursor is opaque, signed and bound to both account and filter.
      if (req.method === 'GET' && p === '/notifications/unread-count') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const notificationRate = await checkRate('notificationsPerAccount', d.userId);
        if (!notificationRate.allowed) {
          return send(res, 429, {
            error: 'too many notification requests', code: 'rate_limited',
            retryAt: new Date(notificationRate.retryAt).toISOString(),
          });
        }
        return send(res, 200, { unreadCount: await storage.notificationUnreadCount(d.userId) });
      }
      const notificationReadRoute = p.match(/^\/notifications\/([^/]+)\/read$/);
      if (req.method === 'POST' && notificationReadRoute) {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const notificationRate = await checkRate('notificationsPerAccount', d.userId);
        if (!notificationRate.allowed) {
          return send(res, 429, {
            error: 'too many notification requests', code: 'rate_limited',
            retryAt: new Date(notificationRate.retryAt).toISOString(),
          });
        }
        let notificationId;
        try { notificationId = decodeURIComponent(notificationReadRoute[1]); }
        catch { return send(res, 400, { error: 'invalid notification id', code: 'invalid_notification_id' }); }
        if (!notificationId || notificationId.length > 128) return send(res, 400, { error: 'invalid notification id', code: 'invalid_notification_id' });
        const readAt = await storage.notificationMarkRead(d.userId, notificationId, now());
        if (!readAt) return send(res, 404, { error: 'notification not found', code: 'not_found' });
        return send(res, 200, { ok: true, readAt });
      }
      if (req.method === 'GET' && p === '/notifications') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized', code: 'unauthorized' });
        const notificationRate = await checkRate('notificationsPerAccount', d.userId);
        if (!notificationRate.allowed) {
          return send(res, 429, {
            error: 'too many notification requests', code: 'rate_limited',
            retryAt: new Date(notificationRate.retryAt).toISOString(),
          });
        }
        const filter = url.searchParams.get('filter') ?? 'all';
        if (!['all', 'unread', 'mentions'].includes(filter)) {
          return send(res, 400, { error: 'filter must be all, unread or mentions', code: 'invalid_filter' });
        }
        let cursor = null;
        const cursorToken = url.searchParams.get('cursor');
        if (cursorToken !== null) {
          if (cursorToken.length > 1024) {
            return send(res, 400, { error: 'invalid notification cursor', code: 'invalid_cursor' });
          }
          try {
            const parts = cursorToken.split('.');
            if (parts.length !== 2) throw new Error('parts');
            const [payload, signature] = parts;
            const expected = keyedHash(pinPepper, 'notification-cursor', payload);
            if (!sameHex(signature, expected)) throw new Error('signature');
            const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
            if (parsed.userId !== d.userId || parsed.filter !== filter
              || typeof parsed.createdAt !== 'string' || !Number.isFinite(Date.parse(parsed.createdAt))
              || typeof parsed.id !== 'string' || parsed.id.length === 0) throw new Error('scope');
            cursor = { createdAt: parsed.createdAt, id: parsed.id };
          } catch {
            return send(res, 400, { error: 'invalid notification cursor', code: 'invalid_cursor' });
          }
        }
        const page = await storage.notificationList(d.userId, { filter, cursor, limit: 30 });
        const last = page.items.at(-1);
        const nextCursor = page.hasMore && last
          ? (() => {
              const payload = Buffer.from(JSON.stringify({
                userId: d.userId, filter, createdAt: last.createdAt, id: last.id,
              })).toString('base64url');
              return payload + '.' + keyedHash(pinPepper, 'notification-cursor', payload);
            })()
          : null;
        return send(res, 200, { items: page.items, nextCursor, unreadCount: page.unreadCount });
      }

      // Contact Card has its own adapter because public token resolution is unauthenticated.
      // All other routes receive the session resolved by the canonical bearer-token layer.
      if (contactCardRuntime && (p === '/contact-cards' || p.startsWith('/contact-cards/') || p === '/contacts' || p.startsWith('/contacts/'))) {
        const cardResponse = await contactCardRuntime.handler({
          method: req.method,
          url: req.url,
          headers: req.headers,
          body,
          session: await authed(req),
          requestMeta: { clientIp: clientIp(req) },
        });
        if (cardResponse.handled) {
          res.writeHead(cardResponse.status, {
            ...cardResponse.headers,
            'x-content-type-options': 'nosniff',
            'cache-control': 'no-store',
            'referrer-policy': 'no-referrer',
          });
          return res.end(cardResponse.body === null ? undefined : JSON.stringify(cardResponse.body));
        }
      }

      // Organization purge is a room-scoped access barrier. It does not revoke the whole
      // account: the target may still use personal data and rooms belonging to other orgs.
      // The only room operation retained is a self-removal MLS Commit in a snapshotted room.
      const scopedRoom = p.match(/^\/(?:rooms|mls\/groups)\/([^/]+)(?:\/|$)/);
      const purgeFile = p.match(/^\/files\/([^/]+)\/(?:complete|url)$/);
      let purgeScope = null;
      if (req.method === 'POST' && p === '/files' && typeof body.roomId === 'string') {
        const roomId = body.roomId;
        const orgId = await storage.roomOrg(roomId);
        const d = await authed(req);
        if (orgId && d) purgeScope = { orgId, roomId, userId: d.userId, deviceId: d.deviceId };
      } else if (purgeFile) {
        const d = await authed(req);
        const file = await storage.getFile(decodeURIComponent(purgeFile[1]));
        const roomId = file?.roomId ?? null;
        const orgId = roomId ? await storage.roomOrg(roomId) : null;
        if (orgId && d) purgeScope = { orgId, roomId, userId: d.userId, deviceId: d.deviceId };
      } else if (req.method === 'POST' && /^\/mls\/key-packages\/[^/]+\/claims$/.test(p) && typeof body.roomId === 'string') {
        // KeyPackage claims are room-scoped even though the room ID is carried in the body.
        // Resolve the organization from the server's room record, never from caller input.
        const d = await authed(req);
        const roomId = body.roomId;
        const orgId = await storage.roomOrg(roomId);
        if (orgId && d) purgeScope = { orgId, roomId, userId: d.userId, deviceId: d.deviceId };
      } else if (scopedRoom) {
        const d = await authed(req);
        const roomId = decodeURIComponent(scopedRoom[1]);
        const orgId = await storage.roomOrg(roomId);
        if (orgId && d) purgeScope = { orgId, roomId, userId: d.userId, deviceId: d.deviceId };
      }
      if (purgeScope?.userId) {
        const pendingPurge = purgeScope.roomId
          ? await storage.orgPurgeForRoom(purgeScope.roomId, purgeScope.userId)
          : await storage.orgPurgeForMember(purgeScope.orgId, purgeScope.userId);
        // Storage-scope recovery is narrower than MLS self-removal recovery:
        // only an explicit self-leave may reopen the local organization database.
        // For admin removals, a pre-snapshotted target may fetch the MLS epoch and
        // submit its constrained self-removal Commit only when the coordinator
        // cannot access that room; it never receives storage-scope access.
        const devicePurge = pendingPurge && purgeScope.roomId
          ? await storage.orgPurgeForDeviceRoom(purgeScope.roomId, purgeScope.userId, purgeScope.deviceId)
          : null;
        const deviceMlsPurge = pendingPurge && purgeScope.roomId
          ? await storage.orgPurgeForDeviceMlsRoom(purgeScope.roomId, purgeScope.userId, purgeScope.deviceId)
          : null;
        if (pendingPurge) {
          const commitRoom = p.match(/^\/mls\/groups\/([^/]+)\/commits$/);
          const removes = body?.changes?.removes;
          const adds = body?.changes?.adds;
          const removeDevices = body?.changes?.removeDevices;
          const welcomes = body?.welcomes;
          const membershipRead = p.match(/^\/mls\/groups\/([^/]+)\/(?:epoch|commits)$/);
          const allowedMembershipRead = req.method === 'GET'
            && deviceMlsPurge?.state === 'awaiting_mls'
            && membershipRead
            && deviceMlsPurge.roomIds.includes(decodeURIComponent(membershipRead[1]));
          const storageScopeRead = p.match(/^\/mls\/groups\/([^/]+)\/storage-scope$/);
          const allowedStorageScopeRead = req.method === 'GET'
            && devicePurge?.state === 'awaiting_mls'
            && storageScopeRead
            && devicePurge.roomIds.includes(decodeURIComponent(storageScopeRead[1]));
          const allowedSelfRemoval = req.method === 'POST'
            && commitRoom
            && deviceMlsPurge?.state === 'awaiting_mls'
            && deviceMlsPurge.roomIds.includes(decodeURIComponent(commitRoom[1]))
            && Array.isArray(removes) && removes.length === 1 && removes[0] === purgeScope.userId
            && (adds === undefined || (Array.isArray(adds) && adds.length === 0))
            && (removeDevices === undefined || (Array.isArray(removeDevices) && removeDevices.length === 0))
            && (welcomes === undefined || (Array.isArray(welcomes) && welcomes.length === 0))
            && (body?.keyPackageClaimId === undefined || body.keyPackageClaimId === null)
            && (body?.joinRequestUserId === undefined || body.joinRequestUserId === null);
          if (!allowedSelfRemoval && !allowedMembershipRead && !allowedStorageScopeRead) {
            return send(res, 403, { error: 'organization access is being revoked', code: 'org_purge_pending' });
          }
        } else if (purgeScope.roomId) {
          // Revalidate the organization/link relationship for an existing room member.
          // Non-members still reach route-specific handling, e.g. public join requests.
          const scopedRoomRecord = await storage.getRoom(purgeScope.roomId);
          if (scopedRoomRecord?.members?.includes(purgeScope.userId)) {
            const accessGate = await orgGate(purgeScope.userId, purgeScope.orgId);
            if (accessGate) {
              return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
            }
          }
        }
      }

      // Organization-level routes must use the same purge barrier as room routes.
      // A pending removal must not leave membership, settings, links or admin logs
      // readable merely because those endpoints do not carry a room ID.
      const scopedOrganization = p.match(/^\/orgs\/([^/]+)(?:\/|$)/);
      if (scopedOrganization) {
        const d = await authed(req);
        if (d && await storage.orgPurgeForMember(decodeURIComponent(scopedOrganization[1]), d.userId)) {
          return send(res, 403, {
            error: 'organization access is being revoked',
            code: 'org_purge_pending',
          });
        }
      }

      // ---------- аккаунт и вход ----------
      // ---------- вход и регистрация через Google и Apple (модель аккаунта, этап 2) ----------
      if (req.method === 'POST' && p === '/auth/provider/apple/start') {
        if (!providerConfigService) return send(res, 503, { error: 'Apple provider configuration is unavailable', code: 'provider_config_unavailable' });
        const rate = await checkRate('providerAuthPerAddress', clientIp(req));
        if (!rate.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const challenge = typeof body.codeChallenge === 'string' ? body.codeChallenge : '';
        if (!/^[A-Za-z0-9_-]{43,44}$/u.test(challenge)) {
          return send(res, 400, { error: 'a valid PKCE S256 challenge is required', code: 'invalid_code_challenge' });
        }
        const state = newAuthToken();
        const nonce = newAuthToken();
        let authorization;
        try {
          authorization = await providerConfigService.appleAuthorization({ state, nonce });
        } catch (error) {
          if (error?.code === 'provider_not_enabled') return send(res, 409, { error: 'Apple provider is not enabled', code: 'provider_not_enabled' });
          return send(res, 503, { error: 'Apple authorization is unavailable', code: 'apple_authorization_unavailable' });
        }
        await storage.issueAuthToken({
          kind: 'apple-oauth-state',
          tokenHash: authTokenHash('apple-oauth-state', state),
          userId: null,
          payload: JSON.stringify({ nonce, codeChallenge: challenge, redirectUri: authorization.redirectUri }),
          expiresAt: now() + 5 * 60_000,
        });
        return send(res, 200, { authorizationUrl: authorization.authorizationUrl });
      }

      if (req.method === 'POST' && p === '/auth/provider/apple/callback') {
        if (!providerConfigService) return send(res, 503, { error: 'Apple provider configuration is unavailable' });
        const state = typeof body.state === 'string' ? body.state : '';
        const code = typeof body.code === 'string' ? body.code : '';
        const spent = state ? await storage.consumeAuthToken('apple-oauth-state', authTokenHash('apple-oauth-state', state), now()) : null;
        if (!spent || !code) {
          res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
          return res.end('Apple sign-in could not be completed. Return to InOne and try again.');
        }
        let flow;
        try {
          flow = JSON.parse(spent.payload);
          const idToken = await providerConfigService.exchangeAppleCode({ code, redirectUri: flow.redirectUri });
          const checked = await providerConfigService.verifyIdentity('apple', idToken, flow.nonce);
          if (!checked.ok) throw new Error('apple_identity_rejected');
          const ticket = newAuthToken();
          await storage.issueAuthToken({
            kind: 'apple-oauth-result:' + flow.codeChallenge,
            tokenHash: authTokenHash('apple-oauth-result', ticket),
            userId: null,
            payload: JSON.stringify({ identity: checked.identity, codeChallenge: flow.codeChallenge }),
            expiresAt: now() + 2 * 60_000,
          });
          res.writeHead(303, {
            location: 'inone://auth/apple?ticket=' + encodeURIComponent(ticket),
            'cache-control': 'no-store',
            'referrer-policy': 'no-referrer',
          });
          return res.end();
        } catch {
          res.writeHead(303, {
            location: 'inone://auth/apple?error=authorization_failed',
            'cache-control': 'no-store',
            'referrer-policy': 'no-referrer',
          });
          return res.end();
        }
      }

      if (req.method === 'POST' && p === '/auth/provider/apple/complete') {
        const rate = await checkRate('providerAuthPerAddress', clientIp(req));
        if (!rate.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const ticket = typeof body.ticket === 'string' ? body.ticket : '';
        const verifier = typeof body.codeVerifier === 'string' ? body.codeVerifier : '';
        if (!/^[A-Za-z0-9_-]{43,128}$/u.test(verifier)) {
          return send(res, 400, { error: 'invalid PKCE verifier', code: 'invalid_code_verifier' });
        }
        const actualChallenge = createHash('sha256').update(verifier).digest('base64url');
        // Include the S256 challenge in the one-use token kind. A caller with
        // only an intercepted deep-link ticket cannot burn it using a wrong verifier.
        const spent = ticket
          ? await storage.consumeAuthToken('apple-oauth-result:' + actualChallenge, authTokenHash('apple-oauth-result', ticket), now())
          : null;
        if (!spent) return send(res, 401, { error: 'Apple authorization ticket is invalid or expired' });
        let result;
        try { result = JSON.parse(spent.payload); } catch { return send(res, 401, { error: 'Apple authorization ticket is invalid' }); }
        if (!result.identity || result.codeChallenge !== actualChallenge) {
          return send(res, 401, { error: 'Apple authorization proof rejected' });
        }
        const linked = await storage.providerLinkFind('apple', result.identity.sub);
        if (linked) {
          const proof = newAuthToken();
          await storage.issueAuthToken({ kind: 'provider-proof', tokenHash: authTokenHash('provider-proof', proof), userId: linked.userId, payload: null, expiresAt: now() + 2 * 60_000 });
          return send(res, 200, { status: 'linked', userId: linked.userId, proof });
        }
        const providerTicket = newAuthToken();
        await storage.issueAuthToken({ kind: 'provider-ticket', tokenHash: authTokenHash('provider-ticket', providerTicket), userId: null, payload: JSON.stringify(result.identity), expiresAt: now() + 30 * 60_000 });
        return send(res, 200, { status: 'new', ticket: providerTicket, email: result.identity.email, relay: result.identity.relay });
      }

      if (req.method === 'POST' && p === '/auth/nonce') {
        const perAddress = await checkRate('authNoncePerAddress', clientIp(req));
        if (!perAddress.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const nonce = newAuthToken();
        await storage.issueAuthToken({ kind: 'nonce', tokenHash: authTokenHash('nonce', nonce), userId: null, payload: null, expiresAt: now() + 10 * 60_000 });
        return send(res, 200, { nonce });
      }

      const providerAdminPath = p.match(/^\/platform\/providers(?:\/([^/]+))?(?:\/(audit|validate|enable|disable))?$/u);
      if (providerAdminPath) {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const role = await storage.platformRoleOf(d.userId);
        if (role !== 'owner' && role !== 'admin') return send(res, 403, { error: 'platform administrator role required', code: 'platform_role_required' });
        if (!providerConfigService) return send(res, 503, { error: 'provider configuration storage is unavailable', code: 'provider_config_unavailable' });
        res.setHeader('cache-control', 'no-store');
        res.setHeader('pragma', 'no-cache');
        const provider = providerAdminPath[1] ?? null;
        const action = providerAdminPath[2] ?? null;
        if (provider && provider !== 'google' && provider !== 'apple') return send(res, 404, { error: 'provider not found' });
        if (req.method === 'GET' && !provider && !action) {
          return send(res, 200, {
            providers: await providerConfigService.list(),
            encryptionReady: providerConfigService.ready,
            nativeCallbacksReady: false,
            testStubEnabled: providerTestStubEnabled === true,
          });
        }
        if (req.method === 'GET' && provider && !action) {
          return send(res, 200, { provider: await providerConfigService.get(provider), encryptionReady: providerConfigService.ready, nativeCallbacksReady: false, testStubEnabled: providerTestStubEnabled === true });
        }
        if (req.method === 'GET' && provider && action === 'audit') {
          return send(res, 200, { events: await providerConfigService.audit(provider, 50) });
        }
        if (req.method === 'PUT' && provider && !action) {
          const stepupRate = await checkRate('stepupPerAccount', d.userId);
          if (!stepupRate.allowed) return send(res, 429, { error: 'too many provider configuration attempts, try later' });
          const confirmed = await verifyStepUp(d.userId, 'manage-platform-providers', body, d.deviceId);
          if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error, code: 'stepup_required' });
          try {
            const saved = await providerConfigService.save(provider, body, d.userId, now());
            return send(res, 200, { provider: saved, secretsReturned: false });
          } catch (error) {
            if (error.code === 'provider_encryption_unavailable') return send(res, 503, { error: error.message, code: error.code });
            if (typeof error.code === 'string' && /^\d{5}$/u.test(error.code)) return send(res, 503, { error: 'provider configuration storage failed', code: 'provider_config_storage_failed' });
            return send(res, 400, { error: error.message || 'provider configuration is invalid' });
          }
        }
        if (req.method === 'POST' && provider && action === 'validate') {
          const stepupRate = await checkRate('stepupPerAccount', d.userId);
          if (!stepupRate.allowed) return send(res, 429, { error: 'too many provider configuration attempts, try later' });
          const confirmed = await verifyStepUp(d.userId, 'manage-platform-providers', body, d.deviceId);
          if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error, code: 'stepup_required' });
          const result = await providerConfigService.validate(provider, d.userId, now());
          return send(res, result.ok ? 200 : 422, result);
        }
        if (req.method === 'POST' && provider && (action === 'enable' || action === 'disable')) {
          const stepupRate = await checkRate('stepupPerAccount', d.userId);
          if (!stepupRate.allowed) return send(res, 429, { error: 'too many provider configuration attempts, try later' });
          const confirmed = await verifyStepUp(d.userId, 'manage-platform-providers', body, d.deviceId);
          if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error, code: 'stepup_required' });
          try {
            const result = await providerConfigService.setEnabled(provider, action === 'enable', d.userId, now());
            return send(res, 200, { provider: result });
          } catch (error) {
            if (error.code === 'native_callbacks_pending') return send(res, 409, { error: error.message, code: error.code, enabled: false });
            if (error.code === 'provider_not_configured') return send(res, 404, { error: error.message, code: error.code });
            return send(res, 400, { error: error.message || 'provider state change failed' });
          }
        }
        return send(res, 405, { error: 'method not allowed' });
      }

      if (req.method === 'GET' && p === '/auth/provider/config') {
        res.setHeader('cache-control', 'no-store');
        res.setHeader('pragma', 'no-cache');
        const config = providerConfigService
          ? await providerConfigService.clientConfig()
          : { providers: [] };
        return send(res, 200, config);
      }

      if (req.method === 'POST' && p === '/auth/provider/test-stub') {
        if (!providerTestStubEnabled || !providerTestStubIdentities) {
          return send(res, 404, { error: 'test provider flow is not available' });
        }
        const perAddress = await checkRate('providerAuthPerAddress', clientIp(req));
        if (!perAddress.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const provider = body.provider;
        if (provider !== 'google' && provider !== 'apple') {
          return send(res, 400, { error: 'provider must be google or apple' });
        }
        const nonce = typeof body.nonce === 'string' ? body.nonce : '';
        const spent = nonce === '' ? null : await storage.consumeAuthToken('nonce', authTokenHash('nonce', nonce), now());
        if (!spent) return send(res, 401, { error: 'nonce invalid or already used' });
        // Ignore all caller-supplied identity/token fields. Only the process-minted synthetic identity is used.
        const identity = providerTestStubIdentities[provider];
        const linked = await storage.providerLinkFind(provider, identity.sub);
        const warning = 'TEST STUB — temporary test mode only. Replace with real Google/Apple credentials in the InOne Admin Panel before production.';
        if (linked) {
          const proof = newAuthToken();
          await storage.issueAuthToken({ kind: 'provider-proof', tokenHash: authTokenHash('provider-proof', proof), userId: linked.userId, payload: null, expiresAt: now() + 2 * 60_000 });
          return send(res, 200, { status: 'linked', userId: linked.userId, proof, mode: 'TEST_STUB', warning });
        }
        const ticket = newAuthToken();
        await storage.issueAuthToken({ kind: 'provider-ticket', tokenHash: authTokenHash('provider-ticket', ticket), userId: null, payload: JSON.stringify(identity), expiresAt: now() + 30 * 60_000 });
        return send(res, 200, { status: 'new', ticket, email: identity.email, relay: false, mode: 'TEST_STUB', warning });
      }

      if (req.method === 'POST' && p === '/auth/provider/verify') {
        // Persistent admin-managed configuration is authoritative whenever the service is present.
        const perAddress = await checkRate('providerAuthPerAddress', clientIp(req));
        if (!perAddress.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const provider = body.provider;
        if (provider !== 'google' && provider !== 'apple') return send(res, 400, { error: 'provider must be google or apple' });
        if (!providerConfigService && !providers[provider]?.clientIds?.length) return send(res, 400, { error: 'provider is not enabled' });
        const nonce = typeof body.nonce === 'string' ? body.nonce : '';
        const spent = nonce === '' ? null : await storage.consumeAuthToken('nonce', authTokenHash('nonce', nonce), now());
        if (!spent) return send(res, 401, { error: 'nonce invalid or already used' });
        let checked;
        try {
          checked = providerConfigService
            ? await providerConfigService.verifyIdentity(provider, body.idToken, nonce)
            : await verifyProviderToken(provider, body.idToken, nonce);
        } catch {
          return send(res, 503, { error: 'identity provider verification is temporarily unavailable' });
        }
        if (!checked.ok && checked.reason === 'provider-disabled') {
          return send(res, 503, { error: 'provider sign-in is not enabled', code: 'provider_not_enabled' });
        }
        if (!checked.ok) return send(res, checked.reason === 'unverified-email' ? 403 : 401, { error: `provider token rejected: ${checked.reason}` });
        const linked = await storage.providerLinkFind(provider, checked.identity.sub);
        if (linked) {
          const proof = newAuthToken();
          await storage.issueAuthToken({ kind: 'provider-proof', tokenHash: authTokenHash('provider-proof', proof), userId: linked.userId, payload: null, expiresAt: now() + 2 * 60_000 });
          return send(res, 200, { status: 'linked', userId: linked.userId, proof });
        }
        const ticket = newAuthToken();
        await storage.issueAuthToken({ kind: 'provider-ticket', tokenHash: authTokenHash('provider-ticket', ticket), userId: null, payload: JSON.stringify(checked.identity), expiresAt: now() + 30 * 60_000 });
        return send(res, 200, { status: 'new', ticket, email: checked.identity.email, relay: checked.identity.relay });
      }

      if (req.method === 'POST' && p === '/register/provider') {
        const reg = await checkRate('registrationsPerAddress', clientIp(req));
        if (!reg.allowed) return send(res, 429, { error: 'too many registrations from this address', retryAt: new Date(reg.retryAt).toISOString() });
        // Ник и язык проверяем до погашения билета: ошибка ввода не должна сжигать одноразовый ticket.
        const locale = resolveEmailLocale(body.locale);
        if (!locale) return send(res, 400, { error: 'locale must be hy, ru or en' });
        const nickError = validateNickname(body.nickname);
        if (nickError) return send(res, 400, { error: nickError });
        if (await storage.searchNickname(body.nickname)) return send(res, 409, { error: 'nickname taken' });
        const ticket = typeof body.ticket === 'string' ? body.ticket : '';
        const spent = ticket === '' ? null : await storage.consumeAuthToken('provider-ticket', authTokenHash('provider-ticket', ticket), now());
        if (!spent) return send(res, 403, { error: 'registration ticket invalid or expired' });
        const identity = JSON.parse(spent.payload);
        const sameEmailError = 'email already registered: sign in with password and link the provider from settings';
        if (await storage.userIdByEmail(identity.email)) return send(res, 409, { error: sameEmailError });
        const userId = newUserId();
        const created = await storage.createVerifiedAccount({
          userId,
          joinDefaultOrg: defaultOrgAutoJoin,
          // У аккаунта провайдера пароля нет: случайный непоказываемый хэш, вход только через провайдера.
          passwordHash: hashPassword(randomBytes(32).toString('hex')),
          email: identity.email,
          nickname: body.nickname,
          nowMs: now(),
          provider: { provider: identity.provider, sub: identity.sub },
          locale,
        });
        if (created !== 'ok') {
          const error = created === 'nickname' ? 'nickname taken' : created === 'email' ? sameEmailError : created === 'link' ? 'this provider account is already linked' : 'account exists';
          return send(res, 409, { error });
        }
        const proof = newAuthToken();
        await storage.issueAuthToken({ kind: 'provider-proof', tokenHash: authTokenHash('provider-proof', proof), userId, payload: null, expiresAt: now() + 2 * 60_000 });
        return send(res, 200, { userId, nickname: body.nickname, verificationLevel: 2, proof });
      }

      // ---------- подтверждение действий над провайдерами: код с почты после привязки (этап 2) ----------
      // ---------- запасная почта: необязательна, подтверждается кодом (решение владельца) ----------
      if (req.method === 'POST' && p === '/account/backup-email/start') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const profile = await storage.profileGet(d.userId);
        if (!profile) return send(res, 400, { error: 'account has no verified email' });
        const email = normalizeEmail(body.email);
        if (!isEmail(email)) return send(res, 400, { error: 'email must be a valid address' });
        if (email === profile.email) return send(res, 400, { error: 'backup email must differ from the main email' });
        // Изменение запасной почты — действие с подтверждением: пароль или код с текущей почты.
        const confirmed = await verifyStepUp(d.userId, 'set-backup-email', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        const perAccount = await checkRate('backupEmailPerAccount', d.userId);
        if (!perAccount.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        await storage.emailCodeUpdateWithOutbox(backupKey(d.userId, email), (e) => ({
          next: requestEmailCode(e, { nowMs: now(), codeHash: backupCodeHash(d.userId, email, code) }),
          result: null,
        }), (tx) => mailTo(email, '', '', null, 'backup_email_verification', { code }, profile.locale ?? 'hy', tx), profile.locale ?? 'hy');
        return send(res, 202, { ok: true });
      }

      if (req.method === 'POST' && p === '/account/backup-email/confirm') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const email = normalizeEmail(body.email);
        if (!isEmail(email)) return send(res, 400, { error: 'email must be a valid address' });
        const code = typeof body.code === 'string' ? body.code : '';
        const outcome = await storage.emailCodeUpdate(backupKey(d.userId, email), (e) => {
          const out = checkEmailCode(e, {
            nowMs: now(),
            codeOk: !!e.codeHash && sameHex(backupCodeHash(d.userId, email, code), e.codeHash),
            tokenHash: null,
          });
          return { next: out.next, result: out.outcome };
        });
        if (outcome === 'none') return send(res, 404, { error: 'no code was requested for this address' });
        if (outcome === 'expired') return send(res, 410, { error: 'code expired, request a new one' });
        if (outcome === 'locked') return send(res, 403, { error: 'too many wrong codes, request a new one' });
        if (outcome !== 'ok') return send(res, 403, { error: 'wrong code' });
        const previous = await storage.backupEmailGet(d.userId);
        const profile = await storage.profileGet(d.userId);
        const primary = profile.email;
        const saved = await storage.backupEmailSaveWithOutbox(d.userId, email, now(), (tx) =>
          mailTo(primary, '', '', null, 'backup_email_changed', { action: previous ? 'changed' : 'added' }, profile.locale ?? 'hy', tx));
        if (saved === 'taken') return send(res, 409, { error: 'this backup email is used by another account' });
        return send(res, 200, { backupEmail: { email, verified: true } });
      }

      if (req.method === 'POST' && p === '/account/backup-email/remove') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const confirmed = await verifyStepUp(d.userId, 'remove-backup-email', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        const profile = await storage.profileGet(d.userId);
        const primary = profile.email;
        const removed = await storage.backupEmailRemoveWithOutbox(d.userId, (tx) =>
          mailTo(primary, '', '', null, 'backup_email_removed', {}, profile.locale ?? 'hy', tx));
        if (!removed) return send(res, 404, { error: 'no backup email is set' });
        return send(res, 200, await accountLevelInfo(d.userId));
      }

      // ---------- биометрическое подтверждение: ключ устройства и одноразовые вызовы (этап 2б) ----------
      if (req.method === 'POST' && p === '/devices/signing-key') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const jwk = body.publicKey;
        const validKey = !!jwk && jwk.kty === 'EC' && jwk.crv === 'P-256' && typeof jwk.x === 'string' && typeof jwk.y === 'string' && jwk.d === undefined;
        if (!validKey) return send(res, 400, { error: 'publicKey must be an EC P-256 public key (JWK)' });
        try {
          createPublicKey({ key: jwk, format: 'jwk' });
        } catch {
          return send(res, 400, { error: 'publicKey is not a valid key' });
        }
        // Включение биометрии — действие с подтверждением: пароль или код с почты.
        const confirmed = await verifyStepUp(d.userId, 'enable-biometric', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        await storage.signingKeySet(key(d.userId, d.deviceId), { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, now());
        return send(res, 200, { ok: true });
      }

      // Dedicated cleanup key: independent from optional biometric key and retained after revocation.
      if (req.method === 'POST' && p === '/devices/cleanup-signing-key') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const jwk = body.publicKey;
        const validKey = !!jwk && jwk.kty === 'EC' && jwk.crv === 'P-256' && typeof jwk.x === 'string' && typeof jwk.y === 'string' && jwk.d === undefined;
        if (!validKey) return send(res, 400, { error: 'publicKey must be an EC P-256 public key (JWK)' });
        try {
          createPublicKey({ key: jwk, format: 'jwk' });
        } catch {
          return send(res, 400, { error: 'publicKey is not a valid key' });
        }
        const confirmed = await verifyStepUp(d.userId, 'enroll-cleanup-key', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        const deviceKey = key(d.userId, d.deviceId);
        const publicJwk = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };
        const matchesExisting = (saved) =>
          saved?.publicJwk?.kty === publicJwk.kty &&
          saved?.publicJwk?.crv === publicJwk.crv &&
          saved?.publicJwk?.x === publicJwk.x &&
          saved?.publicJwk?.y === publicJwk.y;
        const existing = await storage.cleanupSigningKeyGet(deviceKey);
        if (existing && !matchesExisting(existing)) {
          return send(res, 409, { error: 'cleanup signing key is already registered with different public key', code: 'cleanup_key_conflict' });
        }
        const candidateKeyId = newAuthToken();
        const saved = existing ?? await storage.cleanupSigningKeySet(deviceKey, candidateKeyId, publicJwk, now());
        // Re-read result also covers concurrent first enrollments: only the winner's
        // public key may be confirmed to its caller.
        if (!matchesExisting(saved)) {
          return send(res, 409, { error: 'cleanup signing key is already registered with different public key', code: 'cleanup_key_conflict' });
        }
        return send(res, 200, { ok: true, keyId: saved.keyId, created: !existing && saved.keyId === candidateKeyId });
      }

      if (req.method === 'POST' && p === '/devices/signing-key/remove') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const confirmed = await verifyStepUp(d.userId, 'disable-biometric', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        if (!(await storage.signingKeyDelete(key(d.userId, d.deviceId)))) return send(res, 404, { error: 'biometric is not enabled on this device' });
        return send(res, 200, { ok: true });
      }

      if (req.method === 'POST' && p === '/stepup/biometric/challenge') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        if (!BIO_ACTIONS.includes(body.action)) return send(res, 400, { error: 'unknown action' });
        if (!(await storage.signingKeyGet(key(d.userId, d.deviceId)))) return send(res, 400, { error: 'biometric is not enabled on this device' });
        const perAccount = await checkRate('bioChallengePerAccount', d.userId);
        if (!perAccount.allowed) return send(res, 429, { error: 'too many requests, try later' });
        const nonce = newAuthToken();
        const challengeId = newAuthToken();
        const expiresAt = now() + 2 * 60_000;
        await storage.issueAuthToken({ kind: 'bio-challenge', tokenHash: authTokenHash('bio-challenge', challengeId), userId: d.userId, payload: JSON.stringify({ deviceId: d.deviceId, action: body.action, nonce }), expiresAt });
        return send(res, 200, { challengeId, nonce, action: body.action, expiresAt: new Date(expiresAt).toISOString() });
      }

      if (req.method === 'POST' && p === '/stepup/biometric/confirm') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
        const spent = challengeId === '' ? null : await storage.consumeAuthToken('bio-challenge', authTokenHash('bio-challenge', challengeId), now());
        if (!spent || spent.userId !== d.userId) return send(res, 403, { error: 'challenge invalid or expired' });
        const c = JSON.parse(spent.payload);
        // Подтвердить может только то устройство, которое запросило подтверждение.
        if (c.deviceId !== d.deviceId) return send(res, 403, { error: 'challenge belongs to another device' });
        const jwk = await storage.signingKeyGet(key(d.userId, c.deviceId));
        const signed = !!jwk && verifyBioSignature(jwk, bioMessage(d.userId, c.deviceId, c.action, c.nonce), String(body.signature ?? ''));
        if (!signed) return send(res, 403, { error: 'signature invalid' });
        const grant = newAuthToken();
        await storage.issueAuthToken({ kind: 'bio-grant', tokenHash: authTokenHash('bio-grant', grant), userId: d.userId, payload: JSON.stringify({ deviceId: c.deviceId, action: c.action }), expiresAt: now() + 60_000 });
        return send(res, 200, { grant, action: c.action, expiresInSeconds: 60 });
      }

      if (req.method === 'POST' && p === '/stepup/email/start') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const action = body.action;
        if (!STEPUP_ACTIONS.includes(action)) return send(res, 400, { error: 'unknown action' });
        // Пока пароль активен, подтверждение — пароль, код не выдаётся.
        if (await passwordSignInAllowed(d.userId)) return send(res, 400, { error: 'confirm with password' });
        const profile = await storage.profileGet(d.userId);
        if (!profile) return send(res, 400, { error: 'account has no verified email' });
        const perAccount = await checkRate('stepupPerAccount', d.userId);
        if (!perAccount.allowed) return send(res, 429, { error: 'too many confirmation requests, try later' });
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        const recipient = await confirmationEmail(d.userId);
        await storage.emailCodeUpdateWithOutbox(stepupKey(d.userId), (e) => ({
          next: requestEmailCode(e, { nowMs: now(), codeHash: stepupCodeHash(d.userId, action, code) }),
          result: null,
        }), (tx) => mailTo(recipient, '', '', null, 'stepup_code', { code, action }, profile.locale ?? 'hy', tx), profile.locale ?? 'hy');
        return send(res, 202, { ok: true });
      }

      if (req.method === 'POST' && p === '/stepup/email/confirm') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const action = body.action;
        if (!STEPUP_ACTIONS.includes(action)) return send(res, 400, { error: 'unknown action' });
        const code = typeof body.code === 'string' ? body.code : '';
        const stepupToken = newAuthToken();
        const outcome = await storage.emailCodeUpdate(stepupKey(d.userId), (e) => {
          const out = checkEmailCode(e, {
            nowMs: now(),
            codeOk: !!e.codeHash && sameHex(stepupCodeHash(d.userId, action, code), e.codeHash),
            tokenHash: stepupTokenHash(d.userId, action, stepupToken),
          });
          return { next: out.next, result: out.outcome };
        });
        if (outcome === 'ok') return send(res, 200, { stepupToken });
        if (outcome === 'none') return send(res, 404, { error: 'no code was requested' });
        if (outcome === 'expired') return send(res, 410, { error: 'code expired, request a new one' });
        if (outcome === 'locked') return send(res, 403, { error: 'too many wrong codes, request a new one' });
        return send(res, 403, { error: 'wrong code' });
      }
      if (req.method === 'POST' && p === '/account/providers') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        if (!(await storage.profileGet(d.userId))) return send(res, 400, { error: 'account has no verified email' });
        // Привязка внешнего аккаунта: пароль, пока он активен; после привязки — код с почты (решение владельца).
        const confirmed = await verifyStepUp(d.userId, 'link-provider', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        const provider = body.provider;
        if (provider !== 'google' && provider !== 'apple') return send(res, 400, { error: 'provider must be google or apple' });
        if (!providers[provider]?.clientIds?.length) return send(res, 400, { error: 'provider is not enabled' });
        const nonce = typeof body.nonce === 'string' ? body.nonce : '';
        const spent = nonce === '' ? null : await storage.consumeAuthToken('nonce', authTokenHash('nonce', nonce), now());
        if (!spent) return send(res, 401, { error: 'nonce invalid or already used' });
        const checked = await verifyProviderToken(provider, body.idToken, nonce);
        if (!checked.ok) return send(res, checked.reason === 'unverified-email' ? 403 : 401, { error: `provider token rejected: ${checked.reason}` });
        const linked = await storage.linkProvider({ userId: d.userId, provider, sub: checked.identity.sub, email: checked.identity.email, nowMs: now() });
        if (linked === 'taken') return send(res, 409, { error: 'this provider account is linked to another InOne account' });
        if (linked === 'provider-set') return send(res, 409, { error: 'this provider is already linked to your account' });
        // Пароль после привязки отключается полностью: хэш подменяется случайным, непоказываемым значением.
        await storage.setPasswordHash(d.userId, hashPassword(randomBytes(32).toString('hex')));
        return send(res, 200, await accountLevelInfo(d.userId));
      }

      if (req.method === 'POST' && p === '/account/providers/remove') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const confirmed = await verifyStepUp(d.userId, 'remove-provider', body, d.deviceId);
        if (!confirmed.ok) return send(res, confirmed.status, { error: confirmed.error });
        const provider = body.provider;
        if (provider !== 'google' && provider !== 'apple') return send(res, 400, { error: 'provider must be google or apple' });
        const links = await storage.providerLinksOf(d.userId);
        if (!links.some((l) => l.provider === provider)) return send(res, 404, { error: 'provider is not linked' });
        if (links.length <= 1) return send(res, 409, { error: 'cannot remove the last sign-in method' });
        await storage.unlinkProvider(d.userId, provider);
        return send(res, 200, await accountLevelInfo(d.userId));
      }

      // ---------- регистрация по почте (модель аккаунта, этап 1; режим verified — по умолчанию) ----------
      if (req.method === 'POST' && p === '/register/email' && registrationMode === 'verified') {
        // Ответ одинаковый, есть такая почта в системе или нет: по ответу не узнать, кто уже зарегистрирован.
        const email = normalizeEmail(body.email);
        if (!isEmail(email)) return send(res, 400, { error: 'email must be a valid address' });
        const locale = resolveEmailLocale(body.locale);
        if (!locale) return send(res, 400, { error: 'locale must be hy, ru or en' });
        const perAddress = await checkRate('emailCodePerAddress', clientIp(req));
        const perEmail = await checkRate('emailCodePerEmail', email);
        if (!perAddress.allowed || !perEmail.allowed) return send(res, 429, { error: 'too many codes, try later' });
        if (!(await storage.userIdByEmail(email))) {
          const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
          await storage.emailCodeUpdateWithOutbox(email, (e) => ({
            next: requestEmailCode(e, { nowMs: now(), codeHash: emailCodeHash(email, code) }),
            result: null,
          }), (tx) => mailTo(email, '', '', null, 'registration_code', { code }, locale, tx), locale);
        }
        return send(res, 202, { ok: true });
      }

      if (req.method === 'POST' && p === '/register/email/confirm' && registrationMode === 'verified') {
        const email = normalizeEmail(body.email);
        if (!isEmail(email)) return send(res, 400, { error: 'email must be a valid address' });
        if (await storage.userIdByEmail(email)) return send(res, 409, { error: 'email already registered' });
        const code = typeof body.code === 'string' ? body.code : '';
        const token = randomBytes(24).toString('base64url');
        const outcome = await storage.emailCodeUpdate(email, (e) => {
          const out = checkEmailCode(e, {
            nowMs: now(),
            codeOk: !!e.codeHash && (sameHex(emailCodeHash(email, code), e.codeHash) || (!!devEmailCode && code === devEmailCode)),
            tokenHash: emailTokenHash(email, token),
          });
          return { next: out.next, result: out.outcome };
        });
        if (outcome === 'ok') return send(res, 200, { registrationToken: token });
        if (outcome === 'none') return send(res, 404, { error: 'no code was requested for this email' });
        if (outcome === 'expired') return send(res, 410, { error: 'code expired, request a new one' });
        if (outcome === 'locked') return send(res, 403, { error: 'too many wrong codes, request a new one' });
        return send(res, 403, { error: 'wrong code' });
      }

      if (req.method === 'POST' && p === '/register' && registrationMode === 'verified') {
        const email = normalizeEmail(body.email);
        const token = typeof body.registrationToken === 'string' ? body.registrationToken : '';
        // Лимит на регистрации с одного адреса: накрутка аккаунтов стоит денег (D5).
        const reg = await checkRate('registrationsPerAddress', clientIp(req));
        if (!reg.allowed) return send(res, 429, { error: 'too many registrations from this address', retryAt: new Date(reg.retryAt).toISOString() });
        if (!isEmail(email) || token === '') return send(res, 400, { error: 'email and registrationToken required' });
        if (typeof body.password !== 'string' || body.password.length < MIN_PASSWORD_LENGTH) {
          return send(res, 400, { error: `password required (min ${MIN_PASSWORD_LENGTH} chars)` });
        }
        const nickError = validateNickname(body.nickname);
        if (nickError) return send(res, 400, { error: nickError });
        if (await storage.userIdByEmail(email)) return send(res, 409, { error: 'email already registered' });
        if (await storage.searchNickname(body.nickname)) return send(res, 409, { error: 'nickname taken' });
                const hasPhoneV = body.phone !== undefined && body.phone !== null && body.phone !== '';
        if (requirePhone && !hasPhoneV) return send(res, 400, { error: 'phone required' });
        const phoneV = hasPhoneV ? normalizePhone(body.phone, { blockedCountries: phoneBlockedCountries, allowedCountries: phoneAllowedCountries }) : null;
        if (phoneV?.error) return send(res, 400, { error: phoneV.error });
        if (phoneV && (await storage.phoneOwner(phoneV.value.e164))) return send(res, 409, { error: 'phone already used by another account' });
// Токен одноразовый: гасится до создания аккаунта, чтобы им нельзя было воспользоваться дважды.
        const used = await storage.emailCodeUpdate(email, (e) => {
          const out = useEmailToken(e, { nowMs: now(), tokenOk: !!e.tokenHash && sameHex(emailTokenHash(email, token), e.tokenHash) });
          return { next: out.next, result: { outcome: out.outcome, locale: e.locale ?? 'hy' } };
        });
        if (used.outcome === 'expired') return send(res, 410, { error: 'registration token expired' });
        if (used.outcome !== 'ok') return send(res, 403, { error: 'registration token invalid' });
        const userId = newUserId();
        const created = await storage.createVerifiedAccount({
          userId, passwordHash: hashPassword(body.password), email, nickname: body.nickname, nowMs: now(), joinDefaultOrg: defaultOrgAutoJoin, locale: used.locale,
        });
        if (created !== 'ok') {
          const error = created === 'nickname' ? 'nickname taken' : created === 'email' ? 'email already registered' : 'account exists';
          return send(res, 409, { error });
        }
        if (phoneV) {
      const e164 = phoneV.value.e164;
      try {
        if (smsEnabled) await sendPhoneCode(userId, e164);
        else await storage.phoneUpdate(userId, () => ({ next: { phone: e164, verified: false, codeHash: null, codeAttempts: 0, codeExpiresAt: 0, sends: [] }, result: 'saved' }));
      } catch (e) {
        if (e.code === '23505') return send(res, 409, { error: 'phone already used by another account' });
        throw e;
      }
    }
    return send(res, 200, { userId, nickname: body.nickname, verificationLevel: 1 });
      }

      // ---------- поиск по нику и свой профиль (модель аккаунта, этап 1) ----------
      if (testUi && req.method === 'GET' && p.startsWith('/test-ui/')) {
        const file = TEST_UI_FILES[p.slice('/test-ui/'.length)];
        if (!file) return send(res, 404, { error: 'not found' });
        res.writeHead(200, { 'content-type': file.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
        return res.end(readFileSync(new URL(`../${file.dir}/${file.name}`, import.meta.url)));
      }
      if (req.method === 'GET' && p === '/users/search') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const perAccount = await checkRate('searchPerAccount', d.userId);
        const perAddress = await checkRate('searchPerAddress', clientIp(req));
        if (!perAccount.allowed || !perAddress.allowed) return send(res, 429, { error: 'too many searches, try later' });
        const nickname = new URL(req.url, 'http://localhost').searchParams.get('nickname') ?? '';
        if (validateNickname(nickname)) return send(res, 400, { error: 'nickname has an invalid format' });
        const found = await storage.searchNickname(nickname);
        if (!found) return send(res, 404, { error: 'not found' });
        if (!(await sharesOrgOrLink(d.userId, found.userId))) return send(res, 404, { error: 'not found' });
        // Почта и номер в ответе не отдаются: найти пользователя можно только по нику.
        const info = await accountLevelInfo(found.userId);
        return send(res, 200, { userId: found.userId, nickname: found.nickname, verificationLevel: info.verificationLevel });
      }

      if (req.method === 'GET' && p === '/profile') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const info = await accountLevelInfo(d.userId);
        const profile = await storage.profileGet(d.userId);
        info.locale = profile?.locale ?? 'hy';
        info.avatarAssetId = profile?.avatarAssetId ?? null;
        // Platform role is a presentation hint only; every privileged route enforces it server-side.
        info.platformRole = await storage.platformRoleOf(d.userId);
        // Подсказка (решение владельца): аккаунт связан с Google или Apple, а на этом устройстве биометрия ещё не включена.
        if (info.providers.length > 0 && !(await storage.signingKeyGet(key(d.userId, d.deviceId)))) {
          info.securityHints = [...info.securityHints, 'offer_biometric'];
        }
        return send(res, 200, info);
      }

      if (req.method === 'PATCH' && p === '/profile/avatar') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        if (!Object.hasOwn(body, 'avatarAssetId')) return send(res, 400, { error: 'avatarAssetId is required; use null to remove the avatar' });
        const fileId = body.avatarAssetId;
        if (fileId !== null && (typeof fileId !== 'string' || fileId.length < 8 || fileId.length > 128)) {
          return send(res, 400, { error: 'avatarAssetId must be a file id or null' });
        }
        const result = await storage.profileAvatarSet(d.userId, fileId ?? null);
        if (result === 'not_found') return send(res, 404, { error: 'profile not found' });
        if (result !== 'ok') return send(res, 409, { error: 'avatar file is not a completed personal avatar', code: 'invalid_avatar_asset' });
        return send(res, 200, { avatarAssetId: fileId ?? null });
      }

      if (req.method === 'PATCH' && p === '/profile/locale') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const locale = body.locale;
        if (!EMAIL_LOCALES.has(locale)) return send(res, 400, { error: 'locale must be hy, ru or en' });
        if (!(await storage.profileLocaleSet(d.userId, locale))) return send(res, 404, { error: 'profile not found' });
        return send(res, 200, { locale });
      }

      if (req.method === 'POST' && p === '/register' && registrationMode === 'open') {
        const { userId, password, phone } = body;
        // Лимит на регистрации с одного адреса: накрутка аккаунтов и SMS стоит денег (D5).
        const reg = await checkRate('registrationsPerAddress', clientIp(req));
        if (!reg.allowed) return send(res, 429, { error: 'too many registrations from this address', retryAt: new Date(reg.retryAt).toISOString() });
        if (!userId || typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
          return send(res, 400, { error: 'userId and password (min 8 chars) required' });
        }
        const hasPhone = phone !== undefined && phone !== null;
        if (requirePhone && !hasPhone) return send(res, 400, { error: 'phone required' });
        const phoneNorm = hasPhone ? normalizePhone(phone, { blockedCountries: phoneBlockedCountries, allowedCountries: phoneAllowedCountries }) : null;
        if (phoneNorm?.error) return send(res, 400, { error: phoneNorm.error });
        if (phoneNorm) {
          // На один номер SMS приходят не чаще заданного за сутки, с любого адреса и с любого аккаунта.
          const perPhone = await checkRate('phoneRegistrationPerPhone', phoneNorm.value.e164);
          // Когда SMS подключены, регистрация с номером тратит тот же суточный лимит SMS на номер.
          if (smsEnabled) {
            const smsCount = await checkRate('smsPerPhone', phoneNorm.value.e164);
            if (!smsCount.allowed) return send(res, 429, { error: 'too many codes for this phone, try tomorrow', retryAt: new Date(smsCount.retryAt).toISOString() });
          }
          if (!perPhone.allowed) return send(res, 429, { error: 'too many codes for this phone, try tomorrow', retryAt: new Date(perPhone.retryAt).toISOString() });
        }
        if (phoneNorm && (await storage.phoneOwner(phoneNorm.value.e164))) return send(res, 409, { error: 'phone already used by another account' });
        if (!(await storage.addAccount(userId, hashPassword(password), { joinDefaultOrg: defaultOrgAutoJoin }))) return send(res, 409, { error: 'account exists' });
        // Номер подтверждается кодом из SMS: до подтверждения он не даёт права на восстановление (D5).
        if (phoneNorm) {
          const e164 = phoneNorm.value.e164;
          // SMS пока не подключён: номер закрепляется за аккаунтом в ожидании подтверждения, код не отправляется.
          try {
            if (smsEnabled) await sendPhoneCode(userId, e164);
            else await storage.phoneUpdate(userId, () => ({ next: { phone: e164, verified: false, codeHash: null, codeAttempts: 0, codeExpiresAt: 0, sends: [] }, result: 'saved' }));
          } catch (e) {
            if (e.code === '23505') return send(res, 409, { error: 'phone already used by another account' });
            throw e;
          }
        }
        return send(res, 200, { ok: true });
      }

      if (req.method === 'POST' && p === '/account/phone') {
      if (!smsEnabled) return send(res, 503, { error: 'SMS verification is not available yet' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        // Смена номера требует пароль: украденное устройство само по себе номер не меняет (D5).
        const stored = await storage.accountHash(d.userId);
        if (typeof body.password !== 'string' || !(await passwordSignInAllowed(d.userId)) || !checkPassword(body.password, stored)) return send(res, 403, { error: 'password required to change the phone' });
        const phoneNorm = normalizePhone(body.phone, { blockedCountries: phoneBlockedCountries, allowedCountries: phoneAllowedCountries });
        if (phoneNorm.error) return send(res, 400, { error: phoneNorm.error });
        const holder = await storage.phoneOwner(phoneNorm.value.e164);
        if (holder && holder !== d.userId) return send(res, 409, { error: 'phone already used by another account' });
        const perPhone = await checkRate('smsPerPhone', phoneNorm.value.e164);
        if (!perPhone.allowed) return send(res, 429, { error: 'too many codes for this phone, try tomorrow', retryAt: new Date(perPhone.retryAt).toISOString() });
        let outcome;
        try {
          outcome = await sendPhoneCode(d.userId, phoneNorm.value.e164);
        } catch (e) {
          if (e.code === '23505') return send(res, 409, { error: 'phone already used by another account' });
          throw e;
        }
        if (outcome === 'limit') return send(res, 429, { error: 'too many codes, try later' });
        return send(res, 202, { ok: true });
      }

      if (req.method === 'POST' && p === '/account/phone/confirm') {
      if (!smsEnabled) return send(res, 503, { error: 'SMS verification is not available yet' });
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const code = body.code;
        const matches = (p0) => typeof code === 'string' && !!p0.codeHash && sameHex(phoneCodeHash(d.userId, code), p0.codeHash);
        const current = await storage.phoneGet(d.userId);
        // Один подтверждённый номер — один аккаунт: номер, уже подтверждённый другим аккаунтом, не принимается.
        if (checkPhoneCode(current, { nowMs: now(), codeOk: matches(current) }).outcome === 'ok') {
          const owner = await storage.verifiedPhoneOwner(current.phone);
          if (owner !== null && owner !== d.userId) return send(res, 409, { error: 'phone already used by another account' });
        }
        let outcome;
        try {
          outcome = await storage.phoneUpdate(d.userId, (p0) => {
            const out = checkPhoneCode(p0, { nowMs: now(), codeOk: matches(p0) });
            return { next: out.next, result: out.outcome };
          });
        } catch (e) {
          if (e.code === '23505') return send(res, 409, { error: 'phone already used by another account' });
          throw e;
        }
        if (outcome === 'ok') return send(res, 200, { ok: true });
        if (outcome === 'none') return send(res, 404, { error: 'no code requested' });
        if (outcome === 'expired') return send(res, 410, { error: 'code expired' });
        return send(res, 403, { error: 'wrong code' });
      }

      // ---------- отмена отложенного входа по коду из письма (аккаунт без активных устройств) ----------
      if (req.method === 'POST' && p === '/admission/cancel') {
        const email = normalizeEmail(body.email);
        const perEmail = await checkRate('deviceWaitCancelPerEmail', email);
        if (!perEmail.allowed) return send(res, 429, { error: 'too many attempts, try later' });
        const userId = await storage.userIdByEmail(email);
        const code = typeof body.code === 'string' ? body.code : '';
        const waits = userId ? await storage.deviceWaitsOf(userId) : [];
        const match = waits.find((w) => sameHex(deviceWaitCodeHash(userId, w.deviceId, code), w.cancelHash));
        if (!match) return send(res, 403, { error: 'wrong code' });
        await storage.deviceWaitDelete(userId, match.deviceId);
        return send(res, 200, { ok: true, deviceId: match.deviceId });
      }
      if (req.method === 'POST' && p === '/token/refresh') {
  const raw = typeof body.refreshToken === 'string' ? body.refreshToken : '';
  const r = raw ? await storage.consumeRefreshToken(raw, now()) : { state: 'unknown' };
  if (r.state === 'ok') {
    let rec = await storage.deviceRecord(r.deviceKey);
    if (rec) {
      await finalizeRecoveryIfDue(rec.userId);
      rec = await storage.deviceRecord(r.deviceKey);
    }
    if (!rec || rec.revoked) return send(res, 401, { error: 'device revoked', code: 'device_revoked' });
    return send(res, 200, sessionBody(await issueSession(r.deviceKey), rec.deviceId));
  }
  if (r.state === 'reused') {
    // Повтор старого токена обновления: сессия устройства отзывается целиком, событие уходит в журнал.
    const rec = await storage.deviceRecord(r.deviceKey);
    if (rec) await revokeDevice(rec);
    await storage.endSession(r.deviceKey);
    if (logger) logger.warn('refresh token reused: device session revoked', { event: 'refresh_reuse' });
    return send(res, 401, { error: 'refresh token reused: session revoked', code: 'refresh_reused' });
  }
  if (r.state === 'expired') return send(res, 401, { error: 'refresh token expired', code: 'refresh_expired' });
  return send(res, 401, { error: 'refresh token unknown', code: 'refresh_unknown' });
}
if (req.method === 'POST' && p === '/logout') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  await storage.endSession(key(d.userId, d.deviceId));
  await storage.deletePushToken(key(d.userId, d.deviceId));
  return send(res, 200, { ok: true });
}
if (req.method === 'POST' && p === '/files') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  if (!(await currentFlags())['files.enabled']) return send(res, 403, { error: 'feature disabled: files', code: 'feature_disabled' });
  const { kind, size, sha256: digest, roomId: forRoom, orgId: forOrg, contentType } = body;
  if (!FILE_LIMITS[kind]) return send(res, 400, { error: 'unknown kind' });
  if (!Number.isInteger(size) || size <= 0 || size > FILE_LIMITS[kind]) return send(res, 413, { error: `size must be 1..${FILE_LIMITS[kind]} bytes for ${kind}` });
  if (typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return send(res, 400, { error: 'sha256 must be 64 lowercase hex characters' });
  if (['avatar', 'org_cover'].includes(kind) && !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) return send(res, 400, { error: 'avatar and organization cover require JPEG, PNG or WebP contentType' });
  if (forRoom !== undefined) {
    if (typeof forRoom !== 'string') return send(res, 400, { error: 'roomId must be a string' });
    const r = await storage.getRoom(forRoom);
    if (!r) return send(res, 404, { error: 'room not found' });
    if (!r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
    if (!hasCapability(r, d.userId, 'send_messages')) return send(res, 403, { error: 'missing capability: send_messages' });
  } else if (forOrg !== undefined) {
    if (typeof forOrg !== 'string' || kind !== 'org_cover') return send(res, 400, { error: 'orgId is supported only for organization covers' });
    const accessGate = await orgGate(d.userId, forOrg);
    if (accessGate) return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
    const role = await storage.orgRoleOf(forOrg, d.userId);
    if (!['owner', 'admin'].includes(role)) return send(res, 403, { error: 'organization owner or admin required', code: 'org_role_required' });
  } else if (kind !== 'avatar') return send(res, 400, { error: 'roomId or orgId is required for this kind' });
  if (kind === 'avatar' && (forRoom !== undefined || forOrg !== undefined)) return send(res, 400, { error: 'avatar uploads must be personal' });
  if (kind === 'org_cover' && (forRoom !== undefined || forOrg === undefined)) return send(res, 400, { error: 'org_cover requires orgId and cannot target a room' });
  if (forRoom !== undefined && forOrg !== undefined) return send(res, 400, { error: 'roomId and orgId are mutually exclusive' });
  let fileOrg = forOrg ?? null;
  let orgQuota = null;
  if (forRoom !== undefined) {
    fileOrg = await storage.roomOrg(forRoom);
    if (fileOrg) orgQuota = (await storage.orgSettings(fileOrg)).fileQuotaBytes;
  } else if (forOrg !== undefined) {
    orgQuota = (await storage.orgSettings(forOrg)).fileQuotaBytes;
  }
  const fileId = randomBytes(16).toString('hex');
  const reservation = await storage.reserveFile({
    fileId,
    ownerId: d.userId,
    ownerDeviceId: d.deviceId,
    roomId: forRoom ?? null,
    orgId: fileOrg,
    contentType: ['avatar', 'org_cover'].includes(kind) ? contentType : null,
    kind,
    size,
    sha256: digest,
    createdAt: now(),
    ownerQuotaBytes: quotaBytes,
    orgQuotaBytes: orgQuota,
    pendingLimit: PENDING_LIMIT,
  });
  if (!reservation.ok) {
    if (reservation.reason === 'pending_limit') return send(res, 429, { error: 'too many unfinished uploads' });
    if (reservation.reason === 'org_quota') return send(res, 413, { error: 'organization storage quota exceeded', code: 'org_quota_exceeded' });
    return send(res, 413, { error: 'storage quota exceeded' });
  }
  const expires = now() + UPLOAD_TTL_MS;
  const path = `/objects/${fileId}?expires=${expires}&sig=${signFor('PUT', fileId, expires, size, digest, d.userId, d.deviceId)}`;
  return send(res, 200, { fileId, uploadUrl: absoluteUrl(req, path), method: 'PUT', headers: { 'content-length': String(size) }, expiresAt: new Date(expires).toISOString() });
}
const fileDone = p.match(/^\/files\/([^/]+)\/complete$/);
if (req.method === 'POST' && fileDone) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const fileId = decodeURIComponent(fileDone[1]);
  const f = await storage.getFile(fileId);
  if (!f || f.ownerId !== d.userId) return send(res, 404, { error: 'not found' });
  if (f.ownerDeviceId !== d.deviceId) return send(res, 403, { error: 'file upload belongs to another device' });
  if (f.status !== 'uploaded') return send(res, 409, { error: 'file is not uploaded yet' });
  if (f.roomId) {
    const room = await storage.getRoom(f.roomId);
    if (!room || !room.members.includes(d.userId)) {
      await discardFileUpload(fileId);
      return send(res, 403, { error: 'not a member' });
    }
    if (!hasCapability(room, d.userId, 'send_messages')) {
      await discardFileUpload(fileId);
      return send(res, 403, { error: 'missing capability: send_messages' });
    }
  }
  if (!(await storage.markFileReady(fileId, now(), d.userId, d.deviceId))) {
    await discardFileUpload(fileId);
    return send(res, 403, { error: 'current device/room authorization is no longer valid' });
  }
  return send(res, 200, { fileId, status: 'ready' });
}
const fileLink = p.match(/^\/files\/([^/]+)\/url$/);
if (req.method === 'GET' && fileLink) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const fileId = decodeURIComponent(fileLink[1]);
  const f = await storage.getFile(fileId);
  if (!f) return send(res, 404, { error: 'not found' });
  if (f.roomId) {
    const r = await storage.getRoom(f.roomId);
    if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
  } else if (f.orgId) {
    const accessGate = await orgGate(d.userId, f.orgId);
    if (accessGate) return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
  } else if (f.ownerId !== d.userId) return send(res, 403, { error: 'not the owner' });
  if (f.status !== 'ready') return send(res, 409, { error: 'file is not ready' });
  const expires = now() + DOWNLOAD_TTL_MS;
  const signature = signDownloadFor(fileId, expires, d.userId, d.deviceId);
  return send(res, 200, { downloadUrl: absoluteUrl(req, `/objects/${fileId}?expires=${expires}&sig=${signature}`), expiresAt: new Date(expires).toISOString() });
}
if (req.method === 'GET' && p === '/devices/mine') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  return send(res, 200, { devices: await storage.listDevicesFor(d.userId) });
}
if ((req.method === 'PUT' || req.method === 'DELETE') && p === '/devices/me/push') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  if (req.method === 'DELETE') {
    await storage.deletePushToken(key(d.userId, d.deviceId));
    return send(res, 200, { registered: false });
  }
  if (!(await currentFlags())['push.enabled']) return send(res, 403, { error: 'feature disabled: push', code: 'feature_disabled' });
  const { provider, token } = body;
  if (provider !== 'fcm') return send(res, 400, { error: 'provider must be fcm; iOS is routed through FCM to APNs' });
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(token)) {
    return send(res, 400, { error: 'a 22-character Firebase Installation ID is required' });
  }
  const deviceKey = key(d.userId, d.deviceId);
  const registration = pushDelivery ? pushDelivery.encryptRegistrationId(token, deviceKey) : token;
  await storage.setPushToken(deviceKey, 'fcm', registration, now());
  return send(res, 200, { registered: true });
}
const callRoute = p.match(/^\/calls\/([^/]+)(?:\/(answer|decline|end|signals))?$/);
if (req.method === 'GET' && p === '/calls/incoming') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const rate = await checkRate('incomingCallsPerAccount', d.userId);
  if (!rate.allowed) return send(res, 429, { error: 'too many incoming call checks', retryAt: new Date(rate.retryAt).toISOString() });
  if (await enforceCallRate(res, req, d, 'incomingCallsPerDevice', 'incomingCallsPerAddress')) return;
  const incoming = await storage.callsIncoming(d.userId, now());
  return send(res, 200, {
    calls: incoming.map((call) => ({
      ...call,
      iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }],
    })),
  });
}
if (req.method === 'POST' && p === '/calls') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const rate = await checkRate('callsPerAccount', d.userId);
  if (!rate.allowed) return send(res, 429, { error: 'too many call attempts', retryAt: new Date(rate.retryAt).toISOString() });
  if (await enforceCallRate(res, req, d, 'callsPerDevice', 'callsPerAddress')) return;
  const { roomId, media, clientCallId } = body;
  if (typeof roomId !== 'string' || !roomId.trim() || media !== 'audio' ||
      typeof clientCallId !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(clientCallId)) {
    return send(res, 400, { error: 'roomId, media=audio and clientCallId are required' });
  }
  const callId = randomBytes(16).toString('hex');
  const createdAt = now();
  const expiresAt = createdAt + 45_000;
  const result = await storage.callCreate({ callId, roomId, callerId: d.userId, callerDeviceId: d.deviceId, clientCallId, createdAt, expiresAt });
  if (!result.ok) {
    if (result.reason === 'not_direct_room') return send(res, 400, { error: 'audio calls require a conversation with exactly two active members' });
    if (result.reason === 'not_member') return send(res, 403, { error: 'current conversation membership is required' });
    if (result.reason === 'idempotency_conflict') return send(res, 409, { error: 'clientCallId was already used for a different conversation', code: 'call_idempotency_conflict' });
    if (result.reason === 'device_mismatch' || result.reason === 'inactive_device') return callFailure(res, result.reason);
    return send(res, 409, { error: 'one of the participants is already in a call', code: 'participant_busy' });
  }
  await notifyCallDevices(result.call, result.call.state);
  return send(res, result.replayed ? 200 : 201, {
    ...result.call,
    iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }],
  });
}
if (callRoute && req.method === 'GET' && !callRoute[2]) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const callId = decodeURIComponent(callRoute[1]);
  const expired = await storage.callExpire(callId, now());
  if (expired) {
    await notifyCallDevices(expired, 'expired');
    await recordExpiredCallActivity(expired);
  }
  const call = await storage.callGetForUser(callId, d.userId, d.deviceId);
  if (!call) return send(res, 404, { error: 'call not found' });
  return send(res, 200, { call });
}
if (callRoute && req.method === 'POST' && callRoute[2] && callRoute[2] !== 'signals') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const callId = decodeURIComponent(callRoute[1]);
  if (await enforceCallRate(res, req, d, 'callActionsPerDevice', 'callActionsPerAddress')) return;
  const expired = await storage.callExpire(callId, now());
  if (expired) {
    await notifyCallDevices(expired, 'expired');
    await recordCallActivity(expired, 'call_missed', 'Missed call', 'An audio call was not answered');
    return send(res, 410, { error: 'call expired', code: 'call_expired' });
  }
  const action = callRoute[2];
  const result = await storage.callTransition(callId, d.userId, d.deviceId, action, now());
  if (!result.ok) return callFailure(res, result.reason);
  await notifyCallDevices(result.call, result.call.state);
  if (result.call.state === 'declined') {
    await recordCallActivity(result.call, 'call_missed', 'Missed call', 'An audio call was declined');
  } else if (result.call.state === 'ended') {
    await recordCallActivity(result.call, 'call_ended', 'Audio call ended', 'An audio call ended');
  }
  return send(res, 200, { call: result.call });
}
if (callRoute && req.method === 'POST' && callRoute[2] === 'signals') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const rate = await checkRate('callSignalsPerAccount', d.userId);
  if (!rate.allowed) return send(res, 429, { error: 'too many call signaling attempts', retryAt: new Date(rate.retryAt).toISOString() });
  if (await enforceCallRate(res, req, d, 'callSignalsPerDevice', 'callSignalsPerAddress')) return;
  const callId = decodeURIComponent(callRoute[1]);
  const expired = await storage.callExpire(callId, now());
  if (expired) {
    await notifyCallDevices(expired, 'expired');
    await recordCallActivity(expired, 'call_missed', 'Missed call', 'An audio call was not answered');
    return send(res, 410, { error: 'call expired', code: 'call_expired' });
  }
  const signal = body.signal;
  if (signal === null || typeof signal !== 'object' || Array.isArray(signal) ||
      !['offer', 'answer', 'ice'].includes(signal.type) || Buffer.byteLength(JSON.stringify(signal), 'utf8') > 16 * 1024) {
    return send(res, 400, { error: 'invalid WebRTC signal', code: 'invalid_call_signal' });
  }
  if (['offer', 'answer'].includes(signal.type)) {
    if (typeof signal.sdp !== 'string' || signal.sdp.length < 1 || signal.sdp.length > 12_000) {
      return send(res, 400, { error: 'SDP must be 1..12000 characters' });
    }
  } else if (typeof signal.candidate !== 'string' || signal.candidate.length < 1 || signal.candidate.length > 4096 ||
      signal.sdpMid !== undefined && (typeof signal.sdpMid !== 'string' || signal.sdpMid.length > 256) ||
      signal.sdpMLineIndex !== undefined && (!Number.isInteger(signal.sdpMLineIndex) || signal.sdpMLineIndex < 0 || signal.sdpMLineIndex > 65535)) {
    return send(res, 400, { error: 'invalid ICE candidate' });
  }
  const result = await storage.callSignalAppend(callId, d.userId, d.deviceId, signal, now());
  if (!result.ok) return callFailure(res, result.reason);
  const call = await storage.callGetForUser(callId, d.userId, d.deviceId);
  await notifyCallDevices(call, 'signal', result.sequence);
  return send(res, 200, { sequence: result.sequence });
}
if (callRoute && req.method === 'GET' && callRoute[2] === 'signals') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  if (await enforceCallRate(res, req, d, 'callSignalReadsPerDevice', 'callSignalReadsPerAddress')) return;
  const callId = decodeURIComponent(callRoute[1]);
  const afterRaw = url.searchParams.get('after') ?? '0';
  if (!/^\d{1,12}$/.test(afterRaw) || Number(afterRaw) > Number.MAX_SAFE_INTEGER) return send(res, 400, { error: 'after must be a non-negative sequence' });
  const expired = await storage.callExpire(callId, now());
  if (expired) {
    await notifyCallDevices(expired, 'expired');
    await recordCallActivity(expired, 'call_missed', 'Missed call', 'An audio call was not answered');
  }
  const result = await storage.callSignalsFor(callId, d.userId, d.deviceId, Number(afterRaw));
  if (!result) return send(res, 404, { error: 'call not found' });
  if (result.ok === false) return callFailure(res, result.reason);
  return send(res, 200, result);
}
const WORKSPACE_MODULES = ['messages', 'organization', 'profile', 'system_status'];
if (req.method === 'GET' && p === '/workspace/preferences') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  return send(res, 200, await storage.workspacePreferencesGet(d.userId));
}
if (req.method === 'PATCH' && p === '/workspace/preferences') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const { moduleOrder, hiddenModuleIds } = body;
  if (!Array.isArray(moduleOrder) || moduleOrder.length !== WORKSPACE_MODULES.length ||
      moduleOrder.some((item) => typeof item !== 'string' || !WORKSPACE_MODULES.includes(item)) ||
      new Set(moduleOrder).size !== WORKSPACE_MODULES.length) {
    return send(res, 400, { error: 'moduleOrder must contain each supported module exactly once', code: 'invalid_workspace_preferences' });
  }
  if (!Array.isArray(hiddenModuleIds) || hiddenModuleIds.some((item) =>
      typeof item !== 'string' || !WORKSPACE_MODULES.includes(item) || ['messages', 'profile'].includes(item)) ||
      new Set(hiddenModuleIds).size !== hiddenModuleIds.length) {
    return send(res, 400, { error: 'hiddenModuleIds contains an unsupported or mandatory module', code: 'invalid_workspace_preferences' });
  }
  const preferences = await storage.workspacePreferencesSet(d.userId, moduleOrder, hiddenModuleIds, now());
  return send(res, 200, preferences);
}
if (req.method === 'POST' && p === '/projects') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const { orgId, title: rawTitle, summary: rawSummary = '', status = 'planned', startAt = null, dueAt = null } = body;
  const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  const summary = typeof rawSummary === 'string' ? rawSummary.trim() : null;
  if (typeof orgId !== 'string' || !orgId.trim() || title.length < 1 || title.length > 160 ||
      summary === null || summary.length > 2000 ||
      !['planned', 'active', 'on_hold', 'completed', 'cancelled'].includes(status) ||
      startAt !== null && (!Number.isSafeInteger(startAt) || startAt < 0) ||
      dueAt !== null && (!Number.isSafeInteger(dueAt) || dueAt < 0)) {
    return send(res, 400, { error: 'invalid project fields', code: 'invalid_project' });
  }
  const projectId = randomBytes(16).toString('hex');
  const result = await storage.projectCreate({
    projectId, orgId, actorId: d.userId, title, summary, status, startAt, dueAt, updatedAt: now(),
  });
  if (!result.ok) {
    if (result.reason === 'not_found') return send(res, 404, { error: 'organization not found' });
    return send(res, 403, { error: 'organization owner or admin required', code: 'org_role_required' });
  }
  await recordOrgActivity(orgId, 'project_created', 'Project created', title, 'project', projectId, `project-created:${projectId}`);
  return send(res, 201, { project: result.project });
}
const roomProjectRoute = p.match(/^\/rooms\/([^/]+)\/project$/);
if (req.method === 'POST' && roomProjectRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const roomId = decodeURIComponent(roomProjectRoute[1]);
  const projectId = body.projectId;
  if (typeof projectId !== 'string' || projectId.trim().length === 0) return send(res, 400, { error: 'projectId is required' });
  const result = await storage.projectLinkRoom({ roomId, projectId, actorId: d.userId, linkedAt: now() });
  if (result === 'project_not_found') return send(res, 404, { error: 'project not found' });
  if (result === 'not_member') return send(res, 403, { error: 'room membership required' });
  if (result !== 'ok') return send(res, 403, { error: 'organization and room owner/admin permission required' });
  const project = await storage.projectGetForUser(projectId, d.userId);
  if (project) await recordOrgActivity(project.orgId, 'project_updated', 'Project linked to conversation', project.title, 'project', projectId, `project-room-link:${roomId}:${projectId}`);
  return send(res, 200, { ok: true, projectId });
}
if (req.method === 'GET' && roomProjectRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const project = await storage.projectGetForRoom(decodeURIComponent(roomProjectRoute[1]), d.userId);
  if (!project) return send(res, 404, { error: 'project not found' });
  return send(res, 200, { project });
}
const projectRoute = p.match(/^\/projects\/([^/]+)$/);
if (req.method === 'GET' && projectRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const project = await storage.projectGetForUser(decodeURIComponent(projectRoute[1]), d.userId);
  if (!project) return send(res, 404, { error: 'project not found' });
  return send(res, 200, { project });
}
if (req.method === 'GET' && p === '/activity') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const rawLimit = url.searchParams.get('limit') ?? '20';
  if (!/^\d{1,2}$/.test(rawLimit)) return send(res, 400, { error: 'limit must be 1..50' });
  const limit = Number(rawLimit);
  if (limit < 1 || limit > 50) return send(res, 400, { error: 'limit must be 1..50' });
  let before = null;
  const cursor = url.searchParams.get('cursor');
  if (cursor !== null) {
    const parts = cursor.split('.');
    if (parts.length !== 2 || parts[0].length > 512 || !sameSig(parts[1], createHmac('sha256', objectSecret).update(parts[0]).digest('base64url'))) {
      return send(res, 400, { error: 'invalid activity cursor', code: 'invalid_cursor' });
    }
    try {
      const decoded = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      if (decoded.userId !== d.userId || !Number.isSafeInteger(decoded.createdAt) ||
          typeof decoded.eventId !== 'string' || decoded.eventId.length < 1 || decoded.eventId.length > 128) throw new Error('invalid');
      before = { createdAt: decoded.createdAt, eventId: decoded.eventId };
    } catch {
      return send(res, 400, { error: 'invalid activity cursor', code: 'invalid_cursor' });
    }
  }
  const rows = await storage.activityList(d.userId, before, limit + 1);
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  let nextCursor = null;
  if (hasMore && items.length) {
    const last = items[items.length - 1];
    const payload = Buffer.from(JSON.stringify({ userId: d.userId, createdAt: last.createdAt, eventId: last.id })).toString('base64url');
    const signature = createHmac('sha256', objectSecret).update(payload).digest('base64url');
    nextCursor = `${payload}.${signature}`;
  }
  return send(res, 200, { items, nextCursor });
}
if (req.method === 'GET' && p === '/config') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const version = await storage.flagVersion();
  const etag = `"v${version}"`;
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { etag });
    return res.end();
  }
  res.setHeader('etag', etag);
  return send(res, 200, { version, flags: await currentFlags() });
}
if (req.method === 'GET' && p === '/config/public') {
  return send(res, 200, { version: await storage.flagVersion(), flags: publicFlags(await storage.flagOverrides()) });
}
// Заявки на создание организации (шаг 5.3). Документы видят заявитель и администрация платформы (только просмотр);
// решение принимает только владелец платформы. Каждое решение и каждый просмотр администрации пишутся в журнал.
const orgReqOne = p.match(/^\/org-requests\/([^/]+)$/);
const orgReqDocs = p.match(/^\/org-requests\/([^/]+)\/documents$/);
const orgReqDoc = p.match(/^\/org-requests\/([^/]+)\/documents\/([^/]+)$/);
const orgReqDecision = p.match(/^\/org-requests\/([^/]+)\/decision$/);
if (req.method === 'POST' && p === '/org-requests') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 120) return send(res, 400, { error: 'name must be 2..120 characters' });
  const requestId = randomBytes(12).toString('hex');
  await storage.createOrgRequest({ requestId, applicantId: d.userId, name, createdAt: now() });
  return send(res, 200, { requestId, status: 'pending' });
}
if (req.method === 'GET' && p === '/org-requests') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const role = await storage.platformRoleOf(d.userId);
  return send(res, 200, { requests: await storage.listOrgRequests({ userId: d.userId, all: role === 'owner' || role === 'admin' }) });
}
if (req.method === 'GET' && orgReqOne) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const requestId = decodeURIComponent(orgReqOne[1]);
  const r = await storage.getOrgRequest(requestId);
  if (!r) return send(res, 404, { error: 'not found' });
  const role = await storage.platformRoleOf(d.userId);
  const staff = role === 'owner' || role === 'admin';
  if (r.applicantId !== d.userId && !staff) return send(res, 404, { error: 'not found' });
  if (staff && r.applicantId !== d.userId) await storage.logOrgRequest(requestId, d.userId, 'view', now());
  return send(res, 200, { request: r, documents: await storage.listOrgRequestDocuments(requestId) });
}
if (req.method === 'POST' && orgReqDocs) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const requestId = decodeURIComponent(orgReqDocs[1]);
  const r = await storage.getOrgRequest(requestId);
  if (!r || r.applicantId !== d.userId) return send(res, 404, { error: 'not found' });
  if (r.status !== 'pending') return send(res, 409, { error: 'request is already decided' });
  const kind = typeof body.kind === 'string' ? body.kind : '';
  if (!['registration', 'authority', 'other'].includes(kind)) return send(res, 400, { error: 'kind must be registration, authority or other' });
  const content = typeof body.contentBase64 === 'string' ? Buffer.from(body.contentBase64, 'base64') : null;
  if (!content || content.length === 0) return send(res, 400, { error: 'contentBase64 is required' });
  if (content.length > 5 * 1024 * 1024) return send(res, 413, { error: 'document is larger than 5 MiB' });
  const metadata = normalizeDocumentMetadata(body.filename, body.mimeType, content);
  if (!metadata) return send(res, 400, { error: 'filename or supported document MIME type is invalid' });
  const docId = randomBytes(12).toString('hex');
  if (!docsKey) return send(res, 503, { error: 'document storage is not configured' });
  const objectKey = randomBytes(16).toString('hex');
  await objectStore.put(objectKey, encryptDoc(content));
  let attached;
  try {
    attached = await storage.addOrgRequestDocument({
      docId, requestId, kind, size: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
      ...metadata, objectKey, uploadedBy: d.userId, createdAt: now(),
    });
  } catch (error) {
    await objectStore.remove(objectKey).catch(() => {});
    throw error;
  }
  if (!attached) {
    await objectStore.remove(objectKey).catch(() => {});
    return send(res, 409, { error: 'request is already decided' });
  }
  return send(res, 200, { docId, kind, size: content.length, ...metadata });
}
if (req.method === 'GET' && orgReqDoc) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const requestId = decodeURIComponent(orgReqDoc[1]);
  const docId = decodeURIComponent(orgReqDoc[2]);
  const r = await storage.getOrgRequest(requestId);
  const doc = await storage.getOrgRequestDocument(docId);
  if (!r || !doc || doc.requestId !== requestId) return send(res, 404, { error: 'not found' });
  const role = await storage.platformRoleOf(d.userId);
  const staff = role === 'owner' || role === 'admin';
  if (r.applicantId !== d.userId && !staff) return send(res, 404, { error: 'not found' });
  const blob = await objectStore.get(doc.objectKey);
  const bytes = blob ? decryptDoc(blob) : null;
  if (!bytes) return send(res, 404, { error: 'not found' });
  if (staff && r.applicantId !== d.userId) await storage.logOrgRequest(requestId, d.userId, 'view', now());
  res.writeHead(200, { 'content-type': doc.mimeType ?? 'application/octet-stream', 'content-length': bytes.length, 'content-disposition': contentDispositionAttachment(doc.filename ?? 'document.bin'), 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  return res.end(bytes);
}
if (req.method === 'POST' && orgReqDecision) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const role = await storage.platformRoleOf(d.userId);
  if (role !== 'owner') return send(res, 403, { error: 'only the platform owner decides', code: 'not_platform_owner' });
  const requestId = decodeURIComponent(orgReqDecision[1]);
  if (body.decision !== 'approve' && body.decision !== 'reject') return send(res, 400, { error: 'decision must be approve or reject' });
  const result = await storage.decideOrgRequest({
    requestId,
    decision: body.decision,
    decidedBy: d.userId,
    decidedAt: now(),
  });
  if (!result) return send(res, 404, { error: 'not found' });
  if (result.conflict) return send(res, 409, { error: 'request is already decided' });
  return send(res, 200, { status: result.status, ...(result.orgId ? { orgId: result.orgId } : {}) });
}
// Управление организацией (шаг 5.4). Роли: владелец, администратор, участник. Владелец меняет роли;
// владелец и администратор добавляют и удаляют участников (администратор — только обычных); выход снимает доступ к комнатам организации.
const orgMembersRoute = p.match(/^\/orgs\/([^/]+)\/members$/);
const orgMemberRoute = p.match(/^\/orgs\/([^/]+)\/members\/([^/]+)$/);
const orgRoleRoute = p.match(/^\/orgs\/([^/]+)\/members\/([^/]+)\/role$/);
const orgLeaveRoute = p.match(/^\/orgs\/([^/]+)\/leave$/);
if (req.method === 'GET' && orgMembersRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgMembersRoute[1]);
  if (!(await storage.orgRoleOf(orgId, d.userId))) return send(res, 404, { error: 'not found' });
  return send(res, 200, { members: await storage.listOrgMembers(orgId) });
}
if (req.method === 'POST' && orgMembersRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgMembersRoute[1]);
  const status = await storage.orgStatus(orgId);
  if (status === null) return send(res, 404, { error: 'not found' });
  if (status !== 'approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins add members', code: 'org_role_required' });
  const userId = typeof body.userId === 'string' ? body.userId : '';
  const role = typeof body.role === 'string' ? body.role : 'member';
  if (!['owner', 'admin', 'member'].includes(role)) return send(res, 400, { error: 'role must be owner, admin or member' });
  if (myRole === 'admin' && role !== 'member') return send(res, 403, { error: 'admins add only members', code: 'org_role_required' });
  const added = await storage.addOrgMemberAtomic({ orgId, actor: d.userId, target: userId, role, at: now() });
  if (!added.ok) {
    if (added.reason === 'not_found' || added.reason === 'unknown_user') return send(res, 404, { error: 'unknown user or organization' });
    if (added.reason === 'org_not_approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
    if (added.reason === 'already_member') return send(res, 409, { error: 'already a member' });
    if (added.reason === 'purge_in_progress') return send(res, 409, { error: 'member removal is in progress', code: 'purge_in_progress' });
    if (added.reason === 'forbidden') return send(res, 403, { error: 'org role required to add this member', code: 'org_role_required' });
    throw new Error('organization member addition failed');
  }
  await recordOrgActivity(orgId, 'organization_member_changed', 'Organization member added', 'A new member joined the organization', 'organization', orgId, `org-member-added:${orgId}:${userId}:${now()}`);
  return send(res, 200, { userId, role });
}
if (req.method === 'POST' && orgRoleRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgRoleRoute[1]);
  const userId = decodeURIComponent(orgRoleRoute[2]);
  if ((await storage.orgRoleOf(orgId, d.userId)) !== 'owner') return send(res, 403, { error: 'only owners change roles', code: 'org_role_required' });
  const role = body.role;
  if (!['owner', 'admin', 'member'].includes(role)) return send(res, 400, { error: 'role must be owner, admin or member' });
  const changed = await storage.changeOrgMemberRoleAtomic({ orgId, actor: d.userId, target: userId, role, at: now() });
  if (!changed.ok) {
    if (changed.reason === 'not_found') return send(res, 404, { error: 'not found' });
    if (changed.reason === 'last_owner') return send(res, 409, { error: 'the last owner cannot be demoted', code: 'last_owner' });
    if (changed.reason === 'purge_in_progress') return send(res, 409, { error: 'member removal is in progress', code: 'purge_in_progress' });
    if (changed.reason === 'forbidden') return send(res, 403, { error: 'only owners change roles', code: 'org_role_required' });
    throw new Error('organization role change failed');
  }
  await recordOrgActivity(orgId, 'organization_role_changed', 'Organization role changed', 'A member organization role was updated', 'organization', orgId, `org-role-changed:${orgId}:${userId}:${role}:${now()}`);
  return send(res, 200, { userId, role });
}
if (req.method === 'DELETE' && orgMemberRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgMemberRoute[1]);
  const userId = decodeURIComponent(orgMemberRoute[2]);
  if (userId === d.userId) return send(res, 400, { error: 'use leave to leave the organization' });
  const operationId = typeof body.operationId === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(body.operationId)
    ? body.operationId : randomBytes(18).toString('base64url');
  const started = await storage.createOrgPurgeOperation({ orgId, actor: d.userId, target: userId, action: 'member_remove', operationId, at: now() });
  if (!started.ok) {
    if (started.reason === 'not_found') return send(res, 404, { error: 'not found' });
    if (started.reason === 'forbidden') return send(res, 403, { error: 'org role required to remove this member', code: 'org_role_required' });
    if (started.reason === 'last_owner') return send(res, 409, { error: 'the last owner cannot be removed', code: 'last_owner' });
    if (started.reason === 'owns_rooms') return send(res, 409, { error: 'transfer ownership of the rooms first', code: 'owns_rooms' });
    if (started.reason === 'operation_conflict') return send(res, 409, { error: 'operation id is already bound to another removal', code: 'operation_conflict' });
    if (started.reason === 'operation_in_progress') return send(res, 409, { error: 'another removal operation is already in progress', code: 'purge_in_progress' });
    throw new Error('organization purge operation creation failed');
  }
  return send(res, 202, { operationId, orgId, state: started.state, roomIds: started.roomIds, deviceCount: started.deviceCount ?? null, removed: false });
}
if (req.method === 'POST' && orgLeaveRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgLeaveRoute[1]);
  const operationId = typeof body.operationId === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(body.operationId)
    ? body.operationId : randomBytes(18).toString('base64url');
  const started = await storage.createOrgPurgeOperation({ orgId, actor: d.userId, target: d.userId, action: 'member_leave', operationId, at: now() });
  if (!started.ok) {
    if (started.reason === 'not_found') return send(res, 404, { error: 'not found' });
    if (started.reason === 'last_owner') return send(res, 409, { error: 'the last owner cannot leave', code: 'last_owner' });
    if (started.reason === 'owns_rooms') return send(res, 409, { error: 'transfer ownership of the rooms first', code: 'owns_rooms' });
    if (started.reason === 'operation_conflict') return send(res, 409, { error: 'operation id is already bound to another removal', code: 'operation_conflict' });
    throw new Error('organization purge operation creation failed');
  }
  return send(res, 202, { operationId, orgId, state: started.state, roomIds: started.roomIds, deviceCount: started.deviceCount ?? null, left: false });
}
// MLS completion is accepted only after the canonical commit endpoint has persisted
// a remove entry for the target in every snapshotted room and removed each server room membership.
const orgPurgeMlsRoute = p.match(/^\/org-purges\/([^/]+)\/mls-complete$/);
const orgPurgeAckRoute = p.match(/^\/org-purges\/([^/]+)\/ack$/);
if (req.method === 'POST' && orgPurgeMlsRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const operationId = decodeURIComponent(orgPurgeMlsRoute[1]);
  const advanced = await storage.advanceOrgPurgeAfterMls({ operationId, actor: d.userId, at: now() });
  if (!advanced.ok) {
    if (advanced.reason === 'not_found') return send(res, 404, { error: 'not found' });
    if (advanced.reason === 'forbidden') return send(res, 403, { error: 'only the operation initiator can finalize MLS coordination' });
    if (advanced.reason === 'mls_commits_incomplete') return send(res, 409, { error: 'MLS Commit is missing for one or more organization rooms', code: 'mls_commits_incomplete' });
    if (advanced.reason === 'mls_membership_still_present') return send(res, 409, { error: 'server room membership is not fully revoked', code: 'mls_membership_still_present' });
    return send(res, 409, { error: 'organization purge operation is not ready', code: 'purge_not_ready' });
  }
  if (advanced.state === 'awaiting_device_purge') {
    // Wake-up events are best-effort only; every device also polls the durable ledger on startup/resume.
    await alertDevices(advanced.targetUserId, { kind: 'organization_purge_pending', operationId, orgId: advanced.orgId });
  }
  return send(res, 200, { operationId, state: advanced.state, pendingDevices: advanced.pendingDevices ?? 0, mlsVerified: true });
}
if (req.method === 'GET' && p === '/org-purges/initiated') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  return send(res, 200, { operations: await storage.listInitiatedOrgPurges(d.userId) });
}
if (req.method === 'GET' && p === '/org-purges/delegated') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  return send(res, 200, { operations: await storage.listDelegatedOrgPurges(d.userId) });
}
if (req.method === 'GET' && p === '/org-purges/pending') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const pending = await storage.listPendingOrgPurgesForDevice(key(d.userId, d.deviceId), now());
  return send(res, 200, { operations: pending });
}
// Cleanup-only proof-of-possession channel. It deliberately bypasses ordinary auth,
// but can access only one immutable purge assignment and never grants a session capability.
if (req.method === 'POST' && p === '/org-purges/cleanup/challenge') {
  const { keyId, purpose } = body;
  const operationId = body.operationId ?? '';
  if (typeof keyId !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(keyId) ||
      !['list', 'fetch', 'ack'].includes(purpose) ||
      (purpose === 'list' ? operationId !== '' : (typeof operationId !== 'string' || operationId.length < 8 || operationId.length > 128))) {
    return send(res, 400, { error: 'invalid cleanup challenge request' });
  }
  const rate = await storage.rateHit(`org-purge-cleanup-challenge|${keyId}`, now(), 60_000, 10);
  if (!rate.allowed) return send(res, 429, { error: 'too many cleanup challenge requests', retryAt: rate.retryAt });
  const peer = clientIp(req);
  const peerRate = await storage.rateHit(`org-purge-cleanup-challenge-ip|${peer}`, now(), 60_000, 30);
  if (!peerRate.allowed) return send(res, 429, { error: 'too many cleanup challenge requests', retryAt: peerRate.retryAt });
  const issuedAt = now();
  const expiresAt = issuedAt + CLEANUP_CHALLENGE_TTL_MS;
  const challengeId = randomBytes(32).toString('base64url');
  const nonce = randomBytes(32).toString('base64url');
  const challenge = await storage.issueOrgPurgeCleanupChallenge({
    keyId, operationId, purpose, challengeHash: sha(challengeId), nonce, issuedAt, expiresAt,
  });
  if (!challenge) return send(res, 404, { error: 'cleanup assignment not found' });
  const message = cleanupChallengeMessage(challenge);
  return send(res, 200, { challengeId, keyId, operationId, purpose, audience: publicUrl, nonce, issuedAt, expiresAt, message });
}
if (req.method === 'POST' && p === '/org-purges/cleanup/list') {
  const challengeId = body.challengeId;
  if (typeof challengeId !== 'string' || !/^[A-Za-z0-9_-]{40,64}$/.test(challengeId)) return send(res, 404, { error: 'cleanup challenge not found' });
  const challenge = await storage.consumeOrgPurgeCleanupChallenge({ challengeHash: sha(challengeId), at: now() });
  if (!challenge || challenge.purpose !== 'list' || challenge.operationId !== '') return send(res, 404, { error: 'cleanup challenge not found' });
  const rate = await storage.rateHit(`org-purge-cleanup-proof|${challenge.keyId}`, now(), 60_000, 20);
  if (!rate.allowed) return send(res, 429, { error: 'too many cleanup proof attempts', retryAt: rate.retryAt });
  const peer = clientIp(req);
  const peerRate = await storage.rateHit(`org-purge-cleanup-proof-ip|${peer}`, now(), 60_000, 60);
  if (!peerRate.allowed) return send(res, 429, { error: 'too many cleanup proof attempts', retryAt: peerRate.retryAt });
  const identity = await storage.cleanupSigningKeyGetById(challenge.keyId);
  if (!identity || identity.deviceKey !== challenge.deviceKey || identity.revoked !== true) return send(res, 404, { error: 'cleanup challenge not found' });
  const message = cleanupChallengeMessage(challenge);
  if (!verifyCleanupSignature(identity.publicJwk, message, body.signature)) return send(res, 403, { error: 'cleanup proof rejected' });
  const operations = await storage.listPendingOrgPurgeCleanupAssignments(challenge.deviceKey);
  return send(res, 200, { operations });
}
if (req.method === 'POST' && p === '/org-purges/cleanup/fetch') {
  const challengeId = body.challengeId;
  if (typeof challengeId !== 'string' || !/^[A-Za-z0-9_-]{40,64}$/.test(challengeId)) return send(res, 404, { error: 'cleanup challenge not found' });
  // Consume before signature verification: even an invalid signature burns this nonce.
  const challenge = await storage.consumeOrgPurgeCleanupChallenge({ challengeHash: sha(challengeId), at: now() });
  if (!challenge || challenge.purpose !== 'fetch') return send(res, 404, { error: 'cleanup challenge not found' });
  const rate = await storage.rateHit(`org-purge-cleanup-proof|${challenge.keyId}`, now(), 60_000, 20);
  if (!rate.allowed) return send(res, 429, { error: 'too many cleanup proof attempts', retryAt: rate.retryAt });
  const peer = clientIp(req);
  const peerRate = await storage.rateHit(`org-purge-cleanup-proof-ip|${peer}`, now(), 60_000, 60);
  if (!peerRate.allowed) return send(res, 429, { error: 'too many cleanup proof attempts', retryAt: peerRate.retryAt });
  const identity = await storage.cleanupSigningKeyGetById(challenge.keyId);
  if (!identity || identity.deviceKey !== challenge.deviceKey || identity.revoked !== true) return send(res, 404, { error: 'cleanup challenge not found' });
  const message = cleanupChallengeMessage(challenge);
  if (!verifyCleanupSignature(identity.publicJwk, message, body.signature)) return send(res, 403, { error: 'cleanup proof rejected' });
  const operation = await storage.getPendingOrgPurgeForDevice({
    operationId: challenge.operationId, deviceKey: challenge.deviceKey, at: now(),
  });
  if (!operation) return send(res, 404, { error: 'cleanup assignment not found' });
  return send(res, 200, { operation });
}
if (req.method === 'POST' && p === '/org-purges/cleanup/ack') {
  const challengeId = body.challengeId;
  if (typeof challengeId !== 'string' || !/^[A-Za-z0-9_-]{40,64}$/.test(challengeId)) return send(res, 404, { error: 'cleanup challenge not found' });
  // A fresh ACK challenge may be issued after a lost response; the store returns an idempotent duplicate.
  const challenge = await storage.consumeOrgPurgeCleanupChallenge({ challengeHash: sha(challengeId), at: now() });
  if (!challenge || challenge.purpose !== 'ack') return send(res, 404, { error: 'cleanup challenge not found' });
  const rate = await storage.rateHit(`org-purge-cleanup-proof|${challenge.keyId}`, now(), 60_000, 20);
  if (!rate.allowed) return send(res, 429, { error: 'too many cleanup proof attempts', retryAt: rate.retryAt });
  const peer = clientIp(req);
  const peerRate = await storage.rateHit(`org-purge-cleanup-proof-ip|${peer}`, now(), 60_000, 60);
  if (!peerRate.allowed) return send(res, 429, { error: 'too many cleanup proof attempts', retryAt: peerRate.retryAt });
  const identity = await storage.cleanupSigningKeyGetById(challenge.keyId);
  if (!identity || identity.deviceKey !== challenge.deviceKey || identity.revoked !== true) return send(res, 404, { error: 'cleanup challenge not found' });
  const message = cleanupChallengeMessage(challenge);
  if (!verifyCleanupSignature(identity.publicJwk, message, body.signature)) return send(res, 403, { error: 'cleanup proof rejected' });
  const ack = await storage.acknowledgeOrgPurgeForDevice({
    operationId: challenge.operationId, deviceKey: challenge.deviceKey, at: now(), requireRevoked: true,
  });
  if (!ack.ok) return send(res, 404, { error: 'cleanup assignment not found' });
  return send(res, 200, { operationId: challenge.operationId, acknowledged: true, duplicate: !!ack.duplicate, operationCompleted: !!ack.completed });
}
const mlsStorageScopeRoute = p.match(/^\/mls\/groups\/([^/]+)\/storage-scope$/);
if (req.method === 'GET' && mlsStorageScopeRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const roomId = decodeURIComponent(mlsStorageScopeRoute[1]);
  // A target device may still need to reopen its already-catalogued local
  // organization store after one self-removal Commit was accepted but before
  // the complete multi-room snapshot is proven. This exception is metadata-only
  // and is limited to this device's immutable snapshot while awaiting_mls.
  const pendingPurge = await storage.orgPurgeForDeviceRoom(roomId, d.userId, d.deviceId);
  const allowedPurgeScope = pendingPurge?.state === 'awaiting_mls'
    && Array.isArray(pendingPurge.roomIds)
    && pendingPurge.roomIds.includes(roomId);
  const room = await storage.getRoom(roomId);
  // Do not disclose whether a room exists to accounts that are not current
  // members, except for the narrow pending self-leave recovery case above.
  if (!room || !Array.isArray(room.members)
      || (!room.members.includes(d.userId) && !allowedPurgeScope)) {
    return send(res, 404, { error: 'room not found' });
  }
  // The server's persisted room record is the only source of organization ownership.
  // org-default is the personal namespace; it must never become a business-org store.
  const orgId = await storage.roomOrg(roomId);
  if (typeof orgId !== 'string' || !orgId.trim()) {
    return send(res, 409, { error: 'room storage scope is unavailable', code: 'room_scope_unavailable' });
  }
  if (orgId === 'org-default') {
    return send(res, 200, { roomId, scope: { type: 'personal' } });
  }
  if (!allowedPurgeScope) {
    const accessGate = await orgGate(d.userId, orgId);
    if (accessGate) {
      return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
    }
  }
  return send(res, 200, { roomId, scope: { type: 'organization', orgId } });
}
if (req.method === 'POST' && orgPurgeAckRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const operationId = decodeURIComponent(orgPurgeAckRoute[1]);
  const ack = await storage.acknowledgeOrgPurgeForDevice({ operationId, deviceKey: key(d.userId, d.deviceId), at: now() });
  if (!ack.ok) {
    if (ack.reason === 'not_found') return send(res, 404, { error: 'purge operation not assigned to this device' });
    return send(res, 409, { error: 'purge operation is not ready for device cleanup', code: 'purge_not_ready' });
  }
  return send(res, 200, { operationId, acknowledged: true, duplicate: !!ack.duplicate, operationCompleted: !!ack.completed });
}
// Настройки организации (шаг 5.5): меняют владелец и администратор; каждое изменение пишется в журнал.
const orgSettingsRoute = p.match(/^\/orgs\/([^/]+)\/settings$/);
const orgSettingsLogRoute = p.match(/^\/orgs\/([^/]+)\/settings\/log$/);
const ORG_SETTING_FIELDS = ['maxGroupMembers', 'channelsEnabled', 'fileQuotaBytes'];
if (req.method === 'GET' && orgSettingsRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgSettingsRoute[1]);
  if (!(await storage.orgRoleOf(orgId, d.userId))) return send(res, 404, { error: 'not found' });
  return send(res, 200, { settings: await storage.orgSettings(orgId) });
}
if (req.method === 'POST' && orgSettingsRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgSettingsRoute[1]);
  const status = await storage.orgStatus(orgId);
  if (status === null) return send(res, 404, { error: 'not found' });
  if (status !== 'approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins change settings', code: 'org_role_required' });
  const field = body.field;
  if (!ORG_SETTING_FIELDS.includes(field)) return send(res, 400, { error: 'field must be maxGroupMembers, channelsEnabled or fileQuotaBytes' });
  const value = body.value;
  const globalMax = (await currentFlags())['groups.maxMembers'];
  if (field === 'maxGroupMembers' && value !== null && (!Number.isInteger(value) || value < 2 || value > globalMax)) return send(res, 400, { error: `maxGroupMembers must be 2..${globalMax} or null` });
  if (field === 'channelsEnabled' && typeof value !== 'boolean') return send(res, 400, { error: 'channelsEnabled must be true or false' });
  if (field === 'fileQuotaBytes' && value !== null && (!Number.isInteger(value) || value < 1)) return send(res, 400, { error: 'fileQuotaBytes must be a positive integer or null' });
  const changed = await storage.setOrgSettingAtomic({ orgId, field, value, actor: d.userId, at: now() });
  if (!changed.ok) {
    if (changed.reason === 'not_found') return send(res, 404, { error: 'not found' });
    if (changed.reason === 'org_not_approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
    if (changed.reason === 'forbidden') return send(res, 403, { error: 'only owners and admins change settings', code: 'org_role_required' });
    throw new Error('organization setting update failed');
  }
  return send(res, 200, { settings: await storage.orgSettings(orgId) });
}
if (req.method === 'GET' && orgSettingsLogRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgSettingsLogRoute[1]);
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins read the log', code: 'org_role_required' });
  return send(res, 200, { log: await storage.listOrgSettingsLog(orgId) });
}
// Связи между организациями (шаг 5.6): предлагает администратор одной стороны, принимает администратор другой; отзывает любая сторона.
const orgLinksRoute = p.match(/^\/orgs\/([^/]+)\/links$/);
const orgLinkActRoute = p.match(/^\/orgs\/([^/]+)\/links\/([^/]+)\/(accept|revoke)$/);
if (req.method === 'GET' && orgLinksRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgLinksRoute[1]);
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins read links', code: 'org_role_required' });
  return send(res, 200, { links: await storage.orgLinksFor(orgId) });
}
if (req.method === 'POST' && orgLinksRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgLinksRoute[1]);
  const target = typeof body.targetOrgId === 'string' ? body.targetOrgId : '';
  if (!target || target === orgId) return send(res, 400, { error: 'targetOrgId must be another organization' });
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins propose links', code: 'org_role_required' });
  if ((await storage.orgStatus(orgId)) !== 'approved' || (await storage.orgStatus(target)) !== 'approved') return send(res, 403, { error: 'both organizations must be approved', code: 'org_not_approved' });
  const linkId = randomBytes(12).toString('hex');
  const created = await storage.createOrgLink({ linkId, proposingOrg: orgId, otherOrg: target, proposedBy: d.userId, createdAt: now() });
  if (!created) return send(res, 409, { error: 'a link already exists', code: 'link_exists' });
  await storage.logAdminAction({ orgId, actor: d.userId, action: 'link_propose', target, detail: linkId, at: now() });
  await storage.logAdminAction({ orgId: target, actor: d.userId, action: 'link_propose', target: orgId, detail: linkId, at: now() });
  return send(res, 200, { linkId, status: 'proposed' });
}
if (req.method === 'POST' && orgLinkActRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgLinkActRoute[1]);
  const linkId = decodeURIComponent(orgLinkActRoute[2]);
  const action = orgLinkActRoute[3];
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins decide links', code: 'org_role_required' });
  const link = await storage.getOrgLink(linkId);
  if (!link || (link.orgA !== orgId && link.orgB !== orgId)) return send(res, 404, { error: 'not found' });
  if (action === 'accept') {
    if (link.status !== 'proposed') return send(res, 409, { error: 'link is not waiting for acceptance' });
    if (link.proposingOrg === orgId) return send(res, 403, { error: 'the proposing side cannot accept its own link', code: 'link_own_side' });
    const transitioned = await storage.transitionOrgLinkStatus({
      linkId, fromStatus: 'proposed', status: 'active', decidedBy: d.userId, decidedAt: now(),
    });
    if (!transitioned) return send(res, 409, { error: 'link is not waiting for acceptance' });
    await storage.logAdminAction({ orgId, actor: d.userId, action: 'link_accept', target: link.proposingOrg, detail: linkId, at: now() });
    await storage.logAdminAction({ orgId: link.proposingOrg, actor: d.userId, action: 'link_accept', target: orgId, detail: linkId, at: now() });
    return send(res, 200, { status: 'active' });
  }
  if (link.status === 'revoked') return send(res, 409, { error: 'link is already revoked' });
  const revoked = await storage.revokeOrgLink({ linkId, fromStatus: link.status, actor: d.userId, at: now() });
  if (!revoked) return send(res, 409, { error: 'link state changed; reload and retry' });
  return send(res, 200, { status: 'revoked' });
}
// Журнал действий администраторов (шаг 5.7): читают владелец и администратор организации. Содержимое комнат сюда не попадает.
const orgAdminLogRoute = p.match(/^\/orgs\/([^/]+)\/admin-log$/);
if (req.method === 'GET' && orgAdminLogRoute) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgAdminLogRoute[1]);
  const myRole = await storage.orgRoleOf(orgId, d.userId);
  if (myRole !== 'owner' && myRole !== 'admin') return send(res, 403, { error: 'only owners and admins read the admin log', code: 'org_role_required' });
  return send(res, 200, { actions: await storage.listAdminActions(orgId) });
}
// Организации текущего пользователя (шаг 5.9): для выбора организации в клиенте; только свои членства.
if (req.method === 'GET' && p === '/orgs/mine') {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const memberships = await storage.listUserOrgs(d.userId);
  const visible = [];
  for (const membership of memberships) {
    if (await storage.orgPurgeForMember(membership.orgId, d.userId)) continue;
    visible.push(membership);
  }
  return send(res, 200, { orgs: visible });
}
const orgAppearance = p.match(/^\/orgs\/([^/]+)\/appearance$/);
if (req.method === 'PATCH' && orgAppearance) {
  const d = await authed(req);
  if (!d) return send(res, 401, { error: 'unauthorized' });
  const orgId = decodeURIComponent(orgAppearance[1]);
  if (!Object.hasOwn(body, 'coverAssetId')) return send(res, 400, { error: 'coverAssetId is required; use null to remove the cover' });
  const coverAssetId = body.coverAssetId;
  if (coverAssetId !== null && (typeof coverAssetId !== 'string' || coverAssetId.length < 8 || coverAssetId.length > 128)) {
    return send(res, 400, { error: 'coverAssetId must be a file id or null' });
  }
  const result = await storage.orgCoverSet(orgId, d.userId, coverAssetId ?? null);
  if (result === 'not_found') return send(res, 404, { error: 'organization not found' });
  if (result === 'forbidden') return send(res, 403, { error: 'organization owner or admin required', code: 'org_role_required' });
  if (result !== 'ok') return send(res, 409, { error: 'cover file is not a completed organization cover', code: 'invalid_cover_asset' });
  await recordOrgActivity(orgId, 'organization_profile_changed', 'Organization cover updated', 'Organization profile appearance changed', 'organization', orgId, `org-cover:${orgId}:${coverAssetId ?? 'removed'}`);
  return send(res, 200, { coverAssetId: coverAssetId ?? null });
}
if (req.method === 'POST' && p === '/login') {
        // Вход по почте (подтверждённый аккаунт) или по внутреннему идентификатору (режим open и старые аккаунты).
        const loginEmail = normalizeEmail(body.email);
        const userId = body.userId ?? ((loginEmail && (await storage.userIdByEmail(loginEmail))) || loginEmail);
        const { password, deviceId, label, platform, identityCode, proof: providerProof } = body;
        const requestedLocale = body.locale === undefined ? null : resolveEmailLocale(body.locale);
        if (body.locale !== undefined && !requestedLocale) return send(res, 400, { error: 'locale must be hy, ru or en' });
        const stored = await storage.accountHash(userId);
        // Вход через Google или Apple: одноразовое подтверждение провайдера вместо пароля (этап 2).
        let providerOk = null;
        if (typeof providerProof === 'string' && providerProof !== '') {
          const spent = await storage.consumeAuthToken('provider-proof', authTokenHash('provider-proof', providerProof), now());
          providerOk = !!spent && spent.userId === userId && !!stored;
        }
        // Одинаковый ответ и одинаковое время для неизвестного логина и для неверного пароля (C-04):
        // проверка идёт через scrypt всегда, для неизвестного логина — против фиктивного хэша.
        const candidate = typeof password === 'string' ? password : '';
        const source = clientIp(req);
        // Защита входа (D7): задержки по паре «адрес и логин», ограничение адреса, уведомление владельцу.
        // После привязки Google или Apple пароль не принимается (решение владельца).
        const linkedCount = (await storage.providerLinksOf(userId)).length;
        const verdict = await storage.throttledLogin({
          pairKey: `pair|${source}|${userId}`,
          sourceKey: `src|${source}`,
          loginKey: `login|${userId}`,
          now: now(),
          verify: () => (providerOk !== null ? providerOk : checkPassword(candidate, stored ?? DUMMY_PASSWORD_HASH) && !!stored && typeof password === 'string' && linkedCount === 0),
          policy: LOGIN_POLICY,
          notify: !!stored,
        });
        if (verdict.status === 'throttled') {
          return send(res, 429, { error: 'too many attempts', retryAt: new Date(verdict.retryAt).toISOString() });
        }
        if (verdict.status === 'wrong') {
          // Владельцу — уведомление после нескольких неудач, без блокировки входа.
          if (verdict.notify) await alertDevices(userId, { kind: 'login_failures' });
          return send(res, 401, { error: 'wrong credentials' });
        }
        if (!deviceId) return send(res, 400, { error: 'deviceId required' });
        const dk = key(userId, deviceId);
        const existing = await storage.deviceRecord(dk);
        if (existing?.revoked) return send(res, 403, { error: 'device revoked; log in with a new device id' });
        // The authenticated login choice is persisted before any login-security email is queued.
        if (requestedLocale) await storage.profileLocaleSet(userId, requestedLocale);

        // Новое устройство в аккаунте с уже активными устройствами: нужен код с одного из них.
        // Окно восстановления и первый вход после него (D1, D5, D8).
        await finalizeRecoveryIfDue(userId, requestedLocale);
        const rec = await storage.recoveryGet(userId);
        let identityPassed = false;
        // Аккаунт без подтверждённого телефона: в окне 48 часов новое устройство не добавляется, даже с кодом с почты (решение владельца).
        if (!existing && windowOpen(rec, now()) && !(await storage.phoneGet(userId)).verified) {
          return send(res, 403, { error: 'new devices can be added after the recovery window closes' });
        }
        if (!existing && rec.identityCheck) {
          if (identityCode === undefined) {
            const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
            const profile = await storage.profileGet(userId);
            const primaryEmail = profile?.email ?? userId;
            const locale = profile?.locale ?? requestedLocale ?? 'hy';
            const backup = await storage.backupEmailGet(userId);
            await storage.recoveryUpdateWithOutbox(userId,
              (r) => ({ next: issueIdentity(r, { codeHash: identityCodeHash(userId, code) }), result: null }),
              (tx) => mailToRecipients([primaryEmail, backup?.email], '', '', 'recovery_login_code', { code }, tx, locale));
            return send(res, 202, { status: 'identity_check_required' });
          }
          const outcome = await storage.recoveryUpdate(userId, (r) => {
            const out = checkIdentity(r, {
              codeOk: typeof identityCode === 'string' && !!r.identityCodeHash && sameHex(identityCodeHash(userId, identityCode), r.identityCodeHash),
            });
            return { next: out.next, result: out.outcome };
          });
          if (outcome !== 'ok') return send(res, 403, { error: 'wrong identity code' });
          identityPassed = true;
        }
        // В окне восстановления новые устройства не добавляются, кроме первого входа по коду (D8).
        if (!existing && !identityPassed && windowOpen(rec, now())) {
          return send(res, 403, { error: 'new devices can be added after the recovery window closes' });
        }
        // Все устройства аккаунта отключены, а вход с нового устройства — только по почте: ждём 48 часов (решение владельца).
        // Аккаунт с привязкой Google или Apple и аккаунт без устройств в истории пускаются сразу.
        if (!existing && !identityPassed && (await storage.devicesOfUser(userId)).length > 0
            && (await activeCount(userId)) === 0 && (await storage.providerLinksOf(userId)).length === 0) {
          const waiting = await storage.deviceWaitGet(userId, deviceId);
          if (!waiting) {
            const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
            const activateAt = now() + DEVICE_WAIT_MS;
            const profile = await storage.profileGet(userId);
            const primaryEmail = profile?.email ?? userId;
            const locale = profile?.locale ?? requestedLocale ?? 'hy';
            const backup = await storage.backupEmailGet(userId);
            const recipients = [primaryEmail, backup?.email];
            const created = await storage.deviceWaitCreateWithOutbox({
              userId, deviceId, label: label ?? null, platform: platform ?? null,
              activateAt, cancelHash: deviceWaitCodeHash(userId, deviceId, code), createdAt: now(),
            }, (tx) => mailToRecipients(recipients, 'Вход с нового устройства: ожидание 48 часов', '', 'new_device_wait', {
              activateAt: new Date(activateAt).toISOString(), code,
            }, tx, locale));
            if (created === 'ok') return send(res, 202, { status: 'waiting_period', activateAt: new Date(activateAt).toISOString() });
            const existingWait = await storage.deviceWaitGet(userId, deviceId);
            return send(res, 202, { status: 'waiting_period', activateAt: new Date(existingWait?.activateAt ?? activateAt).toISOString() });
          }
          if (waiting.activateAt > now()) {
            return send(res, 202, { status: 'waiting_period', activateAt: new Date(waiting.activateAt).toISOString() });
          }
        }
        if (!existing && !identityPassed && (await activeCount(userId)) > 0) {
          const id = randomUUID();
          const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
          const pollSecret = randomBytes(32).toString('base64url');
          const created = await storage.createApproval({
            id, userId, deviceId, label: label ?? null, platform: platform ?? null,
            codeHash: sha(`${id}:${code}`), pollHash: sha(pollSecret),
            status: 'pending', attempts: 0, createdAt: now(), expiresAt: now() + APPROVAL_TTL_MS,
          }, { max: MAX_PENDING_APPROVALS, now: now() });
          if (!created) return send(res, 429, { error: 'too many pending sign-in requests' });
          await alertDevices(userId, { kind: 'device_approval_requested', deviceLabel: label ?? null, platform: platform ?? null });
          // Код показывается на новом устройстве. Владелец вводит его на старом.
          return send(res, 202, { status: 'approval_required', approvalId: id, code, pollSecret });
        }

        if (!existing) {
          await storage.addDevice(userId, deviceId, label ?? null, now());
        }
        await storage.deviceWaitDelete(userId, deviceId);
        return send(res, 200, sessionBody(await issueSession(dk), deviceId));
      }

      // ---------- подтверждение входа с нового устройства ----------
      if (req.method === 'GET' && p === '/approvals') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const list = (await storage.listPendingApprovals(d.userId, now())).map((a) => ({
          id: a.id, label: a.label, platform: a.platform,
          createdAt: new Date(a.createdAt).toISOString(), expiresAt: new Date(a.expiresAt).toISOString(),
        }));
        return send(res, 200, { approvals: list });
      }

      const ap = p.match(/^\/approvals\/([^/]+)\/(approve|deny|claim)$/);
      if (ap && req.method === 'POST') {
        const [, id, action] = ap;

        if (action === 'claim') {
          // Новое устройство забирает результат по своему секрету. Один раз.
          const r = await storage.readApprovalForClaim(id, sha(body.pollSecret ?? ''), now());
          if (r.status === 'unknown') return send(res, 404, { error: 'unknown request' });
          if (r.status === 'denied') return send(res, 200, { status: 'denied' });
          if (r.status === 'expired') return send(res, 200, { status: 'expired' });
          if (r.status === 'pending') return send(res, 200, { status: 'pending' });
          const dk = key(r.userId, r.deviceId);
          const existing = await storage.deviceRecord(dk);
          if (existing?.revoked) return send(res, 403, { error: 'device revoked' });
          // Результат выдаётся один раз: побеждает только тот запрос, который первым переведёт запись в consumed.
          if (!(await storage.consumeApproval(id))) return send(res, 404, { error: 'unknown request' });
          if (!existing) {
            await storage.addDevice(r.userId, r.deviceId, r.label, now());
          }
          return send(res, 200, { status: 'approved', ...sessionBody(await issueSession(dk), r.deviceId) });
        }

        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        // Устройство с биометрическим ключом одобряет новое устройство только с подтверждением биометрией (этап 2б).
        if (action === 'approve' && (await storage.signingKeyGet(key(d.userId, d.deviceId)))) {
          if (!(await consumeBioGrant(d.userId, 'approve-device', body.bioGrant, d.deviceId))) {
            return send(res, 403, { error: 'biometric confirmation required to approve a device' });
          }
        }
        const decision = await storage.decideApproval(id, d.userId, action, {
          now: now(),
          codeMatches: (codeHash) => sameHex(sha(`${id}:${body.code ?? ''}`), codeHash),
          max: MAX_APPROVAL_CODE_ATTEMPTS,
        });
        if (decision.status === 'unknown') return send(res, 404, { error: 'unknown request' });
        if (action === 'deny') {
          await alertDevices(d.userId, { kind: 'device_denied', deviceLabel: decision.label });
          return send(res, 200, { ok: true });
        }
        if (decision.status === 'wrong') {
          if (decision.denied) await alertDevices(d.userId, { kind: 'device_denied', deviceLabel: decision.label });
          return send(res, 403, { error: 'wrong code' });
        }
        await alertDevices(d.userId, { kind: 'device_approved', deviceLabel: decision.label });
        return send(res, 200, { ok: true });
      }

      // ---------- PIN ----------
      if (req.method === 'POST' && p === '/pin/set') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const pin = String(body.pin ?? '');
        const weak = weakPinReason(pin);
        if (weak) return send(res, 400, { error: weak });
        if (await storage.hasPin(d.userId)) {
          const r = await verifyPin(d.userId, String(body.currentPin ?? ''));
          if (!r.ok) return pinError(res, r);
        }
        await storage.setPin(d.userId, hashPin(pinPepper, pin));
        await alertDevices(d.userId, { kind: 'pin_changed' });
        return send(res, 200, { ok: true });
      }

      if (req.method === 'POST' && p === '/pin/remove') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const r = await verifyPin(d.userId, String(body.currentPin ?? ''));
        if (!r.ok) return pinError(res, r);
        await storage.removePin(d.userId);
        await alertDevices(d.userId, { kind: 'pin_removed' });
        return send(res, 200, { ok: true });
      }

      // ---------- устройства ----------
      if (req.method === 'GET' && p === '/devices') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const list = (await storage.devicesOfUser(d.userId)).filter((x) => !x.revoked).map((x) => ({ deviceId: x.deviceId, label: x.label }));
        return send(res, 200, { devices: list });
      }

      const dev = p.match(/^\/devices\/([^/]+)$/);
      if (dev && req.method === 'DELETE') {
        const me = await authed(req);
        if (!me) return send(res, 401, { error: 'unauthorized' });
        const target = await storage.deviceRecord(key(me.userId, decodeURIComponent(dev[1])));
        if (!target || target.revoked) return send(res, 404, { error: 'unknown device' });
        await revokeDevice(target);
        await markChanged(me.userId);
        return send(res, 200, { ok: true });
      }

      // ---------- ключи шифрования ----------
      if (req.method === 'POST' && p === '/keys/upload') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const k = key(d.userId, d.deviceId);
        if (body.device_keys) {
          const dk = body.device_keys;
          // Нельзя загрузить ключи от имени другого пользователя или устройства.
          if (dk.user_id !== d.userId || dk.device_id !== d.deviceId) {
            return send(res, 403, { error: 'device keys belong to another device' });
          }
          await storage.putDeviceKeys(k, dk);
        }
        await storage.addOneTimeKeys(k, body.one_time_keys || {});
        const remaining = await storage.countOneTimeKeys(k, 'signed_curve25519:');
        await markChanged(d.userId);
        return send(res, 200, { one_time_key_counts: { signed_curve25519: remaining } });
      }

      if (req.method === 'POST' && p === '/keys/query') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const requested = body?.device_keys;
        if (!requested || typeof requested !== 'object' || Array.isArray(requested)) {
          return send(res, 400, { error: 'device_keys must be an object' });
        }
        const users = Object.keys(requested);
        if (users.length > MAX_TO_DEVICE_RECIPIENTS) return send(res, 413, { error: 'too many users in device key query' });
        const out = {};
        for (const user of users) {
          // The store rechecks and locks the current organization/link relationship with the key read.
          out[user] = (await storage.queryDeviceKeysForUser(d.userId, user)) ?? {};
        }
        return send(res, 200, { device_keys: out, failures: {} });
      }

      if (req.method === 'POST' && p === '/keys/claim') {
        const claimer = await authed(req);
        if (!claimer) return send(res, 401, { error: 'unauthorized' });
        const requested = body?.one_time_keys;
        if (!requested || typeof requested !== 'object' || Array.isArray(requested)) {
          return send(res, 400, { error: 'one_time_keys must be an object' });
        }
        const users = Object.entries(requested);
        if (users.length > MAX_TO_DEVICE_RECIPIENTS) return send(res, 413, { error: 'too many users in one-time key claim' });
        let deviceCount = 0;
        const out = {};
        for (const [user, devs] of users) {
          if (!user || user.length > 255 || !devs || typeof devs !== 'object' || Array.isArray(devs)) {
            return send(res, 400, { error: 'invalid one-time key recipient map' });
          }
          out[user] = {};
          for (const dev2 of Object.keys(devs)) {
            if (!dev2 || dev2.length > 255 || ++deviceCount > MAX_TO_DEVICE_MESSAGES) {
              return send(res, 413, { error: 'too many devices in one-time key claim' });
            }
            const claimed = await storage.claimOneTimeKey(key(user, dev2), claimer.userId, user);
            if (claimed) out[user][dev2] = claimed;
          }
        }
        return send(res, 200, { one_time_keys: out, failures: {} });
      }

      if (req.method === 'PUT' && p.startsWith('/sendToDevice/')) {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        // To-device payloads are opaque and may carry MLS material for a room.
        // Fail closed for the duration of any organization purge.
        if (await storage.hasActiveOrgPurgeForUser(d.userId)) {
          return send(res, 403, { error: 'organization purge is in progress', code: 'purge_in_progress' });
        }
        const [, , rawType = '', rawTxn = ''] = p.split('/');
        const type = decodeURIComponent(rawType);
        const txn = decodeURIComponent(rawTxn);
        if (!type || type.length > 128 || !txn || txn.length > 128) {
          return send(res, 400, { error: 'event type and transaction ID are required and must be at most 128 characters' });
        }
        const rate = await checkRate('toDevicePerAccount', d.userId);
        if (!rate.allowed) return send(res, 429, { error: 'too many to-device messages, try later' });

        const messages = body?.messages;
        if (!messages || typeof messages !== 'object' || Array.isArray(messages)) {
          return send(res, 400, { error: 'messages must be an object' });
        }
        const recipients = Object.entries(messages);
        if (recipients.length === 0 || recipients.length > MAX_TO_DEVICE_RECIPIENTS) {
          return send(res, 413, { error: 'invalid or excessive to-device recipient count' });
        }
        const normalized = [];
        let messageCount = 0;
        let totalBytes = 0;
        for (const [user, devs] of recipients) {
          if (!user || user.length > 255 || !devs || typeof devs !== 'object' || Array.isArray(devs)) {
            return send(res, 400, { error: 'invalid to-device recipient map' });
          }
          for (const [deviceId, content] of Object.entries(devs)) {
            if (!deviceId || deviceId.length > 255 || ++messageCount > MAX_TO_DEVICE_MESSAGES) {
              return send(res, 413, { error: 'too many to-device messages' });
            }
            const encoded = JSON.stringify(content);
            if (encoded === undefined) return send(res, 400, { error: 'to-device content must be JSON serializable' });
            const bytes = Buffer.byteLength(encoded);
            if (bytes > MAX_TO_DEVICE_ITEM_BYTES) return send(res, 413, { error: 'to-device message is too large' });
            totalBytes += bytes;
            if (totalBytes > MAX_TO_DEVICE_TOTAL_BYTES) return send(res, 413, { error: 'to-device request is too large' });
            normalized.push({ user, deviceId, content });
          }
        }

        // Persist the transaction ID before enqueue; if a recipient queue is full, release it so retry is safe.
        const senderKey = key(d.userId, d.deviceId);
        if (!(await storage.recordSend(senderKey, type, txn, now(), SEND_DEDUP_MS))) return send(res, 200, {});
        const dedupeKey = `${d.userId}|${d.deviceId}|${type}|${txn}`;
        for (const item of normalized) {
          if (await storage.hasActiveOrgPurgeForUser(item.user)) continue;
          if (!(await sharesOrgOrLink(d.userId, item.user))) continue;
          const recipientKey = key(item.user, item.deviceId);
          const target = await storage.deviceRecord(recipientKey);
          if (!target || target.revoked) continue;
          const queued = await storage.enqueueToDevice(
            recipientKey,
            { type, sender: d.userId, content: item.content },
            dedupeKey,
            now() + TO_DEVICE_TTL_MS,
            now(),
            MAX_TO_DEVICE_QUEUE,
            d.userId,
            item.user,
          );
          if (!queued.ok && queued.reason === 'not_authorized') continue;
          if (!queued.ok && ['device_revoked', 'device_mismatch', 'recipient_not_found'].includes(queued.reason)) continue;
          if (!queued.ok && queued.reason === 'queue_full') {
            await storage.releaseSend(senderKey, type, txn);
            return send(res, 429, { error: 'recipient to-device queue is full', code: 'to_device_queue_full' });
          }
        }
        return send(res, 200, {});
      }

      if (req.method === 'GET' && p === '/sync') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const number = (name) => {
          const raw = url.searchParams.get(name) ?? '0';
          return /^\d{1,15}$/.test(raw) ? Number(raw) : null;
        };
        const acked = number('since');               // подтверждённые события доставки (C-05)
        const signalAcked = number('signal_since');  // подтверждённые сигналы (C-20)
        if (acked === null || signalAcked === null) {
          return send(res, 400, { error: 'since and signal_since must be non-negative integers' });
        }
        const k = key(d.userId, d.deviceId);
        // Каждый поток подтверждается своим номером. Подтверждённое и истёкшее удаляет хранилище; остальное отдаётся снова.
        // Подтверждение не выше того, что сервер уже отдал устройству: иначе неполученные сигналы пропадают.
        const deliveredTo = await storage.deliveredMax(k, 'to_device');
        const deliveredSignal = await storage.deliveredMax(k, 'signal');
        const queued = await storage.drainQueue(k, Math.min(acked, deliveredTo), Math.min(signalAcked, deliveredSignal), now());
        const events = queued.map((e) => ({ id: e.id, stream: e.stream, dedupeKey: e.dedupeKey, ...e.body }));
        const queuedToDevice = events.filter((e) => e.stream === 'to_device');
        const toDevice = await storage.hasActiveOrgPurgeForUser(d.userId) ? [] : queuedToDevice;
        const signals = events.filter((e) => e.stream !== 'to_device');
        // A pending organization purge must not disclose even room IDs through
        // the compatibility sync stream. Keep delivery/ACK cursors based on the
        // complete fetched batch so hidden notifications are consumed, not replayed.
        const visibleSignals = [];
        for (const signal of signals) {
          if (signal.stream === 'room' && typeof signal.roomId === 'string'
              && await storage.orgPurgeForRoom(signal.roomId, d.userId)) {
            continue;
          }
          visibleSignals.push(signal);
        }
        // Отмечаем, что отдано в этом ответе: подтверждения принимаются только до этой отметки.
        await storage.markDelivered(k, 'to_device', queuedToDevice.reduce((m, e) => Math.max(m, Number(e.id)), 0));
        await storage.markDelivered(k, 'signal', signals.reduce((m, e) => Math.max(m, Number(e.id)), 0));
        const last = (list, fallback) => String(list.length ? list.at(-1).id : fallback);
        const wireSignal = (e) => {
          if (e.stream === 'security') return { id: e.id, stream: e.stream, body: e.body };
          if (e.stream === 'device_list') return { id: e.id, stream: e.stream, userId: e.userId };
          return { id: e.id, stream: e.stream, roomId: e.roomId };
        };
        const uniq = (list) => [...new Set(list)];
        const count = await storage.countOneTimeKeys(k, 'signed_curve25519:');
        return send(res, 200, {
          to_device: {
            events: toDevice.map(({ id, type, sender, content }) => ({ id, type, sender, content })),
            next_batch: last(queuedToDevice, acked),
          },
          signals: { items: visibleSignals.map(wireSignal), next_batch: last(signals, signalAcked) },
          device_one_time_keys_count: { signed_curve25519: count },
          // Прежние поля, оставлены для совместимости с версией 0.5.x. Новому клиенту они не нужны.
          security: signals.filter((e) => e.stream === 'security').map((e) => e.body),
          device_lists: { changed: uniq(signals.filter((e) => e.stream === 'device_list').map((e) => e.userId)), left: [] },
          rooms: { changed: uniq(visibleSignals.filter((e) => e.stream === 'room').map((e) => e.roomId)) },
        });
      }

      // ---------- беседы и участники ----------
      if (req.method === 'POST' && p === '/rooms') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = String(body.roomId ?? '');
        if (!roomId) return send(res, 400, { error: 'roomId required' });
        if (await storage.getRoom(roomId)) return send(res, 409, { error: 'room exists' });
        const kindParam = body.kind ?? 'group';
        if (!['group', 'channel'].includes(kindParam)) return send(res, 400, { error: 'kind must be group or channel' });
        let roomName = null;
        if (body.name !== undefined && body.name !== null) {
          const checkedName = normalizeRoomName(body.name);
          if (checkedName.error) return send(res, 400, { error: checkedName.error });
          roomName = checkedName.value;
        }
        if (kindParam === 'channel' && !(await storage.orgSettings(typeof body.orgId === 'string' ? body.orgId : 'org-default')).channelsEnabled) return send(res, 403, { error: 'channels are disabled for this organization', code: 'org_channels_disabled' });
        if (kindParam === 'channel' && !(await currentFlags())['channels.enabled']) return send(res, 403, { error: 'feature disabled: channels', code: 'feature_disabled' });
        if (kindParam === 'channel') {
          if (!roomName) return send(res, 400, { error: 'a channel needs a name' });
          if (await storage.channelNameTaken(roomName, null)) return send(res, 409, { error: 'channel name is taken' });
        }

        const orgId = typeof body.orgId === 'string' ? body.orgId : 'org-default';
        const memberSet = new Set([d.userId, ...(body.members || [])]);
        for (const m of memberSet) {
          if (!(await storage.hasAccount(m))) return send(res, 404, { error: `unknown user ${m}` });
        }
        for (const m of memberSet) {
          const creatorGate = await orgGate(m, orgId);
          if (creatorGate) return send(res, creatorGate.status, { error: creatorGate.error, code: creatorGate.code });
        }
        // Для каждого участника запоминается номер события, с которого он видит беседу (C-07).
        let created;
        try {
          created = await storage.createRoom(roomId, d.userId, [...memberSet], { kind: kindParam, name: roomName, orgId });
        } catch (e) {
          if (e.code === '23505') return send(res, 409, { error: 'channel name is taken' });
          throw e;
        }
        if (created?.status === 'org_not_approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
        if (created?.status === 'org_purge_pending') return send(res, 409, { error: 'an initial room member is being removed from this organization', code: 'org_purge_pending' });
        if (created?.status === 'org_not_member') return send(res, 403, { error: 'initial room member is not eligible for this organization', code: 'org_not_member' });
        if (!created) return send(res, 409, { error: 'room exists' });
        await markRoomChanged(roomId, [...memberSet]);
        return send(res, 200, { roomId });
      }

      // Название комнаты: владелец меняет его. У канала название уникально, у группы может повторяться.
      const nameRoute = p.match(/^\/rooms\/([^/]+)\/name$/);
      if (nameRoute && req.method === 'PUT') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(nameRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r) return send(res, 404, { error: 'room not found' });
        if (d.userId !== r.owner) return send(res, 403, { error: 'only the owner can rename the room' });
        const checkedName = normalizeRoomName(body.name);
        if (checkedName.error) return send(res, 400, { error: checkedName.error });
        if ((await storage.roomKind(roomId)) === 'channel' && (await storage.channelNameTaken(checkedName.value, roomId))) {
          return send(res, 409, { error: 'channel name is taken' });
        }
        try {
          await storage.setRoomName(roomId, checkedName.value);
        } catch (e) {
          if (e.code === '23505') return send(res, 409, { error: 'channel name is taken' });
          throw e;
        }
        await markRoomChanged(roomId, r.members);
        return send(res, 200, { name: checkedName.value });
      }

      const memberRoute = p.match(/^\/rooms\/([^/]+)\/members$/);
      if (memberRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const r = await storage.getRoom(decodeURIComponent(memberRoute[1]));
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        const capabilities = Object.fromEntries(r.members.map((m) => [m, [...effectiveCapabilities(r, m)].sort()]));
        const readUpTo = Object.fromEntries(Object.entries(r.readUpTo).map(([u, s]) => [u, s > 0 ? `$${s}` : null]));
        // Файлы, которые ждут замены под текущий вид группы: видны только участникам в этом списке.
        const pending = [];
        for (const key of ['avatarAssetId', 'coverAssetId', 'backgroundAssetId']) {
          if (!r[key]) continue;
          const asset = await storage.getRoomAsset(decodeURIComponent(memberRoute[1]), r[key]);
          if (asset && !assetMatchesVisibility(asset, r)) pending.push(r[key]);
        }
        const appearance = { description: r.description, backgroundColor: r.backgroundColor, avatarAssetId: r.avatarAssetId, coverAssetId: r.coverAssetId, backgroundAssetId: r.backgroundAssetId, pending };
        return send(res, 200, { owner: r.owner, admins: r.admins, members: r.members, capabilities, name: r.name, visibility: r.visibility, join_policy: r.joinPolicy, read_upto: readUpTo, appearance });
      }
      if (memberRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(memberRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'invite_members')) {
          return send(res, 403, { error: 'missing capability: invite_members' });
        }
        if ((await storage.mlsGroupEpoch(roomId)) > 0) {
          return send(res, 409, {
            error: 'room member addition requires an MLS Add Commit and Welcome',
            code: 'mls_commit_required',
          });
        }
        const userId = String(body.userId ?? '');
        if (!(await storage.hasAccount(userId))) return send(res, 404, { error: 'unknown user' });
        if (await groupFull(roomId)) return send(res, 409, { error: 'group is full' });
        const memberOrgId = await storage.roomOrg(roomId);
        const memberGate = await orgGate(userId, memberOrgId);
        if (memberGate) return send(res, memberGate.status, { error: memberGate.error, code: memberGate.code });
        const added = await storage.addRoomMember(roomId, userId);
        if (added?.status === 'org_not_approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
        if (added?.status === 'org_not_member') return send(res, 403, { error: 'not an organization member', code: 'org_not_member' });
        if (added?.status === 'org_purge_pending') return send(res, 409, { error: 'member is being removed from this organization', code: 'purge_in_progress' });
        await markRoomChanged(roomId, (await storage.getRoom(roomId)).members);
        return send(res, 200, { ok: true });
      }

      const roleRoute = p.match(/^\/rooms\/([^/]+)\/roles$/);
      if (roleRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(roleRoute[1]);
        const r = await storage.getRoom(roomId);
        // Роли назначает только владелец.
        if (!r || r.owner !== d.userId) return send(res, 403, { error: 'only the owner can change roles' });
        const target = String(body.userId ?? '');
        if (!r.members.includes(target)) return send(res, 404, { error: 'not a member' });
        if (target === r.owner) return send(res, 409, { error: 'owner role cannot be changed' });
        if (body.role !== 'admin' && body.role !== 'member') return send(res, 400, { error: 'role must be admin or member' });
        await storage.setRoomAdmin(roomId, target, body.role === 'admin');
        return send(res, 200, { ok: true });
      }

      const capsRoute = p.match(/^\/rooms\/([^/]+)\/capabilities$/);
      if (capsRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(capsRoute[1]);
        const r = await storage.getRoom(roomId);
        // Права выдаёт и отбирает только владелец.
        if (!r || r.owner !== d.userId) return send(res, 403, { error: 'only the owner can change capabilities' });
        const target = String(body.userId ?? '');
        if (!r.members.includes(target)) return send(res, 404, { error: 'not a member' });
        if (target === r.owner) return send(res, 409, { error: 'owner has all capabilities' });
        const list = normalizeCapabilities(body.capabilities);
        if (!list) return send(res, 400, { error: 'capabilities must be a list of known capability names' });
        await storage.setRoomCapabilities(roomId, target, list);
        return send(res, 200, { ok: true, capabilities: list });
      }

      const memberOne = p.match(/^\/rooms\/([^/]+)\/members\/([^/]+)$/);
      // Передача владения: только текущий владелец; новым владельцем становится участник группы.
      const ownerRoute = p.match(/^\/rooms\/([^/]+)\/owner$/);
      if (ownerRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(ownerRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r) return send(res, 404, { error: 'group not found' });
        if (d.userId !== r.owner) return send(res, 403, { error: 'only the owner can transfer ownership' });
        const target = typeof body?.userId === 'string' ? body.userId : '';
        if (!target || target === r.owner) return send(res, 400, { error: 'userId of another member is required' });
        if (!r.members.includes(target)) return send(res, 400, { error: 'new owner must be a member of the group' });
        const transferred = await storage.transferRoomOwner(roomId, target);
        if (transferred?.reason === 'purge_in_progress') {
          return send(res, 409, { error: 'new owner is being removed from this organization', code: 'purge_in_progress' });
        }
        if (transferred !== true && transferred?.ok !== true) {
          return send(res, 409, { error: 'new owner is no longer a room member', code: 'owner_transfer_conflict' });
        }
        await markRoomChanged(roomId, r.members);
        return send(res, 200, { owner: target });
      }
      if (memberOne && req.method === 'DELETE') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(memberOne[1]);
        const target = decodeURIComponent(memberOne[2]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(target)) return send(res, 404, { error: 'not a member' });
        if (target === r.owner) return send(res, 409, { error: 'owner cannot be removed' });
        const isOwner = d.userId === r.owner;
        const isSelf = d.userId === target;
        if (!isOwner && !isSelf) {
          if (!hasCapability(r, d.userId, 'remove_members')) return send(res, 403, { error: 'missing capability: remove_members' });
          if (r.admins.includes(target)) return send(res, 403, { error: 'an admin cannot remove another admin' });
        }
        const orgId = await storage.roomOrg(roomId);
        if (orgId && await storage.orgPurgeForMember(orgId, target)) {
          return send(res, 409, { error: 'member removal is already coordinated by organization purge', code: 'org_purge_pending' });
        }
        if ((await storage.mlsGroupEpoch(roomId)) > 0) {
          return send(res, 409, {
            error: 'room member removal requires an MLS Commit',
            code: 'mls_commit_required',
          });
        }
        await storage.removeRoomMember(roomId, target);
        await markRoomChanged(roomId, r.members);
        return send(res, 200, { ok: true });
      }

      // Правка и удаление сообщения. Автор правит своё сообщение; удаляет своё или чужое по праву.
      // Настройки группы: название (право edit_group_name) и видимость (право edit_group_settings).
      const settingsRoute = p.match(/^\/rooms\/([^/]+)\/settings$/);
      if (settingsRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(settingsRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        const checked = validateRoomSettings(body);
        if (checked.error) return send(res, 400, { error: checked.error });
        if (checked.value.name !== undefined && !hasCapability(r, d.userId, 'edit_group_name')) {
          return send(res, 403, { error: 'missing capability: edit_group_name' });
        }
        if ((checked.value.visibility !== undefined || checked.value.joinPolicy !== undefined) && !hasCapability(r, d.userId, 'edit_group_settings')) {
          return send(res, 403, { error: 'missing capability: edit_group_settings' });
        }
        await storage.setRoomSettings(roomId, checked.value);
        // Группа стала приватной: заявки на вступление больше не действуют.
        if (checked.value.visibility === 'private') await storage.clearJoinRequests(roomId);
        return send(res, 200, { ok: true, ...checked.value });
      }

      // Отметка чтения: участник сообщает, до какого сообщения он дочитал. Позиция не откатывается.
      const readRoute = p.match(/^\/rooms\/([^/]+)\/read$/);
      if (readRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(readRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        const idMatch = /^\$(\d+)$/.exec(String(body.upTo ?? ''));
        if (!idMatch) return send(res, 400, { error: 'upTo must look like $123' });
        const seq = Number(idMatch[1]);
        if (seq > (await storage.roomLastSeq(roomId))) return send(res, 400, { error: 'upTo is ahead of the room' });
        await storage.setReadUpTo(roomId, d.userId, seq);
        return send(res, 200, { ok: true });
      }

      // Поиск публичных групп: только публичные, только по названию, без списка участников.
      // Комнаты текущего пользователя (G1, этап 0.7.3): для списка чатов. Только свои членства.
      if (req.method === 'GET' && p === '/rooms/mine') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const rows = await storage.roomsOfUser(d.userId);
        const visibleRows = [];
        for (const room of rows) {
          if (room.orgId) {
            const accessGate = await orgGate(d.userId, room.orgId);
            if (accessGate) continue;
          }
          visibleRows.push(room);
        }
        return send(res, 200, {
          rooms: visibleRows.map((r) => ({
            roomId: r.roomId,
            orgId: r.orgId,
            kind: r.kind ?? 'group',
            name: r.name ?? null,
            role: r.owner === d.userId ? 'owner' : r.isAdmin ? 'admin' : 'member',
          })),
        });
      }
      if (req.method === 'GET' && p === '/rooms/search') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const q = (new URL(req.url, 'http://localhost').searchParams.get('q') ?? '').trim();
        if (q.length < 2 || q.length > 50) return send(res, 400, { error: 'q must be 2 to 50 characters' });
        const found = await storage.searchPublicRooms(q, 20);
        const visible = [];
        for (const room of found) {
          if (room.orgId && await storage.orgPurgeForMember(room.orgId, d.userId)) continue;
          visible.push(room);
        }
        return send(res, 200, { rooms: visible.map(({ roomId, name, join_policy, members }) => ({ roomId, name, join_policy, members })) });
      }

      // Вступление в публичную группу: свободно или по заявке, как настроено в группе.
      const joinRoute = p.match(/^\/rooms\/([^/]+)\/join$/);
      if (joinRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(joinRoute[1]);
        const r = await storage.getRoom(roomId);
        // Приватная группа для постороннего не существует: тот же ответ, что и для несуществующей.
        if (!r || r.visibility !== 'public') return send(res, 404, { error: 'room not found' });
        if (r.members.includes(d.userId)) return send(res, 409, { error: 'already a member' });
        if (r.joinPolicy === 'open') {
          const joined = await storage.joinPublicRoomOpen({
            roomId,
            userId: d.userId,
            maxMembers: await effectiveMaxMembers(roomId),
          });
          if (joined.status === 'not_found' || joined.status === 'not_public') {
            return send(res, 404, { error: 'room not found' });
          }
          if (joined.status === 'not_open') return send(res, 409, { error: 'room is no longer open for joining' });
          if (joined.status === 'already_member') return send(res, 409, { error: 'already a member' });
          if (joined.status === 'org_not_approved') return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
          if (joined.status === 'org_purge_pending') return send(res, 409, { error: 'member is being removed from this organization', code: 'org_purge_pending' });
          if (joined.status === 'org_not_member') return send(res, 403, { error: 'not an organization member', code: 'org_not_member' });
          if (joined.status === 'full') return send(res, 409, { error: 'group is full' });
          if (joined.status !== 'joined') throw new Error(`unexpected open-join result: ${joined.status}`);
          await markRoomChanged(roomId, joined.members);
          return send(res, 200, { status: 'joined' });
        }
        await storage.createJoinRequest(roomId, d.userId, now());
        return send(res, 200, { status: 'requested' });
      }

      // Заявки на вступление: видят и решают те, у кого есть право приглашать.
      const requestsRoute = p.match(/^\/rooms\/([^/]+)\/requests$/);
      if (requestsRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(requestsRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'invite_members')) return send(res, 403, { error: 'missing capability: invite_members' });
        return send(res, 200, { requests: await storage.listJoinRequests(roomId) });
      }

      const decideRoute = p.match(/^\/rooms\/([^/]+)\/requests\/([^/]+)\/(approve|reject)$/);
      if (decideRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(decideRoute[1]);
        const target = decodeURIComponent(decideRoute[2]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'invite_members')) return send(res, 403, { error: 'missing capability: invite_members' });
        if (decideRoute[3] === 'approve') {
          return send(res, 409, {
            error: 'approval requires an MLS Add Commit and per-device Welcome',
            code: 'mls_approval_required',
          });
        }
        if (!(await storage.deleteJoinRequest(roomId, target))) return send(res, 404, { error: 'no such request' });
        return send(res, 200, { status: 'rejected' });
      }

      // Ссылка-приглашение и QR-код с этой ссылкой. Право создавать и отзывать — invite_members.
      const invitesRoute = p.match(/^\/rooms\/([^/]+)\/invites$/);
      if (invitesRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(invitesRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'invite_members')) return send(res, 403, { error: 'missing capability: invite_members' });
        const checked = validateInviteOptions(body);
        if (checked.error) return send(res, 400, { error: checked.error });
        const token = createInviteToken();
        const invite = {
          inviteId: createInviteId(), tokenHash: hashInviteToken(token), createdBy: d.userId, createdAt: now(),
          expiresAt: now() + checked.value.expiresInHours * 60 * 60 * 1000, maxUses: checked.value.maxUses,
          uses: 0, requiresApproval: checked.value.requiresApproval, revoked: false,
        };
        await storage.createInvite(roomId, invite);
        const url = `${publicUrl}/invite/${token}`;
        const qrSvg = await QRCode.toString(url, { type: 'svg', margin: 1 });
        return send(res, 200, { inviteId: invite.inviteId, url, qrSvg, expiresAt: invite.expiresAt, maxUses: invite.maxUses, requiresApproval: invite.requiresApproval });
      }
      if (invitesRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(invitesRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'invite_members')) return send(res, 403, { error: 'missing capability: invite_members' });
        // Сами ссылки здесь не показываются: токен известен только в момент создания.
        return send(res, 200, { invites: await storage.listInvites(roomId) });
      }

      const revokeRoute = p.match(/^\/rooms\/([^/]+)\/invites\/([^/]+)\/revoke$/);
      if (revokeRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(revokeRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'invite_members')) return send(res, 403, { error: 'missing capability: invite_members' });
        if (!(await storage.revokeInvite(roomId, decodeURIComponent(revokeRoute[2])))) return send(res, 404, { error: 'no such invite' });
        return send(res, 200, { ok: true });
      }

      // Вступление по ссылке. Токен передаётся в теле, а не в адресе: адрес попадает в журналы.
      if (req.method === 'POST' && p === '/invites/join') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const token = typeof body.token === 'string' ? body.token : '';
        if (!token) return send(res, 400, { error: 'token required' });
        const invite = await storage.findInviteByTokenHash(hashInviteToken(token));
        // Неверная, отозванная, истёкшая и исчерпанная ссылка выглядят одинаково.
        if (!invite || !inviteUsable(invite, now())) return send(res, 404, { error: 'invite is not valid' });
        const r = await storage.getRoom(invite.roomId);
        if (!r) return send(res, 404, { error: 'invite is not valid' });
        if (r.members.includes(d.userId)) return send(res, 409, { error: 'already a member' });
        const inviteOrgId = await storage.roomOrg(invite.roomId);
        const inviteGate = await orgGate(d.userId, inviteOrgId);
        if (inviteGate) return send(res, inviteGate.status, { error: inviteGate.error, code: inviteGate.code });
        if (invite.requiresApproval) {
          if (await storage.hasJoinRequest(invite.roomId, d.userId)) return send(res, 200, { status: 'requested' });
          if (!(await storage.useInvite(invite.inviteId, now()))) return send(res, 404, { error: 'invite is not valid' });
          await storage.createJoinRequest(invite.roomId, d.userId, now());
          return send(res, 200, { status: 'requested' });
        }
        if (!(await storage.useInvite(invite.inviteId, now()))) return send(res, 404, { error: 'invite is not valid' });
        if (await groupFull(invite.roomId)) return send(res, 409, { error: 'group is full' });
        await storage.addRoomMember(invite.roomId, d.userId);
        await markRoomChanged(invite.roomId, (await storage.getRoom(invite.roomId)).members);
        return send(res, 200, { status: 'joined', roomId: invite.roomId });
      }

            // Группы MLS: эпоха группы, коммиты и приветственные сообщения. Коммит принимается только от актуальной эпохи.
            const mlsCommitRoute = p.match(/^\/mls\/groups\/([^/]+)\/commits$/);
            if (mlsCommitRoute && req.method === 'POST') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              const roomId = decodeURIComponent(mlsCommitRoute[1]);
              const checked = parseCommitRequest(body);
              if (checked.error) return send(res, 400, { error: checked.error });
              const { clientOperationId, joinRequestUserId } = checked.value;
              if (joinRequestUserId !== null && (checked.value.changes.adds.length !== 1 || checked.value.changes.adds[0] !== joinRequestUserId)) {
                return send(res, 400, { error: 'join request approval must add exactly its requester' });
              }
              const requestFingerprint = clientOperationId
                ? mlsCommitFingerprint(roomId, d.userId, d.deviceId, checked.value)
                : null;

              // Replay precedes membership checks: an accepted commit may have removed its sender.
              if (clientOperationId) {
                const replay = await storage.mlsCommitOperation(roomId, d.userId, d.deviceId, clientOperationId, requestFingerprint);
                if (replay) {
                  if (!replay.ok && replay.reason === 'operation_id_reused') {
                    return send(res, 409, { error: 'clientOperationId was reused with a different request', code: 'operation_id_reused' });
                  }
                  return send(res, 200, { epoch: replay.epoch, replayed: true });
                }
              }

              const r = await storage.getRoom(roomId);
              if (!r) return send(res, 404, { error: 'group not found' });
              // Close the race between the first replay lookup and the room snapshot.
              if (clientOperationId) {
                const replay = await storage.mlsCommitOperation(roomId, d.userId, d.deviceId, clientOperationId, requestFingerprint);
                if (replay) {
                  if (!replay.ok && replay.reason === 'operation_id_reused') {
                    return send(res, 409, { error: 'clientOperationId was reused with a different request', code: 'operation_id_reused' });
                  }
                  return send(res, 200, { epoch: replay.epoch, replayed: true });
                }
              }
              if (joinRequestUserId !== null) {
                if (!(await storage.hasJoinRequest(roomId, joinRequestUserId))) {
                  return send(res, 409, { error: 'join request is no longer pending', code: 'join_request_not_pending' });
                }
                const approvalOrgId = await storage.roomOrg(roomId);
                const approvalGate = await orgGate(joinRequestUserId, approvalOrgId);
                if (approvalGate) return send(res, approvalGate.status, { error: approvalGate.error, code: approvalGate.code });
              }
              if (!r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
              // The epoch check is repeated under the PostgreSQL room lock in mlsApplyCommit.
              // Do not reject here: a concurrent exact retry may have been accepted while this request waited.

              const { adds, removes } = checked.value.changes;
              const commitOrgId = await storage.roomOrg(roomId);
              const isOwner = d.userId === r.owner;
              for (const t of removes) {
                if (!r.members.includes(t)) return send(res, 400, { error: `not a member: ${t}` });
                if (t === r.owner) return send(res, 409, { error: 'owner cannot be removed' });
                if (t !== d.userId && !isOwner) {
                  if (!hasCapability(r, d.userId, 'remove_members')) return send(res, 403, { error: 'missing capability: remove_members' });
                  if (r.admins.includes(t)) return send(res, 403, { error: 'an admin cannot remove another admin' });
                }
              }
              for (const u of adds) {
                if (r.members.includes(u)) return send(res, 409, { error: `already a member: ${u}` });
                if (!isOwner && !hasCapability(r, d.userId, 'invite_members')) return send(res, 403, { error: 'missing capability: invite_members' });
                if (!(await storage.hasAccount(u))) return send(res, 400, { error: `unknown account: ${u}` });
                const addGate = await orgGate(u, commitOrgId);
                if (addGate) return send(res, 403, { error: 'target user is not eligible for this room', code: 'target_not_authorized' });
                if (!checked.value.welcomes.some((w) => w.userId === u)) return send(res, 400, { error: `added member needs a welcome: ${u}` });
              }
              const pendingDevices = await storage.mlsPendingRemovalDevices(roomId);
              for (const device of checked.value.changes.removeDevices) {
                if (!pendingDevices.includes(device)) return send(res, 400, { error: `device is not waiting for removal in this group: ${device}` });
              }
              const afterMembers = new Set([...r.members.filter((m) => !removes.includes(m)), ...adds]);
              const maxMembers = await effectiveMaxMembers(roomId);
              if (afterMembers.size > maxMembers) return send(res, 409, { error: 'group is full', limit: maxMembers });
              for (const w of checked.value.welcomes) {
                if (!afterMembers.has(w.userId)) return send(res, 400, { error: 'welcome recipient is not a member' });
                if (!(await storage.hasAccount(w.userId))) return send(res, 400, { error: 'welcome recipient is not a known account' });
              }
              const result = await storage.mlsApplyCommit(roomId, checked.value.epoch, {
                senderId: d.userId, deviceId: d.deviceId, clientOperationId, requestFingerprint, keyPackageClaimId: checked.value.keyPackageClaimId,
                joinRequestUserId: checked.value.joinRequestUserId,
                commit: checked.value.commit, welcomes: checked.value.welcomes, changes: checked.value.changes,
              }, now());
              if (!result.ok && result.reason === 'operation_id_reused') {
                return send(res, 409, { error: 'clientOperationId was reused with a different request', code: 'operation_id_reused' });
              }
              if (!result.ok && result.reason === 'epoch_outdated') {
                return send(res, 409, { error: 'epoch is outdated', code: 'epoch_outdated', currentEpoch: result.epoch });
              }
              if (!result.ok && result.reason?.startsWith('claim_')) {
                return send(res, 409, { error: result.reason, code: result.reason });
              }
              if (!result.ok && result.reason === 'join_request_not_pending') {
                return send(res, 409, { error: 'join request is no longer pending', code: 'join_request_not_pending' });
              }
              if (!result.ok && result.reason === 'join_request_mismatch') {
                return send(res, 400, { error: 'join request approval does not match the added member', code: 'join_request_mismatch' });
              }
              if (!result.ok && result.reason === 'org_not_member') {
                return send(res, 403, { error: 'target user is not eligible for this room', code: 'target_not_authorized' });
              }
              if (!result.ok && result.reason === 'org_purge_pending') {
                return send(res, 409, { error: 'target user is being removed from this organization', code: 'purge_in_progress' });
              }
              if (!result.ok && result.reason === 'org_not_approved') {
                return send(res, 403, { error: 'organization is not approved', code: 'org_not_approved' });
              }
              if (!result.ok && result.reason === 'sender_device_revoked') {
                return send(res, 401, { error: 'sender device is no longer active', code: 'device_revoked' });
              }
              if (!result.ok && result.reason === 'welcome_device_revoked') {
                return send(res, 409, { error: 'a Welcome target device is no longer active', code: 'welcome_device_revoked' });
              }
              if (result.ok && !result.replayed && (adds.length > 0 || removes.length > 0)) {
                await markRoomChanged(roomId, [...new Set([...r.members, ...adds])]);
              }
              if (!result.ok && result.reason === 'already-member') return send(res, 409, { error: 'already a member' });
              if (!result.ok && result.reason === 'recipient') return send(res, 400, { error: 'welcome recipient is not a known account' });
              if (!result.ok) return send(res, 409, { error: 'epoch is outdated', code: 'epoch_outdated', currentEpoch: result.epoch });
              return send(res, 200, { epoch: result.epoch, replayed: !!result.replayed });
            }
            // Сообщение группы MLS: сервер проверяет группу и эпоху в открытом заголовке, шифротекст не читает.
            const mlsMessageRoute = p.match(/^\/mls\/groups\/([^/]+)\/messages$/);
            if (mlsMessageRoute && req.method === 'POST') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              const roomId = decodeURIComponent(mlsMessageRoute[1]);
              const r = await storage.getRoom(roomId);
              if (!r) return send(res, 404, { error: 'group not found' });
              if (!r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
              const kind = body.kind ?? 'text';
              if (!MESSAGE_KINDS.includes(kind)) return send(res, 400, { error: 'kind must be text, sticker or gif' });
              if (body.forwarded !== undefined && typeof body.forwarded !== 'boolean') return send(res, 400, { error: 'forwarded must be a boolean' });
              if (!hasCapability(r, d.userId, 'send_messages')) return send(res, 403, { error: 'missing capability: send_messages' });
              if (kind !== 'text' && !hasCapability(r, d.userId, 'send_stickers_gifs')) return send(res, 403, { error: 'missing capability: send_stickers_gifs' });
              if (body.forwarded === true && !hasCapability(r, d.userId, 'forward_messages')) return send(res, 403, { error: 'missing capability: forward_messages' });
              const checked = parseApplicationRequest(body);
              if (checked.error) return send(res, 400, { error: checked.error });
              const header = readPrivateMessageHeader(checked.value);
              if (header.error) return send(res, 400, { error: header.error });
              if (!header.value.groupId.equals(Buffer.from(roomId, 'utf8'))) return send(res, 400, { error: 'message belongs to another group' });
              // Повтор с тем же clientMessageId возвращает первое сообщение. Одинаковые запросы, пришедшие одновременно,
              // закрыты резервированием: строку с идентификатором вставляет только один запрос, остальные ждут или получают готовый ответ.
              // Файл прикрепляется только готовый, свой и из этой комнаты.
              let fileRef = null;
              if (body.fileId !== undefined) {
                const f = typeof body.fileId === 'string' ? await storage.getFile(body.fileId) : null;
                if (!f || f.status !== 'ready' || f.ownerId !== d.userId || f.roomId !== roomId) return send(res, 400, { error: 'file is not ready, not yours, or not for this room' });
                fileRef = f.fileId;
              }
              const clientMessageId = body.clientMessageId;
              if (clientMessageId !== undefined && (typeof clientMessageId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(clientMessageId))) {
                return send(res, 400, { error: 'clientMessageId: 1-64 letters, digits, _ or -' });
              }
              const epoch = await storage.mlsGroupEpoch(roomId);
              if (epoch === 0) return send(res, 409, { error: 'group has no epoch yet' });
              if (header.value.epoch !== epoch) return send(res, 409, { error: 'epoch is outdated', currentEpoch: epoch });

              const eventContent = { mls: body.message, kind, forwarded: body.forwarded === true, ...(fileRef ? { file: fileRef } : {}) };
              const senderDeviceKey = key(d.userId, d.deviceId);
              const pushEnabled = !!pushDelivery && !!(await currentFlags())['push.enabled'];
              const enqueuePush = pushEnabled
                ? (transaction, event) => pushDelivery.enqueueRoomEvent(transaction, {
                    roomId, eventId: event.eventId, excludeDeviceKey: senderDeviceKey,
                  })
                : null;
              let seq;
              if (clientMessageId !== undefined) {
                const result = await storage.appendClientMessageEvent(
                  roomId, d.userId, clientMessageId, d.userId, 'm.room.encrypted', eventContent, now(), enqueuePush,
                );
                if (result.state === 'done') return send(res, 200, { event_id: `$${result.seq}` });
                if (result.state === 'pending') return send(res, 409, { error: 'a legacy pending message requires reconciliation' });
                if (result.state === 'room_not_found') return send(res, 404, { error: 'group not found' });
                if (['not_member', 'org_not_member', 'org_not_approved'].includes(result.state)) {
                  return send(res, 403, { error: 'current room organization access is required', code: result.state });
                }
                seq = result.seq;
              } else {
                seq = await storage.appendRoomEvent(roomId, d.userId, 'm.room.encrypted', eventContent, now(), enqueuePush);
                if (seq && typeof seq === 'object' && seq.state === 'room_not_found') return send(res, 404, { error: 'group not found' });
                if (seq && typeof seq === 'object' && ['not_member', 'org_not_member', 'org_not_approved'].includes(seq.state)) {
                  return send(res, 403, { error: 'current room organization access is required', code: seq.state });
                }
              }
              for (const recipientId of r.members) {
                if (recipientId === d.userId || await storage.orgPurgeForRoom(roomId, recipientId)) continue;
                await storage.activityInsert({
                  eventId: randomBytes(16).toString('hex'),
                  userId: recipientId,
                  eventType: 'room_message',
                  title: 'New message',
                  summary: 'New activity in conversation',
                  targetType: 'room',
                  targetId: roomId,
                  dedupeKey: `room-message:${roomId}:${seq}`,
                  createdAt: now(),
                });
              }
              return send(res, 200, { event_id: `$${seq}` });
            }
            if (req.method === 'GET' && p === '/mls/removals') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              return send(res, 200, { removals: await storage.mlsPendingRemovalsFor(d.userId) });
            }
            const mlsEpochRoute = p.match(/^\/mls\/groups\/([^/]+)\/epoch$/);
            if (mlsEpochRoute && req.method === 'GET') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              const roomId = decodeURIComponent(mlsEpochRoute[1]);
              const r = await storage.getRoom(roomId);
              if (!r) return send(res, 404, { error: 'group not found' });
              const purge = await storage.orgPurgeForRoom(roomId, d.userId);
              const purgeMembershipRead = !!purge && purge.state === 'awaiting_mls' && purge.roomIds.includes(roomId);
              if (!r.members.includes(d.userId) && !purgeMembershipRead) return send(res, 403, { error: 'not a member' });
              return send(res, 200, { epoch: await storage.mlsGroupEpoch(roomId) });
            }
            const mlsCommitsRoute = p.match(/^\/mls\/groups\/([^/]+)\/commits$/);
            if (mlsCommitsRoute && req.method === 'GET') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              const roomId = decodeURIComponent(mlsCommitsRoute[1]);
              const r = await storage.getRoom(roomId);
              if (!r) return send(res, 404, { error: 'group not found' });
              const purge = await storage.orgPurgeForRoom(roomId, d.userId);
              const purgeMembershipRead = !!purge && purge.state === 'awaiting_mls' && purge.roomIds.includes(roomId);
              if (!r.members.includes(d.userId) && !purgeMembershipRead) return send(res, 403, { error: 'not a member' });
              const since = Number(new URL(req.url, 'http://local').searchParams.get('since') ?? 0);
              if (!Number.isSafeInteger(since) || since < 0) return send(res, 400, { error: 'since must be a non-negative integer' });
              const rows = await storage.mlsCommitsSince(roomId, since, 100);
              return send(res, 200, { commits: rows.map((c) => ({ epoch: c.epoch, sender: c.senderId, commit: c.commit.toString('base64'), changes: c.changes ?? null, welcomeRecipients: c.welcomeRecipients ?? null })) });
            }
            if (req.method === 'GET' && p === '/mls/welcomes') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              const welcomeUrl = new URL(req.url, 'http://local');
              const scopeType = welcomeUrl.searchParams.get('scope');
              const orgId = welcomeUrl.searchParams.get('orgId');
              if (scopeType === 'personal' && orgId === null) {
                // Personal clients can only enumerate Welcome rows for personal rooms.
              } else if (scopeType === 'organization'
                && typeof orgId === 'string'
                && orgId.trim().length > 0
                && orgId.length <= 256
                && orgId !== 'org-default'
                && !/[\x00-\x1f\x7f]/.test(orgId)) {
                // Organization identity is checked against the persisted room owner in SQL.
              } else {
                return send(res, 400, { error: 'a valid storage scope is required' });
              }
              const rows = await storage.mlsPendingWelcomes(d.userId, d.deviceId, scopeType, orgId);
              const visible = [];
              for (const welcome of rows) {
                const room = await storage.getRoom(welcome.roomId);
                if (!room || !room.members.includes(d.userId)) continue;
                const actualOrgId = await storage.roomOrg(welcome.roomId);
                if (actualOrgId && scopeType === 'organization') {
                  const accessGate = await orgGate(d.userId, actualOrgId);
                  if (accessGate) continue;
                }
                visible.push(welcome);
              }
              return send(res, 200, { welcomes: visible.map((w) => ({ id: w.id, roomId: w.roomId, epoch: w.epoch, welcome: w.welcome.toString('base64') })) });
            }
            const mlsAckRoute = p.match(/^\/mls\/welcomes\/(\d+)\/ack$/);
            if (mlsAckRoute && req.method === 'POST') {
              const d = await authed(req);
              if (!d) return send(res, 401, { error: 'unauthorized' });
              const scope = body?.scope;
              const scopeType = scope?.type;
              const orgId = scope?.orgId ?? null;
              if (!(scopeType === 'personal' && orgId === null)
                && !(scopeType === 'organization'
                  && typeof orgId === 'string'
                  && orgId.trim().length > 0
                  && orgId.length <= 256
                  && orgId !== 'org-default'
                && !/[\x00-\x1f\x7f]/.test(orgId))) {
                return send(res, 400, { error: 'a valid storage scope is required' });
              }
              const welcomeId = Number(mlsAckRoute[1]);
              const pending = await storage.mlsPendingWelcomes(d.userId, d.deviceId, scopeType, orgId);
              const welcome = pending.find((item) => item.id === welcomeId);
              if (!welcome) return send(res, 404, { error: 'welcome not found for this storage scope' });
              const room = await storage.getRoom(welcome.roomId);
              if (!room || !room.members.includes(d.userId)) return send(res, 404, { error: 'welcome not found' });
              const actualOrgId = await storage.roomOrg(welcome.roomId);
              if (actualOrgId && scopeType === 'organization') {
                const accessGate = await orgGate(d.userId, actualOrgId);
                if (accessGate) {
                  return send(res, accessGate.status, { error: accessGate.error, code: accessGate.code });
                }
              }
              if (!(await storage.mlsAckWelcome(welcomeId, d.userId, d.deviceId, now(), scopeType, orgId))) {
                return send(res, 404, { error: 'welcome not found for this storage scope' });
              }
              return send(res, 200, { ok: true });
            }
      // Ключевые пакеты MLS. Устройство загружает свои пакеты; другой участник получает по одному на устройство.
      if (req.method === 'POST' && p === '/mls/key-packages') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const checked = parseKeyPackages(body?.packages);
        if (checked.error) return send(res, 400, { error: checked.error });
        const unused = await storage.mlsAvailableCount(d.userId, d.deviceId, now());
        if (unused + checked.value.length > MLS_UNUSED_MAX) return send(res, 409, { error: `a device can keep at most ${MLS_UNUSED_MAX} unused key packages` });
        const stored = await storage.mlsStoreKeyPackages(d.userId, d.deviceId, checked.value, now(), MLS_UNUSED_MAX);
        if (!stored.ok && stored.reason === 'device_revoked') return send(res, 401, { error: 'device is no longer active' });
        if (!stored.ok && stored.reason === 'package_limit') return send(res, 409, { error: `a device can keep at most ${MLS_UNUSED_MAX} unused key packages` });
        const available = await storage.mlsAvailableCount(d.userId, d.deviceId, now());
        return send(res, 200, { stored: checked.value.length, available });
      }
      if (req.method === 'GET' && p === '/mls/key-packages/count') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        return send(res, 200, { available: await storage.mlsAvailableCount(d.userId, d.deviceId, now()) });
      }
      // Резервный ключевой пакет: один на устройство, заменяется при новой загрузке, не расходуется.
      if (req.method === 'POST' && p === '/mls/key-packages/last-resort') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const checked = parseKeyPackages([body?.package]);
        if (checked.error) return send(res, 400, { error: checked.error });
        const stored = await storage.mlsStoreLastResort(d.userId, d.deviceId, checked.value[0], now());
        if (!stored) return send(res, 401, { error: 'device is no longer active' });
        return send(res, 200, { stored: true });
      }
      const mlsClaims = p.match(/^\/mls\/key-packages\/([^/]+)\/claims$/);
      if (mlsClaims && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const targetUserId = decodeURIComponent(mlsClaims[1]);
        const { claimId, roomId } = body ?? {};
        if (typeof claimId !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(claimId)) {
          return send(res, 400, { error: 'claimId must be 16-128 URL-safe characters' });
        }
        if (typeof roomId !== 'string' || roomId.length < 1 || roomId.length > 200) {
          return send(res, 400, { error: 'roomId is required for a KeyPackage reservation' });
        }
        const room = await storage.getRoom(roomId);
        if (!room || !room.members.includes(d.userId)) return send(res, 403, { error: 'not a room member' });
        const roomOrgId = await storage.roomOrg(roomId);
        const targetAccess = roomOrgId ? await orgGate(targetUserId, roomOrgId) : { status: 403 };
        if (targetAccess) {
          return send(res, 403, { error: 'target user is not eligible for this room', code: 'target_not_authorized' });
        }
        if (d.userId !== room.owner && !hasCapability(room, d.userId, 'invite_members')) {
          return send(res, 403, { error: 'missing capability: invite_members' });
        }
        if (room.members.includes(targetUserId)) return send(res, 409, { error: 'already a member', code: 'already_member' });
        if (!(await storage.hasAccount(targetUserId))) return send(res, 400, { error: 'unknown account' });
        const rate = await checkRate('mlsClaimPerAccount', d.userId);
        if (!rate.allowed) return send(res, 429, { error: 'too many key requests, try later' });
        const claimed = await storage.mlsClaimKeyPackages(targetUserId, d.userId, d.deviceId, claimId, roomId, now());
        if (!claimed.ok) {
          if (claimed.reason === 'room_not_found') return send(res, 404, { error: 'group not found' });
          if (['not_authorized', 'invite_capability_required', 'org_not_approved'].includes(claimed.reason)) {
            return send(res, 403, { error: 'current room organization authorization is required', code: claimed.reason });
          }
          return send(res, 409, { error: claimed.reason, code: claimed.reason });
        }
        return send(res, 200, {
          claimId, roomId,
          packages: claimed.packages.map((item) => ({ deviceId: item.deviceId, package: item.package.toString('base64') })),
        });
      }
      const mlsReleaseClaim = p.match(/^\/mls\/key-packages\/claims\/([^/]+)$/);
      if (mlsReleaseClaim && req.method === 'DELETE') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const claimId = decodeURIComponent(mlsReleaseClaim[1]);
        if (!/^[A-Za-z0-9_-]{16,128}$/.test(claimId)) return send(res, 400, { error: 'invalid claimId' });
        const result = await storage.mlsReleaseKeyPackageClaim(d.userId, d.deviceId, claimId, now());
        if (!result.ok) return send(res, 409, { error: result.reason, code: result.reason });
        return send(res, 200, { released: result.released });
      }
      const mlsClaim = p.match(/^\/mls\/key-packages\/([^/]+)\/claim$/);
      if (mlsClaim && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const claimId = body?.claimId;
        if (typeof claimId !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(claimId)) {
          return send(res, 400, { error: 'claimId must be 16-128 URL-safe characters' });
        }
        const targetUserId = decodeURIComponent(mlsClaim[1]);
        if (!(await sharesOrgOrLink(d.userId, targetUserId))) {
          return send(res, 403, { error: 'not authorized to claim this user KeyPackage', code: 'org_not_member' });
        }
        const rate = await checkRate('mlsClaimPerAccount', d.userId);
        if (!rate.allowed) return send(res, 429, { error: 'too many key requests, try later' });
        const claimed = await storage.mlsClaimKeyPackages(targetUserId, d.userId, d.deviceId, claimId, null, now());
        if (!claimed.ok) {
          if (claimed.reason === 'not_authorized') return send(res, 403, { error: 'shared organization or active organization link required', code: claimed.reason });
          return send(res, 409, { error: claimed.reason, code: claimed.reason });
        }
        return send(res, 200, { claimId, packages: claimed.packages.map((item) => ({ deviceId: item.deviceId, package: item.package.toString('base64') })) });
      }

      // Оформление группы. Право — edit_group_appearance.
      const appearanceRoute = p.match(/^\/rooms\/([^/]+)\/appearance$/);
      if (appearanceRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(appearanceRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        if (!hasCapability(r, d.userId, 'edit_group_appearance')) return send(res, 403, { error: 'missing capability: edit_group_appearance' });
        const checked = validateAppearance(body);
        if (checked.error) return send(res, 400, { error: checked.error });
        const expectedKind = { avatarAssetId: 'avatar', coverAssetId: 'cover', backgroundAssetId: 'background' };
        for (const [key, kind] of Object.entries(expectedKind)) {
          const id = checked.value[key];
          if (id === undefined || id === null) continue;
          const asset = await storage.getRoomAsset(roomId, id);
          if (!asset) return send(res, 400, { error: `${key}: asset not found in this group` });
          if (asset.kind !== kind) return send(res, 400, { error: `${key}: asset has kind ${asset.kind}` });
        }
        await storage.setRoomAppearance(roomId, checked.value);
        return send(res, 200, { ok: true, ...checked.value });
      }

      // Загрузка файла оформления или стикера. Формат и тип проверяются по содержимому.
      const assetsRoute = p.match(/^\/rooms\/([^/]+)\/assets$/);
      if (assetsRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(assetsRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        if (!hasCapability(r, d.userId, 'edit_group_appearance')) return send(res, 403, { error: 'missing capability: edit_group_appearance' });
        const checked = validateAssetUpload(body, r);
        if (checked.error) return send(res, checked.status ?? 400, { error: checked.error });
        const file = checked.value;
        if (file.kind === 'sticker') {
          const stickers = await storage.listRoomStickers(roomId);
          if (stickers.length >= MAX_STICKERS_PER_GROUP) return send(res, 409, { error: `a group can have at most ${MAX_STICKERS_PER_GROUP} stickers` });
          if (stickers.some((s) => s.shortcode === file.shortcode)) return send(res, 409, { error: 'shortcode is already used in this group' });
        }
        const assetId = createAssetId();
        await storage.addRoomAsset(roomId, { assetId, roomId, kind: file.kind, contentType: file.contentType, encrypted: file.encrypted, data: file.data, shortcode: file.shortcode, createdBy: d.userId, createdAt: now() });
        return send(res, 200, { assetId, kind: file.kind, size: file.data.length });
      }

      // Файлы, которые ждут замены под текущий вид группы (с правом на оформление).
      const pendingRoute = p.match(/^\/rooms\/([^/]+)\/assets\/pending$/);
      if (pendingRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(pendingRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'edit_group_appearance')) return send(res, 403, { error: 'missing capability: edit_group_appearance' });
        const assets = (await storage.listRoomAssets(roomId)).filter((a) => !assetMatchesVisibility(a, r));
        return send(res, 200, { assets: assets.map(({ assetId, kind, encrypted, shortcode }) => ({ assetId, kind, encrypted, shortcode })) });
      }

      // Чтение файла: в публичной группе — любому вошедшему, в приватной — только участнику.
      // Для постороннего приватный файл не существует.
      const assetRoute = p.match(/^\/rooms\/([^/]+)\/assets\/([^/]+)$/);
      if (assetRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(assetRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !assetVisibleTo(r, d.userId)) return send(res, 404, { error: 'asset not found' });
        const asset = await storage.getRoomAsset(roomId, decodeURIComponent(assetRoute[2]));
        if (!asset) return send(res, 404, { error: 'asset not found' });
        if (!assetMatchesVisibility(asset, r)) return send(res, 409, { error: 'file must be replaced to match the group visibility' });
        return send(res, 200, { assetId: asset.assetId, kind: asset.kind, contentType: asset.contentType, encrypted: asset.encrypted, dataBase64: asset.data.toString('base64') });
      }
      // Замена файла тем же идентификатором: так приватная группа получает зашифрованную версию.
      if (assetRoute && req.method === 'PUT') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(assetRoute[1]);
        const assetId = decodeURIComponent(assetRoute[2]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'edit_group_appearance')) return send(res, 403, { error: 'missing capability: edit_group_appearance' });
        const current = await storage.getRoomAsset(roomId, assetId);
        if (!current) return send(res, 404, { error: 'asset not found' });
        const checked = validateAssetUpload(body, r);
        if (checked.error) return send(res, checked.status ?? 400, { error: checked.error });
        if (checked.value.kind !== current.kind) return send(res, 400, { error: `kind must stay ${current.kind}` });
        await storage.replaceRoomAsset(roomId, assetId, { contentType: checked.value.contentType, encrypted: checked.value.encrypted, data: checked.value.data });
        return send(res, 200, { assetId, encrypted: checked.value.encrypted, size: checked.value.data.length });
      }
      if (assetRoute && req.method === 'DELETE') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(assetRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !hasCapability(r, d.userId, 'edit_group_appearance')) return send(res, 403, { error: 'missing capability: edit_group_appearance' });
        if (!(await storage.deleteRoomAsset(roomId, decodeURIComponent(assetRoute[2])))) return send(res, 404, { error: 'asset not found' });
        return send(res, 200, { ok: true });
      }

      // Собственные стикеры группы: список видят участники.
      const stickersRoute = p.match(/^\/rooms\/([^/]+)\/stickers$/);
      if (stickersRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(stickersRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        return send(res, 200, { stickers: (await storage.listRoomStickers(roomId)).filter((s) => assetMatchesVisibility(s, r)) });
      }

      const eventAction = p.match(/^\/rooms\/([^/]+)\/events\/([^/]+)\/(redact|edit)$/);
      if (eventAction && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(eventAction[1]);
        const eventId = decodeURIComponent(eventAction[2]);
        const idMatch = /^\$(\d+)$/.exec(eventId);
        if (!idMatch) return send(res, 400, { error: 'event id must look like $123' });
        const seq = Number(idMatch[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        const target = await storage.findRoomEvent(roomId, seq);
        if (!target) return send(res, 404, { error: 'event not found' });
        if (target.type === 'm.room.redacted') return send(res, 409, { error: 'event already deleted' });
        if (eventAction[3] === 'redact') {
          const need = target.sender === d.userId ? 'delete_own_messages' : 'delete_any_messages';
          if (!hasCapability(r, d.userId, need)) return send(res, 403, { error: `missing capability: ${need}` });
          if (deleteWindowClosed(target, now())) return send(res, 403, { error: 'delete window closed: 24 hours after sending' });
          if (readByOthers(r, target)) return send(res, 403, { error: 'delete window closed: the message was read' });
          await storage.redactRoomEvent(roomId, seq, d.userId, now());
          return send(res, 200, { ok: true });
        }
        // Правка в группе MLS пока не проверяется по эпохе: её запрещаем, пока не будет отдельного контракта.
        if (target.sender !== d.userId) return send(res, 403, { error: 'only the author can edit a message' });
        if (!hasCapability(r, d.userId, 'edit_own_messages')) return send(res, 403, { error: 'missing capability: edit_own_messages' });
        if (editWindowClosed(target, now())) return send(res, 403, { error: 'edit window closed: 24 hours after sending' });
        if (body.type !== 'm.room.encrypted') return send(res, 400, { error: 'this server accepts only encrypted events' });
        const checkedEdit = parseApplicationRequest(body);
        if (checkedEdit.error) return send(res, 400, { error: checkedEdit.error });
        const editHeader = readPrivateMessageHeader(checkedEdit.value);
        if (editHeader.error) return send(res, 400, { error: editHeader.error });
        if (!editHeader.value.groupId.equals(Buffer.from(roomId, 'utf8'))) return send(res, 400, { error: 'message belongs to another group' });
        const editEpoch = await storage.mlsGroupEpoch(roomId);
        if (editEpoch === 0) return send(res, 409, { error: 'group has no epoch yet' });
        if (editHeader.value.epoch !== editEpoch) return send(res, 409, { error: 'epoch is outdated', currentEpoch: editEpoch });
        const newSeq = await storage.appendRoomEvent(roomId, d.userId, 'm.room.encrypted.replace', { replaces: `$${seq}`, payload: { mls: body.message } }, now());
        return send(res, 200, { event_id: `$${newSeq}` });
      }

      const roomRoute = p.match(/^\/rooms\/([^/]+)\/events$/);
      if (roomRoute && req.method === 'POST') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        if (body.type !== 'm.room.encrypted') {
          return send(res, 400, { error: 'this server accepts only encrypted events' });
        }
        const roomId = decodeURIComponent(roomRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        // Вид сообщения и признак пересылки клиент объявляет сам: внутри шифротекста сервер их не видит.
        return send(res, 409, { error: 'messages must be sent through /mls/groups/:id/messages' });
        const kind = body.kind ?? 'text';
        if (!MESSAGE_KINDS.includes(kind)) return send(res, 400, { error: 'kind must be text, sticker or gif' });
        if (body.forwarded !== undefined && typeof body.forwarded !== 'boolean') return send(res, 400, { error: 'forwarded must be a boolean' });
        if (!hasCapability(r, d.userId, 'send_messages')) return send(res, 403, { error: 'missing capability: send_messages' });
        if (kind !== 'text' && !hasCapability(r, d.userId, 'send_stickers_gifs')) return send(res, 403, { error: 'missing capability: send_stickers_gifs' });
        if (body.forwarded === true && !hasCapability(r, d.userId, 'forward_messages')) return send(res, 403, { error: 'missing capability: forward_messages' });
        const seq = await storage.appendRoomEvent(roomId, d.userId, body.type, body.content, now());
        return send(res, 200, { event_id: `$${seq}` });
      }
      if (roomRoute && req.method === 'GET') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const roomId = decodeURIComponent(roomRoute[1]);
        const r = await storage.getRoom(roomId);
        if (!r || !r.members.includes(d.userId)) return send(res, 403, { error: 'not a member' });
        // Только события после вступления участника (C-07). Внутренний номер наружу не отдаём.
        const since = r.joinedSeq[d.userId] ?? 0;
        const rows = await storage.roomEventRows(roomId, since);
        return send(res, 200, { events: rows.map(({ seq, ...rest }) => rest) });
      }

      // ---------- восстановление после кражи ----------
      if (req.method === 'POST' && p === '/recovery/start') {
        const requestedLocale = body.locale === undefined ? null : resolveEmailLocale(body.locale);
        if (body.locale !== undefined && !requestedLocale) return send(res, 400, { error: 'locale must be hy, ru or en' });
        // Один и тот же ответ, есть такой аккаунт или нет: не раскрываем, кто зарегистрирован.
        const startEmail = normalizeEmail(body.email);
        const userId = body.userId ?? (startEmail ? await storage.userIdByEmail(startEmail) : null);
        // Лимит на запросы восстановления с одного адреса, в том числе по несуществующим аккаунтам: SMS и письма стоят денег (D5).
        const perAddress = await checkRate('recoveryPerAddress', clientIp(req));
        if (!perAddress.allowed) return send(res, 429, { error: 'too many recovery requests from this address', retryAt: new Date(perAddress.retryAt).toISOString() });
        if (await storage.hasAccount(userId)) {
          const phone = await storage.phoneGet(userId);
          // Аккаунт без подтверждённого телефона: восстановление по почте (решение владельца). Одна почта и окно 48 часов.
          // Аккаунт с привязкой Google или Apple восстанавливается входом через провайдера: кода здесь нет.
          // With no configured SMS provider, recovery must use the verified email
          // path even for legacy accounts whose phone was verified in the past.
          // Never let the development memory sender masquerade as a delivery channel.
          if ((!phone.verified || !smsEnabled) && (await storage.providerLinksOf(userId)).length === 0) {
            const emailCode = String(randomInt(0, 1_000_000)).padStart(6, '0');
            const profile = await storage.profileGet(userId);
            const primaryEmail = profile?.email ?? userId;
            const locale = requestedLocale ?? profile?.locale ?? 'hy';
            const backup = await storage.backupEmailGet(userId);
            const recoveryEmail = backup?.email ?? primaryEmail;
            const notificationRecipients = [primaryEmail, backup?.email];
            const issued = await storage.recoveryUpdateWithOutbox(userId, (r) => {
              const out = requestCode(r, { nowMs: now(), codeHash: recoveryCodeHash(userId, emailCode), linkHash: null });
              const next = out.issued ? confirmLink(out.next, { nowMs: now(), linkOk: true }).next : out.next;
              return { next, result: out.issued };
            }, async (tx, wasIssued) => {
              if (!wasIssued) return;
              await mailTo(recoveryEmail, '', '', null, 'recovery_code', { code: emailCode }, locale, tx);
              await mailToRecipients(notificationRecipients, '', '', 'recovery_requested', {}, tx, locale);
            });
            if (issued) await alertDevices(userId, { kind: 'recovery_started' });
          }
          // Восстановление возможно только при подтверждённом телефоне (D5).
          // SMS на номер не чаще заданного за сутки: лишние запросы не шлют SMS.
          if (smsEnabled && phone.verified && (await checkRate('smsPerPhone', phone.phone)).allowed) {
            const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
            const token = randomBytes(24).toString('base64url');
            const profile = await storage.profileGet(userId);
            const primaryEmail = profile?.email ?? userId;
            const locale = requestedLocale ?? profile?.locale ?? 'hy';
            const backup = await storage.backupEmailGet(userId);
            const notificationRecipients = [primaryEmail, backup?.email];
            const issued = await storage.recoveryUpdateWithOutbox(userId, (r) => {
              const out = requestCode(r, { nowMs: now(), codeHash: recoveryCodeHash(userId, code), linkHash: recoveryLinkHash(userId, token) });
              return { next: out.next, result: out.issued };
            }, async (tx, wasIssued) => {
              if (!wasIssued) return;
              const webLink = new URL('/recovery/confirm', `${publicUrl.replace(/\/+$/, '')}/`);
              webLink.searchParams.set('user', userId);
              webLink.searchParams.set('token', token);
              webLink.searchParams.set('locale', locale);
              const appLink = new URL('inone://recovery/confirm');
              appLink.searchParams.set('user', userId);
              appLink.searchParams.set('token', token);
              appLink.searchParams.set('locale', locale);
              await mailToRecipients(notificationRecipients, '', '', 'recovery_confirmation_link', {
                url: webLink.toString(),
                appUrl: appLink.toString(),
              }, tx, locale);
            });
            if (issued) {
              // D5: SMS-код и email-link — независимые каналы одного recovery event.
              await smsSender.send(phone.phone, `Код: ${code}. Код восстановления InOne действует час. Если это не вы — не вводите его.`);
              await alertDevices(userId, { kind: 'recovery_started' });
            }
          }
        }
        return send(res, 202, { ok: true });
      }

      if (req.method === 'GET' && p === '/recovery/confirm') {
        // Открытие ссылки из письма ничего не меняет: предпросмотр почты не подтвердит восстановление (D5).
        const userId = url.searchParams.get('user') ?? '';
        const token = url.searchParams.get('token') ?? '';
        if (!token) return send(res, 400, { error: 'token required' });
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(htmlPage('Подтверждение восстановления', `
<p>Нажмите кнопку, чтобы подтвердить, что восстановление запросили вы. Код из SMS вводится в приложении.</p>
<form method="post" action="/recovery/confirm">
<input type="hidden" name="user" value="${escapeHtml(userId)}">
<input type="hidden" name="token" value="${escapeHtml(token)}">
<button type="submit">Подтвердить восстановление</button>
</form>`));
      }

      if (req.method === 'POST' && p === '/recovery/confirm') {
        const userId = String(body.user ?? '');
        const token = String(body.token ?? '');
        const outcome = await storage.recoveryUpdate(userId, (r) => {
          const out = confirmLink(r, { nowMs: now(), linkOk: token !== '' && !!r.reqLinkHash && sameHex(recoveryLinkHash(userId, token), r.reqLinkHash) });
          return { next: out.next, result: out.outcome };
        });
        const status = outcome === 'ok' ? 200 : outcome === 'expired' ? 410 : outcome === 'none' ? 404 : 403;
        const message = {
          ok: 'Подтверждено. Вернитесь в приложение и введите код из SMS.',
          expired: 'Ссылка истекла. Запросите восстановление заново.',
          none: 'Активного восстановления нет.',
          wrong: 'Ссылка неверная.',
        }[outcome];
        if (isForm) {
          res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
          return res.end(htmlPage('Подтверждение восстановления', `<p>${escapeHtml(message)}</p>`));
        }
        const error = { expired: 'recovery expired', none: 'no active recovery', wrong: 'wrong link' }[outcome];
        return send(res, status, error ? { error } : { ok: true });
      }

      if (req.method === 'POST' && p === '/recovery/cancel-by-code') {
        const requestedLocale = body.locale === undefined ? null : resolveEmailLocale(body.locale);
        if (body.locale !== undefined && !requestedLocale) return send(res, 400, { error: 'locale must be hy, ru or en' });
        // Отмена восстановления кодом из письма: нужна, если устройств для отмены нет (решение владельца).
        const email = normalizeEmail(body.email);
        const perEmail = await checkRate('recoveryCancelPerEmail', email);
        if (!perEmail.allowed) return send(res, 429, { error: 'too many attempts, try later' });
        const userId = await storage.userIdByEmail(email);
        const r = userId ? await storage.recoveryGet(userId) : null;
        const saved = userId ? await storage.recoveryCancelGet(userId) : null;
        const code = typeof body.code === 'string' ? body.code : '';
        const ok = !!r && windowOpen(r, now()) && !!saved && now() <= saved.expiresAt && sameHex(recoveryCancelHash(userId, code), saved.codeHash);
        if (!ok) return send(res, 403, { error: 'wrong code' });
        // Пароль, recovery state, cancellation code и уведомление фиксируются одной транзакцией.
        for (const rec of await storage.devicesOfUser(userId)) {
          if (!rec.revoked && rec.createdAt >= r.windowStartedAt) await revokeDevice(rec);
        }
        const profile = await storage.profileGet(userId);
        const primaryEmail = profile?.email ?? userId;
        const backup = await storage.backupEmailGet(userId);
        const locale = requestedLocale ?? profile?.locale ?? 'hy';
        await storage.recoveryCancelWithOutbox(userId, r.windowPreviousHash, (cur) => ({ next: cancelWindow(cur), result: null }),
          (tx) => mailToRecipients([primaryEmail, backup?.email], '', '', 'recovery_cancelled', { method: 'code' }, tx, locale));
        await alertDevices(userId, { kind: 'recovery_cancelled' });
        return send(res, 200, { ok: true });
      }
      if (req.method === 'POST' && p === '/recovery/cancel') {
        const d = await authed(req);
        if (!d) return send(res, 401, { error: 'unauthorized' });
        const r = await storage.recoveryGet(d.userId);
        if (!windowOpen(r, now())) return send(res, 404, { error: 'no active recovery' });
        // Отменить могут только устройства, существовавшие до запроса восстановления (D8).
        if (!(d.createdAt < r.windowStartedAt)) return send(res, 403, { error: 'only devices that existed before the recovery can cancel' });
        // Пароль, recovery state, cancellation code и уведомление фиксируются одной транзакцией.
        for (const rec of await storage.devicesOfUser(d.userId)) {
          if (!rec.revoked && rec.createdAt >= r.windowStartedAt) await revokeDevice(rec);
        }
        const profile = await storage.profileGet(d.userId);
        const primaryEmail = profile?.email ?? d.userId;
        const backup = await storage.backupEmailGet(d.userId);
        await storage.recoveryCancelWithOutbox(d.userId, r.windowPreviousHash, (cur) => ({ next: cancelWindow(cur), result: null }),
          (tx) => mailToRecipients([primaryEmail, backup?.email], '', '', 'recovery_cancelled', { method: 'device' }, tx, profile?.locale ?? 'hy'));
        await alertDevices(d.userId, { kind: 'recovery_cancelled' });
        return send(res, 200, { ok: true });
      }

      if (req.method === 'POST' && p === '/recovery/complete') {
        const requestedLocale = body.locale === undefined ? null : resolveEmailLocale(body.locale);
        if (body.locale !== undefined && !requestedLocale) return send(res, 400, { error: 'locale must be hy, ru or en' });
        const { code, pin, newPassword } = body;
        // Восстановление по почте: адрес вместо идентификатора (без входа идентификатора не знают).
        const userId = body.userId ?? (typeof body.email === 'string' ? await storage.userIdByEmail(normalizeEmail(body.email)) : null);
        if ((await storage.providerLinksOf(userId)).length > 0) return send(res, 409, { error: 'password recovery is disabled for accounts linked to Google or Apple' });
        const check = await storage.recoveryUpdate(userId, (r) => {
          const out = checkCode(r, {
            nowMs: now(),
            codeOk: typeof code === 'string' && !!r.reqCodeHash && sameHex(recoveryCodeHash(userId, code), r.reqCodeHash),
          });
          return { next: out.next, result: out.outcome };
        });
        if (check === 'none') return send(res, 404, { error: 'no active recovery' });
        if (check === 'expired') return send(res, 410, { error: 'recovery expired' });
        if (check === 'unconfirmed') return send(res, 403, { error: 'confirm the link from the email first' });
        if (check === 'wrong' || check === 'locked') {
          if (check === 'locked') await alertDevices(userId, { kind: 'recovery_locked' });
          return send(res, 403, { error: 'wrong code' });
        }
        if (await storage.hasPin(userId)) {
          // PIN не снимается восстановлением (D1): без него восстановление не проходит.
          if (typeof pin !== 'string' || pin === '') return send(res, 403, { error: 'PIN required' });
          const r = await verifyPin(userId, pin);
          if (!r.ok) return pinError(res, r);
        }
        if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
          return send(res, 400, { error: `newPassword required (min ${MIN_PASSWORD_LENGTH} chars)` });
        }
        // Пароль, окно восстановления, код отмены и письмо фиксируются одной транзакцией.
        const previousHash = await storage.accountHash(userId);
        const newPasswordHash = hashPassword(newPassword);
        const cancelCode = String(randomInt(0, 1_000_000)).padStart(6, '0');
        const profile = await storage.profileGet(userId);
        const primaryEmail = profile?.email ?? userId;
        const backup = await storage.backupEmailGet(userId);
        const locale = requestedLocale ?? profile?.locale ?? 'hy';
        const keyResetAt = await storage.recoveryCompleteWithOutbox(
          userId, newPasswordHash,
          (r) => {
            const next = completeRecovery(r, { nowMs: now(), previousHash });
            return { next, result: next.windowKeyResetAt };
          },
          recoveryCancelHash(userId, cancelCode),
          (tx) => mailToRecipients([primaryEmail, backup?.email], '', '', 'recovery_completed', { cancelCode }, tx, locale),
        );
        await alertDevices(userId, { kind: 'recovery_completed', keyResetAt: new Date(keyResetAt).toISOString() });
        return send(res, 200, { ok: true, keyResetAt: new Date(keyResetAt).toISOString() });
      }

      return send(res, 404, { error: 'not found' });
    } catch (e) {
      const errorCode = typeof e?.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(e.code) ? e.code : 'INTERNAL';
      if (res.headersSent || res.destroyed) {
        logger?.error('request failed after response started', { errorCode });
        if (!res.destroyed) res.destroy();
        return;
      }
      if (e.code === 'MAIL_UNAVAILABLE' || e.code === 'EMAIL_QUEUE_UNAVAILABLE') return send(res, 503, { error: 'email delivery is temporarily unavailable, try later' });
      logger?.error('request failed', { errorCode });
      return send(res, 500, { error: 'internal server error' });
    }
  });

  return {
    server,
    /** Очистка брошенных загрузок: незавершённые старше суток удаляются вместе с байтами. */
        sweepExpired,
    cleanupFiles,
    setFlag: (key, value, actor = 'тест', reason = 'проверка из теста на сервере') => storage.setFlag(key, validateFlag(key, value), actor, reason, now()),
    /** Всё, что сервер хранит и получил. Нужно тестам: проверить, что открытого текста здесь нет. */
    dump: async () => JSON.stringify({ ...(await storage.snapshot()), wireLog, outbox }),
    /** Сдвигает часы сервера. Нужно тестам, чтобы проверить задержки 48 часов, 10 минут и блокировок. */
    advance: (ms) => { offset += ms; },
    /** Письма пользователя (в PoC вместо настоящей почты). */
    mailbox: (userId) => outbox.filter((m) => m.to === userId),
    /** Всё, что сервер хранит по беседе. Для теста «украденной копии». */
    roomEvents: async (roomId) => storage.roomEventRows(roomId, 0),
    smsOutbox: (phone) => (smsSender.outbox ?? []).filter((m) => m.phone === phone),
    /** Секреты, которые сервер держит у себя (без исходящих писем). Нужно тестам: токены и коды не лежат открытым текстом. */
    stateSnapshot: async () => JSON.stringify({
      tokens: await storage.tokenHashes(),
      recoveries: await storage.recoveryHashes(),
    }),
    /** Сохранённое значение PIN (должно быть хэшем, а не самим PIN). Нужно тесту хранения. */
    pinStored: (userId) => storage.pinHash(userId),
    /** Сколько раз реально проверяли PIN. Нужно тесту параллельного перебора. */
    pinChecks: () => pinChecks,
  };
}
