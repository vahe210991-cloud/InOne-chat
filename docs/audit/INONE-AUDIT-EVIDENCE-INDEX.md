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
