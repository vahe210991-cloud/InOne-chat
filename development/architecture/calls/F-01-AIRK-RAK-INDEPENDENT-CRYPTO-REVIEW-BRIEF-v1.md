# F-01 AIRK/RAK independent cryptographic review brief v1

- Date: 2026-12-20
- Status: **REVIEW REQUEST / NOT A REVIEW RESULT**
- Target design: `ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md`
- Supporting contracts: `account-identity.openapi.yaml`, `ACCOUNT-IDENTITY-SQL-SCHEMA-CONTRACT-v0.1.md`, `ACCOUNT-IDENTITY-ENGINE-B-INTEGRATION-DESIGN-v1.md`
- Product scope: InOne account identity, multi-device trust and Calls Beta 1.0 peer authentication.
- Independence: reviewer must be a qualified cryptographer/protocol security reviewer who did not author this design, this API/SQL contract or the implementation. A model-generated review alone does not satisfy this gate.
- Repository state: PR #304 is a Draft design branch. All target files are proposals, not deployed or accepted runtime behavior.

## 1. Reviewer mandate

Conduct an adversarial cryptographic protocol review of the AIRK/RAK/DIK architecture and its proposed server contract. Do not implement code, edit these documents, select primitives by preference, or treat a proposed invariant as proven. Return an attributable report with evidence and a clear verdict.

The central question is:

**Can InOne establish and preserve the correct account root and exact device identity despite a malicious/compromised Engine B, stolen session credentials, malicious push/TURN infrastructure, competing devices, device loss, recovery-secret theft, replay, rollback and split-view attacks?**

Review the complete design, not only the key hierarchy. Include API authority boundaries, persistence/transaction invariants, platform key custody and user recovery UX.

## 2. Materials to inspect

Read these repository documents and the actual source they reference:

1. `development/architecture/calls/ACCOUNT-IDENTITY-ROOT-KEY-ADR-v1.md`
2. `development/architecture/calls/ACCOUNT-IDENTITY-ENGINE-B-INTEGRATION-DESIGN-v1.md`
3. `development/architecture/calls/account-identity.openapi.yaml`
4. `development/architecture/calls/ACCOUNT-IDENTITY-SQL-SCHEMA-CONTRACT-v0.1.md`
5. `development/architecture/calls/CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md`
6. `development/architecture/calls/ADR-CALLS-E2EE-SECURITY.md`
7. `development/architecture/calls/CALLS-THREAT-MODEL.md`
8. `development/reports/2026-12-19-independent-review-calls-device-identity-v1.md` (owner-uploaded preliminary AI review; context only, not an independent cryptographer result).

Inspect the actual Engine B and mobile source on the exact base SHA recorded in the PR, then verify whether that base is still current. At minimum inspect:
- `inone-development-archive-0.6.0/engine/src/server.js` (session authentication, device resolution, approval and revoke flows);
- `inone-development-archive-0.6.0/engine/src/store.js` and `schema.sql` (transaction and persistence semantics);
- `inone-development-archive-0.6.0/engine/migrations/` and migration/version runner;
- `inone-development-archive-0.6.0/engine/src/rate-limit.js`;
- `mobile/rust/src/secure_store.rs` and platform-specific Android/iOS native key-provider code;
- current Flutter/WebRTC dependency and native SDK source/version, if available.

For repository-dependent claims, provide exact file paths, line ranges and commit SHA. If a required source or physical platform is unavailable, state INSUFFICIENT EVIDENCE rather than infer support.

## 3. P0: root trust and account takeover

1. Is AIRK a defensible account identity root when the existing account session, email/phone recovery or Engine B is compromised?
2. Can a stolen bearer session initialize a root, replace the root, enroll a DIK, revoke a device or alter the public identity subject without the required AIRK/RAK proof?
3. Is initial AIRK bootstrap trustworthy? Analyze first registration races, malicious server key substitution, account takeover before genesis, simultaneous genesis and server-side account/device binding.
4. Is the primary-device designation cryptographically authenticated and unambiguous? What prevents a server from presenting a different primary device or suppressing the real one?
5. Is there a safe migration path for existing accounts and legacy devices without silently trusting old sessions, MLS keys, biometric step-up keys, cleanup keys or bearer tokens?
6. Does a compromised primary device allow unauthorized enrollment/revocation, and what exactly can the user recover afterward?

Provide a precise authority matrix: what session possession alone permits, what AIRK permits, what RAK permits, and what neither can do.

## 4. P0: AIRK, RAK and recovery-secret construction

Evaluate separately:

