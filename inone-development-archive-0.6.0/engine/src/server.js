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
export function createServer({ pinPepper, mailer: externalMailer, store, feedJobStore = null, feedUploadEnabled = false, feedStorageMaxBytes = null, feedStorageMinFreeBytes = null, trustProxy = false, trustedProxyIps = [], sms, requirePhone = false, registrationMode = 'verified', sessionTtl = {}, objectStore, objectSecret = randomBytes(32).toString('hex'), filesDir = null, quotaBytes = null, pushDelivery = null, docsSecret = null, defaultOrgAutoJoin = false, testUi = false, providers = {}, providerKeysSource = null, publicUrl = 'https://inone.test', rateLimits = {}, bodyLimit = 4 * 1024 * 1024, documentBodyLimit = 7 * 1024 * 1024, logger = null, wireLogLimit = 2000, smsEnabled = true, phoneBlockedCountries = [], phoneAllowedCountries = [], devEmailCode = '', contactCardPool = null, contactCardEnabled = false } = {}) {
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
  const contactCardRuntime = contactCardEnabled === true
    ? createContactCardRuntime({ enabled: true, pool: contactCardPool, storage, publicUrl, pinPepper, now: () => Date.now() + offset })
    : null;

  const outbox = [];               // письма (в продакшене — почтовый сервис)
  const wireLog = [];              // что пришло на сервер, с замазанными секретами
  let pinChecks = 0;               // сколько раз реально проверяли PIN (для теста перебора)

  const key = (u, d) => `${u}|${d}`;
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
    await storage.revokeDevice(deviceKey);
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
  const STEPUP_ACTIONS = ['link-provider', 'remove-provider', 'set-backup-email', 'remove-backup-email', 'enable-biometric', 'disable-biometric', 'enroll-cleanup-key'];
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
  const feedUploadIntake = feedJobStore ? createFeedUploadIntake({
    objectStore,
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
}
