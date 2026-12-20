

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## Calls device identity review response — 2026-12-20

- Owner-uploaded Claude review is preserved verbatim at `development/reports/2026-12-19-independent-review-calls-device-identity-v1.md`; SHA-256: `5554c9f59d7de9553e117b21fb3cfb39d3f01466cb24783a0062fe0d8dd15f01`. It is a preliminary AI source review, not a signed independent cryptographer report; it did not test physical devices.
- Review response and revised work plan: `development/architecture/calls/CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md`. Protocol v1 remains REJECTED for implementation/media enablement; trust anchor (F-01), native non-exportable signing keys (F-04), and physical DTLS fingerprint proof (F-05) remain open.
- PR #305 (`calls/device-scoped-control-2026-12-20`) head `78ce39a79f62269fcba3c7c7d7ed77db8d50f010`: all 9 returned exact-SHA pull_request workflows PASS. PR remains Draft/open/unmerged; no merge authorization has been given. Device-scoped control is not cryptographic peer authentication.
- PR #304 remains the documentation/review continuation. Its new review response does not approve an algorithm, trust anchor, wire format, native key provider or media activation.
- Do not merge the blanket 503/global identity-false guard as a permanent product solution. Keep approved call controls visible and report precise per-call/device errors; media remains fail-closed until signed device identity and actual DTLS fingerprint verification pass.
- Calls WBS internal weights 18/14/20/10/18/10/10 remain approved. Top-level WBS v1.1 and Beta 1.0 baseline 42% implementation / 31% verification are unchanged; no progress percentage is raised by this review.


## F-01 Account Identity Root Key architecture — 2026-12-20

- CTO-selected design is documented in `development/architecture/calls/ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md`.
- Architecture: primary-device-only AIRK private key, separate offline Recovery Authority Key (RAK), per-device DIK certificates, QR first-contact verification, signed monotonic device directory, independently witnessed transparency checkpoints, and RAK-authorized root rotation after primary-device loss.
- This is design-only. Signature suite, encoding, recovery mnemonic derivation, witness quorum and platform floor await independent cryptographic review.
- PR #304 remains Draft/open/unmerged and contains this continuation. PR #303 and #305 remain separate open candidates; none was merged by this stage.
- No product code, migration, API route, native provider or runtime behavior changed. No builds/tests or physical-device checks were run.
- No cryptographic approval, Calls media enablement or WBS progress increase is claimed.
- Stage report: `development/reports/2026-12-20-f01-account-identity-root-architecture.md`.


## F-01 Engine B source audit — 2026-12-20

- Source-backed backend integration design: `development/architecture/calls/ACCOUNT-IDENTITY-ENGINE-B-INTEGRATION-DESIGN-v1.md`.
- Report: `development/reports/2026-12-20-f01-engine-b-identity-source-audit.md`.
- Main source baseline inspected: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- Engine B has no AIRK/RAK, root-signed device certificates, signed directory or root rotation records. Existing /approvals is session approval only; biometric, cleanup and MLS keys are purpose-specific and cannot be reused.
- Current device revocation revokes operational sessions but does not publish a peer-verifiable root-signed directory update.
- Current migration version is 0047; next prefix expected 0048 after live-main recheck.
- Source audit and backend contract design only. No code, migration, route or native key provider implemented; no tests/builds run for this documentation stage.


## F-01 API and SQL schema contract — 2026-12-20

- Added OpenAPI 3.1 draft: `development/architecture/calls/account-identity.openapi.yaml`.
- Added logical SQL contract: `development/architecture/calls/ACCOUNT-IDENTITY-SQL-SCHEMA-CONTRACT-v0.1.md`.
- Added stage report: `development/reports/2026-12-20-f01-api-sql-contract.md`.
- Contract operations cover identity genesis/read, enrollment challenge/proof/primary approval, signed directory and revocation update, RAK root rotation/history, authorized peer directory reads and independent transparency checkpoint evidence.
- SQL contract defines current root, immutable root history, device certificates, enrollment requests, directory snapshots, append-only events and cached external checkpoint/witness evidence.
- Both contracts are design-only. No API route, SQL DDL, migration 0048, runtime code or crypto implementation was added.
- Main source baseline audited: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`; migration 0047 was the latest at that baseline. Recheck live main before reserving 0048.
- Cryptographic suite, canonical encoding, recovery derivation, transparency format/quorum, payload limits and final rate thresholds remain open pending independent review and implementation-level source reconciliation.
- PR #304 remains Draft/open/unmerged. No tests/builds run for this documentation-only stage.


## F-01 independent AIRK/RAK cryptographic review — 2026-12-20

- Review request: `development/architecture/calls/F-01-AIRK-RAK-INDEPENDENT-CRYPTO-REVIEW-BRIEF-v1.md`.
- Preparation report: `development/reports/2026-12-20-f01-independent-crypto-review-package.md`.
- Scope covers AIRK/RAK/DIK root trust and recovery, API/SQL security, native Android/iOS key custody, transparency, device lifecycle and Calls DTLS fingerprint binding.
- The report must be attributable and authored by a qualified reviewer independent of the design author/implementer. The previous owner-uploaded AI review is not sufficient.
- No reviewer was contacted and no independent report was received in this stage. No crypto suite, encoding, KDF/mnemonic, witness quorum or platform security floor is approved.
- No implementation, migration 0048, runtime routes, native provider, test or physical-device acceptance was added/run. PR #304 remains Draft/open/unmerged; no WBS progress or media enablement.

## F-01 API contract hardening — 2026-12-20

- Added authorized peer root-history endpoint to support verification of root-rotation chains.
- Added exact-event transparency inclusion proof and consistency source tree size.
- Identity/directory/root-history responses now carry explicit transparency state. Write operations distinguish committed-but-pending evidence with HTTP 202; clients must not trust pending/unavailable states.
- Added `.github/workflows/f01-openapi-contract.yml` (Redocly CLI pinned at 1.34.5) and made exact-SHA acceptance wait for this validator when relevant files change.
- Report: `development/reports/2026-12-20-f01-api-contract-hardening.md`.
- Latest recorded SHA before continuity updates: `e48a4a72734a128efa816cee44b3dac7f383f0f7`; recheck exact head and Actions after all commits.
- No runtime route, SQL DDL, migration 0048, native key provider or cryptographic implementation. Independent AIRK/RAK review remains outstanding. PR #304 Draft/open/unmerged.

## F-01 enrollment proof contract correction — 2026-12-20

- `ProofRequest` now echoes the exact one-time challenge as well as the DIK signature. This reconciles the API with the SQL rule that only a challenge hash is stored.
- Server must hash/compare the supplied challenge, verify state/expiry and DIK signature, then atomically consume it to prevent replay.
- Report: `development/reports/2026-12-20-f01-enrollment-proof-contract-review.md`.
- Design-only. No runtime implementation or crypto choices. Independent AIRK/RAK review remains outstanding. New exact-SHA checks are required.

## F-01 enrollment lifecycle contract — follow-up

- Enrollment proof now echoes challenge + signature; server must compare challenge hash, validate state/expiry and consume atomically.
- Added primary-device enrollment denial operation and bounded own root-history response.
- Report: `development/reports/2026-12-20-f01-enrollment-proof-contract-review.md`.
- Latest contract change: `8893a83`; follow-up report: `0d4a294`. Recheck PR head and exact-SHA checks after continuity commits.