- AIRK key generation, non-exportability, backup/restore behavior, hardware-backed guarantees, key invalidation and device replacement.
- RAK entropy, mnemonic encoding, checksum, wordlist/versioning, transcription error detection, derivation, memory-hard KDF if any, offline guessing resistance and secret zeroization.
- Whether the recovery phrase is genuinely high entropy and independent of account password/device biometrics.
- Whether a single phrase should authorize root rotation directly, or whether additional user-verification/confirmation and delay/notification controls are required.
- Recovery phrase display, confirmation, re-entry, clipboard, screenshots, backups, crash reports, accessibility tree, analytics, app-switcher snapshots and shoulder-surfing.
- RAK private material lifetime in process memory and behavior under app crash, backgrounding, screen lock and OS memory pressure.
- What happens if RAK is copied by malware, phished, exposed in a support interaction, or used from a rooted/jailbroken device.
- Whether a new RAK must be generated after each rotation, how old RAK authority is retired, and how clients authenticate that retirement.

Explicitly analyze the catastrophic cases:
A. AIRK lost, RAK safe.
B. AIRK compromised, RAK safe.
C. RAK stolen, AIRK safe.
D. Both stolen.
E. Both lost.
F. Account session stolen but AIRK/RAK safe.
G. Malicious server suppresses a successful recovery rotation from selected peers.

Do not assume that the phrase is safe merely because it is not sent to the server.

## 5. P0: algorithms, encoding and domain separation

Compare viable signing and key-agreement choices against actual supported Rust, Android and iOS capabilities. Evaluate:

- Secure generation and signing with non-exportable keys on supported OS/hardware versions.
- Cross-platform public-key encoding, signature encoding and verification consistency.
- Hardware-backed versus software-backed capability tiers; platform attestation limitations and trust roots.
- Key rotation and algorithm agility without downgrade or cross-suite confusion.
- Deterministic/canonical serialization candidates, including deterministic CBOR and suitable alternatives.
- Hash selection, domain separation, context binding and collision/second-preimage assumptions.
- Exact byte binding for genesis, device certificates, directory snapshots, recovery rotation, nonce/challenge, revocation tombstones and transparency leaves/checkpoints.

Do not approve an algorithm based only on crate presence or generic OS support. Cite current platform documentation and actual dependency versions. Specify byte-level test vectors for every accepted object and negative vectors for non-canonical or altered encodings.

## 6. P0: enrollment, directory and revocation protocol

Analyze the entire state machine:

- Genesis and primary device creation.
- New-device DIK proof-of-possession.
- Primary-device AIRK approval.
- Enrollment expiry, retry, duplicate requests and one-time challenge consumption.
- Device certificate binding to identity subject, server-resolved device, DIK, purpose, capabilities, root epoch, nonce and expiry.
- Full signed directory snapshots, version increments, previous-hash linkage and tombstones.
- Operational device/session revocation versus cryptographic peer-verifiable revocation.
- Revocation while a call is connecting or active.
- Concurrent enrollment, revocation and root rotation.
- Recovery rotation racing with old-root enrollment or revocation.
- Root history validation and retirement of old roots.

Prove or disprove these invariants:
1. A challenge is consumed at most once, atomically with the operation it authorizes.
2. A stale root epoch, directory version or previous hash cannot commit.
3. Same version with a different hash is always rejected.
4. A revoked certificate cannot be reactivated by replay or stale snapshots.
5. A root rotation advances exactly one epoch and cannot fork into two accepted roots.
6. No ordinary session, email/SMS approval, MLS key, biometric key or cleanup key can authorize an identity-level mutation.
7. PostgreSQL and memory-store adapters have equivalent externally observable security and race semantics.

## 7. P0: transparency and malicious-server equivocation

The proposal requires an append-only transparency log and independent witnesses. Review:

- Whether a transparency log is necessary and sufficient for the stated split-view threat.
- Leaf format, signed tree head/checkpoint, inclusion and consistency proofs, gossip and witness roles.
- Witness independence, key custody, rotation, compromise, quorum, availability and collusion assumptions.
- Whether a 2-of-3 or other quorum can be justified; do not accept a threshold without a threat and availability analysis.
- How clients bootstrap witness keys and update that registry safely.
- How clients detect server omission, stale checkpoints, split views, forked roots and selectively hidden revocations.
- What happens when witnesses are unavailable, inconsistent or compromised.
- Whether checkpoint publication must complete before a new identity/device state can be trusted, and how the API reports committed-but-not-yet-witnessed state.

Engine B must not be treated as its own independent witness. Specify the minimum deployable architecture and the residual trust that remains.

## 8. P0: API and database contract security

Review OpenAPI and SQL contract as security specifications, not just shapes:

- Client-supplied `identitySubjectId`, device IDs, enrollment IDs, root epochs, suite IDs and timestamps: identify which are untrusted input and how each is bound to session/server state.
- Genesis endpoint idempotency, duplicate account registration and identity-subject collision handling.
- Whether enrollment approval binds the exact target device and exact DIK that initiated the challenge.
- Whether directory update requests can omit/reorder active certificates or tombstones.
- Whether the server verifies all public signed statements or merely stores client-supplied bytes.
- Whether the API allows a root rotation without verifying the old RAK against the currently registered key.
- Whether peer directory authorization is consistent with existing contacts/individual-chat permissions and resists enumeration.
- Response cache controls, request/response size limits, content-type enforcement, schema validation and parser ambiguity.
- Rate limiting by account, authenticated device, IP/network and operation; ensure one hostile device cannot lock out all other account devices.
- Database uniqueness, foreign keys, locking, transaction isolation, append-only enforcement, nonce uniqueness and crash/retry behavior.
- Durable outbox semantics and the distinction between persisted state and independently witnessed state.
- Privacy of public subject IDs, device IDs, logs, metrics, push payloads and error responses.

