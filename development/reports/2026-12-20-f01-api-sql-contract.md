# F-01 stage report: API and SQL schema contract

- Date: 2026-12-20
- Branch: `calls/sdk-compatibility-spike-2026-12-19`
- PR: [#304](https://github.com/vahe210991-cloud/InOne-chat/pull/304)
- Source baseline: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Status: **CONTRACT DRAFT COMPLETE / DESIGN ONLY**

## Completed

1. Inspected Engine B's actual route/auth conventions, PostgreSQL schema and migration 0047, rate-limit module, store transaction patterns, and the existing Contact Card OpenAPI example.
2. Added `development/architecture/calls/account-identity.openapi.yaml` with the F-01 logical API operations, bearer-session boundary, primary-device authorization, opaque IDs, no-store responses, replay/version conflicts, rate-limit behavior and transparency evidence retrieval.
3. Added `development/architecture/calls/ACCOUNT-IDENTITY-SQL-SCHEMA-CONTRACT-v0.1.md` with logical tables, constraints, indexes, transaction boundaries and PostgreSQL/memory-store parity requirements.
4. Preserved the design-only boundary: no API route, DDL, migration 0048, key provider, crypto suite or production behavior was added.

## Source-derived constraints

- Engine B currently uses an unversioned HTTP route surface and resolves account/device identity from bearer session through `authed(req)`.
- Existing `/devices/signing-key` is optional biometric step-up and validates a P-256 public JWK; it is not a suitable identity root.
- Existing `revokeDevice` is an operational device/session revocation transaction; peer-verifiable revocation requires a separate signed directory transition.
- Migration head on the audited main SHA is `0047-notifications-inbox`.
- Existing rate-limit policy is centralized in `engine/src/rate-limit.js`; identity limits must be added there during implementation, scoped by operation and account/device/network rather than a global shutdown.
- Contact Card OpenAPI provides a repository example for reusable no-store headers and error responses; it is not an Engine B runtime router.

## Deliberately unresolved

- Signature algorithms and suite registry.
- Canonical signed-byte encoding and payload field serialization.
- Recovery mnemonic/KDF and RAK derivation.
- Exact certificate, root rotation and challenge encodings.
- Transparency log, witness registry and quorum.
- Platform signing capability levels and hardware-backed floor.
- Final per-operation rate-limit thresholds.

## Validation

- Source review only. No tests/builds were run because this stage adds contract documents only.
- API and SQL files are drafts; they are not executable runtime contracts and must not be used by clients.
- PR remains Draft/open/unmerged. No merge or production readiness is claimed.
