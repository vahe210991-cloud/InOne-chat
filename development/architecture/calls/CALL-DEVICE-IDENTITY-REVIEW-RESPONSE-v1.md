# Calls device identity v1 — review response and revised work plan

- Date: 2026-12-20
- Status: **REVIEW RESPONSE / DESIGN FOLLOW-UP — NOT AN APPROVED CRYPTOGRAPHIC PROTOCOL**

> F-01 architecture follow-up (2026-12-20): the CTO-selected structural model is now documented in [ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md](ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md). That ADR supersedes the candidate-only root-authority discussion below where they conflict. It does not approve algorithms, serialization, platform claims or production cryptography.
- Scope: InOne Beta 1.0 personal 1:1 calls.
- Reviewed input: [Independent review, Claude, 2026-12-19](../../reports/2026-12-19-independent-review-calls-device-identity-v1.md)
- Uploaded source SHA-256: `5554c9f59d7de9553e117b21fb3cfb39d3f01466cb24783a0062fe0d8dd15f01`
- Main source snapshot: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Device-scoped implementation candidate: PR #305, head `78ce39a79f62269fcba3c7c7d7ed77db8d50f010` (all 9 returned exact-head workflows PASS; PR remains Draft/unmerged).

## 1. Review authority and acceptance boundary

The uploaded report is an AI-assisted source review by Claude, not a signed opinion from an independent cryptographer. It did not run physical Android/iOS devices and explicitly does not satisfy the independent-review acceptance gate. Its findings are treated as actionable audit findings, not as cryptographic approval.

The report rejects protocol proposal v1 for implementation/media enablement. This response preserves that rejection. No algorithm, trust anchor, wire encoding, key-attestation claim, or media activation is approved by this document.

## 2. Finding-by-finding disposition

| Finding | Severity | Disposition | Required next action |
|---|---|---|---|
| F-01: no trust anchor for device-key directory | Critical | **STRUCTURAL DESIGN DOCUMENTED / INDEPENDENT REVIEW PENDING** | Review the AIRK + offline RAK + primary-device authority model, QR bootstrap, root rotation, signed directory and transparency witnesses in ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md. |
| F-02: main call relay lacks device binding and cryptographic peer authentication | Critical | **PARTIALLY MITIGATED ON PR #305 BRANCH ONLY** | PR #305 implements device-scoped control/signaling but is not merged. Keep media fail-closed until signed peer identity and actual DTLS binding are verified. |
| F-03: multi-device winner is not device-bound | High | **IMPLEMENTED IN PR #305 CANDIDATE; NOT MERGED** | Preserve exact-device answer winner and sender-scoped signaling. Merge only after owner authorization and exact-SHA checks. |
| F-04: keyring storage is not a non-exportable signing key | High | **OPEN** | Implement native signing APIs, not secret-byte storage through generic keyring. Detect hardware protection level and report it honestly. |
| F-05: real DTLS fingerprint access is not proven on phones | High | **OPEN** | Validate stats extraction and certificate correlation on physical Android/iOS devices, including ICE restart, renegotiation and TURN. |
| F-06: server cannot stop an already-established direct P2P media path | High | **PARTIALLY ADDRESSED** | PR #305 terminates device-bound server call state on revocation. Add authenticated keepalive/revocation propagation and define the maximum residual media window. |
| F-07: signature scheme | Medium | **OPEN DECISION** | P-256 is a candidate, not an approved selection. Compare platform guarantees, signature encoding, attestation and cross-platform verification. |
| F-08: deterministic transcript encoding | Medium | **OPEN DECISION** | A fixed binary format is a candidate, not an approved selection. Specify strict lengths, field order, rejection rules and cross-platform vectors. |
| F-09: STUN/TURN metadata and relay policy | Medium | **OPEN** | Define owned STUN/TURN, short-lived scoped credentials, retention and optional relay-only mode. No paid infrastructure provisioning is authorized here. |
| F-10: account-only rate limits | Medium | **OPEN** | Add device and IP abuse controls with privacy-preserving keys and tests. |
| F-11: SDP/ICE data retention and logs | Low | **RETAIN / VERIFY** | Keep terminal signal deletion; verify no SDP, ICE credentials, tokens or private key material enter logs/telemetry. |
| F-12: Dart-visible SDP/statistics parsing | Low | **FOLLOW-UP** | Keep parsing/validation in the native/Rust trust boundary where practical; Dart must not receive private key material. |

## 3. F-01 trust-anchor design questions

The review proposes an Account Identity Key (AIK), device certificates signed by the AIK, a signed monotonic device list with a previous-version hash and expiry, TOFU pinning, and out-of-band QR/fingerprint verification. This is a useful candidate, but it is **not adopted yet**. The following gaps must be resolved before code:

