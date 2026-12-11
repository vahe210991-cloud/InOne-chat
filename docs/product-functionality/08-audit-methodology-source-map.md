# InOne functionality audit methodology and source map

**Status:** IN PROGRESS  
**Audit baseline:** `main` SHA `424a27479b575b9bd266c0a61fb1d151ea2f5f23`

## 1. Source discovery method

The first pass used the GitHub recursive Git tree API and read-only source fetches. The recursive tree returned 1,463 paths with `truncated=false`. It identified the canonical engine, mobile app, Rust bridge, historical POC, archived UI and architecture/documentation areas.

This is a source snapshot inspection, not a complete local clone. Full local tooling, all tests, runtime probes and Git history inspection remain NOT RUN. This limitation is explicit and blocks declaring the audit complete.

## 2. Required source areas

| Source area | Paths to inspect |
|---|---|
| Backend handlers | `inone-development-archive-0.6.0/engine/src/server.js` |
| Backend services | all `inone-development-archive-0.6.0/engine/src/*.js` |
| Persistence | `engine/src/store.js`, `store-memory.js`, `schema.sql`, all migrations |
| Backend tests | `inone-development-archive-0.6.0/engine/test/` |
| Native MLS | `inone-development-archive-0.6.0/engine/mobile-mls/` |
| Mobile Rust bridge | `mobile/rust/`, `mobile/lib/core/mls/` |
| Flutter host | `mobile/lib/app/`, `mobile/lib/core/data/`, `mobile/lib/core/session/`, `mobile/lib/main.dart` |
| Flutter screens | `mobile/lib/ui_dart_source/` |
| Flutter tests | `mobile/test/`, `mobile/integration_test/` |
| API/screen contracts | `mobile/API-CONTRACTS-BETA-1.md`, `mobile/API-INTEGRATION.md` |
| CI/integrations | `.github/workflows/`, `.devcontainer/`, package manifests |
| Architecture/product scope | `development/architecture/`, `development/roadmaps/`, `docs/continuity/` |
| Historical references | `inone-engine-poc-0.6.0/`, `inone-development-0.7/`, `мусорный ящик/` |

## 3. Evidence requirements for each function

Each function record must link:
- backend handler/service and exact source location;
- API method/path/protocol or explicit absence;
- persistence model/table/migration;
- frontend screen/component and control;
- mobile repository/bridge action;
- events, background jobs and external integrations;
- test files and exact executed result;
- permissions, roles and privacy constraints;
- status and unresolved blockers.

## 4. Avoiding false positives

- A route is not automatically a user feature.
- A DB table is not proof of a usable capability.
- A screen file is not proof that it is reachable or wired.
- A demo/gallery/HTML reference is not production UI.
- A test file is not a passing test.
- A draft API contract is not an implemented endpoint.
- An archive/prototype is not the canonical production runtime.
- A dependency in a manifest is not proof of provider configuration or live integration.
- The existing `scripts/audit-screen-api-contracts.mjs` is a legacy inventory helper, not a complete route parser; its referenced screen/bridge paths must be verified before it is run or reused.
