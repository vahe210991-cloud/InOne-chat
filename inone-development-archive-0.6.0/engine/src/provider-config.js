import { createCipheriv, createDecipheriv, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { createProviderVerifier, fetchProviderKeys } from './provider-auth.js';

const PROVIDERS = new Set(['google', 'apple']);
const CLIENT_ID_RE = /^[A-Za-z0-9._-]{3,255}$/u;
const KEY_ID_RE = /^[A-Za-z0-9_-]{1,32}$/u;
const MAX_SECRET_BYTES = 16 * 1024;
const DISCOVERY = {
  google: 'https://accounts.google.com/.well-known/openid-configuration',
  apple: 'https://appleid.apple.com/.well-known/openid-configuration',
};
const JWKS_HOSTS = {
  google: new Set(['www.googleapis.com', 'accounts.google.com']),
  apple: new Set(['appleid.apple.com']),
};

function parseKeyring(json, activeKeyId) {
  if (!json || !activeKeyId || !KEY_ID_RE.test(activeKeyId)) return { keys: new Map(), activeKeyId: null };
  let value;
  try { value = JSON.parse(json); } catch { throw new Error('provider encryption key ring must be valid JSON'); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error('provider encryption key ring must be an object');
  }
  const entries = Object.entries(value);
  if (entries.length < 1 || entries.length > 8) throw new Error('provider encryption key ring must contain 1..8 keys');
  const keys = new Map();
  for (const [id, encoded] of entries) {
    if (!KEY_ID_RE.test(id) || typeof encoded !== 'string') throw new Error('provider encryption key ring entry is invalid');
    let key;
    if (/^[a-f0-9]{64}$/iu.test(encoded)) key = Buffer.from(encoded, 'hex');
    else {
      key = Buffer.from(encoded, 'base64');
      if (key.length !== 32 || key.toString('base64') !== encoded) throw new Error('provider encryption keys must be 32-byte hex or canonical base64');
    }
    if (key.length !== 32) throw new Error('provider encryption keys must be 32 bytes');
    keys.set(id, key);
  }
  if (!keys.has(activeKeyId)) throw new Error('active provider encryption key ID is missing from key ring');
  return { keys, activeKeyId };
}

function normalizeConfig(provider, input) {
  if (!PROVIDERS.has(provider)) throw new Error('unsupported provider');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('configuration must be an object');
  const rawPlatformIds = input.clientIdsByPlatform;
  let clientIdsByPlatform;
  if (rawPlatformIds === undefined) {
    const legacyIds = input.clientIds;
    if (!Array.isArray(legacyIds) || legacyIds.length < 1 || legacyIds.length > 10
      || legacyIds.some((id) => typeof id !== 'string' || !CLIENT_ID_RE.test(id))
      || new Set(legacyIds).size !== legacyIds.length) {
      throw new Error('clientIds must contain 1..10 unique valid identifiers');
    }
    // Legacy configurations remain readable during rollout. New admin UI always
    // writes explicit per-platform audiences.
    clientIdsByPlatform = { android: [...legacyIds], ios: [...legacyIds] };
  } else {
    if (!rawPlatformIds || typeof rawPlatformIds !== 'object' || Array.isArray(rawPlatformIds)
      || Object.keys(rawPlatformIds).some((key) => !['android', 'ios', 'server'].includes(key))) {
      throw new Error('clientIdsByPlatform must contain only android, ios and server');
    }
    clientIdsByPlatform = {};
    for (const platform of ['android', 'ios']) {
      const ids = rawPlatformIds[platform];
      if (!Array.isArray(ids) || ids.length < 1 || ids.length > 5
        || ids.some((id) => typeof id !== 'string' || !CLIENT_ID_RE.test(id))
        || new Set(ids).size !== ids.length) {
        throw new Error(`clientIdsByPlatform.${platform} must contain 1..5 unique valid identifiers`);
      }
      clientIdsByPlatform[platform] = [...ids];
    }
    if (rawPlatformIds.server !== undefined) {
      const serverIds = rawPlatformIds.server;
      if (!Array.isArray(serverIds) || serverIds.length !== 1
        || serverIds.some((id) => typeof id !== 'string' || !CLIENT_ID_RE.test(id))) {
        throw new Error('clientIdsByPlatform.server must contain exactly one valid server client identifier');
      }
      clientIdsByPlatform.server = [...serverIds];
    }
    if (provider === 'google' && !Array.isArray(clientIdsByPlatform.server)) {
      throw new Error('Google requires a separate server web client ID for token audience binding');
    }
    if (provider === 'apple' && rawPlatformIds.server !== undefined) {
      throw new Error('Apple does not use a Google-style server client ID');
    }
  }
  const clientIds = [...new Set([
    ...clientIdsByPlatform.android,
    ...clientIdsByPlatform.ios,
    ...(clientIdsByPlatform.server ?? []),
  ])];
  if (clientIds.length > 10) throw new Error('combined platform client IDs must not exceed 10 unique identifiers');
  const secrets = input.secrets;
  if (!secrets || typeof secrets !== 'object' || Array.isArray(secrets)) throw new Error('provider secrets are required');
  let safeSecrets;
  if (provider === 'google') {
    if (Object.keys(secrets).some((key) => key !== 'clientSecret')
      || typeof secrets.clientSecret !== 'string'
      || secrets.clientSecret.length < 8
      || Buffer.byteLength(secrets.clientSecret, 'utf8') > 4096) {
      throw new Error('Google requires a valid clientSecret');
    }
    safeSecrets = { clientSecret: secrets.clientSecret };
  } else {
    if (Object.keys(secrets).some((key) => !['teamId', 'keyId', 'privateKey'].includes(key))
      || typeof secrets.teamId !== 'string' || !/^[A-Z0-9]{10}$/u.test(secrets.teamId)
      || typeof secrets.keyId !== 'string' || !/^[A-Z0-9]{10}$/u.test(secrets.keyId)
      || typeof secrets.privateKey !== 'string'
      || !secrets.privateKey.startsWith('-----BEGIN PRIVATE KEY-----')
      || !secrets.privateKey.includes('-----END PRIVATE KEY-----')
      || Buffer.byteLength(secrets.privateKey, 'utf8') > 8192) {
      throw new Error('Apple requires Team ID, Key ID and a valid private key PEM');
    }
    try {
      const parsedKey = createPrivateKey(secrets.privateKey);
      if (parsedKey.asymmetricKeyType !== 'ec' || parsedKey.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
        throw new Error('unsupported key type');
      }
    } catch {
      throw new Error('Apple privateKey must be a valid P-256 PKCS#8 PEM');
    }
    safeSecrets = { teamId: secrets.teamId, keyId: secrets.keyId, privateKey: secrets.privateKey };
  }
  const bytes = Buffer.from(JSON.stringify(safeSecrets), 'utf8');
  if (bytes.length > MAX_SECRET_BYTES) throw new Error('provider secrets are too large');
  return { clientIds, clientIdsByPlatform, secretBytes: bytes };
}

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

function appleClientSecret({ teamId, keyId, privateKey }, clientId, nowMs) {
  const issuedAt = Math.floor(nowMs / 1000);
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: teamId,
    iat: issuedAt,
    exp: issuedAt + 5 * 60,
    aud: 'https://appleid.apple.com',
    sub: clientId,
  }));
  const signingInput = header + '.' + claims;
  const signature = sign('sha256', Buffer.from(signingInput), {
    key: createPrivateKey(privateKey),
    dsaEncoding: 'ieee-p1363',
  });
  return signingInput + '.' + signature.toString('base64url');
}