Report every API/schema ambiguity that could create a protocol fork or security bypass. Propose exact contract changes, but do not edit the files.

## 9. P0: first-contact verification and peer identity

Review QR/safety-number bootstrap:

- What exactly is encoded and signed?
- Does QR fingerprint bind AIRK, identity subject, protocol/suite version and recovery epoch?
- Can QR capture or relay be abused by an attacker?
- How are users shown changed roots, new devices, recovery events and revoked devices?
- Can a contact be tricked into silently accepting a new root after recovery?
- What happens to previously verified contacts when a root rotates?
- How are identity verification and directory freshness presented without making users believe an unverified contact is verified?

A first contact must not become verified solely because Engine B returned a key.

## 10. P0: binding identity to Calls media

This review must connect F-01 to actual call authentication:

- Determine whether the selected Android/iOS WebRTC SDKs expose the actual local and remote DTLS certificate fingerprints at required lifecycle points.
- Prove that DIK-authenticated statements bind the exact peer connection and actual DTLS certificate, not merely SDP text.
- Bind protocol version, audience, call ID, call generation, account/device identities, roles, peer pair, media mode, fresh challenge, expiry, transcript hash and DTLS fingerprints.
- Analyze ICE restart, renegotiation, peer-connection replacement, reconnect, multiple recipient devices, simultaneous Answer and revocation during active media.
- Specify exactly when media may start and what must synchronously stop media on binding failure.

Do not infer actual fingerprint extraction from parsing SDP. Cite SDK version, API and platform evidence. Physical Android/iOS testing remains a separate acceptance requirement.

## 11. Required adversarial scenarios and test vectors

At minimum provide attack narratives, expected safe outcomes and executable test-vector specifications for:

- Stolen bearer session initializes or replaces identity.
- Server substitutes AIRK/RAK during genesis.
- Malicious server enrolls an attacker DIK.
- Wrong-account or wrong-device DIK proof.
- Replayed, expired, duplicated or concurrently consumed nonce.
- Directory rollback, same-version equivocation and broken previous-hash chain.
- Server omits revocation or presents split views to two contacts.
- Old-root and new-root operations race.
- Recovery phrase brute force, phishing, theft and replay.
- Malicious server suppresses recovery rotation.
- Revoked device continues signaling or active media.
- Device reinstall/restore silently changes identity authority.
- Android/iOS produce different signed bytes for the same logical object.
- Non-canonical encoding, wrong suite, wrong domain, wrong audience or purpose substitution.
- QR relay, fingerprint substitution and silent root-change acceptance.
- DTLS fingerprint mismatch, stale SDP and peer-connection replacement.
- Concurrent enroll/revoke/rotate and retry after partial failure.

Include positive and negative vectors that can be shared across Rust, Android and iOS. Separate CI-testable claims from claims requiring physical devices, platform attestation or external witnesses.

## 12. Required deliverables

Return an attributable report containing:

1. Executive verdict: **APPROVE / APPROVE WITH REQUIRED CHANGES / REJECT / INSUFFICIENT EVIDENCE**.
2. Findings ranked Critical / High / Medium / Low, each with attack preconditions, impact, evidence, affected document/section and remediation.
3. Explicit trust-anchor and account-takeover analysis.
4. AIRK and RAK lifecycle/recovery analysis, including entropy and mnemonic/KDF requirements.
5. Recommended or rejected crypto suite, canonical encoding, domain separation and exact test-vector specification, with current platform evidence.
6. Enrollment, directory, revocation and root-rotation state machine with race analysis.
7. Transparency log/witness architecture, quorum rationale and residual trust.
8. API/SQL contract findings and exact required changes.
9. Android/iOS native key custody and actual WebRTC DTLS fingerprint feasibility.
10. Adversarial test matrix and CI versus physical-device acceptance boundary.
11. Unresolved assumptions, residual risks and explicit conditions before implementation/media enablement.
12. Reviewer identity/qualifications, review date, exact source commit(s), tools/methods and conflict-of-interest statement.

## 13. Acceptance gate

- This brief is a request, not a review result.
- The previous owner-uploaded AI review is preliminary context only and does not satisfy this gate.
- No algorithm, encoding, KDF, mnemonic format, witness quorum or platform security tier is approved until the independent report is received and findings are resolved.
- No migration 0048, runtime identity routes, native key provider or cryptographic implementation should begin before the protocol-critical findings are resolved.
- Calls UI remains visible. Unverified identity/device blocks only the affected cryptographic operation/media, with a precise reason; no global feature-off.
- No Calls WBS progress increase, production readiness or media activation is implied by preparing this review brief.
