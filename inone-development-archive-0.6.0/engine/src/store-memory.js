// ============================================================================
// Память PoC: тот же интерфейс, что у store.js (PostgreSQL), но без базы.
// Операции синхронные: JavaScript не чередует их, поэтому гонок нет.
// Правила PIN совпадают с store.js (verifyPin). Токены лежат как ключевые хэши, как и в базе.
// ============================================================================
import { channelNameKey } from './room-names.js';
import { MLS_REGULAR_MAX_AGE_MS, MLS_LAST_RESORT_MAX_AGE_MS } from './mls-rules.js';
import { DEFAULT_ADMIN_CAPABILITIES, DEFAULT_MEMBER_CAPABILITIES } from './room-permissions.js';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { decideLogin } from './login-throttle.js';
import { freshRecovery } from './recovery-rules.js';
import { freshPhone } from './phone-rules.js';
import { applyHit } from './rate-limit.js';
import { freshEmailCode } from './email-code-rules.js';

export function createMemoryStore({ pinPepper }) {
  const keyed = (label, value) => createHmac('sha256', pinPepper).update(`${label}|${value}`).digest('hex');
  const accounts = new Map(); // пользователь -> хэш пароля
  const pins = new Map();     // пользователь -> { hash, failed, lockedUntil }
  const devices = new Map();  // ключ устройства -> { userId, deviceId, label, revoked }
  const tokens = new Map();   // ключевой хэш токена доступа -> { deviceKey, expiresAt }
  const refreshes = new Map();
  const files = new Map();
  const pushTokens = new Map(); // ключ устройства -> { provider, token, updatedAt }
  const notifications = []; // durable-in-process analogue of the account notification inbox
  const flagValues = new Map();
  const flagUpdated = new Map();
  const flagLog = new Map();
  const delivered = new Map(); // ключ устройства|поток -> наибольший отданный номер
  const DEFAULT_ORG_ID = 'org-default';
  const ORG_ROLES = ['owner', 'admin', 'member'];
  const ORG_STATUSES = ['pending', 'approved', 'rejected'];
  const organizations = new Map([[DEFAULT_ORG_ID, { orgId: DEFAULT_ORG_ID, name: 'Основная', status: 'approved', createdBy: null, createdAt: 0 }]]);
  const orgMembers = new Map(); // org_id -> Map(user_id -> { role, joinedAt })
  const platformRoles = new Map();
  const providerConfigs = new Map();
  const providerConfigAudit = [];
  const orgRequests = new Map();
  const orgRequestDocs = new Map();
  const orgRequestLog = [];
  const orgSettingsMap = new Map();
  const orgSettingsLog = [];
  const orgLinks = new Map();
  const adminActions = [];
  function addOrgMembership(orgId, userId, role, joinedAt) {
    if (!ORG_ROLES.includes(role)) throw new Error('invalid role');
    if (!organizations.has(orgId)) throw new Error('unknown organization');
    let members = orgMembers.get(orgId);
    if (!members) { members = new Map(); orgMembers.set(orgId, members); }
    if (members.has(userId)) return false;
    members.set(userId, { role, joinedAt });
    return true;
  } // ключевой хэш токена обновления -> { deviceKey, expiresAt, usedAt }
  const throttle = new Map();      // ключ счётчика входа -> { failed, windowStart, blockedUntil }
  const recovery = new Map();      // пользователь -> состояние восстановления (см. recovery-rules.js)
  const phones = new Map();        // пользователь -> телефон аккаунта (см. phone-rules.js)
  const rates = new Map();         // ключ лимита -> { windowStart, hits }
  const profiles = new Map();      // пользователь -> почта и никнейм (этап 1 модели аккаунта)
  const workspacePreferences = new Map();
  const activityEvents = new Map();
  const projects = new Map();
  const roomProjects = new Map();
  const calls = new Map();
  const callSignals = new Map();
  const publicCall = (call) => {
    const { callerDeviceId, calleeDeviceId, ...safe } = call;
    return structuredClone(safe);
  };
  const activeCallParticipants = new Map();
  const emailCodes = new Map();    // почта -> код и токен регистрации
  const providerLinks = new Map(); // provider|sub -> { userId, email, linkedAt } (этап 2)
  const authTokens = new Map();    // kind|хэш -> { userId, payload, expiresAt } (одноразовые)
  const backupEmails = new Map();  // userId -> { email, createdAt } (запасная почта)
  const deviceWaits = new Map();   // userId|deviceId -> { activateAt, cancelHash, ... } (отложенный вход)
  const recoveryCancels = new Map(); // userId -> { codeHash, expiresAt } (код отмены восстановления)
  const signingKeys = new Map();     // deviceKey -> открытый ключ устройства (этап 2б)
  const cleanupSigningKeys = new Map(); // deviceKey -> dedicated cleanup identity, retained after revocation
  const cleanupChallenges = new Map(); // challenge hash -> single-use, operation/device-bound cleanup challenge
  const deviceKeys = new Map();    // ключ устройства -> публичные ключи устройства
  const oneTimeKeys = new Map();   // ключ устройства -> Map(имя -> значение)
  const inbox = new Map();         // ключ устройства -> события очереди доставки
  const sends = new Map();         // (отправитель, тип, номер) -> время отправки
  const rooms = new Map();
  const mlsPackages = [];
  const mlsPackageClaims = new Map();
  const mlsGroups = new Map();
  const mlsCommitOperations = new Map();
  const orgPurgeOperations = new Map();
  const mlsCommits = [];
  const mlsWelcomes = [];
  const deviceRemovals = [];
  function canAccessNotificationRoom(userId, roomId, sourceEventSeq) {
    const room = rooms.get(roomId);
    if (!room || !room.members.has(userId)) return false;
    const joinedSeq = room.joinedSeq.get(userId);
    if (joinedSeq === undefined || sourceEventSeq <= joinedSeq) return false;
    const org = organizations.get(room.orgId);
    if (!org || org.status !== 'approved') return false;
    if ([...orgPurgeOperations.values()].some((operation) =>
      operation.orgId === room.orgId && operation.targetUserId === userId
      && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state))) return false;
    if (orgMembers.get(room.orgId)?.has(userId)) return true;
    return [...orgLinks.values()].some((link) => {
      if (link.status !== 'active') return false;
      const memberOrg = link.orgA === room.orgId ? link.orgB
        : link.orgB === room.orgId ? link.orgA : null;
      return memberOrg !== null
        && organizations.get(memberOrg)?.status === 'approved'
        && (orgMembers.get(memberOrg)?.has(userId) ?? false);
    });
  }
  const clientMessages = [];         // беседа -> { owner, admins, members, joinedSeq, events }
  const counters = { eventSeq: 0, inboxSeq: 0 };
  const approvals = new Map();     // идентификатор -> запрос подтверждения входа
  const copy = (d) => ({ userId: d.userId, deviceId: d.deviceId, label: d.label, revoked: d.revoked, createdAt: d.createdAt });

  return {
    hasAccount: (userId) => accounts.has(userId),
    accountHash: (userId) => accounts.get(userId) ?? null,
    addAccount(userId, passwordHash, opts = {}) {
      if (accounts.has(userId)) return false;
      accounts.set(userId, passwordHash);
      if (opts.joinDefaultOrg) addOrgMembership(DEFAULT_ORG_ID, userId, 'member', Date.now());
      return true;
    },

    hasPin: (userId) => pins.has(userId),
    pinHash: (userId) => pins.get(userId)?.hash ?? null,
    setPin(userId, pinHash) {
      pins.set(userId, { hash: pinHash, failed: 0, lockedUntil: null });
    },
    removePin(userId) {
      pins.delete(userId);
    },

    verifyPin(userId, pin, { now, free, lockDuration, check }) {
      const rec = pins.get(userId);
      if (!rec) return { ok: false, reason: 'no-pin' };
      if (rec.lockedUntil && now < rec.lockedUntil) return { ok: false, reason: 'locked', retryAt: rec.lockedUntil };
      const expiredLockCleared = !!rec.lockedUntil && now >= rec.lockedUntil;
      if (expiredLockCleared) rec.lockedUntil = null;
      rec.failed += 1;
      const attempt = rec.failed;
      if (attempt > free && !expiredLockCleared) {
        rec.lockedUntil = now + lockDuration(attempt);
        return { ok: false, reason: 'locked', retryAt: rec.lockedUntil };
      }
      if (check(pin, rec.hash)) {
        rec.failed = 0;
        rec.lockedUntil = null;
        return { ok: true };
      }
      if (attempt >= free) rec.lockedUntil = now + lockDuration(attempt);
      return { ok: false, reason: 'wrong' };
    },

    addDevice(userId, deviceId, label = null, createdAt = 0) {
      const dk = `${userId}|${deviceId}`;
      if (!devices.has(dk)) devices.set(dk, { userId, deviceId, label, revoked: false, createdAt });
      return dk;
    },
    deviceRecord: (dk) => (devices.has(dk) ? copy(devices.get(dk)) : null),
    activeDeviceCount: (userId) => [...devices.values()].filter((d) => d.userId === userId && !d.revoked).length,
    activeDevices: () => [...devices.values()].filter((d) => !d.revoked).map(copy),
    devicesOfUser: (userId) => [...devices.values()].filter((d) => d.userId === userId).map(copy),
    reserveFile({ fileId, ownerId, ownerDeviceId = '', roomId, orgId = null, contentType = null, kind, size, sha256, createdAt, ownerQuotaBytes = null, orgQuotaBytes = null, pendingLimit }) {
      const owned = [...files.values()].filter((f) => f.ownerId === ownerId);
      if (owned.filter((f) => f.status === 'pending' || f.status === 'uploading' || f.status === 'uploaded').length >= pendingLimit) {
        return { ok: false, reason: 'pending_limit' };
      }
      if (ownerQuotaBytes !== null && owned
        .filter((f) => ['pending', 'uploading', 'uploaded', 'ready', 'deleting'].includes(f.status))
        .reduce((sum, f) => sum + f.size, 0) + size > ownerQuotaBytes) {
        return { ok: false, reason: 'owner_quota' };
      }
      if (orgId && orgQuotaBytes !== null) {
        const used = [...files.values()]
          .filter((f) => (f.orgId === orgId || rooms.get(f.roomId)?.orgId === orgId) && ['pending', 'uploading', 'uploaded', 'ready', 'deleting'].includes(f.status))
          .reduce((sum, f) => sum + f.size, 0);
        if (used + size > orgQuotaBytes) return { ok: false, reason: 'org_quota' };
      }
      files.set(fileId, { fileId, ownerId, ownerDeviceId, roomId, orgId: roomId ? null : orgId, contentType, kind, size, sha256, status: 'pending', createdAt, completedAt: null });
      return { ok: true };
    },
    createFile({ fileId, ownerId, ownerDeviceId = '', roomId, orgId = null, contentType = null, kind, size, sha256, createdAt }) {
      files.set(fileId, { fileId, ownerId, ownerDeviceId, roomId, orgId, contentType, kind, size, sha256, status: 'pending', createdAt, completedAt: null });
    },
    getFile(fileId) {
      const f = files.get(fileId);
      return f ? { ...f } : null;
    },
    claimFileUpload(fileId, ownerId, ownerDeviceId) {
      const f = files.get(fileId);
      if (!f || f.ownerId !== ownerId || f.ownerDeviceId !== ownerDeviceId || f.status !== 'pending') return false;
      f.status = 'uploading';
      return true;
    },
    markFileUploaded(fileId) {
      const f = files.get(fileId);
      if (!f || f.status !== 'uploading') return false;
      f.status = 'uploaded';
      return true;
    },
    markFileReady(fileId, nowMs, ownerId, ownerDeviceId) {
      const f = files.get(fileId);
      if (!f || f.status !== 'uploaded' || f.ownerId !== ownerId || f.ownerDeviceId !== ownerDeviceId) return false;
      const device = devices.get(`${ownerId}|${ownerDeviceId}`);
      if (!device || device.revoked) return false;
      if (f.orgId) {
        const org = organizations.get(f.orgId);
        const role = orgMembers.get(f.orgId)?.get(ownerId)?.role;
        const pending = [...orgPurgeOperations.values()].some((operation) =>
          operation.orgId === f.orgId && operation.targetUserId === ownerId &&
          ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
        if (!org || org.status !== 'approved' || !['owner', 'admin'].includes(role) || pending
          || f.kind !== 'org_cover' || f.roomId !== null) return false;
      }
      if (f.roomId) {
        const room = rooms.get(f.roomId);
        if (!room || !room.members.has(ownerId)) return false;
        const org = organizations.get(room.orgId);
        if (!org || org.status !== 'approved') return false;
        if ([...orgPurgeOperations.values()].some((operation) =>
          operation.orgId === room.orgId &&
          operation.targetUserId === ownerId &&
          ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state))) {
          return false;
        }
        let eligible = orgMembers.get(room.orgId)?.has(ownerId) ?? false;
        if (!eligible) {
          for (const [memberOrgId, members] of orgMembers) {
            if (!members.has(ownerId)) continue;
            const memberOrg = organizations.get(memberOrgId);
            if (!memberOrg || memberOrg.status !== 'approved') continue;
            if ([...orgLinks.values()].some((link) => link.status === 'active'
              && ((link.orgA === memberOrgId && link.orgB === room.orgId)
                || (link.orgB === memberOrgId && link.orgA === room.orgId)))) {
              eligible = true;
              break;
            }
          }
        }
        if (!eligible) return false;
        if (room.owner !== ownerId && !(room.capabilities.get(ownerId) ?? []).includes('send_messages')) return false;
      }
      f.status = 'ready';
      f.completedAt = nowMs;
      return true;
    },
    countPendingFiles(ownerId) {
      return [...files.values()].filter((f) => f.ownerId === ownerId && (f.status === 'pending' || f.status === 'uploading' || f.status === 'uploaded')).length;
    },
    bytesForOwner(ownerId) {
      return [...files.values()].filter((f) => f.ownerId === ownerId && ['pending', 'uploading', 'uploaded', 'ready', 'deleting'].includes(f.status)).reduce((sum, f) => sum + f.size, 0);
    },
    purgeStaleFiles(cutoffMs) {
      const pending = [];
      for (const [id, f] of files) {
        if ((f.status === 'pending' || f.status === 'uploading' || f.status === 'uploaded') && f.createdAt < cutoffMs) f.status = 'deleting';
        if (f.status === 'deleting') pending.push(id);
      }
      return pending.slice(0, 100);
    },
    markFileDeleting(fileId) {
      const f = files.get(fileId);
      if (!f || !['pending', 'uploading', 'uploaded'].includes(f.status)) return false;
      f.status = 'deleting';
      return true;
    },
    finalizeFileDeletion(fileId) {
      const f = files.get(fileId);
      if (!f || f.status !== 'deleting') return false;
      files.delete(fileId);
      return true;
    },
    setPushToken(deviceKey, provider, token, nowMs) {
      pushTokens.set(deviceKey, { provider, token, updatedAt: nowMs });
    },
    deletePushToken(deviceKey) {
      pushTokens.delete(deviceKey);
    },
    devicesToNotify(roomId, excludeDeviceKey) {
      const room = rooms.get(roomId);
      if (!room) return [];
      const out = [];
      for (const [dk, p] of pushTokens) {
        const d = devices.get(dk);
        if (dk !== excludeDeviceKey && d && !d.revoked && room.members.has(d.userId)) out.push({ deviceKey: dk, provider: p.provider, token: p.token });
      }
      return out;
    },
    listDevicesFor(userId) {
      return [...devices.entries()].filter(([, d]) => d.userId === userId).map(([dk, d]) => ({ deviceId: d.deviceId, label: d.label, revoked: !!d.revoked, pushRegistered: pushTokens.has(dk) })).sort((a, b) => a.deviceId.localeCompare(b.deviceId));
    },
    flagOverrides() {
      return Object.fromEntries(flagValues);
    },
    flagVersion() {
      return flagUpdated.size ? Math.max(...flagUpdated.values()) : 0;
    },
    setFlag(key, value, actor, reason, nowMs) {
      const old = flagValues.has(key) ? flagValues.get(key) : null;
      flagValues.set(key, value);
      flagUpdated.set(key, nowMs);
      if (!flagLog.has(key)) flagLog.set(key, []);
      flagLog.get(key).push({ old_value: old === null ? null : JSON.stringify(old), new_value: JSON.stringify(value), actor, reason, changed_at: nowMs });
    },
    flagHistory(key) {
      return flagLog.get(key) ?? [];
    },
    purgeExpired(nowMs) {
      let inboxRemoved = 0;
      for (const [dk, list] of inbox) {
        const alive = list.filter((e) => e.expiresAt > nowMs);
        inboxRemoved += list.length - alive.length;
        inbox.set(dk, alive);
      }
      let tokensRemoved = 0;
      for (const [h, t] of tokens) if (t.expiresAt <= nowMs) { tokens.delete(h); tokensRemoved += 1; }
      let refreshRemoved = 0;
      for (const [h, t] of refreshes) if (t.expiresAt <= nowMs) { refreshes.delete(h); refreshRemoved += 1; }
      let authRemoved = 0;
      for (const [k, t] of authTokens) if (t.expiresAt < nowMs) { authTokens.delete(k); authRemoved += 1; }
      let cancelRemoved = 0;
      for (const [u, c] of recoveryCancels) if (c.expiresAt <= nowMs) { recoveryCancels.delete(u); cancelRemoved += 1; }
      let rateLimitsRemoved = 0;
      for (const [key, value] of rates) {
        if (value.windowStart <= nowMs - 24 * 60 * 60_000) {
          rates.delete(key);
          rateLimitsRemoved += 1;
        }
      }
      let loginThrottleRemoved = 0;
      for (const [key, value] of throttle) {
        if (value.windowStart <= nowMs - 15 * 60_000 && value.blockedUntil <= nowMs) {
          throttle.delete(key);
          loginThrottleRemoved += 1;
        }
      }
      return {
        inbox: inboxRemoved, tokens: tokensRemoved, refreshTokens: refreshRemoved,
        authTokens: authRemoved, recoveryCancelCodes: cancelRemoved,
        rateLimits: rateLimitsRemoved, loginThrottle: loginThrottleRemoved,
      };
    },
    clearExpiredCodes(nowMs) {
      let phoneCodes = 0;
      for (const p of phones.values()) if (p.codeExpiresAt > 0 && p.codeExpiresAt <= nowMs) { p.codeHash = null; p.codeAttempts = 0; p.codeExpiresAt = 0; phoneCodes += 1; }
      let emailCodesCleared = 0;
      let emailRows = 0;
      for (const [e, c] of emailCodes) {
        if (c.codeExpiresAt > 0 && c.codeExpiresAt <= nowMs) { c.codeHash = null; c.codeAttempts = 0; c.codeExpiresAt = 0; emailCodesCleared += 1; }
        if (c.tokenExpiresAt > 0 && c.tokenExpiresAt <= nowMs) { c.tokenHash = null; c.tokenExpiresAt = 0; emailCodesCleared += 1; }
        if (c.codeHash == null && c.tokenHash == null) { emailCodes.delete(e); emailRows += 1; }
      }
      let recoveryRequests = 0;
      for (const r of recovery.values()) if (r.reqExpiresAt > 0 && r.reqExpiresAt <= nowMs) { r.reqCodeHash = null; r.reqLinkHash = null; recoveryRequests += 1; }
      return { phoneCodes, emailCodes: emailCodesCleared, emailRows, recoveryRequests };
    },
    purgeRetired(nowMs) {
      const retention = 30 * 24 * 3600_000;
      let approvalsRemoved = 0;
      for (const [id, a] of approvals) if (a.expiresAt + retention <= nowMs) { approvals.delete(id); approvalsRemoved += 1; }
      let invitesRemoved = 0;
      for (const r of rooms.values()) for (const [id, inv] of r.invites) if (inv.expiresAt + retention <= nowMs) { r.invites.delete(id); invitesRemoved += 1; }
      return { approvals: approvalsRemoved, invites: invitesRemoved };
    },
    createOrganization({ orgId, name, status, createdBy, createdAt }) {
      if (!ORG_STATUSES.includes(status)) throw new Error('invalid organization status');
      if (organizations.has(orgId)) throw new Error('organization exists');
      organizations.set(orgId, { orgId, name, status, createdBy: createdBy ?? null, createdAt });
    },
    addOrgMember(orgId, userId, role, joinedAt) {
      return addOrgMembership(orgId, userId, role, joinedAt);
    },
    orgRoleOf(orgId, userId) {
      const pending = [...orgPurgeOperations.values()].some((operation) => operation.orgId === orgId && operation.targetUserId === userId && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      return pending ? null : (orgMembers.get(orgId)?.get(userId)?.role ?? null);
    },
    hasActiveOrgPurgeForUser(userId) {
      return [...orgPurgeOperations.values()].some((operation) =>
        operation.targetUserId === userId
        && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
    },
    orgPurgeForMember(orgId, userId) {
      const operation = [...orgPurgeOperations.values()]
        .filter((item) => item.orgId === orgId && item.targetUserId === userId && ['awaiting_mls', 'awaiting_device_purge'].includes(item.state))
        .sort((a, b) => b.createdAt - a.createdAt || b.operationId.localeCompare(a.operationId))[0];
      return operation ? { operationId: operation.operationId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt } : null;
    },
    orgPurgeForRoom(roomId, userId) {
      const operation = [...orgPurgeOperations.values()]
        .filter((item) => item.targetUserId === userId && item.roomIds.includes(roomId) && ['awaiting_mls', 'awaiting_device_purge'].includes(item.state))
        .sort((a, b) => b.createdAt - a.createdAt || b.operationId.localeCompare(a.operationId))[0];
      return operation ? { operationId: operation.operationId, orgId: operation.orgId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt } : null;
    },
    orgPurgeForDeviceRoom(roomId, userId, deviceId) {
      const deviceKey = String(userId) + '|' + String(deviceId);
      const operation = [...orgPurgeOperations.values()]
        .filter((item) => {
          if (item.targetUserId !== userId
            || !item.roomIds.includes(roomId)
            || item.state !== 'awaiting_mls'
            || item.deviceAcks.get(deviceKey)?.state !== 'pending') return false;
          return item.action === 'member_leave' && item.actorUserId === userId;
        })
        .sort((a, b) => b.createdAt - a.createdAt || b.operationId.localeCompare(a.operationId))[0];
      return operation ? { operationId: operation.operationId, orgId: operation.orgId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt } : null;
    },
    orgPurgeForDeviceMlsRoom(roomId, userId, deviceId) {
      const deviceKey = String(userId) + '|' + String(deviceId);
      const operation = [...orgPurgeOperations.values()]
        .filter((item) => {
          if (item.targetUserId !== userId
            || !item.roomIds.includes(roomId)
            || item.state !== 'awaiting_mls'
            || item.deviceAcks.get(deviceKey)?.state !== 'pending') return false;
          if (item.action === 'member_leave' && item.actorUserId === userId) return true;
          const room = rooms.get(roomId);
          if (!room) return false;
          const actorCanCoordinate = room.members.has(item.actorUserId)
            && (room.owner === item.actorUserId
              || (room.capabilities.get(item.actorUserId) ?? []).includes('remove_members'));
          return !actorCanCoordinate;
        })
        .sort((a, b) => b.createdAt - a.createdAt || b.operationId.localeCompare(a.operationId))[0];
      return operation ? { operationId: operation.operationId, orgId: operation.orgId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt } : null;
    },
    listUserOrgs(userId) {
      const out = [];
      for (const [orgId, members] of orgMembers) {
        const m = members.get(userId);
        const pending = [...orgPurgeOperations.values()].some((operation) => operation.orgId === orgId && operation.targetUserId === userId && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
        if (m && !pending) out.push({ orgId, name: organizations.get(orgId).name, status: organizations.get(orgId).status, role: m.role, coverAssetId: organizations.get(orgId).coverAssetId ?? null });
      }
      return out.sort((a, b) => a.orgId.localeCompare(b.orgId));
    },
    roomOrg(roomId) {
      return rooms.get(roomId)?.orgId ?? null;
    },
    // Available only to the canonical MLS test-engine process. This mutates
    // server-owned fixture state after a real personal room has been created;
    // it is not an HTTP route and cannot be used to mint a client storage grant.
    testOnlyAssociateRoomWithOrganization(roomId, orgId) {
      if (process.env.INONE_MLS_TEST_HARNESS !== '1') {
        throw new Error('MLS test fixture operation is disabled');
      }
      const room = rooms.get(roomId);
      const organization = organizations.get(orgId);
      if (!room) throw new Error('test fixture room does not exist');
      if (!organization || organization.status !== 'approved') {
        throw new Error('test fixture organization is not approved');
      }
      for (const userId of room.members) {
        if (!orgMembers.get(orgId)?.has(userId)) {
          throw new Error(`test fixture room member is not an organization member: ${userId}`);
        }
      }
      room.orgId = orgId;
      return true;
    },
    orgStatus(orgId) {
      return organizations.get(orgId)?.status ?? null;
    },
    setPlatformRole(userId, role) { platformRoles.set(userId, role); },
    platformRoleOf(userId) { return platformRoles.get(userId) ?? null; },
    providerConfigList() {
      return [...providerConfigs.values()].map((r) => ({
        provider: r.provider,
        clientIds: [...r.clientIds],
        clientIdsByPlatform: Object.fromEntries(Object.entries(r.clientIdsByPlatform).map(([platform, ids]) => [platform, [...ids]])),
        enabled: r.enabled,
        savedAt: r.savedAt,
        validatedAt: r.validatedAt,
        validationResult: r.validationResult,
        validationScope: r.validationScope,
        keyId: r.keyId,
      }));
    },
    providerConfigGet(provider) {
      const r = providerConfigs.get(provider);
      return r ? {
        ...r,
        clientIds: [...r.clientIds],
        clientIdsByPlatform: Object.fromEntries(Object.entries(r.clientIdsByPlatform).map(([platform, ids]) => [platform, [...ids]])),
        ciphertext: Buffer.from(r.ciphertext),
        nonce: Buffer.from(r.nonce),
        tag: Buffer.from(r.tag),
      } : null;
    },
    providerConfigSave({ provider, clientIds, clientIdsByPlatform, ciphertext, nonce, tag, keyId, actor, at }) {
      providerConfigs.set(provider, {
        provider,
        clientIds: [...clientIds],
        clientIdsByPlatform: Object.fromEntries(Object.entries(clientIdsByPlatform).map(([platform, ids]) => [platform, [...ids]])),
        ciphertext: Buffer.from(ciphertext),
        nonce: Buffer.from(nonce),
        tag: Buffer.from(tag),
        keyId,
        enabled: false,
        savedAt: at,
        validatedAt: null,
        validationResult: null,
        validationScope: null,
      });
      providerConfigAudit.push({ provider, actor, action: 'saved', outcome: 'success', detail: 'encrypted_configuration_replaced', at });
    },
    providerConfigValidation({ provider, actor, at, ok, detail }) {
      const r = providerConfigs.get(provider);
      if (!r) return;
      r.validatedAt = at;
      r.validationResult = ok ? 'passed' : 'failed';
      r.validationScope = detail;
      r.enabled = false;
      providerConfigAudit.push({ provider, actor, action: ok ? 'validation_passed' : 'validation_failed', outcome: ok ? 'success' : 'failure', detail, at });
    },
    providerConfigSetEnabled({ provider, enabled, actor, at }) {
      const r = providerConfigs.get(provider);
      if (!r) return;
      r.enabled = Boolean(enabled);
      providerConfigAudit.push({ provider, actor, action: 'disabled', outcome: 'success', detail: 'provider_disabled', at });
    },
    providerConfigEnableBlocked({ provider, actor, at }) {
      if (!providerConfigs.has(provider)) return;
      providerConfigAudit.push({ provider, actor, action: 'enable_blocked', outcome: 'failure', detail: 'native_callbacks_pending', at });
    },
    providerConfigAuditList(provider, limit = 50) {
      return providerConfigAudit.filter((r) => r.provider === provider).slice(-Math.max(1, Math.min(100, limit))).reverse().map((r) => ({ actor: r.actor, action: r.action, outcome: r.outcome, detail: r.detail, at: r.at }));
    },
    createOrgRequest({ requestId, applicantId, name, createdAt }) {
      orgRequests.set(requestId, { requestId, applicantId, name, status: 'pending', orgId: null, createdAt, decidedAt: null, decidedBy: null });
      orgRequestLog.push({ requestId, actor: applicantId, action: 'created', at: createdAt });
    },
    getOrgRequest(requestId) { const r = orgRequests.get(requestId); return r ? { ...r } : null; },
    listOrgRequests({ userId, all }) {
      return [...orgRequests.values()].filter((r) => all || r.applicantId === userId).map((r) => ({ requestId: r.requestId, applicantId: r.applicantId, name: r.name, status: r.status, createdAt: r.createdAt })).sort((a, b) => a.createdAt - b.createdAt);
    },
    addOrgRequestDocument({ docId, requestId, kind, size, sha256, filename, mimeType, objectKey, uploadedBy, createdAt }) {
      const request = orgRequests.get(requestId);
      if (!request || request.status !== 'pending') return false;
      orgRequestDocs.set(docId, { docId, requestId, kind, size, sha256, filename, mimeType, objectKey, uploadedBy, createdAt });
      orgRequestLog.push({ requestId, actor: uploadedBy, action: 'document', at: createdAt });
      return true;
    },
    listOrgRequestDocuments(requestId) {
      return [...orgRequestDocs.values()].filter((x) => x.requestId === requestId).map((x) => ({
        docId: x.docId, kind: x.kind, size: x.size, sha256: x.sha256,
        filename: x.filename ?? 'document.bin',
        mimeType: x.mimeType ?? 'application/octet-stream',
        createdAt: x.createdAt,
      })).sort((a, b) => a.createdAt - b.createdAt);
    },
    getOrgRequestDocument(docId) { const x = orgRequestDocs.get(docId); return x ? { ...x } : null; },
    decideOrgRequest({ requestId, decision, decidedBy, decidedAt }) {
      const request = orgRequests.get(requestId);
      if (!request) return null;
      if (request.status !== 'pending') {
        return { conflict: true, status: request.status, orgId: request.orgId };
      }
      const status = decision === 'approve' ? 'approved' : 'rejected';
      const orgId = decision === 'approve' ? `org-${requestId}` : null;
      if (orgId) {
        if (organizations.has(orgId)) throw new Error('organization already exists for pending request');
        organizations.set(orgId, {
          orgId,
          name: request.name,
          status: 'approved',
          createdBy: request.applicantId,
          createdAt: decidedAt,
        });
        addOrgMembership(orgId, request.applicantId, 'owner', decidedAt);
      }
      request.status = status;
      request.decidedBy = decidedBy;
      request.decidedAt = decidedAt;
      request.orgId = orgId;
      orgRequestLog.push({ requestId, actor: decidedBy, action: decision, at: decidedAt });
      return { status, orgId };
    },
    logOrgRequest(requestId, actor, action, at) { orgRequestLog.push({ requestId, actor, action, at }); },
    listOrgRequestLog(requestId) { return orgRequestLog.filter((x) => x.requestId === requestId).map((x) => ({ actor: x.actor, action: x.action, at: x.at })); },
    listOrgMembers(orgId) {
      return [...(orgMembers.get(orgId) ?? new Map()).entries()].map(([userId, m]) => ({ userId, role: m.role })).sort((a, b) => a.userId.localeCompare(b.userId));
    },
    setOrgMemberRole(orgId, userId, role) {
      const m = orgMembers.get(orgId)?.get(userId);
      if (m) m.role = role;
    },
    addOrgMemberAtomic({ orgId, actor, target, role, at }) {
      const org = organizations.get(orgId);
      if (!org) return { ok: false, reason: 'not_found' };
      if (org.status !== 'approved') return { ok: false, reason: 'org_not_approved' };
      const actorRole = orgMembers.get(orgId)?.get(actor)?.role;
      if (actorRole !== 'owner' && actorRole !== 'admin') return { ok: false, reason: 'forbidden' };
      if (actorRole === 'admin' && role !== 'member') return { ok: false, reason: 'forbidden' };
      if (!accounts.has(target)) return { ok: false, reason: 'unknown_user' };
      if ([...orgPurgeOperations.values()].some((operation) => operation.orgId === orgId && operation.targetUserId === target && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state))) return { ok: false, reason: 'purge_in_progress' };
      if (!addOrgMembership(orgId, target, role, at)) return { ok: false, reason: 'already_member' };
      adminActions.push({ orgId, actor, action: 'member_add', target, detail: role, at });
      return { ok: true };
    },
    changeOrgMemberRoleAtomic({ orgId, actor, target, role, at }) {
      const members = orgMembers.get(orgId);
      if (!organizations.has(orgId)) return { ok: false, reason: 'not_found' };
      const actorRole = members?.get(actor)?.role;
      const current = members?.get(target)?.role;
      if (actorRole !== 'owner') return { ok: false, reason: 'forbidden' };
      if (!current) return { ok: false, reason: 'not_found' };
      if ([...orgPurgeOperations.values()].some((operation) => operation.orgId === orgId && operation.targetUserId === target && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state))) return { ok: false, reason: 'purge_in_progress' };
      if (current === 'owner' && role !== 'owner' && [...members.values()].filter((m) => m.role === 'owner').length <= 1) {
        return { ok: false, reason: 'last_owner' };
      }
      members.get(target).role = role;
      adminActions.push({ orgId, actor, action: 'role_change', target, detail: current + '->' + role, at });
      return { ok: true, current };
    },
    removeOrgMemberAtomic({ orgId, actor, target, action, at }) {
      const members = orgMembers.get(orgId);
      if (!organizations.has(orgId)) return { ok: false, reason: 'not_found' };
      const actorRole = members?.get(actor)?.role;
      const targetRole = members?.get(target)?.role;
      if (!targetRole) return { ok: false, reason: 'not_found' };
      if (action === 'member_leave') {
        if (actor !== target || !actorRole) return { ok: false, reason: 'not_found' };
      } else if (actorRole !== 'owner' && !(actorRole === 'admin' && targetRole === 'member')) {
        return { ok: false, reason: 'forbidden' };
      }
      if (targetRole === 'owner' && [...members.values()].filter((m) => m.role === 'owner').length <= 1) {
        return { ok: false, reason: 'last_owner' };
      }
      if ([...rooms.values()].some((room) => room.orgId === orgId && room.owner === target)) {
        return { ok: false, reason: 'owns_rooms' };
      }
      for (const room of rooms.values()) if (room.orgId === orgId) { room.members.delete(target); room.admins.delete(target); }
      members.delete(target);
      adminActions.push({ orgId, actor, action, target, detail: targetRole, at });
      return { ok: true, role: targetRole };
    },
    createOrgPurgeOperation({ orgId, actor, target, action, operationId, at }) {
      const members = orgMembers.get(orgId);
      if (!organizations.has(orgId)) return { ok: false, reason: 'not_found' };
      const actorRole = members?.get(actor)?.role;
      const targetRole = members?.get(target)?.role;
      if (!targetRole) return { ok: false, reason: 'not_found' };
      if (action === 'member_leave') {
        if (actor !== target || !actorRole) return { ok: false, reason: 'not_found' };
      } else if (action !== 'member_remove' || (actorRole !== 'owner' && !(actorRole === 'admin' && targetRole === 'member'))) {
        return { ok: false, reason: 'forbidden' };
      }
      if (targetRole === 'owner' && [...members.values()].filter((m) => m.role === 'owner').length <= 1) return { ok: false, reason: 'last_owner' };
      if ([...rooms.values()].some((room) => room.orgId === orgId && room.owner === target)) return { ok: false, reason: 'owns_rooms' };
      const existing = orgPurgeOperations.get(operationId);
      if (existing) {
        if (existing.orgId !== orgId || existing.targetUserId !== target || existing.actorUserId !== actor || existing.action !== action) return { ok: false, reason: 'operation_conflict' };
        return { ok: true, duplicate: true, operationId, state: existing.state, roomIds: [...existing.roomIds] };
      }
      const active = [...orgPurgeOperations.values()].find((operation) => operation.orgId === orgId && operation.targetUserId === target && ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (active) {
        if (active.actorUserId !== actor || active.action !== action) return { ok: false, reason: 'operation_in_progress' };
        return { ok: true, duplicate: true, operationId: active.operationId, state: active.state, roomIds: [...active.roomIds] };
      }
      const linkedOrgIds = new Set([...orgLinks.values()]
        .filter((link) => link.status === 'active' && (link.orgA === orgId || link.orgB === orgId))
        .map((link) => link.orgA === orgId ? link.orgB : link.orgA)
        .filter((linkedOrgId) => organizations.get(linkedOrgId)?.status === 'approved'));
      const roomIds = [...rooms.entries()].filter(([, room]) => {
        if (!room.members.has(target)) return false;
        if (room.orgId === orgId) return true;
        if (!linkedOrgIds.has(room.orgId)) return false;
        if (orgMembers.get(room.orgId)?.has(target)) return false;
        const hasOtherGrant = [...orgMembers.entries()].some(([otherOrgId, members]) =>
          otherOrgId !== orgId && members.has(target) && [...orgLinks.values()].some((link) =>
            link.status === 'active' &&
            ((link.orgA === otherOrgId && link.orgB === room.orgId) ||
             (link.orgB === otherOrgId && link.orgA === room.orgId))));
        return !hasOtherGrant;
      }).map(([roomId]) => roomId).sort();
      if (roomIds.some((roomId) => rooms.get(roomId)?.owner === target)) return { ok: false, reason: 'owns_rooms' };
      const deviceAcks = new Map();
      for (const [deviceKey, device] of devices) {
        if (device.userId === target) deviceAcks.set(deviceKey, { deviceId: device.deviceId, state: 'pending', attempts: 0, lastDeliveredAt: null, cleanupFetchedAt: null, completedAt: null });
      }
      orgPurgeOperations.set(operationId, { operationId, orgId, targetUserId: target, actorUserId: actor, action, state: 'awaiting_mls', roomIds, createdAt: at, updatedAt: at, completedAt: null, deviceAcks });
      return { ok: true, duplicate: false, operationId, state: 'awaiting_mls', roomIds, deviceCount: deviceAcks.size };
    },
    listInitiatedOrgPurges(actor) {
      return [...orgPurgeOperations.values()]
        .filter((operation) => operation.actorUserId === actor && operation.state === 'awaiting_mls')
        .sort((a, b) => a.createdAt - b.createdAt || a.operationId.localeCompare(b.operationId))
        .map((operation) => ({
          operationId: operation.operationId, orgId: operation.orgId,
          targetUserId: operation.targetUserId, action: operation.action,
          state: operation.state, roomIds: [...operation.roomIds],
          coordinatorRoomIds: operation.action === 'member_leave' && operation.targetUserId === actor
            ? [...operation.roomIds]
            : operation.roomIds.filter((roomId) => {
                const room = rooms.get(roomId);
                return room?.members.has(actor)
                  && (room.owner === actor || (room.capabilities.get(actor) ?? []).includes('remove_members'));
              }),
          createdAt: operation.createdAt,
        }));
    },
    listDelegatedOrgPurges(actor) {
      const result = [];
      for (const operation of orgPurgeOperations.values()) {
        if (operation.state !== 'awaiting_mls' || operation.actorUserId === actor || operation.targetUserId === actor) continue;
        const eligibleRoomIds = operation.roomIds.filter((roomId) => {
          const room = rooms.get(roomId);
          if (!room || !room.members.has(actor)) return false;
          return room.owner === actor || (room.capabilities.get(actor) ?? []).includes('remove_members');
        });
        if (eligibleRoomIds.length) {
          result.push({
            operationId: operation.operationId, orgId: operation.orgId,
            targetUserId: operation.targetUserId, action: operation.action,
            state: operation.state, roomIds: [...operation.roomIds],
            coordinatorRoomIds: eligibleRoomIds, createdAt: operation.createdAt,
          });
        }
      }
      return result.sort((a, b) => a.createdAt - b.createdAt || a.operationId.localeCompare(b.operationId));
    },
    advanceOrgPurgeAfterMls({ operationId, actor, at }) {
      const operation = orgPurgeOperations.get(operationId);
      if (!operation) return { ok: false, reason: 'not_found' };
      if (operation.actorUserId !== actor) {
        const delegated = operation.roomIds.some((roomId) => {
          const room = rooms.get(roomId);
          return room?.members.has(actor)
            && (room.owner === actor || (room.capabilities.get(actor) ?? []).includes('remove_members'));
        });
        if (!delegated) return { ok: false, reason: 'forbidden' };
      }
      if (operation.state === 'awaiting_device_purge' || operation.state === 'completed') return { ok: true, duplicate: true, state: operation.state, targetUserId: operation.targetUserId, orgId: operation.orgId };
      if (operation.state !== 'awaiting_mls') return { ok: false, reason: 'not_ready' };
      for (const roomId of operation.roomIds) {
        const commits = mlsCommits.filter((item) =>
          item.roomId === roomId &&
          ((item.changes?.adds ?? []).includes(operation.targetUserId) ||
           (item.changes?.removes ?? []).includes(operation.targetUserId)));
        const latestCommit = commits[commits.length - 1];
        const room = rooms.get(roomId);
        if (!latestCommit || !(latestCommit.changes?.removes ?? []).includes(operation.targetUserId) || room?.members.has(operation.targetUserId)) {
          return { ok: false, reason: 'mls_commits_incomplete' };
        }
      }
      for (const [roomId, room] of rooms) {
        if ((room.orgId === operation.orgId || operation.roomIds.includes(roomId)) && room.members.has(operation.targetUserId)) {
          return { ok: false, reason: 'mls_membership_still_present' };
        }
      }
      for (const roomId of operation.roomIds) {
        const room = rooms.get(roomId);
        room?.members.delete(operation.targetUserId);
        room?.admins.delete(operation.targetUserId);
      }
      orgMembers.get(operation.orgId)?.delete(operation.targetUserId);
      adminActions.push({ orgId: operation.orgId, actor, action: operation.action, target: operation.targetUserId, detail: 'MLS commits verified; device purge started', at });
      const pendingDevices = [...operation.deviceAcks.values()].filter((item) => item.state === 'pending').length;
      operation.state = pendingDevices === 0 ? 'completed' : 'awaiting_device_purge';
      operation.completedAt = pendingDevices === 0 ? at : null;
      operation.updatedAt = at;
      return { ok: true, duplicate: false, state: operation.state, pendingDevices, roomIds: [...operation.roomIds], targetUserId: operation.targetUserId, orgId: operation.orgId };
    },
    listPendingOrgPurgesForDevice(deviceKey, at) {
      const result = [];
      for (const operation of orgPurgeOperations.values()) {
        const ack = operation.deviceAcks.get(deviceKey);
        if (operation.state !== 'awaiting_device_purge' || !ack || ack.state !== 'pending') continue;
        ack.attempts += 1;
        ack.lastDeliveredAt = at;
        result.push({ operationId: operation.operationId, orgId: operation.orgId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt });
      }
      return result.sort((a, b) => a.createdAt - b.createdAt || a.operationId.localeCompare(b.operationId));
    },
    listPendingOrgPurgeCleanupAssignments(deviceKey) {
      if (!devices.get(deviceKey)?.revoked) return [];
      const result = [];
      for (const operation of orgPurgeOperations.values()) {
        const ack = operation.deviceAcks.get(deviceKey);
        if (operation.state !== 'awaiting_device_purge' || !ack || ack.state !== 'pending') continue;
        result.push({ operationId: operation.operationId, orgId: operation.orgId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt });
      }
      return result.sort((a, b) => a.createdAt - b.createdAt || a.operationId.localeCompare(b.operationId));
    },
    getPendingOrgPurgeForDevice({ operationId, deviceKey, at }) {
      const operation = orgPurgeOperations.get(operationId);
      const ack = operation?.deviceAcks.get(deviceKey);
      if (!devices.get(deviceKey)?.revoked || !operation || operation.state !== 'awaiting_device_purge' || !ack || ack.state !== 'pending') return null;
      ack.attempts += 1;
      ack.lastDeliveredAt = at;
      ack.cleanupFetchedAt ??= at;
      return { operationId: operation.operationId, orgId: operation.orgId, action: operation.action, state: operation.state, roomIds: [...operation.roomIds], createdAt: operation.createdAt };
    },
    issueOrgPurgeCleanupChallenge({ keyId, operationId, purpose, challengeHash, nonce, issuedAt, expiresAt }) {
      let identity = null;
      for (const value of cleanupSigningKeys.values()) if (value.keyId === keyId) { identity = value; break; }
      if (!identity) return null;
      if (!devices.get(identity.deviceKey)?.revoked) return null;
      for (const [hash, item] of cleanupChallenges) if (item.expiresAt < issuedAt - 24 * 60 * 60_000) cleanupChallenges.delete(hash);
      const operation = operationId === '' ? null : orgPurgeOperations.get(operationId);
      const ack = operation?.deviceAcks.get(identity.deviceKey);
      const allowed = purpose === 'list' && operationId === ''
        ? true
        : purpose === 'fetch'
          ? !!operation && operation.state === 'awaiting_device_purge' && ack?.state === 'pending'
          : purpose === 'ack'
            ? !!operation && ((operation.state === 'awaiting_device_purge' && ack?.state === 'pending' && ack.cleanupFetchedAt !== null && ack.cleanupFetchedAt !== undefined) || (operation.state === 'awaiting_device_purge' && ack?.state === 'completed') || (operation.state === 'completed' && ack?.state === 'completed'))
            : false;
      if (!allowed) return null;
      const challenge = { keyId, deviceKey: identity.deviceKey, operationId: operationId || '', purpose, nonce, issuedAt, expiresAt, consumedAt: null };
      cleanupChallenges.set(challengeHash, challenge);
      return { keyId, deviceKey: identity.deviceKey, operationId, purpose, nonce, issuedAt, expiresAt };
    },
    consumeOrgPurgeCleanupChallenge({ challengeHash, at }) {
      const challenge = cleanupChallenges.get(challengeHash);
      if (!challenge || challenge.consumedAt !== null || challenge.expiresAt < at) return null;
      challenge.consumedAt = at;
      return { keyId: challenge.keyId, deviceKey: challenge.deviceKey, operationId: challenge.operationId, purpose: challenge.purpose, nonce: challenge.nonce, issuedAt: challenge.issuedAt, expiresAt: challenge.expiresAt };
    },
    acknowledgeOrgPurgeForDevice({ operationId, deviceKey, at, requireRevoked = false }) {
      if (requireRevoked && !devices.get(deviceKey)?.revoked) return { ok: false, reason: 'not_found' };
      const operation = orgPurgeOperations.get(operationId);
      const ack = operation?.deviceAcks.get(deviceKey);
      if (!operation || !ack) return { ok: false, reason: 'not_found' };
      if (ack.state === 'completed') {
        if (operation.state === 'completed') {
          for (const [key, device] of devices.entries()) {
            if (device.userId !== operation.targetUserId) continue;
            inbox.set(key, (inbox.get(key) ?? []).filter((entry) => entry.stream !== 'to_device'));
          }
        }
        return { ok: true, duplicate: true, completed: operation.state === 'completed' };
      }
      if (operation.state !== 'awaiting_device_purge') return { ok: false, reason: 'not_ready' };
      ack.state = 'completed';
      ack.completedAt = at;
      const pending = [...operation.deviceAcks.values()].filter((item) => item.state === 'pending').length;
      if (pending === 0) {
        operation.state = 'completed';
        operation.completedAt = at;
        operation.updatedAt = at;
        // Remove opaque queued payloads so an offline device cannot replay
        // them after the purge barrier is lifted.
        for (const [key, device] of devices.entries()) {
          if (device.userId !== operation.targetUserId) continue;
          inbox.set(key, (inbox.get(key) ?? []).filter((entry) => entry.stream !== 'to_device'));
        }
        return { ok: true, duplicate: false, completed: true };
      }
      return { ok: true, duplicate: false, completed: false };
    },
    countOrgOwners(orgId) {
      let n = 0;
      for (const m of (orgMembers.get(orgId) ?? new Map()).values()) if (m.role === 'owner') n += 1;
      return n;
    },
    countOwnedRoomsInOrg(orgId, userId) {
      let n = 0;
      for (const r of rooms.values()) if (r.orgId === orgId && r.owner === userId) n += 1;
      return n;
    },
    removeOrgMember(orgId, userId, at = Date.now()) {
      for (const [roomId, r] of rooms) {
        if (r.orgId !== orgId) continue;
        for (const [callId, call] of calls) {
          if (call.roomId !== roomId || (call.callerId !== userId && call.calleeId !== userId) ||
              !['ringing', 'connecting'].includes(call.state)) continue;
          call.state = 'ended';
          call.endedAt = at;
          activeCallParticipants.delete(call.callerId);
          activeCallParticipants.delete(call.calleeId);
          callSignals.delete(callId);
        }
        r.members.delete(userId);
        r.admins.delete(userId);
      }
      orgMembers.get(orgId)?.delete(userId);
    },
    purgeRejectedOrgRequests(cutoffMs) {
      const keys = [];
      for (const [id, r] of orgRequests) {
        if (r.status === 'rejected' && r.decidedAt <= cutoffMs) {
          for (const [docId, d] of orgRequestDocs) if (d.requestId === id) { keys.push(d.objectKey); orgRequestDocs.delete(docId); }
          orgRequests.delete(id);
        }
      }
      for (let i = orgRequestLog.length - 1; i >= 0; i--) if (!orgRequests.has(orgRequestLog[i].requestId)) orgRequestLog.splice(i, 1);
      return keys;
    },
    orgSettings(orgId) {
      const s = orgSettingsMap.get(orgId);
      return s ? { ...s } : { maxGroupMembers: null, channelsEnabled: true, fileQuotaBytes: null };
    },
    setOrgSetting({ orgId, field, value, actor, at }) {
      const cur = { maxGroupMembers: null, channelsEnabled: true, fileQuotaBytes: null, ...(orgSettingsMap.get(orgId) ?? {}) };
      const old = cur[field];
      cur[field] = value;
      orgSettingsMap.set(orgId, cur);
      orgSettingsLog.push({ orgId, actor, field, old, new: value, at });
    },
    setOrgSettingAtomic({ orgId, field, value, actor, at }) {
      const org = organizations.get(orgId);
      if (!org) return { ok: false, reason: 'not_found' };
      if (org.status !== 'approved') return { ok: false, reason: 'org_not_approved' };
      const role = orgMembers.get(orgId)?.get(actor)?.role;
      if (role !== 'owner' && role !== 'admin') return { ok: false, reason: 'forbidden' };
      const cur = { maxGroupMembers: null, channelsEnabled: true, fileQuotaBytes: null, ...(orgSettingsMap.get(orgId) ?? {}) };
      const old = cur[field];
      cur[field] = value;
      orgSettingsMap.set(orgId, cur);
      orgSettingsLog.push({ orgId, actor, field, old, new: value, at });
      adminActions.push({ orgId, actor, action: 'setting_change', target: field, detail: JSON.stringify(value), at });
      return { ok: true };
    },
    listOrgSettingsLog(orgId) {
      return orgSettingsLog.filter((e) => e.orgId === orgId).map((e) => ({ actor: e.actor, field: e.field, old: e.old, new: e.new, at: e.at }));
    },
    bytesForOrg(orgId) {
      let n = 0;
      for (const f of files.values()) { const r = rooms.get(f.roomId); if (r && r.orgId === orgId) n += f.size; }
      return n;
    },
    createOrgLink({ linkId, proposingOrg, otherOrg, proposedBy, createdAt }) {
      const a = proposingOrg < otherOrg ? proposingOrg : otherOrg;
      const b = proposingOrg < otherOrg ? otherOrg : proposingOrg;
      for (const l of [...orgLinks.values()]) {
        if (l.orgA === a && l.orgB === b) {
          if (l.status !== 'revoked') return false;
          orgLinks.delete(l.linkId);
        }
      }
      orgLinks.set(linkId, { linkId, orgA: a, orgB: b, status: 'proposed', proposingOrg, proposedBy, decidedBy: null, createdAt, decidedAt: null });
      return true;
    },
    getOrgLink(linkId) {
      const l = orgLinks.get(linkId);
      return l ? { linkId: l.linkId, orgA: l.orgA, orgB: l.orgB, status: l.status, proposingOrg: l.proposingOrg } : null;
    },
    setOrgLinkStatus({ linkId, status, decidedBy, decidedAt }) {
      const l = orgLinks.get(linkId);
      l.status = status; l.decidedBy = decidedBy; l.decidedAt = decidedAt;
    },
    transitionOrgLinkStatus({ linkId, fromStatus, status, decidedBy, decidedAt }) {
      const l = orgLinks.get(linkId);
      if (!l || l.status !== fromStatus) return false;
      l.status = status;
      l.decidedBy = decidedBy;
      l.decidedAt = decidedAt;
      return true;
    },
    activeLinkBetween(x, y) {
      const a = x < y ? x : y;
      const b = x < y ? y : x;
      for (const l of orgLinks.values()) if (l.orgA === a && l.orgB === b && l.status === 'active') return true;
      return false;
    },
    orgLinksFor(orgId) {
      return [...orgLinks.values()].filter((l) => l.orgA === orgId || l.orgB === orgId).map((l) => ({ linkId: l.linkId, orgA: l.orgA, orgB: l.orgB, status: l.status, proposingOrg: l.proposingOrg }));
    },
    removeCrossOrgMemberships(orgX, orgY) {
      const inOrg = (org, u) => orgMembers.get(org)?.has(u) ?? false;
      for (const r of rooms.values()) {
        if (r.orgId !== orgX && r.orgId !== orgY) continue;
        const other = r.orgId === orgX ? orgY : orgX;
        for (const u of [...r.members]) if (inOrg(other, u) && !inOrg(r.orgId, u)) { r.members.delete(u); r.admins.delete(u); }
      }
    },
    revokeOrgLink({ linkId, fromStatus, actor, at }) {
      const link = orgLinks.get(linkId);
      if (!link || link.status !== fromStatus) return false;
      link.status = 'revoked';
      link.decidedBy = actor;
      link.decidedAt = at;
      const orgA = link.orgA;
      const orgB = link.orgB;
      const inOrg = (org, userId) => orgMembers.get(org)?.has(userId) ?? false;
      for (const room of rooms.values()) {
        if (room.orgId !== orgA && room.orgId !== orgB) continue;
        const other = room.orgId === orgA ? orgB : orgA;
        for (const userId of [...room.members]) {
          if (inOrg(other, userId) && !inOrg(room.orgId, userId)) {
            room.members.delete(userId);
            room.admins.delete(userId);
          }
        }
        for (const userId of [...room.joinRequests.keys()]) {
          if (inOrg(other, userId) && !inOrg(room.orgId, userId)) room.joinRequests.delete(userId);
        }
      }
      adminActions.push(
        { orgId: orgA, actor, action: 'link_revoke', target: orgB, detail: linkId, at },
        { orgId: orgB, actor, action: 'link_revoke', target: orgA, detail: linkId, at },
      );
      return true;
    },
    logAdminAction({ orgId, actor, action, target, detail, at }) {
      adminActions.push({ orgId: orgId ?? null, actor, action, target: target ?? null, detail: detail ?? null, at });
    },
    listAdminActions(orgId) {
      return adminActions.filter((a) => a.orgId === (orgId ?? null)).map((a) => ({ actor: a.actor, action: a.action, target: a.target, detail: a.detail, at: a.at }));
    },
    removePlatformRole(userId) { platformRoles.delete(userId); },
    listPlatformRoles() { return [...platformRoles.entries()].map(([userId, role]) => ({ userId, role })).sort((x, y) => x.userId.localeCompare(y.userId)); },
    // Только для тестов: задать ник уже созданному аккаунту (по HTTP этот метод недоступен).
    setNicknameForTests(userId, nickname) {
      const p = profiles.get(userId) ?? { email: `${userId.replace(/[^a-z0-9]/gi, '')}@test.invalid`, emailVerified: true, nickname: '', createdAt: Date.now() };
      p.nickname = nickname;
      profiles.set(userId, p);
    },
    revokeDevice(dk, at = Date.now()) {
      const d = devices.get(dk);
      const terminatedCalls = [];
      if (d) {
        d.revoked = true;
        for (const call of calls.values()) {
          if (!['ringing', 'connecting'].includes(call.state)) continue;
          const isBoundCaller = call.callerId === d.userId && call.callerDeviceId === d.deviceId;
          const isBoundCallee = call.calleeId === d.userId && call.calleeDeviceId === d.deviceId;
          if (!isBoundCaller && !isBoundCallee) continue;
          call.state = 'ended';
          call.endedAt = at;
          activeCallParticipants.delete(call.callerId);
          activeCallParticipants.delete(call.calleeId);
          callSignals.delete(call.callId);
          terminatedCalls.push(publicCall(call));
        }
        for (let i = mlsPackages.length - 1; i >= 0; i--) {
          if (mlsPackages[i].userId === d.userId && mlsPackages[i].deviceId === d.deviceId) mlsPackages.splice(i, 1);
        }
        for (const [claimKey, claim] of mlsPackageClaims) {
          const [targetUserId] = JSON.parse(claimKey);
          if (targetUserId === d.userId) claim.packages = claim.packages.filter((item) => item.deviceId !== d.deviceId);
        }
        for (let i = mlsWelcomes.length - 1; i >= 0; i--) {
          if (mlsWelcomes[i].userId === d.userId && mlsWelcomes[i].deviceId === d.deviceId && mlsWelcomes[i].ackedAt === null) {
            mlsWelcomes.splice(i, 1);
          }
        }
      }
      deviceKeys.delete(dk);
      oneTimeKeys.delete(dk);
      inbox.delete(dk);
      pushTokens.delete(dk);
      return terminatedCalls;
    },
    issueSession(dk, nowMs, accessTtlMs, refreshTtlMs) {
      const accessToken = randomBytes(16).toString('hex');
      const refreshToken = randomBytes(16).toString('hex');
      const accessExpiresAt = nowMs + accessTtlMs;
      const refreshExpiresAt = nowMs + refreshTtlMs;
      tokens.set(keyed('token', accessToken), { deviceKey: dk, expiresAt: accessExpiresAt });
      refreshes.set(keyed('refresh', refreshToken), { deviceKey: dk, expiresAt: refreshExpiresAt, usedAt: null });
      return { accessToken, accessExpiresAt, refreshToken, refreshExpiresAt };
    },
    deviceKeyForToken: (raw, nowMs) => {
      const t = tokens.get(keyed('token', raw));
      return t && t.expiresAt > nowMs ? t.deviceKey : null;
    },
    accessTokenState: (raw, nowMs) => {
      const t = tokens.get(keyed('token', raw));
      if (!t) return 'unknown';
      return t.expiresAt > nowMs ? 'valid' : 'expired';
    },
    consumeRefreshToken: (raw, nowMs) => {
      const t = refreshes.get(keyed('refresh', raw));
      if (!t) return { state: 'unknown' };
      if (t.usedAt !== null) return { state: 'reused', deviceKey: t.deviceKey };
      if (t.expiresAt <= nowMs) return { state: 'expired' };
      t.usedAt = nowMs;
      return { state: 'ok', deviceKey: t.deviceKey };
    },
    endSession: (dk) => {
      for (const [h, t] of tokens) if (t.deviceKey === dk) tokens.delete(h);
      for (const [h, t] of refreshes) if (t.deviceKey === dk) refreshes.delete(h);
    },
    tokenHashes: () => [...tokens.keys()],
    // ---- защита входа (D7): счётчики пары, адреса и логина ----
    throttledLogin({ pairKey, sourceKey, loginKey, now: nowMs, verify, policy, notify }) {
      const r = decideLogin({
        pair: throttle.get(pairKey), source: throttle.get(sourceKey), login: throttle.get(loginKey),
        nowMs, verify, notify, policy,
      });
      throttle.set(pairKey, r.pair);
      throttle.set(sourceKey, r.source);
      throttle.set(loginKey, r.login);
      return { status: r.status, retryAt: r.retryAt, notify: r.notify };
    },

    // ---- запросы подтверждения входа с нового устройства ----
    createApproval(row, { max, now: nowMs }) {
      const pending = [...approvals.values()].filter((a) => a.userId === row.userId && a.status === 'pending' && nowMs < a.expiresAt).length;
      if (pending >= max) return false;
      approvals.set(row.id, { ...row });
      return true;
    },
    listPendingApprovals(userId, nowMs) {
      return [...approvals.values()]
        .filter((a) => a.userId === userId && a.status === 'pending' && nowMs < a.expiresAt)
        .map((a) => ({ id: a.id, label: a.label, platform: a.platform, createdAt: a.createdAt, expiresAt: a.expiresAt }));
    },
    readApprovalForClaim(id, pollHash, nowMs) {
      const a = approvals.get(id);
      if (!a || a.pollHash !== pollHash || a.status === 'consumed') return { status: 'unknown' };
      if (a.status === 'denied') return { status: 'denied' };
      if (a.status === 'pending' && nowMs >= a.expiresAt) a.status = 'expired';
      if (a.status === 'expired') return { status: 'expired' };
      if (a.status === 'pending') return { status: 'pending' };
      return { status: 'approved', userId: a.userId, deviceId: a.deviceId, label: a.label };
    },
    consumeApproval(id) {
      const a = approvals.get(id);
      if (!a || a.status !== 'approved') return false;
      a.status = 'consumed';
      return true;
    },
    decideApproval(id, userId, action, { now: nowMs, codeMatches, max }) {
      const a = approvals.get(id);
      if (!a || a.userId !== userId || a.status !== 'pending' || nowMs >= a.expiresAt) return { status: 'unknown' };
      if (action === 'deny') {
        a.status = 'denied';
        return { status: 'denied', label: a.label };
      }
      if (!codeMatches(a.codeHash)) {
        a.attempts += 1;
        const denied = a.attempts >= max;
        if (denied) a.status = 'denied';
        return { status: 'wrong', denied, label: a.label };
      }
      a.status = 'approved';
      return { status: 'approved', label: a.label };
    },
    setPasswordHash(userId, passwordHash) {
      if (accounts.has(userId)) accounts.set(userId, passwordHash);
    },

    // ---- состояние восстановления (то же поведение, что в PostgreSQL) ----
    recoveryGet(userId) {
      const cur = recovery.get(userId);
      return cur ? structuredClone(cur) : freshRecovery();
    },
    recoveryUpdate(userId, change) {
      if (!accounts.has(userId)) return change(freshRecovery()).result;
      const cur = recovery.get(userId);
      const { next, result } = change(cur ? structuredClone(cur) : freshRecovery());
      recovery.set(userId, structuredClone(next));
      return result;
    },

    async recoveryUpdateWithOutbox(userId, change, enqueue) {
      if (!accounts.has(userId)) return change(freshRecovery()).result;
      const cur = recovery.get(userId);
      const { next, result } = change(cur ? structuredClone(cur) : freshRecovery());
      recovery.set(userId, structuredClone(next));
      try {
        if (enqueue) await enqueue(null, result);
      } catch (error) {
        if (cur) recovery.set(userId, cur); else recovery.delete(userId);
        throw error;
      }
      return result;
    },
    async recoveryCancelWithOutbox(userId, passwordHash, change, enqueue) {
      if (!accounts.has(userId)) return change(freshRecovery()).result;
      const oldPassword = accounts.get(userId);
      const oldRecovery = recovery.get(userId);
      const oldCancel = recoveryCancels.get(userId);
      const { next, result } = change(oldRecovery ? structuredClone(oldRecovery) : freshRecovery());
      if (passwordHash) accounts.set(userId, passwordHash);
      recovery.set(userId, structuredClone(next));
      recoveryCancels.delete(userId);
      try {
        if (enqueue) await enqueue(null, result);
      } catch (error) {
        accounts.set(userId, oldPassword);
        if (oldRecovery) recovery.set(userId, oldRecovery); else recovery.delete(userId);
        if (oldCancel) recoveryCancels.set(userId, oldCancel);
        throw error;
      }
      return result;
    },
    async recoveryCompleteWithOutbox(userId, passwordHash, change, cancelCodeHash, enqueue) {
      if (!accounts.has(userId)) throw new Error('recovery account not found');
      const oldPassword = accounts.get(userId);
      const oldRecovery = recovery.get(userId);
      const oldCancel = recoveryCancels.get(userId);
      const { next, result } = change(oldRecovery ? structuredClone(oldRecovery) : freshRecovery());
      accounts.set(userId, passwordHash);
      recovery.set(userId, structuredClone(next));
      recoveryCancels.set(userId, { codeHash: cancelCodeHash, expiresAt: result });
      try {
        if (enqueue) await enqueue(null, result);
      } catch (error) {
        accounts.set(userId, oldPassword);
        if (oldRecovery) recovery.set(userId, oldRecovery); else recovery.delete(userId);
        if (oldCancel) recoveryCancels.set(userId, oldCancel); else recoveryCancels.delete(userId);
        throw error;
      }
      return result;
    },

    recoveryHashes() {
      return Object.fromEntries([...recovery]
        .filter(([, r]) => r.reqCodeHash)
        .map(([u, r]) => [u, { status: r.reqStatus, codeHash: r.reqCodeHash }]));
    },

    // ---- ключи устройств и одноразовые ключи ----
    putDeviceKeys(deviceKey, keys) {
      deviceKeys.set(deviceKey, structuredClone(keys));
    },
    queryDeviceKeys(userId) {
      const out = {};
      for (const [dk, keys] of deviceKeys) {
        const d = devices.get(dk);
        if (d && !d.revoked && d.userId === userId) out[d.deviceId] = structuredClone(keys);
      }
      return out;
    },
    queryDeviceKeysForUser(requesterId, targetUserId) {
      if (requesterId !== targetUserId) {
        const senderOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(requesterId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const recipientOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(targetUserId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const allowed = senderOrgs.some((senderOrg) => recipientOrgs.some((recipientOrg) =>
          senderOrg === recipientOrg || [...orgLinks.values()].some((link) =>
            link.status === 'active' && (
              (link.orgA === senderOrg && link.orgB === recipientOrg)
              || (link.orgB === senderOrg && link.orgA === recipientOrg)
            ))));
        if (!allowed) return null;
      }
      const out = {};
      for (const [dk, keys] of deviceKeys) {
        const d = devices.get(dk);
        if (d && !d.revoked && d.userId === targetUserId) out[d.deviceId] = structuredClone(keys);
      }
      return out;
    },
    addOneTimeKeys(deviceKey, keys) {
      if (!oneTimeKeys.has(deviceKey)) oneTimeKeys.set(deviceKey, new Map());
      const pool = oneTimeKeys.get(deviceKey);
      for (const [name, value] of Object.entries(keys)) if (!pool.has(name)) pool.set(name, structuredClone(value));
    },
    countOneTimeKeys(deviceKey, prefix) {
      return [...(oneTimeKeys.get(deviceKey)?.keys() ?? [])].filter((n) => n.startsWith(prefix)).length;
    },
    claimOneTimeKey(deviceKey, requesterId, targetUserId) {
      const device = devices.get(deviceKey);
      if (!device || device.revoked || device.userId !== targetUserId) return null;
      if (requesterId !== targetUserId) {
        const senderOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(requesterId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const recipientOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(targetUserId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const allowed = senderOrgs.some((senderOrg) => recipientOrgs.some((recipientOrg) =>
          senderOrg === recipientOrg || [...orgLinks.values()].some((link) =>
            link.status === 'active' && (
              (link.orgA === senderOrg && link.orgB === recipientOrg)
              || (link.orgB === senderOrg && link.orgA === recipientOrg)
            ))));
        if (!allowed) return null;
      }
      const pool = oneTimeKeys.get(deviceKey);
      if (!pool || pool.size === 0) return null;
      const [name, value] = pool.entries().next().value;
      pool.delete(name);
      return { [name]: value };
    },

    // ---- очередь доставки: события с номером и сроком хранения ----
    enqueue(deviceKey, stream, body, dedupeKey, expiresAt) {
      const q = inbox.get(deviceKey) ?? [];
      const kept = dedupeKey == null ? q : q.filter((e) => !(e.stream === stream && e.dedupeKey === dedupeKey));
      kept.push({ id: ++counters.inboxSeq, expiresAt, stream, dedupeKey: dedupeKey ?? null, body: structuredClone(body) });
      inbox.set(deviceKey, kept);
    },
    enqueueToDevice(deviceKey, body, dedupeKey, expiresAt, nowMs, maxPending, senderUserId, recipientUserId) {
      if (!accounts.has(recipientUserId)) return { ok: false, reason: 'recipient_not_found' };
      const device = devices.get(deviceKey);
      if (!device || device.revoked) return { ok: false, reason: 'device_revoked' };
      if (device.userId !== recipientUserId) return { ok: false, reason: 'device_mismatch' };
      if (senderUserId !== recipientUserId) {
        const senderOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(senderUserId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const recipientOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(recipientUserId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const allowed = senderOrgs.some((senderOrg) => recipientOrgs.some((recipientOrg) =>
          senderOrg === recipientOrg || [...orgLinks.values()].some((link) =>
            link.status === 'active' && (
              (link.orgA === senderOrg && link.orgB === recipientOrg)
              || (link.orgB === senderOrg && link.orgA === recipientOrg)
            ))));
        if (!allowed) return { ok: false, reason: 'not_authorized' };
      }
      const userDeviceKeys = [...devices.entries()]
        .filter(([, entry]) => entry.userId === recipientUserId && !entry.revoked)
        .map(([key]) => key);
      let userQueueCount = 0;
      for (const key of userDeviceKeys) {
        const alive = (inbox.get(key) ?? []).filter((entry) => entry.expiresAt > nowMs);
        inbox.set(key, alive);
        userQueueCount += alive.filter((entry) => entry.stream === 'to_device').length;
      }
      const kept = inbox.get(deviceKey) ?? [];
      const existing = kept.find((e) => e.stream === 'to_device' && e.dedupeKey === dedupeKey);
      if (!existing && userQueueCount >= maxPending) {
        inbox.set(deviceKey, kept);
        return { ok: false, reason: 'queue_full' };
      }
      const entry = {
        id: ++counters.inboxSeq,
        expiresAt,
        stream: 'to_device',
        dedupeKey,
        body: structuredClone(body),
      };
      if (existing) Object.assign(existing, entry);
      else kept.push(entry);
      inbox.set(deviceKey, kept);
      return { ok: true };
    },
    deliveredMax(deviceKey, stream) {
      return delivered.get(`${deviceKey}|${stream}`) ?? 0;
    },
    markDelivered(deviceKey, stream, id) {
      const k = `${deviceKey}|${stream}`;
      delivered.set(k, Math.max(delivered.get(k) ?? 0, id));
    },
    drainQueue(deviceKey, acked, signalAcked, nowMs) {
      const alive = (inbox.get(deviceKey) ?? []).filter((e) =>
        e.expiresAt > nowMs && (e.stream === 'to_device' ? e.id > acked : e.id > signalAcked));
      inbox.set(deviceKey, alive);
      return alive.map((e) => ({ id: e.id, stream: e.stream, dedupeKey: e.dedupeKey, body: structuredClone(e.body) }));
    },
    recordSend(senderKey, type, txn, nowMs, windowMs = 7 * 24 * 60 * 60 * 1000) {
      const k = `${senderKey}|${type}|${txn}`;
      const prev = sends.get(k);
      if (prev !== undefined && nowMs - prev < windowMs) return false;
      sends.set(k, nowMs);
      return true;
    },
    releaseSend(senderKey, type, txn) {
      sends.delete(`${senderKey}|${type}|${txn}`);
    },

    // ---- беседы ----
    createRoom(roomId, owner, memberIds, opts = {}) {
      if (rooms.has(roomId)) return false;
      const orgId = opts.orgId ?? DEFAULT_ORG_ID;
      const org = organizations.get(orgId);
      if (!org || org.status !== 'approved') return { status: 'org_not_approved' };
      const members = [...new Set(memberIds)];
      for (const userId of [...new Set([owner, ...members])].sort()) {
        const pendingPurge = [...orgPurgeOperations.values()].some((operation) =>
          operation.orgId === orgId &&
          operation.targetUserId === userId &&
          ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
        if (pendingPurge) return { status: 'org_purge_pending', userId };
      }
      for (const userId of [...members].sort()) {
        const direct = orgMembers.get(orgId)?.has(userId) ?? false;
        const linked = !direct && [...orgLinks.values()].some((link) => {
          if (link.status !== 'active') return false;
          const memberOrg = link.orgA === orgId ? link.orgB : link.orgB === orgId ? link.orgA : null;
          return memberOrg !== null
            && organizations.get(memberOrg)?.status === 'approved'
            && (orgMembers.get(memberOrg)?.has(userId) ?? false);
        });
        if (!direct && !linked) return { status: 'org_not_member', userId };
      }
      rooms.set(roomId, {
        owner, orgId, admins: new Set(), members: new Set(members),
        joinedSeq: new Map(members.map((m) => [m, counters.eventSeq])), events: [],
        capabilities: new Map(members.map((m) => [m, [...DEFAULT_MEMBER_CAPABILITIES]])),
        name: opts.name ?? null,
      kind: opts.kind ?? 'group', visibility: 'private', readUpTo: new Map(members.map((m) => [m, 0])),
        joinPolicy: 'approval', joinRequests: new Map(), invites: new Map(),
        description: '', backgroundColor: null, avatarAssetId: null, coverAssetId: null, backgroundAssetId: null, assets: new Map(),
      });
      return true;
    },
    getRoom(roomId) {
      const r = rooms.get(roomId);
      if (!r) return null;
      return { owner: r.owner, admins: [...r.admins], members: [...r.members], joinedSeq: Object.fromEntries(r.joinedSeq), capabilities: Object.fromEntries(r.capabilities), name: r.name, visibility: r.visibility, readUpTo: Object.fromEntries(r.readUpTo), joinPolicy: r.joinPolicy, description: r.description, backgroundColor: r.backgroundColor, avatarAssetId: r.avatarAssetId, coverAssetId: r.coverAssetId, backgroundAssetId: r.backgroundAssetId };
    },
    transferRoomOwner(roomId, newOwner) {
      const r = rooms.get(roomId);
      if (!r || !r.members.has(newOwner)) return { ok: false, reason: 'not_member' };
      const pendingPurge = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === r.orgId &&
        operation.targetUserId === newOwner &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (pendingPurge) return { ok: false, reason: 'purge_in_progress' };
      const previous = r.owner;
      r.owner = newOwner;
      r.admins.delete(newOwner);
      r.admins.delete(previous);
      return { ok: true };
    },
    channelNameTaken(name, exceptRoomId) {
      const key = channelNameKey(name);
      for (const [roomId, r] of rooms) {
        if (roomId !== exceptRoomId && r.kind === 'channel' && r.name && channelNameKey(r.name) === key) return true;
      }
      return false;
    },
    // Комнаты, где пользователь участник (G1, этап 0.7.3): без чужих комнат.
    roomsOfUser(userId) {
      const out = [];
      for (const [roomId, r] of rooms.entries()) {
        if (![...r.members].includes(userId)) continue;
        out.push({ roomId, orgId: r.orgId ?? 'org-default', kind: r.kind, name: r.name ?? null, owner: r.owner, isAdmin: [...r.admins].includes(userId) });
      }
      return out.sort((a, b) => (a.roomId < b.roomId ? -1 : a.roomId > b.roomId ? 1 : 0));
    },
    roomKind(roomId) {
      return rooms.get(roomId)?.kind ?? null;
    },
    setRoomName(roomId, name) {
      const r = rooms.get(roomId);
      if (!r) return false;
      r.name = name;
      return true;
    },

    joinPublicRoomOpen({ roomId, userId, maxMembers }) {
      const r = rooms.get(roomId);
      if (!r) return { status: 'not_found' };
      if (r.visibility !== 'public') return { status: 'not_public' };
      if (r.joinPolicy !== 'open') return { status: 'not_open' };
      if (r.members.has(userId)) return { status: 'already_member' };
      const roomOrg = organizations.get(r.orgId);
      if (!roomOrg || roomOrg.status !== 'approved') return { status: 'org_not_approved' };
      const pendingPurge = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === r.orgId &&
        operation.targetUserId === userId &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (pendingPurge) return { status: 'org_purge_pending' };

      let allowed = orgMembers.get(r.orgId)?.has(userId) ?? false;
      if (!allowed) {
        for (const [memberOrgId, members] of orgMembers) {
          if (!members.has(userId) || organizations.get(memberOrgId)?.status !== 'approved') continue;
          for (const link of orgLinks.values()) {
            if (link.status === 'active'
              && ((link.orgA === memberOrgId && link.orgB === r.orgId)
                || (link.orgB === memberOrgId && link.orgA === r.orgId))) {
              allowed = true;
              break;
            }
          }
          if (allowed) break;
        }
      }
      if (!allowed) return { status: 'org_not_member' };
      if (r.kind !== 'channel' && Number.isFinite(maxMembers) && r.members.size >= maxMembers) {
        return { status: 'full' };
      }
      r.members.add(userId);
      r.joinedSeq.set(userId, counters.eventSeq);
      r.capabilities.set(userId, [...DEFAULT_MEMBER_CAPABILITIES]);
      r.readUpTo.set(userId, 0);
      return { status: 'joined', members: [...r.members] };
    },
    addRoomMember(roomId, userId) {
      const r = rooms.get(roomId);
      if (!r || r.members.has(userId)) return false;
      const org = organizations.get(r.orgId);
      if (!org || org.status !== 'approved') return { status: 'org_not_approved' };
      const pendingPurge = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === r.orgId &&
        operation.targetUserId === userId &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (pendingPurge) return { status: 'org_purge_pending' };
      const direct = orgMembers.get(r.orgId)?.has(userId) ?? false;
      const linked = !direct && [...orgLinks.values()].some((link) => {
        if (link.status !== 'active') return false;
        const memberOrg = link.orgA === r.orgId ? link.orgB : link.orgB === r.orgId ? link.orgA : null;
        return memberOrg !== null
          && organizations.get(memberOrg)?.status === 'approved'
          && (orgMembers.get(memberOrg)?.has(userId) ?? false);
      });
      if (!direct && !linked) return { status: 'org_not_member' };
      r.members.add(userId);
      r.joinedSeq.set(userId, counters.eventSeq);
      r.capabilities.set(userId, [...DEFAULT_MEMBER_CAPABILITIES]);
      r.readUpTo.set(userId, 0);
      return true;
    },
    setRoomAdmin(roomId, userId, isAdmin) {
      const r = rooms.get(roomId);
      if (!r) return;
      if (isAdmin) {
        r.admins.add(userId);
        r.capabilities.set(userId, [...new Set([...(r.capabilities.get(userId) ?? []), ...DEFAULT_ADMIN_CAPABILITIES])]);
      } else {
        r.admins.delete(userId);
        r.capabilities.set(userId, [...DEFAULT_MEMBER_CAPABILITIES]);
      }
    },
    setRoomCapabilities(roomId, userId, list) {
      const r = rooms.get(roomId);
      if (!r) return;
      r.capabilities.set(userId, [...list]);
    },
    removeRoomMember(roomId, userId, at = Date.now()) {
      const r = rooms.get(roomId);
      if (!r) return;
      for (const [callId, call] of calls) {
        if (call.roomId !== roomId || (call.callerId !== userId && call.calleeId !== userId) ||
            !['ringing', 'connecting'].includes(call.state)) continue;
        call.state = 'ended';
        call.endedAt = at;
        activeCallParticipants.delete(call.callerId);
        activeCallParticipants.delete(call.calleeId);
        callSignals.delete(callId);
      }
      r.members.delete(userId);
      r.admins.delete(userId);
      r.joinedSeq.delete(userId); // при повторном добавлении история начинается заново
      r.capabilities.delete(userId);
      r.readUpTo.delete(userId);
    },
    setRoomAppearance(roomId, patch) {
      const r = rooms.get(roomId);
      if (!r) return;
      for (const key of ['description', 'backgroundColor', 'avatarAssetId', 'coverAssetId', 'backgroundAssetId']) {
        if (patch[key] !== undefined) r[key] = patch[key];
      }
    },
    addRoomAsset(roomId, asset) {
      const r = rooms.get(roomId);
      if (r) r.assets.set(asset.assetId, asset);
    },
    getRoomAsset(roomId, assetId) {
      return rooms.get(roomId)?.assets.get(assetId) ?? null;
    },
    deleteRoomAsset(roomId, assetId) {
      const r = rooms.get(roomId);
      if (!r || !r.assets.delete(assetId)) return false;
      for (const key of ['avatarAssetId', 'coverAssetId', 'backgroundAssetId']) {
        if (r[key] === assetId) r[key] = null;
      }
      return true;
    },
    listRoomStickers(roomId) {
      const r = rooms.get(roomId);
      if (!r) return [];
      return [...r.assets.values()].filter((a) => a.kind === 'sticker').map((a) => ({ assetId: a.assetId, shortcode: a.shortcode, encrypted: a.encrypted }));
    },
    listRoomAssets(roomId) {
      const r = rooms.get(roomId);
      if (!r) return [];
      return [...r.assets.values()].map(({ data, ...rest }) => rest);
    },
    replaceRoomAsset(roomId, assetId, patch) {
      const a = rooms.get(roomId)?.assets.get(assetId);
      if (!a) return false;
      Object.assign(a, { contentType: patch.contentType, encrypted: patch.encrypted, data: patch.data, size: patch.data.length });
      return true;
    },
    mlsAvailableCount(userId, deviceId, nowMs) {
      const active = [...devices.values()].some((device) => device.userId === userId && device.deviceId === deviceId && !device.revoked);
      if (!active) return 0;
      return mlsPackages.filter((p) => p.userId === userId && p.deviceId === deviceId && p.consumedAt === null && !p.lastResort && p.createdAt >= nowMs - MLS_REGULAR_MAX_AGE_MS).length;
    },
    mlsStoreLastResort(userId, deviceId, bytes, createdAt) {
      const active = [...devices.values()].some((device) => device.userId === userId && device.deviceId === deviceId && !device.revoked);
      if (!active) return false;
      for (let i = mlsPackages.length - 1; i >= 0; i--) {
        const p = mlsPackages[i];
        if (p.userId === userId && p.deviceId === deviceId && p.lastResort) mlsPackages.splice(i, 1);
      }
      mlsPackages.push({ id: mlsPackages.length + 1, userId, deviceId, package: Buffer.from(bytes), createdAt, consumedAt: null, lastResort: true });
      return true;
    },
    mlsStoreKeyPackages(userId, deviceId, packages, createdAt, maxUnused) {
      const active = [...devices.values()].some((device) => device.userId === userId && device.deviceId === deviceId && !device.revoked);
      if (!active) return { ok: false, reason: 'device_revoked' };
      const current = mlsPackages.filter((item) => item.userId === userId && item.deviceId === deviceId
        && item.consumedAt === null && !item.lastResort && item.createdAt >= createdAt - MLS_REGULAR_MAX_AGE_MS).length;
      if (current + packages.length > maxUnused) return { ok: false, reason: 'package_limit' };
      for (const bytes of packages) {
        mlsPackages.push({ id: mlsPackages.length + 1, userId, deviceId, package: Buffer.from(bytes), createdAt, consumedAt: null });
      }
      return { ok: true };
    },
    mlsClaimKeyPackages(targetUserId, requesterUserId, requesterDeviceId, claimId, roomId, nowMs) {
      const hasOrgAccess = (userId, orgId) => {
        if (orgMembers.get(orgId)?.has(userId)) return true;
        return [...orgLinks.values()].some((link) => {
          if (link.status !== 'active') return false;
          const memberOrg = link.orgA === orgId ? link.orgB : link.orgB === orgId ? link.orgA : null;
          return memberOrg !== null
            && organizations.get(memberOrg)?.status === 'approved'
            && (orgMembers.get(memberOrg)?.has(userId) ?? false);
        });
      };
      if (roomId) {
        const room = rooms.get(roomId);
        if (!room) return { ok: false, reason: 'room_not_found' };
        if (organizations.get(room.orgId)?.status !== 'approved') return { ok: false, reason: 'org_not_approved' };
        if (!hasOrgAccess(requesterUserId, room.orgId) || !hasOrgAccess(targetUserId, room.orgId)) {
          return { ok: false, reason: 'not_authorized' };
        }
        if (!room.members.has(requesterUserId)
          || (requesterUserId !== room.owner && !room.capabilities.get(requesterUserId)?.includes('invite_members'))) {
          return { ok: false, reason: 'invite_capability_required' };
        }
      } else if (requesterUserId !== targetUserId) {
        const requesterOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(requesterUserId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const targetOrgs = [...orgMembers.entries()]
          .filter(([orgId, members]) => members.has(targetUserId) && organizations.get(orgId)?.status === 'approved')
          .map(([orgId]) => orgId);
        const shared = requesterOrgs.some((a) => targetOrgs.some((b) =>
          a === b || [...orgLinks.values()].some((link) =>
            link.status === 'active' && ((link.orgA === a && link.orgB === b) || (link.orgB === a && link.orgA === b)))));
        if (!shared) return { ok: false, reason: 'not_authorized' };
      }
      const activeDeviceIds = new Set([...devices.values()]
        .filter((device) => device.userId === targetUserId && !device.revoked)
        .map((device) => device.deviceId));
      const claimKey = JSON.stringify([targetUserId, requesterUserId, requesterDeviceId, claimId]);
      const previous = mlsPackageClaims.get(claimKey);
      if (previous) {
        if (previous.state === 'released') return { ok: false, reason: 'claim_released' };
        if (previous.state === 'committed') return { ok: false, reason: 'claim_committed' };
        if (roomId && previous.roomId && previous.roomId !== roomId) return { ok: false, reason: 'claim_room_mismatch' };
        if (roomId && !previous.roomId) previous.roomId = roomId;
        return { ok: true, packages: previous.packages.filter((item) => activeDeviceIds.has(item.deviceId)).map((item) => ({
          deviceId: item.deviceId, packageId: item.packageId, package: Buffer.from(item.package),
        })) };
      }
      const out = [];
      const targetDeviceIds = [...new Set(mlsPackages.filter((p) => p.userId === targetUserId && activeDeviceIds.has(p.deviceId) && p.consumedAt === null).map((p) => p.deviceId))].sort();
      for (const deviceId of targetDeviceIds) {
        const next = mlsPackages.find((p) => p.userId === targetUserId && p.deviceId === deviceId && p.consumedAt === null && !p.lastResort && p.createdAt >= nowMs - MLS_REGULAR_MAX_AGE_MS);
        if (next) { next.consumedAt = nowMs; out.push({ deviceId, packageId: next.id, package: Buffer.from(next.package) }); continue; }
        const fallback = [...mlsPackages].reverse().find((p) => p.userId === targetUserId && p.deviceId === deviceId && p.lastResort && p.createdAt >= nowMs - MLS_LAST_RESORT_MAX_AGE_MS);
        if (fallback) out.push({ deviceId, packageId: fallback.id, package: Buffer.from(fallback.package) });
      }
      mlsPackageClaims.set(claimKey, { roomId: roomId ?? null, state: 'reserved', packages: out.map((item) => ({
        deviceId: item.deviceId, packageId: item.packageId, package: Buffer.from(item.package),
      })) });
      return { ok: true, packages: out };
    },
    mlsReleaseKeyPackageClaim(requesterUserId, requesterDeviceId, claimId) {
      const matches = [...mlsPackageClaims.entries()].filter(([key]) => {
        const [target, requester, device, id] = JSON.parse(key);
        return requester === requesterUserId && device === requesterDeviceId && id === claimId;
      });
      if (matches.length === 0) return { ok: true, released: false };
      if (matches.length > 1) return { ok: false, reason: 'claim_ambiguous' };
      const [key, claim] = matches[0];
      if (claim.state === 'committed') return { ok: false, reason: 'claim_committed' };
      if (claim.state === 'released') return { ok: true, released: true };
      for (const item of claim.packages) {
        const pack = mlsPackages.find((p) => p.id === item.packageId);
        if (pack && !pack.lastResort) pack.consumedAt = null;
      }
      claim.state = 'released';
      mlsPackageClaims.set(key, claim);
      return { ok: true, released: true };
    },

    ping() {
      return true;
    },
    createInvite(roomId, invite) {
      const r = rooms.get(roomId);
      if (r) r.invites.set(invite.inviteId, invite);
    },
    listInvites(roomId) {
      const r = rooms.get(roomId);
      if (!r) return [];
      return [...r.invites.values()].map(({ tokenHash, ...rest }) => rest);
    },
    revokeInvite(roomId, inviteId) {
      const inv = rooms.get(roomId)?.invites.get(inviteId);
      if (!inv) return false;
      inv.revoked = true;
      return true;
    },
    findInviteByTokenHash(tokenHash) {
      for (const [roomId, r] of rooms) {
        for (const inv of r.invites.values()) {
          if (inv.tokenHash === tokenHash) return { ...inv, roomId };
        }
      }
      return null;
    },
    useInvite(inviteId, nowMs) {
      for (const r of rooms.values()) {
        const inv = r.invites.get(inviteId);
        if (!inv) continue;
        if (inv.revoked || nowMs >= inv.expiresAt || (inv.maxUses !== null && inv.uses >= inv.maxUses)) return false;
        inv.uses += 1;
        return true;
      }
      return false;
    },
    hasJoinRequest(roomId, userId) {
      return !!rooms.get(roomId)?.joinRequests.has(userId);
    },
    createJoinRequest(roomId, userId, nowMs) {
      const r = rooms.get(roomId);
      if (!r || r.joinRequests.has(userId)) return false;
      r.joinRequests.set(userId, nowMs);
      return true;
    },
    listJoinRequests(roomId) {
      const r = rooms.get(roomId);
      return r ? [...r.joinRequests].map(([userId, created]) => ({ userId, created_at: created })) : [];
    },
    deleteJoinRequest(roomId, userId) {
      const r = rooms.get(roomId);
      return !!r && r.joinRequests.delete(userId);
    },
    clearJoinRequests(roomId) {
      const r = rooms.get(roomId);
      if (r) r.joinRequests.clear();
    },
    searchPublicRooms(query, limit) {
      const needle = query.toLowerCase();
      const found = [];
      for (const [roomId, r] of rooms) {
        if (r.visibility !== 'public' || !r.name || !r.name.toLowerCase().includes(needle)) continue;
        found.push({ roomId, orgId: r.orgId ?? null, name: r.name, join_policy: r.joinPolicy, members: r.members.size });
      }
      return found.sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit);
    },
    setRoomSettings(roomId, settings) {
      const r = rooms.get(roomId);
      if (!r) return;
      if (settings.name !== undefined) r.name = settings.name;
      if (settings.visibility !== undefined) r.visibility = settings.visibility;
      if (settings.joinPolicy !== undefined) r.joinPolicy = settings.joinPolicy;
    },
    setReadUpTo(roomId, userId, seq) {
      const r = rooms.get(roomId);
      if (!r) return;
      r.readUpTo.set(userId, Math.max(r.readUpTo.get(userId) ?? 0, seq));
    },
    roomLastSeq(roomId) {
      const r = rooms.get(roomId);
      return r && r.events.length ? r.events[r.events.length - 1].seq : 0;
    },
    findRoomEvent(roomId, seq) {
      const r = rooms.get(roomId);
      const e = r?.events.find((x) => x.seq === seq);
      return e ? { seq: e.seq, sender: e.sender, type: e.type, content: structuredClone(e.content ?? null), origin_ts: e.origin_server_ts } : null;
    },
    redactRoomEvent(roomId, seq, actor, nowMs) {
      const r = rooms.get(roomId);
      if (!r) return false;
      const targetId = `$${seq}`;
      for (const e of r.events) {
        const isTarget = e.seq === seq;
        const isReplacement = e.type === 'm.room.encrypted.replace' && e.content?.replaces === targetId;
        if (isTarget || isReplacement) {
          e.type = 'm.room.redacted';
          e.content = { redacted_by: actor, redacted_at: nowMs };
        }
      }
      return true;
    },
    appendRoomEvent(roomId, sender, type, content, nowMs, afterAppend = null) {
      const r = rooms.get(roomId);
      if (!r) return { state: 'room_not_found' };
      const roomOrg = organizations.get(r.orgId);
      if (!roomOrg || roomOrg.status !== 'approved') return { state: 'org_not_approved' };
      if ([...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === r.orgId &&
        operation.targetUserId === sender &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state))) {
        return { state: 'org_purge_pending' };
      }
      const direct = orgMembers.get(r.orgId)?.has(sender) ?? false;
      const linked = !direct && [...orgLinks.values()].some((link) => {
        if (link.status !== 'active') return false;
        const memberOrg = link.orgA === r.orgId ? link.orgB : link.orgB === r.orgId ? link.orgA : null;
        return memberOrg !== null
          && organizations.get(memberOrg)?.status === 'approved'
          && (orgMembers.get(memberOrg)?.has(sender) ?? false);
      });
      if (!direct && !linked) return { state: 'org_not_member' };
      if (!r.members.has(sender)) return { state: 'not_member' };
      const seq = ++counters.eventSeq;
      r.events.push({ event_id: `$${seq}`, seq, room_id: roomId, sender, origin_server_ts: nowMs, type, content: structuredClone(content ?? null) });
      if (type === 'm.room.encrypted') {
        for (const recipientId of r.members) {
          if (recipientId === sender) continue;
          notifications.push({
            id: randomUUID(), recipientId, type: 'room_message', title: 'New message',
            body: 'A room has a new message', createdAt: nowMs, readAt: null,
            mention: false, target: { type: 'room', id: roomId }, sourceEventSeq: seq,
          });
        }
      }
      if (afterAppend) return Promise.resolve(afterAppend(null, { seq, roomId, eventId: `$${seq}` })).then(() => seq);
      return seq;
    },
    roomEventRows(roomId, sinceSeq) {
      const r = rooms.get(roomId);
      return (r ? r.events : []).filter((e) => e.seq > sinceSeq).map((e) => structuredClone(e));
    },
    notificationList(userId, { filter = 'all', cursor = null, limit = 30 } = {}) {
      const canAccess = (n) => canAccessNotificationRoom(userId, n.target.id, n.sourceEventSeq);
      const unreadCount = notifications.filter((n) => n.recipientId === userId && n.readAt === null && canAccess(n)).length;
      const rows = notifications.filter((n) => n.recipientId === userId && canAccess(n)
        && (filter === 'all' || (filter === 'unread' && n.readAt === null) || (filter === 'mentions' && n.mention))
        && (!cursor || n.createdAt < Date.parse(cursor.createdAt)
          || (n.createdAt === Date.parse(cursor.createdAt) && n.id < cursor.id)))
        .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit).map((n) => ({
        id: n.id, type: n.type, title: n.title, body: n.body,
        createdAt: new Date(n.createdAt).toISOString(), readAt: n.readAt === null ? null : new Date(n.readAt).toISOString(),
        mention: n.mention, target: structuredClone(n.target), display: { icon: 'message' },
      }));
      return { items, hasMore, unreadCount };
    },
    notificationUnreadCount(userId) {
      return notifications.filter((n) => n.recipientId === userId && n.readAt === null
        && canAccessNotificationRoom(userId, n.target.id)).length;
    },
    notificationMarkRead(userId, notificationId, nowMs) {
      const item = notifications.find((n) => n.recipientId === userId && n.id === notificationId
        && canAccessNotificationRoom(userId, n.target.id));
      if (!item) return null;
      item.readAt ??= nowMs;
      return new Date(item.readAt).toISOString();
    },

    /** Всё, что сервер хранит по беседам и очереди. Нужно тестам: проверить, что открытого текста нет. */
    snapshot() {
      return {
        rooms: Object.fromEntries([...rooms].map(([k, v]) => [k, structuredClone(v.events)])),
        inbox: Object.fromEntries([...inbox].map(([k, v]) => [k, structuredClone(v)])),
        deviceKeys: Object.fromEntries([...deviceKeys].map(([k, v]) => [k, structuredClone(v)])),
      };
    },

    // ---- телефон аккаунта (D5) ----
    phoneGet(userId) {
      const cur = phones.get(userId);
      return cur ? structuredClone(cur) : freshPhone();
    },
    phoneUpdate(userId, change) {
      if (!accounts.has(userId)) return change(freshPhone()).result;
      const cur = phones.get(userId);
      const { next, result } = change(cur ? structuredClone(cur) : freshPhone());
      phones.set(userId, structuredClone(next));
      return result;
    },
    mlsGroupEpoch(roomId) {
      return mlsGroups.get(roomId) ?? 0;
    },
    mlsCommitOperation(roomId, senderId, deviceId, clientOperationId, requestFingerprint) {
      const key = JSON.stringify([roomId, senderId, deviceId, clientOperationId]);
      const previous = mlsCommitOperations.get(key);
      if (!previous) return null;
      if (previous.requestFingerprint !== requestFingerprint) return { ok: false, reason: 'operation_id_reused' };
      return { ok: true, epoch: previous.epoch, replayed: true };
    },
    /** Применяет коммит и idempotency receipt одним синхронным шагом. */
    mlsGroupEpoch(roomId) {
      return mlsGroups.get(roomId) ?? 0;
    },
    mlsApplyCommit(roomId, baseEpoch, { senderId, deviceId, clientOperationId, requestFingerprint, keyPackageClaimId, joinRequestUserId, commit, welcomes, changes = { adds: [], removes: [] } }, nowMs) {
      const operationKey = clientOperationId ? JSON.stringify([roomId, senderId, deviceId, clientOperationId]) : null;
      if (operationKey) {
        const previous = mlsCommitOperations.get(operationKey);
        if (previous) {
          if (previous.requestFingerprint !== requestFingerprint) return { ok: false, reason: 'operation_id_reused', epoch: previous.epoch };
          return { ok: true, epoch: previous.epoch, replayed: true };
        }
      }
      const current = mlsGroups.get(roomId) ?? 0;
      if (current !== baseEpoch) return { ok: false, reason: 'epoch_outdated', epoch: current };
      const room = rooms.get(roomId);
      if (!room) return { ok: false, reason: 'room_not_found', epoch: current };
      const senderDeviceActive = [...devices.values()].some((entry) =>
        entry.userId === senderId && entry.deviceId === deviceId && !entry.revoked);
      if (!senderDeviceActive) return { ok: false, reason: 'sender_device_revoked', epoch: current };
      for (const welcome of welcomes ?? []) {
        const welcomeDeviceActive = [...devices.values()].some((entry) =>
          entry.userId === welcome.userId && entry.deviceId === welcome.deviceId && !entry.revoked);
        if (!welcomeDeviceActive) return { ok: false, reason: 'welcome_device_revoked', epoch: current };
      }
      if ((changes.adds ?? []).length > 0) {
        const roomOrg = organizations.get(room.orgId);
        if (!roomOrg || roomOrg.status !== 'approved') return { ok: false, reason: 'org_not_approved', epoch: current };
        for (const targetUserId of [...changes.adds].sort()) {
          const pendingPurge = [...orgPurgeOperations.values()].some((operation) =>
            operation.orgId === room.orgId &&
            operation.targetUserId === targetUserId &&
            ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
          if (pendingPurge) return { ok: false, reason: 'org_purge_pending', epoch: current };
          const direct = orgMembers.get(room.orgId)?.has(targetUserId) ?? false;
          const linked = !direct && [...orgLinks.values()].some((link) => {
            if (link.status !== 'active') return false;
            const memberOrg = link.orgA === room.orgId ? link.orgB : link.orgB === room.orgId ? link.orgA : null;
            return memberOrg !== null
              && organizations.get(memberOrg)?.status === 'approved'
              && (orgMembers.get(memberOrg)?.has(targetUserId) ?? false);
          });
          if (!direct && !linked) return { ok: false, reason: 'org_not_member', epoch: current };
        }
      }
      if (joinRequestUserId) {
        if (changes.adds?.length !== 1 || changes.adds[0] !== joinRequestUserId) return { ok: false, reason: 'join_request_mismatch', epoch: current };
        if (!room?.joinRequests.has(joinRequestUserId)) return { ok: false, reason: 'join_request_not_pending', epoch: current };
      }
      let reservedClaim = null;
      if (keyPackageClaimId) {
        const targetUserId = changes.adds?.length === 1 ? changes.adds[0] : null;
        if (!targetUserId) return { ok: false, reason: 'claim_mismatch', epoch: current };
        const claimKey = JSON.stringify([targetUserId, senderId, deviceId, keyPackageClaimId]);
        reservedClaim = mlsPackageClaims.get(claimKey);
        if (!reservedClaim) return { ok: false, reason: 'claim_missing', epoch: current };
        if (reservedClaim.roomId !== roomId) return { ok: false, reason: 'claim_room_mismatch', epoch: current };
        if (reservedClaim.state === 'released') return { ok: false, reason: 'claim_released', epoch: current };
        if (reservedClaim.state === 'committed') return { ok: false, reason: 'claim_committed', epoch: current };
        const claimedDevices = reservedClaim.packages.map((item) => item.deviceId).sort();
        const welcomeDevices = welcomes.filter((item) => item.userId === targetUserId).map((item) => item.deviceId).sort();
        if (JSON.stringify(claimedDevices) !== JSON.stringify(welcomeDevices)) return { ok: false, reason: 'claim_mismatch', epoch: current };
      }
      for (const deviceId of changes.removeDevices ?? []) {
        for (const r of deviceRemovals) if (r.roomId === roomId && r.deviceId === deviceId && r.doneAt === null) r.doneAt = nowMs;
      }
      for (const userId of changes.removes) {
        for (const [callId, call] of calls) {
          if (call.roomId !== roomId || (call.callerId !== userId && call.calleeId !== userId) ||
              !['ringing', 'connecting'].includes(call.state)) continue;
          call.state = 'ended';
          call.endedAt = nowMs;
          activeCallParticipants.delete(call.callerId);
          activeCallParticipants.delete(call.calleeId);
          callSignals.delete(callId);
        }
        if (room) { room.members.delete(userId); room.admins.delete(userId); room.joinedSeq.delete(userId); room.capabilities.delete(userId); room.readUpTo.delete(userId); }
      }
      for (const userId of changes.adds) {
        if (room && !room.members.has(userId)) { room.members.add(userId); room.joinedSeq.set(userId, counters.eventSeq); room.capabilities.set(userId, [...DEFAULT_MEMBER_CAPABILITIES]); room.readUpTo.set(userId, 0); }
      }
      const next = current + 1;
      mlsGroups.set(roomId, next);
      mlsCommits.push({ roomId, epoch: next, senderId, commit: Buffer.from(commit), changes: structuredClone({ adds: changes.adds ?? [], removes: changes.removes ?? [], removeDevices: changes.removeDevices ?? [] }), welcomeRecipients: welcomes.map((w) => ({ userId: w.userId, deviceId: w.deviceId })), createdAt: nowMs });
      for (const w of welcomes) {
        mlsWelcomes.push({ id: mlsWelcomes.length + 1, roomId, epoch: next, userId: w.userId, deviceId: w.deviceId, welcome: Buffer.from(w.welcome), createdAt: nowMs, ackedAt: null });
      }
      if (operationKey) mlsCommitOperations.set(operationKey, { requestFingerprint, epoch: next });
      if (reservedClaim) reservedClaim.state = 'committed';
      if (joinRequestUserId) room.joinRequests.delete(joinRequestUserId);
      return { ok: true, epoch: next, replayed: false };
    },
    mlsCommitsSince(roomId, since, limit) {
      return mlsCommits.filter((c) => c.roomId === roomId && c.epoch > since).sort((a, b) => a.epoch - b.epoch).slice(0, limit)
        .map((c) => ({ epoch: c.epoch, senderId: c.senderId, commit: Buffer.from(c.commit), changes: c.changes ? structuredClone(c.changes) : null, welcomeRecipients: c.welcomeRecipients ? structuredClone(c.welcomeRecipients) : null }));
    },
    mlsPendingWelcomes(userId, deviceId, scopeType, orgId = null) {
      const active = [...devices.values()].some((entry) => entry.userId === userId && entry.deviceId === deviceId && !entry.revoked);
      if (!active) return [];
      return mlsWelcomes.filter((w) => {
        if (w.userId !== userId || w.deviceId !== deviceId || w.ackedAt !== null) return false;
        const actualOrgId = rooms.get(w.roomId)?.orgId ?? null;
        if (scopeType === 'personal') return actualOrgId === null || actualOrgId === 'org-default';
        return scopeType === 'organization' && typeof orgId === 'string' && actualOrgId === orgId;
      }).map((w) => ({ id: w.id, roomId: w.roomId, epoch: w.epoch, welcome: Buffer.from(w.welcome) }));
    },
    mlsDropDevicePackages(userId, deviceId) {
      for (let i = mlsPackages.length - 1; i >= 0; i--) {
        const p = mlsPackages[i];
        if (p.userId === userId && p.deviceId === deviceId && p.consumedAt === null) mlsPackages.splice(i, 1);
      }
      for (let i = mlsWelcomes.length - 1; i >= 0; i--) {
        const w = mlsWelcomes[i];
        if (w.userId === userId && w.deviceId === deviceId && w.ackedAt === null) mlsWelcomes.splice(i, 1);
      }
    },
    mlsRecordDeviceRemovals(userId, deviceId, nowMs) {
      for (const [roomId, group] of mlsGroups) {
        const room = rooms.get(roomId);
        if (group > 0 && room && room.members.has(userId) && !deviceRemovals.some((r) => r.roomId === roomId && r.userId === userId && r.deviceId === deviceId)) {
          deviceRemovals.push({ roomId, userId, deviceId, createdAt: nowMs, doneAt: null });
        }
      }
    },
    findClientMessage(roomId, userId, clientId) {
      const hit = clientMessages.find((m) => m.roomId === roomId && m.userId === userId && m.clientId === clientId && m.seq !== null);
      return hit ? hit.seq : null;
    },
    appendClientMessageEvent(roomId, userId, clientId, sender, type, content, nowMs, afterAppend = null) {
      const hit = clientMessages.find((m) => m.roomId === roomId && m.userId === userId && m.clientId === clientId);
      if (hit?.seq !== null && hit) return { state: 'done', seq: hit.seq };
      if (hit) return { state: 'pending' };
      const seq = this.appendRoomEvent(roomId, sender, type, content, nowMs);
      if (seq && typeof seq === 'object') return seq;
      if (afterAppend) return Promise.resolve(seq).then(async (value) => {
        await afterAppend(null, { seq: value, roomId, eventId: `${value}` });
        clientMessages.push({ roomId, userId, clientId, seq: value });
        return { state: 'created', seq: value };
      });
      clientMessages.push({ roomId, userId, clientId, seq });
      return { state: 'created', seq };
    },
    reserveClientMessage(roomId, userId, clientId) {
      const hit = clientMessages.find((m) => m.roomId === roomId && m.userId === userId && m.clientId === clientId);
      if (!hit) {
        clientMessages.push({ roomId, userId, clientId, seq: null });
        return { state: 'new' };
      }
      if (hit.seq === null) return { state: 'pending' };
      return { state: 'done', seq: hit.seq };
    },
    completeClientMessage(roomId, userId, clientId, seq) {
      const hit = clientMessages.find((m) => m.roomId === roomId && m.userId === userId && m.clientId === clientId);
      if (hit) hit.seq = seq;
    },
    releaseClientMessage(roomId, userId, clientId) {
      const i = clientMessages.findIndex((m) => m.roomId === roomId && m.userId === userId && m.clientId === clientId && m.seq === null);
      if (i >= 0) clientMessages.splice(i, 1);
    },
mlsPendingRemovalsFor(userId) {
      return deviceRemovals.filter((r) => r.userId === userId && r.doneAt === null).map((r) => ({ roomId: r.roomId, deviceId: r.deviceId }));
    },
    mlsPendingRemovalDevices(roomId) {
      return deviceRemovals.filter((r) => r.roomId === roomId && r.doneAt === null).map((r) => r.deviceId);
    },
    mlsAckWelcome(id, userId, deviceId, nowMs, scopeType, orgId = null) {
      const active = [...devices.values()].some((entry) => entry.userId === userId && entry.deviceId === deviceId && !entry.revoked);
      if (!active) return false;
      const w = mlsWelcomes.find((x) => x.id === id && x.userId === userId && x.deviceId === deviceId && x.ackedAt === null);
      if (!w) return false;
      const actualOrgId = rooms.get(w.roomId)?.orgId ?? null;
      const scopeMatches = scopeType === 'personal'
        ? actualOrgId === null || actualOrgId === 'org-default'
        : scopeType === 'organization' && typeof orgId === 'string' && actualOrgId === orgId;
      if (!scopeMatches) return false;
      w.ackedAt = nowMs;
      return true;
    },
    phoneOwner(phone) {
      for (const [userId, p] of phones) if (p.phone === phone) return userId;
      return null;
    },
    verifiedPhoneOwner(phone) {
      for (const [userId, p] of phones) if (p.verified && p.phone === phone) return userId;
      return null;
    },

    // ---- лимиты запросов (окна времени) ----
    rateHit(key, nowMs, windowMs, limit) {
      const { next, allowed, retryAt } = applyHit(rates.get(key) ?? null, { nowMs, windowMs, limit });
      rates.set(key, next);
      return { allowed, retryAt };
    },

    // ---- Beta 1.0 media and workspace preferences ----
    profileAvatarSet(userId, fileId) {
      const profile = profiles.get(userId);
      if (!profile) return 'not_found';
      if (fileId !== null) {
        const file = files.get(fileId);
        if (!file || file.ownerId !== userId || file.kind !== 'avatar' ||
            file.status !== 'ready' || file.roomId != null || file.orgId != null) return 'invalid_file';
      }
      profile.avatarAssetId = fileId;
      return 'ok';
    },
    orgCoverSet(orgId, userId, fileId) {
      const org = organizations.get(orgId);
      if (!org || org.status !== 'approved') return 'not_found';
      const role = orgMembers.get(orgId)?.get(userId)?.role;
      if (!['owner', 'admin'].includes(role)) return 'forbidden';
      const pending = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === orgId && operation.targetUserId === userId &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (pending) return 'forbidden';
      if (fileId !== null) {
        const file = files.get(fileId);
        if (!file || file.ownerId !== userId || file.orgId !== orgId ||
            file.roomId != null || file.kind !== 'org_cover' || file.status !== 'ready') return 'invalid_file';
      }
      org.coverAssetId = fileId;
      return 'ok';
    },
    workspacePreferencesGet(userId) {
      const value = workspacePreferences.get(userId);
      return value ? structuredClone(value) : {
        moduleOrder: ['messages', 'organization', 'profile', 'system_status'],
        hiddenModuleIds: [], updatedAt: 0,
      };
    },
    workspacePreferencesSet(userId, moduleOrder, hiddenModuleIds, updatedAt) {
      workspacePreferences.set(userId, { moduleOrder: [...moduleOrder], hiddenModuleIds: [...hiddenModuleIds], updatedAt });
      return this.workspacePreferencesGet(userId);
    },
    projectCreate({ projectId, orgId, actorId, title, summary, status, startAt, dueAt, updatedAt }) {
      const org = organizations.get(orgId);
      const role = orgMembers.get(orgId)?.get(actorId)?.role;
      const pending = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === orgId && operation.targetUserId === actorId &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (!org || org.status !== 'approved') return { ok: false, reason: 'not_found' };
      if (!['owner', 'admin'].includes(role) || pending) return { ok: false, reason: 'forbidden' };
      const project = { projectId, orgId, title, summary, status, startAt, dueAt, updatedAt };
      projects.set(projectId, project);
      return { ok: true, project: structuredClone(project) };
    },
    projectLinkRoom({ roomId, projectId, actorId, linkedAt }) {
      const room = rooms.get(roomId);
      const project = projects.get(projectId);
      if (!project) return 'project_not_found';
      const role = orgMembers.get(project.orgId)?.get(actorId)?.role;
      const org = organizations.get(project.orgId);
      const pending = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === project.orgId && operation.targetUserId === actorId &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      if (!org || org.status !== 'approved' || !['owner', 'admin'].includes(role) || pending) return 'forbidden';
      if (!room || !room.members.has(actorId) || this.orgPurgeForRoom(roomId, actorId)) return 'not_member';
      if (room.owner !== actorId && !room.admins.has(actorId)) return 'forbidden';
      const roomOrg = organizations.get(room.orgId ?? DEFAULT_ORG_ID);
      if (!roomOrg || roomOrg.status !== 'approved' || !orgMembers.get(room.orgId ?? DEFAULT_ORG_ID)?.has(actorId)) return 'not_member';
      roomProjects.set(roomId, { projectId, linkedAt });
      return 'ok';
    },
    projectGetForRoom(roomId, userId) {
      const room = rooms.get(roomId);
      const link = roomProjects.get(roomId);
      if (!room || !room.members.has(userId) || this.orgPurgeForRoom(roomId, userId) || !link) return null;
      return this.projectGetForUser(link.projectId, userId);
    },

    projectGetForUser(projectId, userId) {
      const project = projects.get(projectId);
      if (!project || project.status === 'deleted') return null;
      const org = organizations.get(project.orgId);
      if (!org || org.status !== 'approved') return null;
      const directMember = orgMembers.get(project.orgId)?.has(userId) ?? false;
      const linkedMember = [...orgMembers.entries()].some(([userOrgId, members]) =>
        members.has(userId) && organizations.get(userOrgId)?.status === 'approved' && this.activeLinkBetween(userOrgId, project.orgId));
      if (!directMember && !linkedMember) return null;
      const pending = [...orgPurgeOperations.values()].some((operation) =>
        operation.orgId === project.orgId && operation.targetUserId === userId &&
        ['awaiting_mls', 'awaiting_device_purge'].includes(operation.state));
      return pending ? null : structuredClone(project);
    },
    callCreate({ callId, roomId, callerId, callerDeviceId, clientCallId, createdAt, expiresAt }) {
      const device = devices.get(`${callerId}|${callerDeviceId}`);
      if (!device || device.revoked) return { ok: false, reason: 'inactive_device' };
      for (const [activeCallId, activeCall] of calls) {
        if (['ringing', 'connecting'].includes(activeCall.state) && activeCall.expiresAt <= createdAt) this.callExpire(activeCallId, createdAt);
      }
      const replay = [...calls.values()].find((call) => call.callerId === callerId && call.clientCallId === clientCallId);
      if (replay) {
        if (replay.roomId !== roomId) return { ok: false, reason: 'idempotency_conflict' };
        if (replay.callerDeviceId !== callerDeviceId) return { ok: false, reason: 'device_mismatch' };
        if (!this.callGetForUser(replay.callId, callerId, callerDeviceId)) return { ok: false, reason: 'not_member' };
        return { ok: true, replayed: true, call: publicCall(replay) };
      }
      const room = rooms.get(roomId);
      if (!room || room.members.size !== 2 || !room.members.has(callerId)) return { ok: false, reason: 'not_direct_room' };
      const calleeId = [...room.members].find((id) => id !== callerId);
      if (!calleeId || this.orgPurgeForRoom(roomId, callerId) || this.orgPurgeForRoom(roomId, calleeId)) return { ok: false, reason: 'not_member' };
      if (activeCallParticipants.has(callerId) || activeCallParticipants.has(calleeId)) return { ok: false, reason: 'busy' };
      const call = { callId, roomId, callerId, calleeId, callerDeviceId, calleeDeviceId: null, clientCallId, media: 'audio', state: 'ringing', createdAt, expiresAt, endedAt: null };
      calls.set(callId, call);
      activeCallParticipants.set(callerId, callId);
      activeCallParticipants.set(calleeId, callId);
      return { ok: true, replayed: false, call: publicCall(call) };
    },
    callExpire(callId, at) {
      const call = calls.get(callId);
      if (!call || !['ringing', 'connecting'].includes(call.state) || call.expiresAt > at) return null;
      call.expiredFromState = call.state;
      call.state = 'expired';
      call.endedAt = at;
      activeCallParticipants.delete(call.callerId);
      activeCallParticipants.delete(call.calleeId);
      callSignals.delete(callId);
      return publicCall(call);
    },
    callsIncoming(userId, at) {
      return [...calls.values()]
        .filter((call) => call.calleeId === userId && call.state === 'ringing' && call.expiresAt > at &&
          rooms.get(call.roomId)?.members.has(userId) &&
          organizations.get(rooms.get(call.roomId)?.orgId)?.status === 'approved' &&
          !this.orgPurgeForRoom(call.roomId, userId))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5)
        .map(publicCall);
    },
    callGetForUser(callId, userId, deviceId) {
      const call = calls.get(callId);
      const room = call ? rooms.get(call.roomId) : null;
      if (!call || !room || !room.members.has(userId) ||
          organizations.get(room.orgId)?.status !== 'approved' ||
          this.orgPurgeForRoom(call.roomId, userId) ||
          (call.callerId !== userId && call.calleeId !== userId)) return null;
      let deviceStatus = 'available';
      if (call.state === 'connecting') {
        if (!call.callerDeviceId || !call.calleeDeviceId) deviceStatus = 'device_binding_required';
        else if (call.callerId === userId && call.callerDeviceId !== deviceId ||
                 call.calleeId === userId && call.calleeDeviceId !== deviceId) deviceStatus = 'answered_elsewhere';
      } else if (call.state === 'ringing' && call.callerId === userId && call.callerDeviceId !== deviceId) {
        deviceStatus = 'device_mismatch';
      }
      return { ...publicCall(call), deviceStatus };
    },
    callTransition(callId, userId, deviceId, action, at) {
      const device = devices.get(`${userId}|${deviceId}`);
      if (!device || device.revoked) return { ok: false, reason: 'inactive_device' };
      const call = calls.get(callId);
      if (!call || (call.callerId !== userId && call.calleeId !== userId) || !rooms.get(call.roomId)?.members.has(userId) || this.orgPurgeForRoom(call.roomId, userId)) return { ok: false, reason: 'not_found' };
      if (action === 'answer') {
        if (call.calleeId !== userId) return { ok: false, reason: 'invalid_state' };
        if (call.state === 'connecting') {
          if (!call.callerDeviceId || !call.calleeDeviceId) return { ok: false, reason: 'device_binding_required' };
          return call.calleeDeviceId === deviceId
            ? { ok: true, replayed: true, call: publicCall(call) }
            : { ok: false, reason: 'answered_elsewhere' };
        }
        if (call.state !== 'ringing') return { ok: false, reason: 'invalid_state' };
        if (!call.callerDeviceId) return { ok: false, reason: 'device_binding_required' };
      }
      if (action === 'decline' && (call.calleeId !== userId || call.state !== 'ringing')) return { ok: false, reason: 'invalid_state' };
      if (action === 'end') {
        if (!['ringing', 'connecting'].includes(call.state)) return { ok: false, reason: 'invalid_state' };
        if (call.state === 'ringing' && call.callerDeviceId &&
            (call.callerId !== userId || call.callerDeviceId !== deviceId)) return { ok: false, reason: 'device_mismatch' };
        if (call.state === 'connecting' && call.callerDeviceId && call.calleeDeviceId &&
            (call.callerId === userId && call.callerDeviceId !== deviceId ||
             call.calleeId === userId && call.calleeDeviceId !== deviceId)) return { ok: false, reason: 'answered_elsewhere' };
      }
      call.state = action === 'answer' ? 'connecting' : action === 'decline' ? 'declined' : 'ended';
      call.endedAt = call.state === 'connecting' ? null : at;
      if (call.state === 'connecting') {
        call.calleeDeviceId = deviceId;
        call.expiresAt = at + 4 * 60 * 60_000;
      } else {
        activeCallParticipants.delete(call.callerId);
        activeCallParticipants.delete(call.calleeId);
        callSignals.delete(callId);
      }
      return { ok: true, call: publicCall(call) };
    },
    callSignalAppend(callId, userId, deviceId, signal, createdAt) {
      const device = devices.get(`${userId}|${deviceId}`);
      if (!device || device.revoked) return { ok: false, reason: 'inactive_device' };
      const call = calls.get(callId);
      if (!call || (call.callerId !== userId && call.calleeId !== userId) || !rooms.get(call.roomId)?.members.has(userId) || this.orgPurgeForRoom(call.roomId, userId)) return { ok: false, reason: 'not_found' };
      if (!call.callerDeviceId) return { ok: false, reason: 'device_binding_required' };
      if (call.callerId === userId && call.callerDeviceId !== deviceId) return { ok: false, reason: 'answered_elsewhere' };
      if (call.calleeId === userId && (!call.calleeDeviceId || call.calleeDeviceId !== deviceId)) return { ok: false, reason: 'answered_elsewhere' };
      if (call.state === 'connecting' && !call.calleeDeviceId) return { ok: false, reason: 'device_binding_required' };
      if (!['ringing', 'connecting'].includes(call.state)) return { ok: false, reason: 'invalid_state' };
      if (signal.type === 'offer' && call.callerId !== userId ||
          signal.type === 'answer' && (call.calleeId !== userId || call.state !== 'connecting') ||
          signal.type === 'ice' && call.state !== 'connecting' && call.callerId !== userId) return { ok: false, reason: 'invalid_role' };
      const signals = callSignals.get(callId) ?? [];
      const sequence = signals.length + 1;
      if (sequence > 128) return { ok: false, reason: 'signal_limit' };
      signals.push({ sequence, senderId: userId, senderDeviceId: deviceId, signal: structuredClone(signal), createdAt });
      callSignals.set(callId, signals);
      return { ok: true, sequence };
    },
    callSignalsFor(callId, userId, deviceId, after) {
      const visibleCall = this.callGetForUser(callId, userId, deviceId);
      if (!visibleCall) return null;
      const call = calls.get(callId);
      if (!call.callerDeviceId || !call.calleeDeviceId) return { ok: false, reason: 'device_binding_required' };
      if (call.state !== 'connecting') return { ok: false, reason: 'invalid_state' };
      const localDevice = call.callerId === userId ? call.callerDeviceId : call.calleeDeviceId;
      if (localDevice !== deviceId) return { ok: false, reason: 'answered_elsewhere' };
      const remoteUser = call.callerId === userId ? call.calleeId : call.callerId;
      const remoteDevice = call.callerId === userId ? call.calleeDeviceId : call.callerDeviceId;
      const signals = (callSignals.get(callId) ?? [])
        .filter((item) => item.senderId === remoteUser && item.senderDeviceId === remoteDevice && item.sequence > after)
        .slice(0, 100)
        .map((item) => ({ sequence: item.sequence, signal: structuredClone(item.signal), createdAt: item.createdAt }));
      return { ok: true, call: publicCall(call), signals };
    },

    activityInsert(event) {
      const list = activityEvents.get(event.userId) ?? [];
      if (list.some((item) => item.dedupeKey === event.dedupeKey)) return false;
      list.push(structuredClone(event));
      activityEvents.set(event.userId, list);
      return true;
    },
    activityList(userId, before, limit) {
      const list = activityEvents.get(userId) ?? [];
      const targetIsVisible = (item) => {
        if (item.targetType == null) return true;
        if (item.targetType === 'room') {
          const room = rooms.get(item.targetId);
          return Boolean(room && room.members.has(userId) && !this.orgPurgeForRoom(item.targetId, userId)
            && (!room.orgId || organizations.get(room.orgId)?.status === 'approved'));
        }
        if (item.targetType === 'organization') {
          return Boolean(organizations.get(item.targetId)?.status === 'approved'
            && orgMembers.get(item.targetId)?.has(userId) && !this.orgPurgeForMember(item.targetId, userId));
        }
        if (item.targetType === 'project') {
          const project = projects.get(item.targetId);
          return Boolean(project && organizations.get(project.orgId)?.status === 'approved'
            && orgMembers.get(project.orgId)?.has(userId) && !this.orgPurgeForMember(project.orgId, userId));
        }
        return false;
      };
      return list
        .filter((item) => targetIsVisible(item) && (!before || item.createdAt < before.createdAt ||
          (item.createdAt === before.createdAt && item.eventId.localeCompare(before.eventId) < 0)))
        .sort((a, b) => b.createdAt - a.createdAt || b.eventId.localeCompare(a.eventId))
        .slice(0, limit)
        .map((item) => ({
          id: item.eventId, type: item.eventType, title: item.title, summary: item.summary,
          target: item.targetType == null ? null : { type: item.targetType, id: item.targetId },
          createdAt: item.createdAt,
        }));
    },

    // ---- профиль аккаунта: почта и никнейм ----
    profileGet(userId) {
      const p = profiles.get(userId);
      return p ? structuredClone(p) : null;
    },
    profileLocaleSet(userId, locale) {
      const profile = profiles.get(userId);
      if (!profile) return false;
      profile.locale = locale;
      return true;
    },
    userIdByEmail(email) {
      for (const [userId, p] of profiles) if (p.emailVerified && p.email === email) return userId;
      return null;
    },
    searchNickname(nickname) {
      const wanted = nickname.toLowerCase();
      for (const [userId, p] of profiles) {
        if (p.nickname.toLowerCase() === wanted) return { userId, nickname: p.nickname };
      }
      return null;
    },
    createVerifiedAccount({ userId, passwordHash, email, nickname, nowMs, provider = null, joinDefaultOrg = false, locale = 'hy' }) {
      if (accounts.has(userId)) return 'account';
      for (const p of profiles.values()) {
        if (p.emailVerified && p.email === email) return 'email';
        if (p.nickname.toLowerCase() === nickname.toLowerCase()) return 'nickname';
      }
      const key = provider ? `${provider.provider}|${provider.sub}` : null;
      if (key && providerLinks.has(key)) return 'link';
      accounts.set(userId, passwordHash);
      if (joinDefaultOrg) addOrgMembership(DEFAULT_ORG_ID, userId, 'member', nowMs);
      profiles.set(userId, { email, emailVerified: true, nickname, createdAt: nowMs, locale });
      if (key) providerLinks.set(key, { userId, email, linkedAt: nowMs });
      return 'ok';
    },

    // ---- код подтверждения почты при регистрации ----
    emailCodeUpdate(email, change) {
      const cur = emailCodes.get(email);
      const { next, result } = change(cur ? structuredClone(cur) : freshEmailCode());
      emailCodes.set(email, structuredClone(next));
      return result;
    },

    async emailCodeUpdateWithOutbox(email, change, enqueue, locale = 'hy') {
      const cur = emailCodes.get(email);
      const { next, result } = change(cur ? structuredClone(cur) : freshEmailCode());
      emailCodes.set(email, structuredClone({ ...next, locale }));
      try {
        if (enqueue) await enqueue(null, result);
      } catch (error) {
        if (cur) emailCodes.set(email, cur); else emailCodes.delete(email);
        throw error;
      }
      return result;
    },

    // ---- открытый ключ устройства для биометрического подтверждения (этап 2б) ----
    signingKeyGet(deviceKey) {
      const k = signingKeys.get(deviceKey);
      return k ? structuredClone(k) : null;
    },
    signingKeySet(deviceKey, jwk, createdAt) {
      signingKeys.set(deviceKey, structuredClone({ ...jwk, createdAt }));
    },
    signingKeyDelete(deviceKey) {
      return signingKeys.delete(deviceKey);
    },
    cleanupSigningKeyGet(deviceKey) {
      const value = cleanupSigningKeys.get(deviceKey);
      return value ? structuredClone(value) : null;
    },
    cleanupSigningKeyGetById(keyId) {
      for (const value of cleanupSigningKeys.values()) if (value.keyId === keyId) {
        return { deviceKey: value.deviceKey, publicJwk: structuredClone(value.publicJwk), createdAt: value.createdAt, revoked: !!devices.get(value.deviceKey)?.revoked };
      }
      return null;
    },
    cleanupSigningKeySet(deviceKey, keyId, publicJwk, createdAt) {
      if (!cleanupSigningKeys.has(deviceKey)) cleanupSigningKeys.set(deviceKey, { deviceKey, keyId, publicJwk: structuredClone(publicJwk), createdAt });
      return structuredClone(cleanupSigningKeys.get(deviceKey));
    },

    // ---- код отмены восстановления ----
    recoveryCancelSet(userId, codeHash, expiresAt) {
      recoveryCancels.set(userId, { codeHash, expiresAt });
    },
    recoveryCancelGet(userId) {
      const c = recoveryCancels.get(userId);
      return c ? { codeHash: c.codeHash, expiresAt: c.expiresAt } : null;
    },
    recoveryCancelClear(userId) {
      recoveryCancels.delete(userId);
    },

    // ---- отложенный вход с нового устройства ----
    deviceWaitGet(userId, deviceId) {
      const w = deviceWaits.get(`${userId}|${deviceId}`);
      return w ? { activateAt: w.activateAt } : null;
    },
    deviceWaitsOf(userId) {
      return [...deviceWaits.entries()]
        .filter(([k]) => k.startsWith(`${userId}|`))
        .map(([k, w]) => ({ deviceId: k.slice(userId.length + 1), activateAt: w.activateAt, cancelHash: w.cancelHash }));
    },
    deviceWaitCreate({ userId, deviceId, label, platform, activateAt, cancelHash, createdAt }) {
      const key = `${userId}|${deviceId}`;
      if (deviceWaits.has(key)) return 'exists';
      deviceWaits.set(key, { label, platform, activateAt, cancelHash, createdAt });
      return 'ok';
    },

    async deviceWaitCreateWithOutbox({ userId, deviceId, label, platform, activateAt, cancelHash, createdAt }, enqueue) {
      const key = `${userId}|${deviceId}`;
      if (deviceWaits.has(key)) return 'exists';
      deviceWaits.set(key, { label, platform, activateAt, cancelHash, createdAt });
      try {
        if (enqueue) await enqueue(null);
      } catch (error) {
        deviceWaits.delete(key);
        throw error;
      }
      return 'ok';
    },
    deviceWaitDelete(userId, deviceId) {
      return deviceWaits.delete(`${userId}|${deviceId}`);
    },

    // ---- запасная почта ----
    backupEmailGet(userId) {
      const b = backupEmails.get(userId);
      return b ? { email: b.email, verified: true } : null;
    },
    backupEmailSave(userId, email, nowMs) {
      for (const [uid, b] of backupEmails) if (uid !== userId && b.email === email) return 'taken';
      backupEmails.set(userId, { email, createdAt: nowMs });
      return 'ok';
    },

    async backupEmailSaveWithOutbox(userId, email, nowMs, enqueue) {
      for (const [uid, b] of backupEmails) if (uid !== userId && b.email === email) return 'taken';
      if (enqueue) await enqueue(null);
      backupEmails.set(userId, { email, createdAt: nowMs });
      return 'ok';
    },
    backupEmailRemove(userId) {
      return backupEmails.delete(userId);
    },

    async backupEmailRemoveWithOutbox(userId, enqueue) {
      if (!backupEmails.has(userId)) return false;
      if (enqueue) await enqueue(null);
      return backupEmails.delete(userId);
    },

    // ---- одноразовые токены этапа 2 ----
    issueAuthToken({ kind, tokenHash, userId, payload, expiresAt }) {
      authTokens.set(`${kind}|${tokenHash}`, { userId, payload, expiresAt });
    },
    consumeAuthToken(kind, tokenHash, nowMs) {
      const key = `${kind}|${tokenHash}`;
      const t = authTokens.get(key);
      if (!t || t.expiresAt < nowMs) {
        authTokens.delete(key);
        return null;
      }
      authTokens.delete(key);
      return { userId: t.userId, payload: t.payload };
    },

    // ---- связи с внешними аккаунтами ----
    providerLinkFind(provider, sub) {
      const l = providerLinks.get(`${provider}|${sub}`);
      return l ? { userId: l.userId } : null;
    },
    providerLinksOf(userId) {
      return [...providerLinks.entries()]
        .filter(([, l]) => l.userId === userId)
        .map(([k]) => ({ provider: k.split('|')[0] }))
        .sort((x, y) => x.provider.localeCompare(y.provider));
    },
    linkProvider({ userId, provider, sub, email, nowMs }) {
      const key = `${provider}|${sub}`;
      const owner = providerLinks.get(key);
      if (owner) return owner.userId === userId ? 'provider-set' : 'taken';
      for (const [k, l] of providerLinks) {
        if (l.userId === userId && k.startsWith(`${provider}|`)) return 'provider-set';
      }
      providerLinks.set(key, { userId, email, linkedAt: nowMs });
      return 'ok';
    },
    unlinkProvider(userId, provider) {
      for (const [k, l] of providerLinks) {
        if (l.userId === userId && k.startsWith(`${provider}|`)) {
          providerLinks.delete(k);
          return true;
        }
      }
      return false;
    },

  };
}
