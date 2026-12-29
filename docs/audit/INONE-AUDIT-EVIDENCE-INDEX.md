# InOne audit evidence index

Audit INONE-FULL-PROJECT-INVENTORY-001. Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. Branch audit/inone-full-project-inventory-2026-12-24. Tree entries 1,958.

## Governing sources

- AGENTS.md
- development/AI-AGENT-MANDATE.md
- development/WORKING-RULES.md
- development/PROGRESS-BASELINE.md
- development/AI-AGENT-GIT-INTEGRATION-POLICY.md
- development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md
- development/FEATURE-INTEGRATION-DEFAULTS.md
- docs/continuity/README.md, CURRENT-STATE.md, NEXT-SESSION.md

## Source paths

- Active Flutter shell: mobile/lib/app/inone_mobile_app.dart; entry: mobile/lib/main.dart.
- Typed transport/repositories: mobile/lib/core/network/api_client.dart; mobile/lib/core/data/.
- MLS bridge: mobile/lib/core/mls/rust_mls_session_bridge.dart.
- Interaction registry: mobile/interaction_coverage/screen-registry.json (41 records, 181 actions; base SHA 8be933b0a364a97f5a56df1040187a97fd1b4c42).
- Approved screen registry: mobile/lib/approved_ui/approved_screen_registry.json (92 widget classes).
- API contracts: mobile/API-CONTRACTS-BETA-1.md.
- Canonical Engine B: inone-development-archive-0.6.0/engine/src/server.js, src/store.js, src/migrate.js, src/schema.sql, package.json.
- Account IDs: inone-development-archive-0.6.0/engine/src/account-rules.js.
- Feed: inone-development-archive-0.6.0/engine/migrations/0053-feed-comments-likes.sql; test/feed-comments-likes.test.js.
- Calls audit: development/reports/2026-12-19-calls-call00-source-audit.md.
- Feed worker preflight: development/reports/2026-12-21-feed-production-worker-lifecycle-preflight.md.
- Approved UI report: development/reports/2026-12-16-approved-92-screen-integration-inventory.md.
- Historical interaction report: development/reports/2026-12-13-mobile-interaction-coverage.md.

## Exact-main workflow runs

| Workflow | Run ID | Head SHA | Result |
|---|---:|---|---|
| Backend Docker Compose runtime acceptance | 51510717270 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | PASS |
| OpenMLS client validation | 51510717335 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | PASS |
| Dev Container Compose runtime validation | 51510717295 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | PASS |
| Email delivery and PostgreSQL validation | 51510717317 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | PASS |
| Validate recovered InOne P0 source | 51510717300 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | PASS |
| Flutter mobile validation | 51510717426 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | PASS |
| Flutter iOS validation | 51510717352 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | cancelled job / failed workflow |
| OpenMLS Flutter Rust Bridge generation | 51510717375 | 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4 | in progress at snapshot |

## Pull requests

Full 56-row inventory, exact head/base refs, compare results and CI summaries: INONE-GITHUB-OPEN-WORK-INVENTORY.md.

## Branch evidence

REST pages 1–4 returned 306 branches. Main is marked protected. Branch protection detail API returned 403 Resource not accessible by integration; required checks are NOT_AUDITED. Full branch list and per-PR comparison are in INONE-GITHUB-OPEN-WORK-INVENTORY.md.

## Output documents

1. INONE-MASTER-PROJECT-INVENTORY.md
2. INONE-SCREEN-AND-NAVIGATION-MATRIX.md
3. INONE-API-BACKEND-MATRIX.md
4. INONE-SECURITY-AUDIT.md
5. INONE-CI-AND-QUALITY-REPORT.md
6. INONE-GITHUB-OPEN-WORK-INVENTORY.md
7. INONE-BETA-1-BETA-2-READINESS.md
8. INONE-RELEASE-BLOCKERS.md
9. INONE-FULL-AUDIT-EXECUTIVE-SUMMARY.md
10. INONE-AUDIT-EVIDENCE-INDEX.md

Evidence rules: historical CI applies only to its recorded SHA; widget imports are not navigation proof; workflow existence is not execution; PR-head green does not validate main; no security test is called clean without explicit evidence.


## Direct source links pinned to target main SHA

