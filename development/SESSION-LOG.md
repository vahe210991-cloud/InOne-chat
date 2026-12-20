

## 2026-12-18 — PR #293 / #299 main synchronization and migration sequence

- Synchronized both Draft PR branches with live `main` at `f8cd2ce65995c89f2706441938e5582cdf996658` using Actions merge commits. PR #293 merge commit: `e6c2c8235ed94437c5c9cd861f6c645940805d7c`; PR #299 merge commit: `454af11d736231fbebc165b1c7c03d4e1606edc8`. Each has main as its second parent; both branches compare 0 behind.
- Resolved overlapping host/docs/Gradle changes without replacing either PR's implementation. Preserved the approved-screen host adapter and current main owner decision. Merged iOS/OpenMLS workflow updates were committed through GitHub App after the Actions runner completed the Git merge.
- Exact-head migration integrity caught the duplicate `0046` prefix. Kept `0046-beta1-six-mobile-flows.sql`; renamed notifications inbox to `0047-notifications-inbox.sql`; updated its marker and `SCHEMA_VERSION` to `0047-notifications-inbox`. Both SQL additions remain in `schema.sql`.
- The failed migration-integrity check belonged to the pre-correction SHA and must not be treated as the final result. Re-run and inspect all applicable Actions on the final SHA after the synchronization report commit.
- Report: `development/reports/2026-12-18-pr293-pr299-main-sync.md`. Both PRs remain Draft/open/unmerged; no merge to main, branch deletion or force update was performed.


## 2026-12-20 — Calls device identity review response

- Preserved the owner-uploaded Claude review verbatim at `development/reports/2026-12-19-independent-review-calls-device-identity-v1.md`; SHA-256 `5554c9f59d7de9553e117b21fb3cfb39d3f01466cb24783a0062fe0d8dd15f01`.
- Added `development/architecture/calls/CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md` and stage report `development/reports/2026-12-20-calls-device-identity-review-response.md`. Updated Calls README and continuity current-state/next-session/source-of-truth.
- The review is a preliminary AI-assisted source review, not a signed independent cryptographer opinion; no physical Android/iOS device testing was performed. Protocol proposal v1 remains rejected for implementation/media enablement.
- F-01 trust anchor, F-04 native non-exportable signer, F-05 physical DTLS fingerprint proof remain open. P-256, fixed binary encoding and AIK/TOFU remain candidates only.
- PR #305 exact head `78ce39a79f62269fcba3c7c7d7ed77db8d50f010` has 9 returned pull_request workflow runs PASS, including exact-SHA acceptance. PR #305 remains Draft/open/unmerged and is not live-main behavior.
- PR #304 documentation branch updated; exact head after this session's final commit must be re-fetched and all applicable Actions rerun/inspected. No test/build is claimed for the documentation change itself.
- No global 503 feature-off guard is accepted as product behavior. Keep call controls visible; keep media fail-closed for each unverified call/device.
- No merge, production media activation, external cryptographer acceptance or WBS progress change.
- Report: `development/reports/2026-12-20-calls-device-identity-review-response.md`.


## 2026-12-20 — F-01 Account Identity Root Key architecture

- Continued PR #304 from its exact main-based branch; before work it was 17 commits ahead / 0 behind, with merge base equal to main `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- Added `development/architecture/calls/ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md`: primary-device-only non-exportable AIRK, independent offline RAK recovery phrase, per-device DIK certificates, QR first-contact verification, signed monotonic directory, transparency witnesses, recovery rotation and explicit lost-all-credentials behavior.
- CTO selected the architecture structure; signature suite, encoding, mnemonic derivation, witness quorum and platform floor remain pending independent cryptographic review.
- Added stage report `development/reports/2026-12-20-f01-account-identity-root-architecture.md`. No product code, schema, API, native provider or runtime guard changed. No builds/tests run.
- PR #304 remains Draft/open/unmerged. PR #303 and #305 remain separate open candidates; no merge was performed.
- No WBS progress increase, cryptographic approval, physical-device acceptance or media enablement.
- Exact-SHA Actions must be inspected on the final PR head after all documentation commits.
- Report: `development/reports/2026-12-20-f01-account-identity-root-architecture.md`.

- Reconciled `CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md` with the new ADR: the earlier AIK/TOFU text is now explicitly historical, F-01 structural design points to the selected AIRK/RAK model, and remaining choices are technical review gates rather than owner crypto questions. Commit: `14f8b099231fda47c11fbad35eaebb5e99ade1a0`.


## 2026-12-20 — F-01 Engine B identity source audit

