// Настройки сервера из переменных окружения. Неверная конфигурация останавливает запуск до открытия порта.
import { DEFAULT_PHONE_COUNTRIES } from './phone-international.js';
import { isIP } from 'node:net';
import path from 'node:path';
const TEST_PEPPER_MARKERS = ['test-pepper', 'change-me', 'example', 'dev-only'];
const normalizeProxyIp = (value) => String(value).trim().toLowerCase().replace(/^::ffff:/, '');
const parseProviderClientIds = (value) => String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean);
const isValidProviderClientId = (value) => typeof value === 'string' && value.length <= 255 && /^[A-Za-z0-9._-]+$/.test(value);
const isValidAes256Key = (value) => {
  if (typeof value !== 'string') return false;
  if (/^[a-f0-9]{64}$/i.test(value)) return true;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const decoded = Buffer.from(value, 'base64');
  const valid = decoded.length === 32 && decoded.toString('base64') === value;
  decoded.fill(0);
  return valid;
};

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const production = nodeEnv === 'production';
  const trustedProxyIpsRaw = (env.INONE_TRUSTED_PROXY_IPS ?? '').split(',').map((value) => normalizeProxyIp(value)).filter(Boolean);
  const config = {
    nodeEnv,
    production,
    host: env.HOST ?? '0.0.0.0',
    port: Number(env.PORT ?? 8080),
    databaseUrl: env.DATABASE_URL ?? '',
    pinPepper: env.INONE_PIN_PEPPER ?? '',
    publicUrl: env.INONE_PUBLIC_URL ?? (production ? '' : 'https://inone.test'),
    registrationMode: env.INONE_REGISTRATION_MODE ?? 'verified',
    trustProxy: env.INONE_TRUST_PROXY === 'true',
    trustedProxyIps: [...new Set(trustedProxyIpsRaw)],
    objectSigningSecret: env.INONE_OBJECT_SIGNING_SECRET ?? '',
    filesDir: env.INONE_FILES_DIR ?? '',
    // Feed intake remains closed until quota reservation and retention cleanup are operational.
    feedUploadEnabled: env.INONE_FEED_UPLOAD_ENABLED === 'true',
    feedStorageMaxBytes: env.INONE_FEED_STORAGE_MAX_BYTES ? Number(env.INONE_FEED_STORAGE_MAX_BYTES) : null,
    feedStorageMinFreeBytes: env.INONE_FEED_STORAGE_MIN_FREE_BYTES ? Number(env.INONE_FEED_STORAGE_MIN_FREE_BYTES) : null,
    feedQuarantineDirectory: env.INONE_FEED_QUARANTINE_DIR ?? '',
    feedOutputDirectory: env.INONE_FEED_OUTPUT_DIR ?? '',
    feedQuarantineKeyringJson: env.INONE_FEED_QUARANTINE_ENCRYPTION_KEYS ?? '',
    feedQuarantineActiveKeyId: env.INONE_FEED_QUARANTINE_ACTIVE_KEY_ID ?? '',
    feedOutputKeyringJson: env.INONE_FEED_OUTPUT_ENCRYPTION_KEYS ?? '',
    feedOutputActiveKeyId: env.INONE_FEED_OUTPUT_ACTIVE_KEY_ID ?? '',
  docsSecret: env.INONE_DOCS_SECRET ?? '',
  testUi: env.INONE_TEST_UI === '1',
    fileQuotaBytes: env.INONE_FILE_QUOTA_BYTES ? Number(env.INONE_FILE_QUOTA_BYTES) : null,
    bodyLimitBytes: Number(env.INONE_BODY_LIMIT_BYTES ?? 4 * 1024 * 1024),
    requestTimeoutMs: Number(env.INONE_REQUEST_TIMEOUT_MS ?? 30000),
    logLevel: env.LOG_LEVEL ?? 'info',
    runMigrations: env.INONE_RUN_MIGRATIONS !== 'false',
    mailTransport: env.INONE_MAIL_TRANSPORT ?? 'memory',
    devEmailCode: env.INONE_DEV_EMAIL_CODE ?? '',
    smtpHost: env.INONE_SMTP_HOST ?? '',
    smtpPort: Number(env.INONE_SMTP_PORT ?? 587),
    smtpSecure: env.INONE_SMTP_SECURE === 'true',
    smtpRequireTls: env.INONE_SMTP_REQUIRE_TLS !== 'false',
    smtpUser: env.INONE_SMTP_USER ?? '',
    smtpPassword: env.INONE_SMTP_PASSWORD ?? '',
    smtpFrom: env.INONE_SMTP_FROM ?? '',
    emailEncryptionKey: env.INONE_EMAIL_ENCRYPTION_KEY ?? '',
    googleClientIds: parseProviderClientIds(env.INONE_GOOGLE_CLIENT_IDS),
    appleClientIds: parseProviderClientIds(env.INONE_APPLE_CLIENT_IDS),
    providerConfigKeyringJson: env.INONE_PROVIDER_CONFIG_KEYRING_JSON ?? '',
    providerConfigActiveKeyId: env.INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID ?? '',
    // Explicitly labelled non-production test provider flow; defaults on only outside production.
    providerTestStubEnabled: env.INONE_PROVIDER_TEST_STUB_ENABLED === undefined
      ? ['development', 'test'].includes(nodeEnv)
      : env.INONE_PROVIDER_TEST_STUB_ENABLED === 'true',
    firebaseProjectId: env.INONE_FIREBASE_PROJECT_ID ?? '',
    firebaseServiceAccountJson: env.INONE_FIREBASE_SERVICE_ACCOUNT_JSON ?? '',
    pushEncryptionKey: env.INONE_PUSH_ENCRYPTION_KEY ?? '',
    pushWorkerPollMs: Number(env.INONE_PUSH_WORKER_POLL_MS ?? 1000),
    pushMaxAttempts: Number(env.INONE_PUSH_MAX_ATTEMPTS ?? 8),
    emailWorkerPollMs: Number(env.INONE_EMAIL_WORKER_POLL_MS ?? 1000),
    emailMaxAttempts: Number(env.INONE_EMAIL_MAX_ATTEMPTS ?? 8),
    requirePhone: env.INONE_REQUIRE_PHONE !== 'false',
    smsEnabled: env.INONE_SMS_ENABLED === 'true',
    phoneBlockedCountries: (env.INONE_PHONE_BLOCKED_COUNTRIES ?? '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean),
    phoneAllowedCountries: (env.INONE_PHONE_ALLOWED_COUNTRIES ?? DEFAULT_PHONE_COUNTRIES.join(',')).split(',').map((c) => c.trim().toUpperCase()).filter(Boolean),
  };
  const errors = [];
  for (const [name, ids] of [['INONE_GOOGLE_CLIENT_IDS', config.googleClientIds], ['INONE_APPLE_CLIENT_IDS', config.appleClientIds]]) {
    if (ids.length > 10 || ids.some((id) => !isValidProviderClientId(id)) || new Set(ids).size !== ids.length) {
      errors.push(name + ' must contain up to 10 unique provider client IDs using letters, digits, dot, underscore or hyphen');
    }
  }
  if (env.INONE_PROVIDER_TEST_STUB_ENABLED !== undefined
    && !['true', 'false'].includes(env.INONE_PROVIDER_TEST_STUB_ENABLED)) {
    errors.push('INONE_PROVIDER_TEST_STUB_ENABLED must be true or false');
  }
  if (production && config.providerTestStubEnabled) {
    errors.push('INONE_PROVIDER_TEST_STUB_ENABLED is not allowed in production');
  } else if (config.providerTestStubEnabled && !['development', 'test'].includes(nodeEnv)) {
    errors.push('INONE_PROVIDER_TEST_STUB_ENABLED is allowed only in development or test');
  }
  if (Boolean(config.providerConfigKeyringJson) !== Boolean(config.providerConfigActiveKeyId)) errors.push('INONE_PROVIDER_CONFIG_KEYRING_JSON and INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID must be configured together');
  if (config.providerConfigKeyringJson && Buffer.byteLength(config.providerConfigKeyringJson, 'utf8') > 16 * 1024) errors.push('INONE_PROVIDER_CONFIG_KEYRING_JSON must be no larger than 16 KiB');
  if (config.providerConfigActiveKeyId && !/^[A-Za-z0-9_-]{1,32}$/u.test(config.providerConfigActiveKeyId)) errors.push('INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID is invalid');
  if (config.providerConfigKeyringJson && config.providerConfigActiveKeyId) {
    let keyring;
    try { keyring = JSON.parse(config.providerConfigKeyringJson); }
    catch { errors.push('INONE_PROVIDER_CONFIG_KEYRING_JSON must contain valid JSON'); }
    if (keyring !== undefined) {
      if (!keyring || typeof keyring !== 'object' || Array.isArray(keyring) || Object.getPrototypeOf(keyring) !== Object.prototype) {
        errors.push('INONE_PROVIDER_CONFIG_KEYRING_JSON must be an object');
      } else {
        const entries = Object.entries(keyring);
        if (entries.length < 1 || entries.length > 8 || !Object.hasOwn(keyring, config.providerConfigActiveKeyId)) {
          errors.push('INONE_PROVIDER_CONFIG_KEYRING_JSON must contain 1..8 keys including the active key ID');
        }
        for (const [id, encoded] of entries) {
          if (!/^[A-Za-z0-9_-]{1,32}$/u.test(id) || typeof encoded !== 'string') {
            errors.push('INONE_PROVIDER_CONFIG_KEYRING_JSON contains an invalid key entry');
            continue;
          }
          let valid = false;
          if (/^[a-f0-9]{64}$/iu.test(encoded)) valid = true;
          else if (/^[A-Za-z0-9+/]+={0,2}$/u.test(encoded)) {
            const decoded = Buffer.from(encoded, 'base64');
            valid = decoded.length === 32 && decoded.toString('base64') === encoded;
            decoded.fill(0);
          }
          if (!valid) errors.push('provider encryption keys must be 32-byte hex or canonical base64');
        }
      }
    }
  }
  if (Boolean(config.googleClientIds.length) !== Boolean(config.appleClientIds.length)) {
    errors.push('INONE_GOOGLE_CLIENT_IDS and INONE_APPLE_CLIENT_IDS must be configured together');
  }
  if (!config.databaseUrl) errors.push('DATABASE_URL is required');
  for (const address of config.trustedProxyIps) {
    if (isIP(address) === 0) errors.push('INONE_TRUSTED_PROXY_IPS must contain valid IP addresses');
  }
  if (config.trustProxy && config.trustedProxyIps.length === 0) errors.push('INONE_TRUST_PROXY=true requires INONE_TRUSTED_PROXY_IPS');
  if (!config.trustProxy && config.trustedProxyIps.length > 0) errors.push('INONE_TRUSTED_PROXY_IPS requires INONE_TRUST_PROXY=true');
  if (!['verified', 'open'].includes(config.registrationMode)) errors.push('INONE_REGISTRATION_MODE must be verified or open');
  if (config.feedUploadEnabled) {
    if (!Number.isSafeInteger(config.feedStorageMaxBytes) || config.feedStorageMaxBytes <= 0) errors.push('INONE_FEED_STORAGE_MAX_BYTES must be a positive safe integer when Feed upload is enabled');
    if (!Number.isSafeInteger(config.feedStorageMinFreeBytes) || config.feedStorageMinFreeBytes <= 0) errors.push('INONE_FEED_STORAGE_MIN_FREE_BYTES must be a positive safe integer when Feed upload is enabled');
    if (!config.filesDir || !path.isAbsolute(config.filesDir)) errors.push('INONE_FILES_DIR must be an absolute Chat storage path when Feed upload is enabled');
    for (const [name, value] of [
      ['INONE_FEED_QUARANTINE_DIR', config.feedQuarantineDirectory],
      ['INONE_FEED_OUTPUT_DIR', config.feedOutputDirectory],
    ]) {
      if (!value || !path.isAbsolute(value)) errors.push(name + ' must be an absolute path when Feed upload is enabled');
    }
    for (const [name, value, activeKeyId] of [
      ['INONE_FEED_QUARANTINE_ENCRYPTION_KEYS', config.feedQuarantineKeyringJson, config.feedQuarantineActiveKeyId],
      ['INONE_FEED_OUTPUT_ENCRYPTION_KEYS', config.feedOutputKeyringJson, config.feedOutputActiveKeyId],
    ]) {
      if (!value || Buffer.byteLength(value, 'utf8') > 16 * 1024) {
        errors.push(name + ' must be a non-empty key ring no larger than 16 KiB');
        continue;
      }
      let keyring;
      try { keyring = JSON.parse(value); } catch { errors.push(name + ' must contain valid JSON'); continue; }
      if (!keyring || typeof keyring !== 'object' || Array.isArray(keyring)
        || Object.getPrototypeOf(keyring) !== Object.prototype
        || !/^[A-Za-z0-9_-]{1,32}$/u.test(activeKeyId)
        || !Object.hasOwn(keyring, activeKeyId)) {
        errors.push(name + ' must be a JSON key ring containing its active key ID');
      }
    }
    const roots = [config.filesDir, config.feedQuarantineDirectory, config.feedOutputDirectory]
      .filter((value) => value && path.isAbsolute(value))
      .map((value) => path.resolve(value));
    for (let left = 0; left < roots.length; left += 1) {
      for (let right = left + 1; right < roots.length; right += 1) {
        const relative = path.relative(roots[left], roots[right]);
        const reverse = path.relative(roots[right], roots[left]);
        if (relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))
          || reverse === '' || (!reverse.startsWith('..' + path.sep) && reverse !== '..' && !path.isAbsolute(reverse))) {
          errors.push('Chat, Feed quarantine and Feed output storage paths must be pairwise non-overlapping');
          left = roots.length;
          break;
        }
      }
    }
  }
  if (!['memory', 'smtp'].includes(config.mailTransport)) errors.push('INONE_MAIL_TRANSPORT must be memory or smtp');
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) errors.push('PORT must be a port number');
  if (!Number.isInteger(config.bodyLimitBytes) || config.bodyLimitBytes < 1024) errors.push('INONE_BODY_LIMIT_BYTES must be at least 1024');
  if (production) {
    if (config.registrationMode === 'open') errors.push('open registration is not allowed in production');
    if (config.smsEnabled) errors.push('INONE_SMS_ENABLED cannot be enabled in production until a real SMS provider is injected');
    if (config.pinPepper.length < 32) errors.push('INONE_PIN_PEPPER must be at least 32 characters in production');
    if (config.objectSigningSecret.length < 32) errors.push('INONE_OBJECT_SIGNING_SECRET must be at least 32 characters in production');
    if (TEST_PEPPER_MARKERS.some((m) => config.objectSigningSecret.includes(m))) errors.push('INONE_OBJECT_SIGNING_SECRET looks like a test or example value');
    if (TEST_PEPPER_MARKERS.some((m) => config.pinPepper.includes(m))) errors.push('INONE_PIN_PEPPER looks like a test or example value');
    if (!config.publicUrl.startsWith('https://')) errors.push('INONE_PUBLIC_URL must start with https:// in production');
    // Production требует SMTP transport и зашифрованную PostgreSQL queue; memory transport запрещён.
    if (config.mailTransport !== 'smtp') errors.push('production needs a real mail transport: set INONE_MAIL_TRANSPORT=smtp');
    if (config.mailTransport === 'smtp' && !config.smtpRequireTls) errors.push('production SMTP must require TLS (INONE_SMTP_REQUIRE_TLS)');
    if (!config.filesDir) errors.push('INONE_FILES_DIR is required in production: files kept in memory are lost on restart');
    if (!config.firebaseProjectId) errors.push('INONE_FIREBASE_PROJECT_ID is required in production');
    if (!isValidAes256Key(config.pushEncryptionKey)) errors.push('INONE_PUSH_ENCRYPTION_KEY must be 32 bytes (64 hex characters or canonical base64)');
    if (config.docsSecret.length < 32) errors.push('INONE_DOCS_SECRET must be at least 32 characters in production');
    if (config.testUi) errors.push('INONE_TEST_UI must not be set in production');
  } else if (!config.pinPepper) {
    // Только для разработки: значение явно помечено и в продакшене не принимается.
    config.pinPepper = 'dev-only-pepper-do-not-use-in-production-000000';
  }
  if (config.devEmailCode) {
    // Фиксированный код подтверждения почты: только для разработки, в продакшене запрещён.
    if (production) errors.push('INONE_DEV_EMAIL_CODE is not allowed in production');
    if (!/^\d{6}$/.test(config.devEmailCode)) errors.push('INONE_DEV_EMAIL_CODE must be 6 digits');
  }
  if (config.firebaseProjectId || config.pushEncryptionKey || config.firebaseServiceAccountJson) {
    if (!config.firebaseProjectId) errors.push('INONE_FIREBASE_PROJECT_ID is required when push is configured');
    if (!isValidAes256Key(config.pushEncryptionKey)) errors.push('INONE_PUSH_ENCRYPTION_KEY must be 32 bytes (64 hex characters or canonical base64)');
    if (!Number.isInteger(config.pushWorkerPollMs) || config.pushWorkerPollMs < 250 || config.pushWorkerPollMs > 60000) errors.push('INONE_PUSH_WORKER_POLL_MS must be 250..60000');
    if (!Number.isInteger(config.pushMaxAttempts) || config.pushMaxAttempts < 1 || config.pushMaxAttempts > 20) errors.push('INONE_PUSH_MAX_ATTEMPTS must be 1..20');
  }
  if (config.mailTransport === 'smtp') {
    if (!config.smtpHost || [...config.smtpHost].some((ch) => ch <= ' ')) errors.push('INONE_SMTP_HOST is required and must not contain whitespace');
    if (!config.smtpFrom || config.smtpFrom.includes('\r') || config.smtpFrom.includes('\n') || config.smtpFrom.length > 320) errors.push('INONE_SMTP_FROM is required and must be a valid single-line address');
    if (!Number.isInteger(config.smtpPort) || config.smtpPort < 1 || config.smtpPort > 65535) errors.push('INONE_SMTP_PORT must be a port number');
    if (config.smtpSecure && config.smtpPort !== 465) errors.push('INONE_SMTP_SECURE=true requires port 465');
    if (!config.smtpSecure && config.smtpPort === 465) errors.push('port 465 requires INONE_SMTP_SECURE=true');
    if (!!config.smtpUser !== !!config.smtpPassword) errors.push('INONE_SMTP_USER and INONE_SMTP_PASSWORD must be configured together');
    if (!Number.isInteger(config.emailWorkerPollMs) || config.emailWorkerPollMs < 250 || config.emailWorkerPollMs > 60000) errors.push('INONE_EMAIL_WORKER_POLL_MS must be 250..60000');
    if (!Number.isInteger(config.emailMaxAttempts) || config.emailMaxAttempts < 1 || config.emailMaxAttempts > 20) errors.push('INONE_EMAIL_MAX_ATTEMPTS must be 1..20');
    if (!isValidAes256Key(config.emailEncryptionKey)) errors.push('INONE_EMAIL_ENCRYPTION_KEY must be 32 bytes (64 hex characters or canonical base64)');
  }
  if (errors.length > 0) {
    const error = new Error(`invalid configuration: ${errors.join('; ')}`);
    error.code = 'CONFIG_INVALID';
    throw error;
  }
  return config;
}
