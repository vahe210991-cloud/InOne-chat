// ============================================================================
// Лимиты запросов (D5, защита от накрутки): фиксированные окна времени.
// Считаются все попытки, в том числе отклонённые, поэтому перебор не обходит лимит.
// Окна хранятся в хранилище (PostgreSQL или память) и переживают перезапуск сервера.
// ============================================================================
const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

export const DEFAULT_RATE_LIMITS = {
  registrationsPerAddress: [{ windowMs: HOUR_MS, limit: 10 }, { windowMs: DAY_MS, limit: 50 }],
  recoveryPerAddress: [{ windowMs: HOUR_MS, limit: 10 }],
  smsPerPhone: [{ windowMs: DAY_MS, limit: 5 }],
  emailCodePerEmail: [{ windowMs: HOUR_MS, limit: 3 }, { windowMs: DAY_MS, limit: 10 }],
  emailCodePerAddress: [{ windowMs: HOUR_MS, limit: 10 }],
  searchPerAccount: [{ windowMs: HOUR_MS, limit: 30 }],
  searchPerAddress: [{ windowMs: HOUR_MS, limit: 60 }],
  authNoncePerAddress: [{ windowMs: HOUR_MS, limit: 60 }],
  providerAuthPerAddress: [{ windowMs: HOUR_MS, limit: 30 }],
  stepupPerAccount: [{ windowMs: HOUR_MS, limit: 5 }],
  backupEmailPerAccount: [{ windowMs: HOUR_MS, limit: 5 }],
  deviceWaitCancelPerEmail: [{ windowMs: HOUR_MS, limit: 10 }],
  recoveryCancelPerEmail: [{ windowMs: HOUR_MS, limit: 10 }],
  bioChallengePerAccount: [{ windowMs: HOUR_MS, limit: 30 }],
  mlsClaimPerAccount: [{ windowMs: HOUR_MS, limit: 60 }],
  toDevicePerAccount: [{ windowMs: 60_000, limit: 120 }, { windowMs: HOUR_MS, limit: 1000 }],
  feedUploadsPerAccount: [{ windowMs: HOUR_MS, limit: 12 }, { windowMs: DAY_MS, limit: 40 }],
  feedCommentsPerAccount: [{ windowMs: 60_000, limit: 60 }, { windowMs: HOUR_MS, limit: 1000 }],
  notificationsPerAccount: [{ windowMs: 60_000, limit: 120 }, { windowMs: HOUR_MS, limit: 3000 }],
  callsPerAccount: [{ windowMs: 60_000, limit: 5 }, { windowMs: HOUR_MS, limit: 20 }],
  incomingCallsPerAccount: [{ windowMs: 60_000, limit: 60 }],
  callSignalsPerAccount: [{ windowMs: 60_000, limit: 120 }, { windowMs: HOUR_MS, limit: 2000 }],
  callsPerDevice: [{ windowMs: 60_000, limit: 5 }, { windowMs: HOUR_MS, limit: 20 }],
  callsPerAddress: [{ windowMs: 60_000, limit: 60 }, { windowMs: HOUR_MS, limit: 500 }],
  incomingCallsPerDevice: [{ windowMs: 60_000, limit: 120 }],
  incomingCallsPerAddress: [{ windowMs: 60_000, limit: 1200 }],
  callActionsPerDevice: [{ windowMs: 60_000, limit: 120 }],
  callActionsPerAddress: [{ windowMs: 60_000, limit: 1200 }],
  callSignalsPerDevice: [{ windowMs: 60_000, limit: 120 }, { windowMs: HOUR_MS, limit: 2000 }],
  callSignalsPerAddress: [{ windowMs: 60_000, limit: 1200 }, { windowMs: HOUR_MS, limit: 20000 }],
  callSignalReadsPerDevice: [{ windowMs: 60_000, limit: 120 }],
  callSignalReadsPerAddress: [{ windowMs: 60_000, limit: 1200 }],
  phoneRegistrationPerPhone: [{ windowMs: DAY_MS, limit: 3 }],
};

/** Одна попытка в окне. rec = { windowStart, hits } или null, если окна ещё нет. */
export function applyHit(rec, { nowMs, windowMs, limit }) {
  let windowStart = rec ? rec.windowStart : nowMs;
  let hits = rec ? rec.hits : 0;
  if (nowMs - windowStart >= windowMs) {
    windowStart = nowMs;
    hits = 0;
  }
  hits += 1;
  return { next: { windowStart, hits }, allowed: hits <= limit, retryAt: windowStart + windowMs };
}
