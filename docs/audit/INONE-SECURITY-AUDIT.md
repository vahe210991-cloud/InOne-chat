# InOne security audit

Target SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. READ-ONLY. No live exploitation, no production data access, no fixes. State PARTIAL / NOT COMPLETE.

## Confirmed finding counts

| Severity | Count | Meaning |
|---|---:|---|
| P0 | 0 confirmed | Not a security certification. |
| P1 | 1 | Release/security-gate conflict below; not a demonstrated remote exploit. |
| P2 | 0 confirmed | No additional P2 confirmed in inspected subset. |

## SEC-001 — Native MLS default conflicts with main release gate

- Severity P1.
- Source: mobile/lib/app/inone_mobile_app.dart. Compile-time bool INONE_MLS_NATIVE_ENABLED defaults to true when no define is supplied.
- Contract: development/AI-AGENT-MANDATE.md requires native MLS false on main until runtime, persistence, Android/iOS, recovery and security acceptance.
- Risk: default build can enter native MLS-enabled path before physical/security acceptance. Actual production build defines were not inspected.
- Reproduction: source inspection only; unset compile-time define and observe true default. No build flag or source changed.
- Required disposition: owner/security review and separate authorized correction. Not fixed here.

## Identity/privacy

engine/src/account-rules.js generates internal user IDs as prefix u plus 12 cryptographically random bytes encoded hex. This is not a predictable sequential identifier. No CUID migration is recommended. Contact Card public ID logic is separate under engine/src/contact-card/public-id.js. Full cross-context correlation/enumeration review remains NOT_AUDITED.

## Fail-closed controls observed

- Active app sets _organizationPurgeReady=false. This blocks unsafe purge activation; do not bypass it.
- Engine store has transactional organization/room scope and pending-purge checks.
- Security documentation and tests describe password hashing, keyed PIN hashing, session controls, log redaction and org/file isolation. Each still needs current-SHA adversarial verification.

## Threat matrix

| Threat | Result | Evidence required |
|---|---|---|
| IDOR/ownership bypass | NOT_AUDITED end-to-end | Negative tests for every object read/write/delete route |
| Cross-user leakage | NOT_AUDITED | Two-account tests across profile/search/files/notifications/logs |
| Cross-org isolation | PARTIAL | Full role matrix and concurrent revocation races |
| File ACL/signed links | PARTIAL | Expiry, device binding, revoke races and provider parity |
| Session lifetime/reuse | PARTIAL | Expiry, refresh rotation, logout and revoked device runtime |
| Device revocation | PARTIAL | Android/iOS secure-key removal and remote acknowledgement |
| Secrets/PII in logs | PARTIAL | Current-main scan artifact and production log review |
| MLS rotation/recovery | PARTIAL | Physical two-device epoch, Welcome, commit, revoke and restore |
| Replay/idempotency/races | PARTIAL | All state-changing routes and DB concurrency matrix |
| Push token ownership | PARTIAL | Cross-account/device negatives and live APNs/FCM |
| Local/server erasure | BLOCKED | Target-device purge proof, acknowledgement and crash recovery |
| Backup/restore | NOT_AUDITED | Encrypted restore, wrong-key, rollback and revoked-device tests |

No live penetration test, fuzzing, external crypto review, deployment review or physical-device security test was performed. Unchecked areas remain NOT_AUDITED, not safe-by-assumption.