1. **Bootstrap:** how the first AIK is created and how a first-contact client distinguishes a legitimate AIK from one substituted by a malicious server.
2. **Multi-device authority:** how a second or later device is authorized without copying a long-lived account-root private key into every device or making a supposedly hardware-protected key exportable.
3. **Recovery and root rotation:** how account recovery, loss of every active device, suspected root compromise and AIK rotation work without silently trusting the server to replace the root.
4. **Anti-equivocation:** how clients detect two different device-list versions or contents presented to different peers. A hash chain served by the same server is insufficient unless the list is signed by an independently trusted account root and clients persist the highest accepted version.
5. **Revocation freshness:** exact list expiry, clock-skew policy, stale-list behavior and how an online client learns a revocation while a P2P media session is already active.
6. **First-contact UX:** whether QR/safety-number comparison is mandatory, optional with a warning, or required only for high-assurance calls. The residual first-contact MITM risk must be explicit.

### Historical candidate model for evaluation (superseded by the F-01 ADR)

- An account-scoped public root identity is pinned by each peer on first contact.
- A device-list snapshot is signed by that root and contains a strictly increasing version, previous snapshot hash, issue/expiry times, and active/revoked device-key certificates.
- Each device call key is purpose-separated and bound to one account/device, with a certificate chain terminating at the pinned root.
- New-device enrollment requires a cryptographically verifiable authorization from an already trusted account device. The current `/approvals` flow is **not** such a signature mechanism: source inspection shows a six-digit code displayed to the new device, approval by an authenticated existing device, and a one-time `pollSecret` claim that returns a session. It may be reused for delivery/UX only; it does not sign a device-key certificate or establish an account root. An authenticated bearer session or server-generated approval record is not itself a root of trust.
- Clients persist the highest accepted list version and root fingerprint. Rollback, same-version equivocation, invalid signature, unknown root change, or expired list blocks peer authentication for that call and surfaces a precise error.
- Root recovery/rotation requires a separately specified recovery ceremony and visible peer re-verification. The server must not be able to silently replace the root.

This historical candidate section is retained for review provenance only. The current structural decision is in ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md: AIRK stays on the primary device; additional devices receive root-signed certificates; RAK authorizes emergency root rotation. Do not implement this historical candidate independently.

## 4. F-02 and the owner’s visible-function rule

The review recommends merging the recovery branch's global HTTP 503 guard before further work. That recommendation is **not adopted as a product solution** because the owner explicitly requires that approved functions and controls remain visible and that incomplete functionality receive a precise blocked/error state rather than a global feature-off switch.

The security boundary remains fail-closed:

- Keep call screens, incoming Answer/Decline, outgoing call actions and status visible.
- Keep call control operations available where their exact device/session authorization is valid, including decline/end cleanup.
- Do not treat account authentication, TLS, device ID strings or device-scoped session authorization as cryptographic peer identity.
- Do not enable microphone/camera tracks or declare media ready until the exact peer's signed device identity and actual DTLS fingerprint are verified.
- A specific unverified call/device receives a stable reason such as `peer_identity_unverified`, `device_key_untrusted`, `device_list_stale` or `dtls_fingerprint_mismatch`; never fake success.
- Do not merge the blanket 503 or hard-coded global identity=false guard as permanent behavior. Replace temporary containment with exact per-call/per-device verification in the same coherent release change.

PR #305 is not yet merged, so live `main` still has the older account-scoped call API. No production media client is accepted on the basis of PR #305.

## 5. F-04/F-05 platform implementation boundary

### Native call signer

The final design must expose a narrow native interface such as generate-or-load, sign exact bytes for an explicit purpose, return public key/capability metadata, rotate, revoke and delete. Private key bytes must never cross into Dart/Flutter/JavaScript or logs.

- Android: evaluate Android Keystore EC signing with hardware security level detection (TEE/StrongBox where available). Do not infer hardware backing from successful key creation. Set and test the minimum supported API policy; the report identifies API 23 as the relevant P-256 hardware boundary while the plugin minimum is API 21.
- iOS: evaluate Secure Enclave P-256 signing. Keychain-protected secret bytes are not equivalent to a non-exportable Secure Enclave key. App Attest is application attestation, not direct attestation of the Secure Enclave call key.
- Capability classes must distinguish hardware-attested, hardware-self-reported and software-backed keys. Never label iOS key material hardware-attested unless a verifiable mechanism actually attests that key.
- Unsupported devices retain visible call controls and receive an explicit media-security capability error.

No platform key implementation starts until the trust anchor, signature scheme, serialization and version floor are approved.

### DTLS fingerprint binding

The report's source inspection suggests WebRTC stats may expose certificate/fingerprint data, but this is not proof of runtime behavior. The final client must:

