# DirectConversation V2 Stage 2 — native capability source audit

- Date: 2026-12-09
- Status: **AUDIT COMPLETE / IMPLEMENTATION BLOCKED**
- Repository: `vahe210991-cloud/InOne-chat`
- Base branch/SHA: `main` / `550b750d93631046684af7a84f14694b105009d9`
- Task branch: `feat/direct-conversation-native-capability-stage2-2026-12-09`
- Related architecture PR: #236 (`4cbd229075f757f783da36da73a93a54bd964e7b`), open
- Related schema PR: #239 (`ee158f1f7bbb7b13a7fd1931a590419ed04e0775`), open, Draft, not merged

## Task and result

Advance DirectConversation V2 to Stage 2 by auditing the existing native key-storage boundary and defining the implementation gate for a separate device-bound DirectConversation capability identity.

**Result:** the existing Rust secure-store interface stores and returns serialized private key bytes through `Entry::get_secret()` / `set_secret()`. Its current MLS identity alias is `com.inone.mls.device-signing-identity.v1`; it is not a DirectConversation identity and must not be reused. The generic keyring API does not establish a non-exportable, hardware-backed signing key. Therefore, it is not sufficient evidence for the required native-only capability.

Relevant source:
- `mobile/rust/src/secure_store.rs`: `device_signing_identity_entry`, `load_device_signing_identity`, `save_device_signing_identity`.
- `mobile/rust/Cargo.toml`: `keyring-core`, Android `android-native-keyring-store`, iOS `apple-native-keyring-store`.
- `mobile/rust/src/api/session.rs`: existing account/device session lifecycle and coordination.
- `development/reports/2026-12-09-revoked-device-cleanup-auth-stage1-audit.md`: cleanup signing identity is a separate purpose and lifecycle.

## Stage 2 capability design constraints

The DirectConversation capability must be a new identity and namespace, independent of:
- MLS device-signing identity;
- cleanup signing identity from PR #232;
- optional biometric step-up identity;
- SQLCipher database keys and account session tokens.

Required native behavior:
1. Generate a P-256 signing key through platform-native APIs, not by creating a generic serialized keypair in Rust and placing it in a generic secret slot.
2. Android: use Android Keystore EC signing with private-key export disabled; request StrongBox when supported and report the actual security level. Do not claim StrongBox/hardware backing when unavailable.
3. iOS: use Keychain/Security framework key generation, prefer Secure Enclave where supported, and explicitly represent fallback protection level. Do not claim Secure Enclave when unavailable.
4. Expose only public-key enrollment material and a Rust-owned signing operation. Private key bytes must never cross FRB/Dart or enter logs/diagnostics.
5. Bind enrollment and every proof to account, exact device, DirectConversation purpose, server audience, conversation ID, binding generation, nonce, issued-at and expiry.
6. Consume one-time challenges atomically before signature acceptance; invalid signatures consume the challenge too. Enforce expiry, replay rejection, rate limits and revocation serialization.
7. Key loss, unsupported platform protection, revoked device, stale generation or missing membership must fail closed. Rotation/re-enrollment must be explicit and auditable.
8. Keep cleanup challenge/fetch/ACK and DirectConversation capability endpoints and storage completely separate.

The challenge fields above are protocol requirements for design review, not implemented API routes. No endpoint names or production request/response contracts are introduced by this report.

## Dependency and integration status

- PR #239 schema migration is not on `main`. Stage 3 backend resolver work depends on the aggregate/backing schema. Do not invent or expose routes before the schema and API contract are integrated.
- PR #236 describes the staged architecture and negative test matrix. It remains an open documentation PR.
- No DirectConversation capability API, key provider, route, database table, Flutter DTO, FRB binding or feature activation was changed in this stage.
- Calls product activation is not part of this task and was not changed.

## Acceptance criteria

| Criterion | Status |
|---|---|
| Existing native key storage audited | PASS (source audit) |
| Existing MLS/cleanup/biometric identities kept separate | PASS (design constraint recorded; no code changed) |
| Android non-exportable signing provider implemented and tested | NOT RUN |
| iOS native signing provider implemented and tested | NOT RUN |
| Platform protection level accurately reported | NOT RUN |
| Rust-owned signing API with no private-key DTO | NOT RUN |
| Challenge replay/expiry/revocation tests | NOT RUN |
| Backend enrollment and atomic challenge persistence | BLOCKED by approved contract and schema integration |
| Exact-SHA GitHub Actions for this branch | NOT RUN (report commit only) |

**Stage 2 status: NOT ACCEPTED.** This audit identifies the concrete implementation boundary; it is not a capability implementation or security acceptance.

## WBS and progress

DirectConversation has no dedicated approved row in Beta 1.0 WBS v1.1. Calls/DirectConversation WBS addendum is not approved in the repository baseline. No WBS weights or progress percentages are changed or inferred.

## Five previous tasks

1. DirectConversation V2 aggregate architecture documented in PR #236.
2. Stage 1 schema foundation implemented in PR #239.
3. Stage 1 exact-head GitHub Actions reviewed: all six workflow runs and their listed jobs completed successfully on `ee158f1f7bbb7b13a7fd1931a590419ed04e0775`.
4. Current `main` revalidated at `550b750d93631046684af7a84f14694b105009d9`.
5. Existing Rust key-store and account/device lifecycle source audited for Stage 2.

## Five next tasks

1. Specify Android Keystore and iOS Keychain/Secure Enclave provider APIs, key attributes, access control, rotation and deletion semantics.
2. Add platform-native P-256 generate/public-key/sign/delete primitives with explicit protection-level reporting.
3. Add Rust-owned DirectConversation capability facade and tests proving no private key crosses FRB/Dart or diagnostics.
4. Finalize the Direct-specific enrollment/challenge contract and PostgreSQL atomic consume/replay model after resolving the schema dependency.
5. Run Android/iOS native builds, Rust tests, backend PostgreSQL concurrency tests and exact-SHA GitHub Actions; independent security review remains required.

## Repository changes

This stage changes documentation only:
- `development/reports/2026-12-09-direct-conversation-stage2-native-capability-audit.md`
- `development/SESSION-LOG.md`
- `docs/continuity/CURRENT-STATE.md`
- `docs/continuity/NEXT-SESSION.md`

No merge, deployment, main mutation, secrets/settings change or feature activation.