function maskClientId(value) {
  return value.length <= 10 ? value.slice(0, 3) + '…' : value.slice(0, 4) + '…' + value.slice(-6);
}

async function readBoundedText(response, maxBytes) {
  const declared = Number(response.headers?.get?.('content-length') ?? 0);
  if (declared > maxBytes) throw new Error('metadata_too_large');
  if (!response.body?.getReader) {
    const raw = await response.text();
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) throw new Error('metadata_too_large');
    return raw;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('metadata_too_large');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total).toString('utf8');
}

function publicConfig(row) {
  if (!row) return null;
  return {
    provider: row.provider,
    clientIds: row.clientIds.map(maskClientId),
    clientIdsByPlatform: Object.fromEntries(Object.entries(row.clientIdsByPlatform ?? { android: row.clientIds, ios: row.clientIds }).map(([platform, ids]) => [platform, ids.map(maskClientId)])),
    status: row.enabled ? 'enabled' : row.validationResult === 'failed' ? 'configuration_error' : row.validationResult === 'passed' ? 'validated' : 'saved',
    enabled: Boolean(row.enabled),
    savedAt: row.savedAt,
    validatedAt: row.validatedAt ?? null,
    validationResult: row.validationResult ?? null,
    validationScope: row.validationScope ?? null,
    keyId: row.keyId,
  };
}

