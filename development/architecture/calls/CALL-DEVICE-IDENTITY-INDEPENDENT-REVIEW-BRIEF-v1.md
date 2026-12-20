# Independent cryptographic review brief — InOne Calls device identity v1

- Date: 2026-12-19
- Status: **REVIEW REQUEST / NOT A REVIEW RESULT**
- Target proposal: `CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`
- Scope: InOne Beta 1.0 personal 1:1 P2P calls.
- Independence requirement: the reviewer must not be the author or implementer of the protocol being reviewed.

## Reviewer instructions

Perform an adversarial, source-aware cryptographic design review. Do not implement code, change repository files, select algorithms by preference, or infer that an unresolved proposal choice is approved. Review the complete proposal, relevant Calls ADRs, threat model, verified Engine B API contract, and the existing account/device enrollment, revocation, step-up and key-storage code. Identify exact source paths and line ranges for every repository-dependent assertion.

The objective is to determine whether the proposed protocol can authenticate the exact remote InOne device and bind that identity to the actual WebRTC DTLS peer certificate under an actively malicious or compromised signaling service, push provider, TURN relay, or competing device.

## Required review questions

### 1. Trust anchor and directory authenticity — P0

1. What cryptographically authenticates the device-key directory when the signaling/API service is compromised and can substitute, omit, reorder, replay or equivocate about public-key records?
2. Is the proposed trust anchor already available in the approved InOne account/device identity model? Cite its exact implementation and security assumptions.
3. If no defensible trust anchor exists, specify the minimum new protocol or transparency mechanism required. Do not propose reusing MLS group secrets, MLS signing material, biometric step-up keys, cleanup keys or bearer tokens.
4. Can an attacker enroll a key for another account/device, roll back a key version, suppress revocation, or present different directory views to the two endpoints?

### 2. Cryptographic scheme and key lifecycle — P0

1. Evaluate viable signature schemes against actual Rust, Android and iOS platform support, including secure-key generation, signing, verification, encoding and interoperability.
2. Assess whether hardware-backed/non-exportable keys are mandatory, optional or capability-tiered, and how attestation can be trusted without overstating platform guarantees.
3. Review enrollment authorization, fresh authentication, rotation, revocation, backup/restore, reinstall, device migration and account recovery.
4. Verify private key material cannot cross into Dart/Flutter/JS, logs, telemetry, crash reports or exportable application storage.
5. Recommend a scheme only with concrete security rationale, platform compatibility evidence, versioning and test vectors.

### 3. Canonical transcript and domain separation — P0

1. Review the proposed endpoint statement and mutual transcript for complete context binding: protocol version, audience, purpose, call ID, generation, account/device identities, roles, peer pair, media mode, challenge, expiry, DTLS fingerprint and statement hashes.
2. Identify ambiguity, omitted fields, duplicate encodings, canonicalization hazards, downgrade paths and cross-protocol/cross-call signature reuse.
3. Compare deterministic CBOR and other suitable encodings. Specify exact canonical rules and byte-level test vectors if a recommendation is possible.
4. Confirm all signatures use distinct, explicit domain-separation labels and bind the exact encoded bytes.

### 4. WebRTC DTLS fingerprint binding — P0

1. Determine whether the selected native WebRTC SDKs expose the actual local and remote DTLS certificate fingerprints at the required lifecycle points on supported Android/iOS versions.
2. Distinguish SDP text parsing from authoritative peer-connection/certificate state. Identify renegotiation, ICE restart, certificate rotation and SDP munging hazards.
3. Verify the signed local fingerprint corresponds to the certificate actually used by the local peer connection and that the peer compares it to the actual remote DTLS certificate.
4. Analyze downgrade, fingerprint substitution, stale SDP, peer-connection replacement and reconnect attacks.
5. State precisely when media may become active and how an already-active media session is stopped on any binding failure.

### 5. Challenge, replay and state-machine safety

1. Review nonce entropy, single-use consumption, expiry, clock skew, retry and idempotency behavior.
2. Analyze concurrent challenge consumption, duplicate requests, delayed/reordered signaling, stale call generations and terminal-state resurrection.
3. Ensure call state, device authorization, key status and challenge consumption are checked atomically where required.
4. Assess per-device rate limits and denial-of-service implications without permitting account-wide denial through an unrelated device.

### 6. Multi-device, revocation and races

1. Analyze simultaneous accepts from multiple recipient devices and simultaneous caller-device selection.
2. Verify atomic winner selection and isolation of losing devices.
3. Verify revocation blocks new challenges, signaling and media continuation within a precisely defined consistency bound.
4. Verify replacing an endpoint requires a new call generation and a fresh mutual transcript.
5. Identify behavior during key rotation and revocation while a call is connecting or active.

### 7. Threat model and privacy

Assess MITM, malicious signaling, malicious push, malicious TURN, compromised API credentials, compromised application process, rooted/jailbroken devices, device cloning, account takeover, replay, downgrade, resource exhaustion and metadata leakage. Distinguish threats the protocol prevents from threats requiring platform or operational controls. Review whether call IDs, directory records, logs and push payloads reveal unnecessary identity or relationship metadata.

### 8. Cross-platform test vectors and adversarial validation

Require:
- Positive Rust/Android/iOS vectors for key generation/import policy, public-key encoding, signing, verification, transcript serialization and transcript hashing.
- Negative vectors for each altered field, wrong audience, wrong role, wrong peer, wrong call generation, expired/replayed challenge, revoked key, stale key version, non-canonical encoding, signature substitution and fingerprint mismatch.
- Differential tests proving byte-for-byte identical transcript encoding and signature verification across platforms.
- State/race tests for concurrent accept, revocation, rotation, retry and terminal-state transitions.
- A clear statement of which claims cannot be tested in CI and require physical devices or independent platform attestation.

## Required deliverables

Return a signed or otherwise attributable review report containing:

1. Executive verdict: APPROVE / APPROVE WITH REQUIRED CHANGES / REJECT / INSUFFICIENT EVIDENCE.
2. Findings ranked Critical / High / Medium / Low, each with threat, exploit preconditions, impact, exact proposal section and remediation.
3. Trust-anchor decision with evidence and explicit residual risk.
4. Recommended or rejected signature scheme, canonical encoding and domain-separation design, with platform support evidence.
5. DTLS fingerprint extraction and verification feasibility for the actual selected Android/iOS SDK versions.
6. Exact protocol state machine and race/revocation requirements.
7. Cross-platform test-vector specification and adversarial test matrix.
8. Explicit unresolved questions and conditions that must be satisfied before production implementation or media enablement.

Do not edit the protocol proposal or production code. Submit findings as a separate report so the owner can review and decide each material change.

## Acceptance boundary

- This brief is not evidence that a review has occurred.
- The protocol remains **NOT CRYPTOGRAPHICALLY APPROVED / NOT IMPLEMENTED** until an independent report is received, findings are resolved, a versioned protocol is approved and the owner accepts the result.
- No production media may be enabled solely because the WBS addendum was approved.
- Keep all call UI/actions visible. Enforce security per call/device; do not introduce a global feature-off or permit unverified media.