- [AGENTS.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/AGENTS.md)
- [development/AI-AGENT-MANDATE.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/AI-AGENT-MANDATE.md)
- [development/WORKING-RULES.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/WORKING-RULES.md)
- [development/PROGRESS-BASELINE.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/PROGRESS-BASELINE.md)
- [development/AI-AGENT-GIT-INTEGRATION-POLICY.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/AI-AGENT-GIT-INTEGRATION-POLICY.md)
- [development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md)
- [development/FEATURE-INTEGRATION-DEFAULTS.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/FEATURE-INTEGRATION-DEFAULTS.md)
- [docs/continuity/README.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/docs/continuity/README.md)
- [docs/continuity/CURRENT-STATE.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/docs/continuity/CURRENT-STATE.md)
- [docs/continuity/NEXT-SESSION.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/docs/continuity/NEXT-SESSION.md)
- [mobile/lib/app/inone_mobile_app.dart](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/lib/app/inone_mobile_app.dart)
- [mobile/lib/main.dart](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/lib/main.dart)
- [mobile/lib/core/network/api_client.dart](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/lib/core/network/api_client.dart)
- [mobile/lib/core/data/inone_repositories.dart](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/lib/core/data/inone_repositories.dart)
- [mobile/lib/core/mls/rust_mls_session_bridge.dart](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/lib/core/mls/rust_mls_session_bridge.dart)
- [mobile/interaction_coverage/screen-registry.json](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/interaction_coverage/screen-registry.json)
- [mobile/lib/approved_ui/approved_screen_registry.json](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/lib/approved_ui/approved_screen_registry.json)
- [mobile/API-CONTRACTS-BETA-1.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/mobile/API-CONTRACTS-BETA-1.md)
- [inone-development-archive-0.6.0/engine/src/server.js](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/src/server.js)
- [inone-development-archive-0.6.0/engine/src/store.js](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/src/store.js)
- [inone-development-archive-0.6.0/engine/src/migrate.js](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/src/migrate.js)
- [inone-development-archive-0.6.0/engine/src/schema.sql](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/src/schema.sql)
- [inone-development-archive-0.6.0/engine/src/account-rules.js](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/src/account-rules.js)
- [inone-development-archive-0.6.0/engine/package.json](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/package.json)
- [inone-development-archive-0.6.0/engine/migrations/0053-feed-comments-likes.sql](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/migrations/0053-feed-comments-likes.sql)
- [inone-development-archive-0.6.0/engine/test/feed-comments-likes.test.js](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/inone-development-archive-0.6.0/engine/test/feed-comments-likes.test.js)
- [development/reports/2026-12-19-calls-call00-source-audit.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/reports/2026-12-19-calls-call00-source-audit.md)
- [development/reports/2026-12-21-feed-production-worker-lifecycle-preflight.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/reports/2026-12-21-feed-production-worker-lifecycle-preflight.md)
- [development/reports/2026-12-16-approved-92-screen-integration-inventory.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/reports/2026-12-16-approved-92-screen-integration-inventory.md)
- [development/reports/2026-12-13-mobile-interaction-coverage.md](https://github.com/vahe210991-cloud/InOne-chat/blob/5d5627db7e7cd7f827a2d4344ddbb0e486779ff4/development/reports/2026-12-13-mobile-interaction-coverage.md)

## Direct links to all audit outputs

- [INONE-MASTER-PROJECT-INVENTORY.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-MASTER-PROJECT-INVENTORY.md)
- [INONE-SCREEN-AND-NAVIGATION-MATRIX.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-SCREEN-AND-NAVIGATION-MATRIX.md)
- [INONE-API-BACKEND-MATRIX.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-API-BACKEND-MATRIX.md)
- [INONE-SECURITY-AUDIT.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-SECURITY-AUDIT.md)
- [INONE-CI-AND-QUALITY-REPORT.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-CI-AND-QUALITY-REPORT.md)
- [INONE-GITHUB-OPEN-WORK-INVENTORY.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-GITHUB-OPEN-WORK-INVENTORY.md)
- [INONE-BETA-1-BETA-2-READINESS.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-BETA-1-BETA-2-READINESS.md)
- [INONE-RELEASE-BLOCKERS.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-RELEASE-BLOCKERS.md)
- [INONE-FULL-AUDIT-EXECUTIVE-SUMMARY.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-FULL-AUDIT-EXECUTIVE-SUMMARY.md)
- [INONE-AUDIT-EVIDENCE-INDEX.md](https://github.com/vahe210991-cloud/InOne-chat/blob/audit/inone-full-project-inventory-2026-12-24/docs/audit/INONE-AUDIT-EVIDENCE-INDEX.md)


## Audit publication

- [Draft PR #352](https://github.com/vahe210991-cloud/InOne-chat/pull/352)
- Created from audit branch audit/inone-full-project-inventory-2026-12-24; base main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4.
- PR remains Draft and unmerged. The 56-PR inventory is the pre-publication snapshot; after creating #352, the open-PR total is one higher.
