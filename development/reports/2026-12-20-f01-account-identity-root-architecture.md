# F-01 Account Identity Root Key — stage report

- Date: 2026-12-20
- Workstream: Account Identity / Calls device trust anchor, B1-CALL-05 dependency.
- Branch: `calls/sdk-compatibility-spike-2026-12-19`
- PR: [#304](https://github.com/vahe210991-cloud/InOne-chat/pull/304), Draft/open/unmerged.
- Base: `main` at `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- Main-first comparison before work: branch was 17 commits ahead, 0 behind; merge base equals the exact main SHA.
- Architecture artifact: `development/architecture/calls/ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md`.
- Architecture file commit: `13267ce1e7d4bc8ef0ce7dcbb63767911c8f24f3`.
- Calls README index commit: `5ac732bc4d5ac745f637890fd9009c6370b49703`.

## 1. Actual result

Defined the F-01 account identity trust architecture:

1. AIRK private key is generated and retained only on the primary trusted device in a native hardware-protected signing provider. It is never copied to other devices.
2. A separate high-entropy Recovery Authority Key is represented by an offline user-held recovery phrase; only its public key is registered.
3. Every device creates its own purpose-specific Device Identity Key. The AIRK signs device certificates and signed directory snapshots.
4. Only the primary identity device performs normal device enrollment/revocation. Other devices do not receive root signing authority.
5. Loss of the primary device is handled by RAK-authorized root rotation to a newly generated hardware-backed root. The old private root is not restored or copied.
6. First-contact trust requires QR/safety-number verification. TOFU alone is not accepted as protection against a malicious server.
7. Signed monotonic device directories, local anti-rollback state, and an independently witnessed transparency log are required to detect stale/split views.
8. The backend stores public records and signatures only; no private root, recovery or device key is uploaded.
9. If all devices and the recovery phrase are lost, account access may be recovered separately, but the old cryptographic identity cannot be retained. Contacts must verify a new identity.

The design explicitly separates cryptographic device identity from account login/session approval and prohibits reuse of MLS, biometric, cleanup, session and SQLCipher keys.

## 2. Acceptance status

| Criterion | Status |
|---|---|
| CTO architecture structure selected and documented | PASS |
| Bootstrap and first-contact threat addressed | PASS, design level |
| Multi-device enrollment authority specified | PASS, design level |
| Recovery and root rotation specified | PASS, design level |
| Server compromise and directory rollback addressed | PASS, design level; transparency witness topology remains open |
| Signature suite / encoding / mnemonic derivation approved | NOT APPROVED |
| Independent cryptographer review | NOT RUN |
| Native key providers implemented | NOT IMPLEMENTED |
| Backend API/schema implemented | NOT IMPLEMENTED |
| Adversarial tests executed | NOT RUN |
| Physical Android/iOS acceptance | NOT RUN |
| Production Calls media enabled | NOT APPROVED |

## 3. Validation

- GitHub source inspection and branch ancestry comparison only.
- No code, database migration, API route, native provider or runtime behavior changed.
- No builds or tests were run for this documentation-only architecture stage.
- Exact-SHA GitHub Actions for the final PR head must be checked after the last documentation commit. No check result is claimed in this report.

## 4. Five previous tasks

1. Engine B Calls account/device authorization source audit.
2. Flutter/Rust key storage and purpose-separation audit.
3. Calls WebRTC/DTLS compatibility source audit.
4. Device-scoped call-control candidate prepared in PR #305 (not merged).
5. Preliminary AI-assisted review findings preserved and dispositioned in PR #304.

## 5. Five next tasks

1. Obtain an independent cryptographer review of AIRK/RAK bootstrap, root rotation, directory and transparency model.
2. Freeze signature suite, deterministic encoding, recovery phrase derivation and platform floor only after review.
3. Define the canonical Engine B identity record/enrollment/directory/rotation/revocation API contract from existing source.
4. Implement native AIRK/DIK signing providers with honest hardware capability reporting.
5. Implement recovery, enrollment, anti-rollback, transparency, replay and concurrency tests before Calls DTLS integration.

## 6. Remaining-work checklist

- [ ] Independent cryptographic review.
- [ ] Signature suite and wire format decision.
- [ ] Recovery phrase standard and derivation decision.
- [ ] Independent transparency witness/quorum design.
- [ ] Backend contract and migration design.
- [ ] Android Keystore and iOS Secure Enclave native signing implementation.
- [ ] Device enrollment, directory and revocation implementation.
- [ ] Recovery and root rotation implementation.
- [ ] Adversarial tests and exact-SHA CI.
- [ ] Physical-device validation and Calls DTLS binding.

## 7. WBS and non-claims

No Calls WBS percentage is increased. The approved internal Calls weights remain 18/14/20/10/18/10/10. Top-level WBS v1.1 and Beta 1.0 baseline remain 42% implementation / 31% verification.

No cryptographic approval, independent audit, product implementation, test pass, physical-device result, production media activation, merge or release acceptance is claimed.


## 8. Review-response reconciliation

- Updated `CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md` to point to this ADR as the current F-01 structural design and to distinguish CTO architecture decisions from the remaining technical choices reserved for independent review.
- The historical candidate discussion is retained for provenance and must not be implemented separately.
- Review-response reconciliation commit: `14f8b099231fda47c11fbad35eaebb5e99ade1a0`.