- Audited canonical Engine B schema/server/store/migrations and mobile Rust secure storage on main SHA `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- Confirmed no AIRK/RAK root record, root-signed device certificate, signed device directory or root-rotation history exists on main.
- Confirmed `/approvals` is a session approval flow only; `device_signing_keys` is optional biometric step-up; `device_cleanup_signing_keys` is organization cleanup; `device_keys` is MLS material. None may be reused for F-01.
- Confirmed current device revocation is operational/session revocation, not a peer-verifiable root-signed directory update.
- Confirmed generic keyring storage of MLS/cleanup bytes does not prove non-exportable AIRK/DIK signing.
- Added `development/architecture/calls/ACCOUNT-IDENTITY-ENGINE-B-INTEGRATION-DESIGN-v1.md` and report `development/reports/2026-12-20-f01-engine-b-identity-source-audit.md`.
- Current schema/migration version is 0047; next migration prefix expected 0048 after rechecking live main.
- No product code, API, schema or native provider changed. No tests/builds run for this source-audit stage.
- Report: `development/reports/2026-12-20-f01-engine-b-identity-source-audit.md`.


## 2026-12-20 — F-01 API and SQL schema contract

- Revalidated the F-01 backend contract against Engine B main baseline `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`: bearer-session device resolution, route conventions, existing biometric endpoint purpose, revocation transaction, centralized rate-limit module, migration 0047 and the repository's Contact Card OpenAPI example.
- Added `development/architecture/calls/account-identity.openapi.yaml` (OpenAPI 3.1 draft) for identity genesis/read, new-device enrollment/proof/approval, signed directory, root rotation/history, peer directory access and transparency checkpoint retrieval.
- Added `development/architecture/calls/ACCOUNT-IDENTITY-SQL-SCHEMA-CONTRACT-v0.1.md` for root/current state, immutable root history, device certificates, enrollment requests, signed directory snapshots, append-only events and cached external transparency evidence.
- Added stage report `development/reports/2026-12-20-f01-api-sql-contract.md`.
- All artifacts are design-only. No route, SQL DDL, migration 0048, store implementation, crypto suite, wire encoding, native provider or runtime behavior was added.
- API security boundary uses server-resolved account/device context; peer directory reads require existing authorized relationship and conceal unauthorized/absent subjects with the same 404.
- Existing operational device revocation remains separate from peer-verifiable AIRK-signed directory revocation. Transparency witnesses remain external; Engine B is only a cache/distribution point.
- No tests/builds were run for this documentation-only stage. Independent cryptographic review remains mandatory before implementation.
- PR #304 remains Draft/open/unmerged. Exact head and Actions status must be rechecked after the final continuity/PR metadata updates.
- Report: `development/reports/2026-12-20-f01-api-sql-contract.md`.


## 2026-12-20 — F-01 independent AIRK/RAK cryptographic review package

- Added `development/architecture/calls/F-01-AIRK-RAK-INDEPENDENT-CRYPTO-REVIEW-BRIEF-v1.md`, a targeted review request for the CTO-selected AIRK/RAK/DIK model and its OpenAPI/SQL contracts.
- Scope includes trust bootstrap/account takeover, AIRK non-exportability, RAK entropy/mnemonic/KDF/recovery theft, enrollment and root-rotation races, signed directory/revocation, transparency witnesses, API/database authority boundaries, QR first contact, native Android/iOS key custody and actual WebRTC DTLS fingerprint binding.
- Requires an attributable report by a qualified reviewer independent of the design author/implementer, with verdict, ranked findings, source paths/line ranges/exact SHAs, platform evidence and cross-platform adversarial test vectors.
- Earlier owner-uploaded AI review remains preliminary context only. The prior generic Calls identity review brief is historical context and does not itself review AIRK/RAK.
- Added report `development/reports/2026-12-20-f01-independent-crypto-review-package.md`.
- This work prepares the request only. No reviewer was contacted, no independent report was received, and no crypto choice is approved. No runtime code, migration, tests or physical-device checks were added/run.
- PR #304 remains Draft/open/unmerged; no WBS progress increase or Calls media enablement.

## 2026-12-20 — F-01 API contract hardening

- Audited the F-01 OpenAPI draft against the AIRK/RAK ADR and SQL transaction contract.
- Added authorized peer root-history retrieval, exact identity-event inclusion proofs, explicit transparency state and 202 responses while independent witness evidence is pending.
- Added pinned Redocly OpenAPI validation workflow and wired it into the exact-SHA acceptance gate.
- Initial Redocly run on SHA `abac07f9348872b9f7f3b7b8b8d1743e37da227c` passed with one non-blocking missing-license warning. Latest head and checks must be revalidated after continuity commits.
- Report: `development/reports/2026-12-20-f01-api-contract-hardening.md`.
- Design-only: no routes, DDL, migration, native key provider or crypto implementation. Independent review remains mandatory. PR #304 remains Draft/open/unmerged.

## 2026-12-20 — F-01 enrollment proof contract review

- Found a protocol/API inconsistency: enrollment challenge was returned to the target device and only its hash persisted, but `ProofRequest` carried only a signature. Server could not compare the submitted nonce to the stored hash or reconstruct the signed challenge message.
- Corrected `ProofRequest` to require the exact issued `challenge` plus `signature`; specified hash comparison, expiry/state checks, signature verification and atomic one-time consumption.
- Report: `development/reports/2026-12-20-f01-enrollment-proof-contract-review.md`.
- Design-only; no runtime route or crypto implementation. Exact signed-message encoding remains blocked on independent review.
- Previous exact SHA `b513157c` had all functional checks green; acceptance gate was still running when checked. New commits require a fresh exact-SHA validation run.

## 2026-12-20 — F-01 enrollment lifecycle follow-up

- Completed API lifecycle review after fixing the challenge proof request.
- Added `POST /identity/enrollments/{enrollmentId}/deny` for the AIRK-authorized primary device; state transition is atomic and only applies while awaiting primary approval.
- Bounded own root-history response to 256 entries.
- Updated report: `development/reports/2026-12-20-f01-enrollment-proof-contract-review.md`.
- New OpenAPI revision is awaiting exact-SHA CI. No runtime changes; independent crypto review remains a hard gate.
