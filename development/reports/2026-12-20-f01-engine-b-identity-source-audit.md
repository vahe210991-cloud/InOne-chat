# F-01 Engine B identity source audit — stage report

- Date: 2026-12-20
- Workstream: F-01 Account Identity Root Key / Engine B backend integration.
- Branch: calls/sdk-compatibility-spike-2026-12-19
- PR: #304, Draft/open/unmerged.
- Main baseline: da4b8b2bbd01cf00f6510cc61e03d94082385ba1.
- Architecture: development/architecture/calls/ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md.
- Integration design: development/architecture/calls/ACCOUNT-IDENTITY-ENGINE-B-INTEGRATION-DESIGN-v1.md.
- Source files inspected: Engine B schema.sql, server.js, store.js, migrate.js; mobile/rust/src/secure_store.rs; migrations directory.

## 1. Actual result

Completed a source-backed audit of the canonical Engine B identity/device lifecycle and mapped the F-01 backend integration requirements.

Confirmed:
1. Current account/device session authorization is bearer-token based through authed(req), which resolves the server-side device record.
2. Existing /approvals is a six-digit code plus one-time pollSecret session claim. It does not sign a device public key, root key or directory.
3. device_keys/one_time_keys are MLS material and must not be reused.
4. device_signing_keys is an optional biometric step-up key; device_cleanup_signing_keys is a separate organization-cleanup key. Neither is a universal identity key.
5. Current device revocation revokes the operational session and removes device/MLS delivery state, but does not publish a root-signed identity directory update.
6. Existing Rust secure_store loads serialized MLS keypair and cleanup private scalar bytes into the Rust process through generic keyring storage. This is not proof of non-exportable native signing.
7. Current Engine B migration version is 0047-notifications-inbox. The next migration prefix is expected to be 0048, subject to live-main recheck.

Added the source-backed integration design with logical data records, authority checks, atomic transaction requirements, legacy compatibility and migration sequence. No HTTP route or SQL DDL was invented.

## 2. Acceptance status

| Criterion | Status |
|---|---|
| Canonical Engine B source identified | PASS |
| Existing account/device/session lifecycle mapped | PASS |
| Existing key-purpose separation mapped | PASS |
| Existing approval flow classified correctly | PASS |
| Existing revocation boundary mapped | PASS |
| Logical F-01 backend data model documented | PASS, design only |
| Logical operations and transaction requirements documented | PASS, design only |
| Exact API route contract approved | NOT APPROVED |
| SQL migration implemented | NOT IMPLEMENTED |
| Native AIRK/DIK signer implemented | NOT IMPLEMENTED |
| Independent cryptographic review | NOT RUN |
| Runtime tests for this documentation stage | NOT RUN |

## 3. Validation

- GitHub App source inspection against main SHA da4b8b2bbd01cf00f6510cc61e03d94082385ba1.
- Migration directory inventory confirms 0047 as current latest migration; migrate.js declares SCHEMA_VERSION 0047-notifications-inbox.
- No code, schema, API route, native provider, UI or runtime guard changed.
- No build or test is claimed for this source-audit document.

## 4. Five previous tasks

1. Calls Engine B account/device API audit.
2. Flutter/Rust key-storage and purpose-separation audit.
3. Preliminary device-identity review and F-01 trust-anchor finding disposition.
4. CTO-selected AIRK/RAK root and recovery architecture.
5. F-01 Account Identity Root Key ADR and continuity handoff.

## 5. Five next tasks

1. Obtain independent cryptographic review of AIRK/RAK, root rotation, directory and transparency model.
2. Freeze signature suite, wire encoding, recovery derivation and transparency witness format.
3. Convert logical backend operations into an exact versioned API/OpenAPI and SQL schema contract.
4. Implement additive migration 0048 plus PostgreSQL/memory-store parity after contract freeze.
5. Implement native signing provider, enrollment, recovery, directory, revocation and adversarial tests.

## 6. Remaining-work checklist

- [ ] Independent cryptographic review.
- [ ] Freeze cryptographic suite and canonical serialization.
- [ ] Freeze recovery phrase derivation and QR payload.
- [ ] Freeze transparency witness/quorum contract.
- [ ] Freeze Engine B API/OpenAPI and schema.
- [ ] Add migration 0048 and schema marker.
- [ ] Implement backend identity root, enrollment, directory and rotation.
- [ ] Implement native non-exportable AIRK/DIK signing.
- [ ] Add PostgreSQL/memory parity and adversarial tests.
- [ ] Run exact-SHA CI and physical Android/iOS acceptance.

## 7. WBS and non-claims

No WBS percentage is increased. Calls internal weights remain 18/14/20/10/18/10/10; Beta 1.0 baseline remains 42% implementation / 31% verification.

No product implementation, migration, API route, crypto approval, external audit, physical-device acceptance, Calls media activation, merge or release acceptance is claimed.
