# Contact Card backend foundation — 2026-12-02

- **Task:** Beta 1.0 Contact Card backend foundation.
- **WBS:** Beta 1.0 Backend/API and data; API ↔ UI integration.
- **Base:** `main` at `f3a14d6c0871dbd050b321bc7215c560ba64cab6`.
- **Branch:** `feature/contact-card-package-import-2026-12-02`.
- **Current implementation head:** see branch ref; final commit for this stage is recorded in GitHub.
- **Mode:** GitHub repository-native edits.
- **PR #210:** untouched. Its changed paths were inspected before editing.

## Implemented in this stage

1. `migrations/0036-contact-card-shares.sql`: share registry and user contact relation. Raw share tokens are not stored.
2. `src/schema.sql`: same tables included in the canonical new-database schema.
3. `src/migrate.js`: schema version advanced to `0036-contact-card-shares`.
4. `src/contact-card-rules.js`: 256-bit random base64url tokens, SHA-256 token hashes, expiry/use-limit/idempotency validation.
5. `src/contact-card-service.js`: PostgreSQL service for personal/organization-backed business cards, share creation/list/revoke/resolve and contact insertion. Resolve locks the share row and enforces expiry, revocation and use limits transactionally.
6. `src/contact-card-http.js`: isolated native HTTP adapter. Public `POST /contact-cards/resolve` no longer requires an account; it requires an explicit host-provided rate limiter and is designed for IP-aware throttling. All account operations remain authenticated.
7. `test/contact-card-rules.test.js`: unit coverage for token format, hash, expiry, idempotency key and share usability.
8. `test/contact-card-http.test.js`: coverage for public resolution, mandatory rate limiting, rate-limit rejection and authentication on account routes.

## Critical integration boundary

The HTTP adapter is **not mounted in the production server yet**. PR #210 modifies `src/server.js`, `src/store.js`, package metadata and other protected paths. The owner explicitly prohibited touching any PR #210 files. The adapter is isolated and ready for mounting after PR #210 no longer owns the server integration point. Do not claim live API availability until actual HTTP route receipt is tested.

The current backend has no independent business-profile table. Business cards are temporarily mapped to approved organization records with organization membership authorization. If InOne Business uses a distinct backend model/service, map it after the canonical model is confirmed; do not create duplicate organization/business entities.

## Verification

- Source-level review: **IN PROGRESS**.
- Tests: **NOT RUN** (implementation not yet fully integrated; owner instruction is to avoid premature checks).
- PostgreSQL migration execution: **NOT RUN**.
- HTTP adapter behavior: source tests added but **NOT RUN**. Production route receipt and real IP-aware rate-limit wiring remain **BLOCKED** until a safe server mount point is available.
- Flutter integration: **BLOCKED** pending repo-ready archive returned by its author and backend route mounting.
- Runtime acceptance: **NOT ACCEPTED**.

## Previous five tasks

1. Confirm canonical backend source ownership: completed previously by ADR-004.
2. Inspect Contact Card archive and identify contract/security gaps: completed in prior audit.
3. Create isolated import branch and handoff task for repo-ready archive: completed.
4. Inspect PR #210 file ownership before backend edits: completed for this stage.
5. Add Contact Card share persistence and domain foundation: implemented, not yet accepted.

## Next five tasks

1. Mount the isolated HTTP adapter in canonical `server.js` after PR #210 no longer owns that file.
2. Wire authenticated session extraction, feature flag and IP-aware public plus account-scoped rate limits using existing host services.
3. Add backend HTTP integration tests proving actual route receipt, auth, ACL, idempotency, expiry, revocation, rate limits and contact separation from messaging permissions.
4. Add DB migration tests for fresh and existing databases; include new test in canonical npm scripts after package metadata is safe to edit.
5. Reconcile business card subject model and OpenAPI contract with the repo-ready package from the archive author; then complete QR/NFC/BLE/Wallet service requirements where backend support is required.

## Changed paths

- `inone-development-archive-0.6.0/engine/migrations/0036-contact-card-shares.sql`
- `inone-development-archive-0.6.0/engine/src/schema.sql`
- `inone-development-archive-0.6.0/engine/src/migrate.js`
- `inone-development-archive-0.6.0/engine/src/contact-card-rules.js`
- `inone-development-archive-0.6.0/engine/src/contact-card-service.js`
- `inone-development-archive-0.6.0/engine/src/contact-card-http.js`
- `inone-development-archive-0.6.0/engine/test/contact-card-rules.test.js`
- `inone-development-archive-0.6.0/engine/test/contact-card-http.test.js`

No test, build, workflow, migration or server was started. No PR was merged.