export function createProviderConfigService({ store, keyringJson = '', activeKeyId = '', fetchImpl = globalThis.fetch, providerKeysSource = fetchProviderKeys, nowMs = () => Date.now(), publicUrl = 'https://inone.test' }) {
  if (!store) throw new Error('provider config store is required');
  const ring = parseKeyring(keyringJson, activeKeyId);
  const ready = ring.keys.has(ring.activeKeyId);
  const verifierCache = new Map();
  const appleCallbackUri = () => {
    const callback = new URL('/auth/provider/apple/callback', publicUrl);
    if (callback.protocol !== 'https:' || !callback.hostname || callback.username || callback.password) {
      throw new Error('Apple OAuth requires a public HTTPS callback URL');
    }
    return callback.toString();
  };

  function encrypt(provider, bytes) {
    const key = ring.keys.get(ring.activeKeyId);
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce);
    cipher.setAAD(Buffer.from('inone-provider-config:v1:' + provider));
    const ciphertext = Buffer.concat([cipher.update(bytes), cipher.final()]);
    const tag = cipher.getAuthTag();
    return { ciphertext, nonce, tag, keyId: ring.activeKeyId };
  }

  function decrypt(provider, row) {
    const key = ring.keys.get(row.keyId);
    if (!key) throw new Error('provider encryption key is unavailable for this key ID');
    const decipher = createDecipheriv('aes-256-gcm', key, row.nonce);
    decipher.setAAD(Buffer.from('inone-provider-config:v1:' + provider));
    decipher.setAuthTag(row.tag);
    return Buffer.concat([decipher.update(row.ciphertext), decipher.final()]);
  }

  return {
    ready,
    async appleAuthorization({ state, nonce }) {
      if (typeof state !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/u.test(state) ||
          typeof nonce !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/u.test(nonce)) {
        throw new Error('Apple OAuth state or nonce is invalid');
      }
      const row = await store.providerConfigGet('apple');
      if (!row || row.enabled !== true || row.validationResult !== 'passed') {
        throw Object.assign(new Error('Apple provider is not enabled'), { code: 'provider_not_enabled' });
      }
      const clientId = row.clientIdsByPlatform?.android?.[0];
      if (typeof clientId !== 'string' || !clientId || clientId.length > 255) {
        throw Object.assign(new Error('Apple Android Services ID is not configured'), { code: 'apple_services_id_missing' });
      }
      const redirectUri = appleCallbackUri();
      const authorize = new URL('https://appleid.apple.com/auth/authorize');
      authorize.searchParams.set('client_id', clientId);
      authorize.searchParams.set('redirect_uri', redirectUri);
      authorize.searchParams.set('response_type', 'code');
      authorize.searchParams.set('response_mode', 'form_post');
      authorize.searchParams.set('scope', 'email name');
      authorize.searchParams.set('state', state);
      authorize.searchParams.set('nonce', nonce);
      return { authorizationUrl: authorize.toString(), redirectUri };
    },
    async exchangeAppleCode({ code, redirectUri }) {
      if (typeof code !== 'string' || code.length < 1 || code.length > 4096 ||
          typeof redirectUri !== 'string' || redirectUri !== appleCallbackUri()) {
        throw new Error('Apple authorization code or redirect URI is invalid');
      }
      const row = await store.providerConfigGet('apple');
      if (!row || row.enabled !== true || row.validationResult !== 'passed') {
        throw Object.assign(new Error('Apple provider is not enabled'), { code: 'provider_not_enabled' });
      }
      const clientId = row.clientIdsByPlatform?.android?.[0];
      if (typeof clientId !== 'string' || !clientId) throw new Error('Apple Android Services ID is not configured');
      let plaintext;
      let secret;
      try {
        plaintext = decrypt('apple', row);
        secret = JSON.parse(plaintext.toString('utf8'));
      } finally {
        plaintext?.fill(0);
      }
      const clientSecret = appleClientSecret(secret, clientId, nowMs());
      secret = null;
      if (typeof fetchImpl !== 'function') throw new Error('Apple token exchange is unavailable');
      const response = await fetchImpl('https://appleid.apple.com/auth/token', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {
          accept: 'application/json',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
        }),
      });
      if (!response.ok) throw new Error('Apple authorization code exchange failed');
      const raw = await readBoundedText(response, 32 * 1024);
      const result = JSON.parse(raw);
      if (typeof result.id_token !== 'string' || result.id_token.length < 20 || result.id_token.length > 16 * 1024) {
        throw new Error('Apple token response did not contain a valid ID token');
      }
      return result.id_token;
    },
    async list() {
      const rows = await store.providerConfigList();
      return rows.map(publicConfig);
    },
    async get(provider) {
      if (!PROVIDERS.has(provider)) throw new Error('unsupported provider');
      return publicConfig(await store.providerConfigGet(provider));
    },
    // Client IDs are public OAuth identifiers, not secrets. Only enabled and metadata-validated
    // providers are advertised to unauthenticated login screens.
    async clientConfig() {
      const rows = await store.providerConfigList();
      return {
        providers: rows
          .filter((row) => row.enabled === true && row.validationResult === 'passed')
          .map((row) => ({ provider: row.provider, clientIds: [...row.clientIds], clientIdsByPlatform: row.clientIdsByPlatform ?? { android: [...row.clientIds], ios: [...row.clientIds] } })),
      };
    },
    async verifyIdentity(provider, idToken, nonce) {
      if (!PROVIDERS.has(provider)) return { ok: false, reason: 'provider-disabled' };
      const row = await store.providerConfigGet(provider);
      if (!row || row.enabled !== true || row.validationResult !== 'passed') {
        return { ok: false, reason: 'provider-disabled' };
      }
      const fingerprint = String(row.savedAt) + ':' + JSON.stringify(row.clientIdsByPlatform ?? row.clientIds);
      let cached = verifierCache.get(provider);
      if (!cached || cached.fingerprint !== fingerprint) {
        const verify = createProviderVerifier({
          providers: { [provider]: { clientIds: provider === 'google' && row.clientIdsByPlatform?.server?.length
            ? [...row.clientIdsByPlatform.server]
            : [...row.clientIds] } },
          keysSource: providerKeysSource,
          nowMs,
        });
        cached = { fingerprint, verify };
        verifierCache.set(provider, cached);
      }
      return cached.verify(provider, idToken, nonce);
    },
    async save(provider, input, actor, at = Date.now()) {
      if (!ready) throw Object.assign(new Error('provider encryption key ring is not configured'), { code: 'provider_encryption_unavailable' });
      const normalized = normalizeConfig(provider, input);
      try {
        const encrypted = encrypt(provider, normalized.secretBytes);
        await store.providerConfigSave({
          provider, clientIds: normalized.clientIds, clientIdsByPlatform: normalized.clientIdsByPlatform, ...encrypted, actor, at,
        });
      } finally {
        normalized.secretBytes.fill(0);
      }
      return this.get(provider);
    },
    async validate(provider, actor, at = Date.now()) {
      if (!PROVIDERS.has(provider)) throw new Error('unsupported provider');
      const row = await store.providerConfigGet(provider);
      if (!row) return { ok: false, code: 'not_configured' };
      let secret;
      try {
        const plaintext = decrypt(provider, row);
        try { secret = JSON.parse(plaintext.toString('utf8')); } finally { plaintext.fill(0); }
      } catch {
        await store.providerConfigValidation({ provider, actor, at, ok: false, detail: 'secret_decryption_failed' });
        return { ok: false, code: 'secret_decryption_failed' };
      }
      const secretValid = provider === 'google'
        ? typeof secret.clientSecret === 'string' && secret.clientSecret.length >= 8
        : typeof secret.teamId === 'string' && typeof secret.keyId === 'string' && typeof secret.privateKey === 'string';
      secret = null;
      if (!secretValid || typeof fetchImpl !== 'function') {
        await store.providerConfigValidation({ provider, actor, at, ok: false, detail: 'secret_or_fetch_invalid' });
        return { ok: false, code: 'secret_or_fetch_invalid' };
      }
      let response;
      try {
        response = await fetchImpl(DISCOVERY[provider], { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
        if (!response.ok) throw new Error('metadata_unavailable');
        const raw = await readBoundedText(response, 128 * 1024);
        const metadata = JSON.parse(raw);
        const expectedIssuer = provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com';
        const jwks = new URL(metadata.jwks_uri);
        if (metadata.issuer !== expectedIssuer || jwks.protocol !== 'https:' || !JWKS_HOSTS[provider].has(jwks.hostname)) {
          throw new Error('metadata_invalid');
        }
      } catch {
        await store.providerConfigValidation({ provider, actor, at, ok: false, detail: 'provider_metadata_unavailable_or_invalid' });
        return { ok: false, code: 'provider_metadata_unavailable_or_invalid' };
      }
      await store.providerConfigValidation({ provider, actor, at, ok: true, detail: 'oidc_metadata_and_configuration_only' });
      return {
        ok: true,
        validationScope: 'oidc_metadata_and_configuration_only',
        credentialExchangeVerified: false,
        note: 'Provider metadata and configuration shape validated. Client-secret/private-key acceptance and native sign-in callback are not verified by this check.',
      };
    },
    async setEnabled(provider, enabled, actor, at = Date.now()) {
      if (!PROVIDERS.has(provider)) throw new Error('unsupported provider');
      if (enabled) {
        if (await store.providerConfigGet(provider)) await store.providerConfigEnableBlocked({ provider, actor, at });
        throw Object.assign(new Error('native Google/Apple callbacks are implemented but exact-SHA CI, real credential exchange and end-to-end device acceptance are not complete; provider cannot be enabled'), { code: 'native_callbacks_pending' });
      }
      if (!(await store.providerConfigGet(provider))) throw Object.assign(new Error('provider is not configured'), { code: 'provider_not_configured' });
      await store.providerConfigSetEnabled({ provider, enabled: false, actor, at });
      return this.get(provider);
    },
    async audit(provider, limit = 50) {
      if (!PROVIDERS.has(provider)) throw new Error('unsupported provider');
      return store.providerConfigAuditList(provider, limit);
    },
  };
}
