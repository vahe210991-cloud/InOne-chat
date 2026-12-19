

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## InOne Calls — CALL-00 audit (2026-12-19)

- Live main: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`. Recovery branch: `recovery/beta1-six-flows-main-integration-2026-12-19`, audited HEAD `b7f849033a0311d244a6f0312f91881cd3d0cf76`.
- Canonical Engine B has account-scoped call control, PostgreSQL persistence and REST-polled signaling. Per-device call identity/DTLS fingerprint binding, authenticated WebSocket, call-specific wake-up and complete audio/video platform acceptance remain unimplemented.
- The recovery branch's blanket `CALLS_IDENTITY_BINDING_READY = false` 503 guards and Flutter's hard-coded false identity gate are not accepted product behavior. They must be replaced by per-call/per-device validation while keeping all actions visible and callable. Do not remove the guards without the secure replacement.
- CALL-00 report: `development/reports/2026-12-19-calls-call00-source-audit.md`. No automated tests/builds were run in this audit. PR #303 remains Draft/open/unmerged; main is unchanged.

- Проверенный снимок текущего Engine B call API опубликован в `development/architecture/calls/CALLS-API-CONTRACTS-VERIFIED.md`; это source inventory, не acceptance. WBS v1.1 unchanged.