1. Create local and remote media tracks disabled.
2. Read the local fingerprint from the actual local SDP after `setLocalDescription`.
3. After DTLS reaches connected, obtain the relevant local/remote certificate and transport stats.
4. Prove the remote certificate ID maps to the expected remote DTLS fingerprint; reject missing, ambiguous, multiple-conflicting or non-SHA-256 fingerprints.
5. Compare the actual remote fingerprint with the signed peer endpoint statement.
6. Enable tracks only after mutual transcript confirmation and every check passes.
7. Close the peer connection and preserve a precise error on mismatch, ICE restart with changed certificate, renegotiation mismatch or stale call generation.

Physical-device acceptance is mandatory on supported Android/iOS versions. Emulator/source inspection alone is NOT PASS.

## 6. Implementation sequence

| Order | Work package | Exit evidence | State |
|---:|---|---|---|
| 0 | Device-scoped call control | PostgreSQL and memory parity, atomic Answer race, sender-device signal isolation, revoke cleanup, exact-SHA CI | PR #305 candidate: CI PASS; owner merge authorization pending |
| 1 | Trust-anchor ADR | Bootstrap, multi-device, recovery, rotation, anti-equivocation and first-contact policy explicitly decided | OPEN |
| 2 | Signature and wire-format specification | Approved algorithm/encoding/domain labels plus Rust/Android/iOS/backend positive and negative vectors | OPEN |
| 3 | Native signing provider | Non-exportable platform key tests, capability reporting, rotation/revocation tests | OPEN |
| 4 | Device directory and call challenge service | Signed device-list verification, monotonic versions, one-use challenges, replay/race tests | OPEN |
| 5 | DTLS binding client | Real stats/certificate correlation and disabled-track gate on physical Android/iOS | OPEN |
| 6 | Revocation and liveness | Signed keepalive, revocation propagation, measured maximum termination window | OPEN |
| 7 | Abuse/privacy/operations | Device/IP rate limits, TURN credentials, safe telemetry and retention tests | OPEN |
| 8 | Independent acceptance | Signed cryptographer report, adversarial suite, physical-device matrix, final release review | OPEN |

## 7. Remaining technical decisions before cryptographic implementation

The CTO has selected the structural authority and recovery model in ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md. The following technical details remain deliberately unselected until independent cryptographic review:

1. Signature suite, curve/algorithm and verified hardware compatibility.
2. Canonical serialization, domain separation, field bounds and cross-platform test vectors.
3. Recovery phrase wordlist, entropy encoding and key derivation.
4. Transparency log format, independent witness topology, quorum and consistency proofs.
5. Directory/checkpoint TTL, clock-skew policy and call authorization lease duration.
6. Minimum Android/iOS versions and evidence required to claim hardware protection.

These are technical review gates, not requests for the owner to choose cryptographic primitives. No algorithm or implementation is approved by this response.

## 8. WBS and acceptance

- B1-CALL-01 Backend Call Control: PR #305 device-scoped slice, pending owner merge approval.
- B1-CALL-02 Authenticated Signaling: device-scoped authorization is not cryptographic signaling authentication; remaining work is OPEN.
- B1-CALL-03 Mobile RTC and UI: visible controls are required; DTLS binding and physical-device proof remain OPEN.
- B1-CALL-05 E2EE and Device Identity: this document is design follow-up only; no implementation progress is claimed.
- B1-CALL-07 TURN and Operations: no TURN provisioning or operational readiness is claimed.

The approved internal Calls WBS weights remain 18/14/20/10/18/10/10. Top-level WBS v1.1 and the Beta 1.0 baseline (42% implementation / 31% verification) are unchanged. This review response does not increase any progress percentage.

## 9. Previous and next tasks

### Previous tasks (evidence-linked)
1. Source audit of Engine B call routes and account/device identity boundary — documented in PR #304.
2. SDK compatibility/source inspection — documented in PR #304.
3. Device-scoped control implementation — PR #305, exact-SHA checks passed; not merged.
4. PostgreSQL migration and memory-store parity — included in PR #305 candidate.
5. Uploaded review preserved verbatim with SHA-256 above.

### Next tasks
1. Owner decision on trust-root bootstrap and recovery ceremony.
2. Independent cryptographer review of the AIK/device-list model and threat boundaries.
3. Freeze signature algorithm and exact byte-level transcript format only after review.
4. Implement native Android/iOS call signing providers behind the approved interface.
5. Validate real DTLS fingerprint correlation and revocation liveness on physical devices.

## 10. Explicit non-claims

This response is not a cryptographic approval, independent expert audit, implementation, physical-device result, production readiness decision, media activation, TURN deployment or PR merge authorization.


### Source-backed finding: existing device approval is not a cryptographic root

In Engine B `server.js` on main SHA `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`, the new-device flow creates a six-digit approval code and a random `pollSecret`; an existing authenticated device submits the code, and the new device later claims the result using the poll secret. The flow authorizes session enrollment but does not produce a signature over the new device's call public key, an account root key, or a signed device-list version. Therefore it cannot be treated as the F-01 trust anchor without a new cryptographic layer and a separate review.
