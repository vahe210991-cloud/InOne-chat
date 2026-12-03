# InOne Calls — Call Identity protocol draft

- **Дата:** 2026-12-03
- **Статус:** DRAFT FOR SECURITY REVIEW; not approved for production
- **Область:** Beta 1.0 P2P personal calls only
- **Related:** ADR-CALLS-E2EE-SECURITY.md, CALLS-THREAT-MODEL.md

## 1. Security goals and non-goals

Goals:
- Authenticate the account-bound device participating in a call independently from chat MLS identity and biometric step-up identity.
- Bind call authorization and the exact WebRTC DTLS certificate fingerprint to a signed, fresh call transcript.
- Prevent signaling-server fingerprint substitution, device impersonation, replay and downgrade.
- Ensure no remote audio/video is accepted before peer verification succeeds.
- Revoke a device's ability to establish or continue Calls sessions when its device/key is revoked.

Non-goals:
- This draft does not claim a complete or independently verified E2EE implementation.
- It does not specify Beta 2.0 SFU/SFrame membership or recording.
- It does not make a compromised endpoint trustworthy.
- It does not treat TLS, push delivery, device ID strings or an access token alone as proof of peer identity.

## 2. Key separation and ownership

Each installation/device has a dedicated Call Identity signing key pair. One active key version per device is the default; overlapping old/new versions may exist only during a bounded rotation window.

- Private key: generated and used natively; never exported to Dart, backend, logs, crash reports or analytics.
- iOS: Keychain access control; prefer Secure Enclave-backed P-256 signing where supported. Define a documented Keychain fallback only if Secure Enclave is unavailable and owner/security review permits it.
- Android: Android Keystore non-exportable EC signing key; StrongBox-backed when available, otherwise hardware/software security level is recorded as capability evidence. No silent fallback after key invalidation.
- Server: stores public key, algorithm, key version, device/account binding, lifecycle status, creation/expiry and optional platform attestation evidence. Never stores private material.
- MLS signing key and biometric step-up ECDSA key remain separate and must not be reused or silently extended.
- The app's opaque device ID is a database/account binding identifier, not a cryptographic key.

**Candidate signature suite:** ECDSA P-256 with SHA-256, using strict DER or fixed-width IEEE-P1363 encoding selected once in the protocol, low-S normalization and test vectors. The final encoding, platform API compatibility and attestation policy require a cross-platform spike and independent review.

**Ephemeral key agreement:** a fresh per-call/per-handshake ECDH key pair. P-256 ECDH and X25519 remain candidates pending native SDK and key-provider interoperability. Do not derive ephemeral keys from the long-lived signing key.

## 3. Enrollment and proof of possession

1. Authenticated active device requests a one-time enrollment challenge.
2. Server returns random challenge (at least 256 bits), account/device binding, protocol domain string, expiry and challenge ID.
3. Native layer generates Call Identity key in protected storage.
4. Native layer signs canonical enrollment transcript containing challenge, account ID, device ID, key algorithm, key version, protocol domain and expiry.
5. Client submits public key, signature and supported platform key-protection metadata.
6. Server validates challenge freshness/single-use, active access-token device binding, device/account binding and signature.
7. Server stores public key as pending/active according to policy, and invalidates any previous key only after successful rotation transaction.
8. Optional platform attestation is additional evidence, not a universal guarantee. Record whether hardware-backed status is proven, unknown or unsupported.

Suggested logical operations (not existing routes): create challenge, register public key, rotate key, list own device key status, revoke key. Exact routes must be reconciled with Engine B before implementation.

## 4. Signed call transcript

Use a canonical binary representation or RFC 8785 canonical JSON. One format must be frozen before implementation. No ad-hoc JSON serialization or locale-dependent string encoding.

Transcript fields (all mandatory unless explicitly tagged):
- domain separator: `INONE-CALL-HANDSHAKE`;
- protocol version and signature suite identifier;
- opaque call ID;
- caller account ID and caller device ID;
- callee account ID and selected callee device ID;
- role (caller/callee) and media intent (audio/video);
- call creation/expiry timestamps and per-side random nonce;
- both sides' ephemeral ECDH public keys;
- both sides' exact DTLS certificate fingerprints, algorithm and normalized bytes;
- signaling session ID and transcript sequence number;
- negotiated WebRTC security profile and downgrade floor.

Each side signs the same canonical transcript hash with its own Call Identity private key. Signatures are exchanged through authenticated call-scoped signaling. Each peer verifies:
- signature against the public key pinned/registered for the expected account+device;
- active key status and device status via authenticated server state;
- exact call/account/device/role binding;
- freshness, nonce, expiry, sequence and protocol version;
- DTLS fingerprint equals the fingerprint of the actual PeerConnection certificate;
- no media is unmuted/rendered before verification.

The server can route and authorize but cannot forge a valid peer signature. A compromised server can still deny service, withhold/reorder messages or substitute the initial public-key directory binding. Authenticated enrollment alone does not cryptographically protect first contact against a malicious/compromised key directory. Before claiming protection against that attacker, add an independently verifiable key-transparency mechanism or user-verifiable safety number/out-of-band fingerprint confirmation, plus authenticated key-change warnings. This trust limitation is an explicit open security gate.

## 5. Handshake outline

1. Caller obtains server-authoritative call ID and callee device candidates.
2. Each endpoint obtains current Call Identity public key/version and generates fresh ephemeral ECDH material.
3. WebRTC PeerConnection creates DTLS certificate; app reads the exact local DTLS fingerprint from negotiated local description/certificate API.
4. Endpoints exchange public ephemeral keys and fingerprints through call-scoped signaling.
5. Both construct and sign the canonical transcript after both fingerprints and roles are fixed.
6. Both verify peer signature, expected account/device, server active/revocation status and transcript freshness.
7. Only after mutual verification may the WebRTC media gate open. If the chosen SDK cannot reliably gate remote tracks until verification, the SDK is not acceptable.
8. If an additional native FrameCryptor layer is selected, derive its per-call key material from the authenticated ECDH secret using a reviewed HKDF-SHA-256 schedule with transcript hash as context. Never reuse the signing key as a media key. FrameCryptor API, key epochs, rotation, crash/reconnect and failure semantics require separate proof.
9. DTLS-SRTP remains mandatory even if FrameCryptor is used. No plaintext fallback.
10. End/revoke/timeout destroys ephemeral secrets and media keys from process memory as far as platform APIs allow; no persistent media key storage.

This is a protocol outline, not an implementation-ready cryptographic specification. HKDF labels, ECDH suite, signature encoding, transcript canonicalization, key confirmation and media-key schedule must be frozen by independent cryptographic review.

## 6. Rotation and revocation

- Rotate Call Identity key on explicit rotation, device re-enrollment, suspected compromise, key invalidation or security policy expiry.
- Use atomic server transition: new key proof accepted, old key enters bounded retiring state, then old key revoked; no ambiguous active pair.
- Revoking device in the existing device service must also revoke all Call Identity keys, wake-up registrations and outstanding call tickets for that device.
- Active call: server publishes device-revoked event, denies further signaling/credential refresh and transitions call to failed/ended according to participant state. Client must close PeerConnection and discard call secrets.
- Revocation is checked at call creation, accept, signaling event, TURN credential issue/refresh and reconnect.
- No restoration of a revoked device/key from cached state.

## 7. Multi-device model

- A call is between two accounts; the initiating device is explicit.
- Server selects active callee devices from the authenticated account/device registry and creates one invitation per eligible device.
- All invited devices receive opaque wake-up. First authorized accept wins in a serializable/locked transaction.
- Winning device ID becomes the sole callee media endpoint. Other devices receive answered-elsewhere and cannot join the existing 1:1 call.
- A device cannot claim another device ID; identity is bound to authenticated token and server registry.
- If peer device changes after accept, tear down the prior handshake and establish a new transcript with fresh ephemeral keys and DTLS fingerprint. Never silently swap devices within an authenticated session.

## 8. Fail-closed requirements

Abort call setup and close media on:
- missing/unknown/revoked public key;
- invalid signature, encoding or transcript hash;
- mismatched account/device/call/role/fingerprint;
- replayed nonce/sequence, expired transcript or unsupported protocol;
- server cannot confirm active device/key status;
- ECDH/key derivation/FrameCryptor failure where that layer is required;
- peer connection changes DTLS certificate without a newly signed transcript.

No fallback to MLS key, biometric key, unsigned fingerprint, plaintext media or an unverified device.

## 9. Open decisions before implementation

1. Final signature encoding and P-256 platform interoperability.
2. ECDH suite (P-256 vs X25519) and native API support.
3. Whether native FrameCryptor is mandatory for Beta 1.0 or fingerprint-authenticated DTLS-SRTP is the minimum, given P2P-only topology.
4. Key attestation requirements and unsupported-device policy.
5. User-visible key-change/safety verification UX and first-contact key-directory trust (transparency vs out-of-band verification).
6. Canonical transcript serialization and exact signature test vectors.
7. Revocation propagation SLA and in-flight call behavior.
8. Independent reviewer and formal protocol approval.

**E2EE status: NOT PROVEN.** DTLS-SRTP is transport encryption. Peer identity binding, optional/required frame encryption, key lifecycle and independent review remain acceptance gates.


---

## Engine B / Flutter source reconciliation addendum — 2026-12-03

The current backend has a device/account binding suitable as an authorization anchor: Bearer token resolves to internal `device_key`; the active device record contains `user_id`, `device_id` and `revoked`. The current revoke operation is a PostgreSQL transaction that marks the device revoked and deletes MLS device key material, one-time keys, inbox and push registration/deliveries.

The current key stores are explicitly not Call Identity:
- `device_keys` stores MLS device key bundles.
- `device_signing_keys` stores the public JWK used by biometric step-up, one key per device.
- No Call Identity key registry or enrollment endpoint exists.

The Call Identity protocol therefore requires a separate registry with account/device FK binding, key version, algorithm, canonical public key bytes, proof-of-possession status, lifecycle state, creation/rotation/revocation timestamps and attestation evidence. Revoke integration must invalidate every active/retiring Call Identity key, invitations, signaling tickets and wake-up registrations for the device in the same authoritative transaction, then force active peers to close media.

Flutter currently has `flutter_secure_storage` and `cryptography`, but no reviewed native Call Identity signing bridge. The iOS/Android platform projects are generated from scripts; no Calls-specific Secure Enclave/Keystore signing or attestation path is present in the reviewed tracked source. Package presence is not proof of hardware-backed non-exportable signing.

First-contact trust remains P0: the server's public-key directory is not independently transparent today. A malicious initial registry can substitute a public key unless transparency or a user-verifiable safety-number/out-of-band mechanism is specified and independently reviewed. Key-change warning alone is insufficient for first contact.

No key algorithm, signature encoding, ECDH suite, FrameCryptor policy or E2EE claim is finalized by this source mapping.

## DirectConversation owner decision integration — 2026-12-03

The owner approved Option C. Call Identity enrollment remains device-scoped, but call authorization is now bound to the canonical DirectConversation aggregate:
- Call creation and peer resolution use `conversation_id`.
- Call Identity public keys never identify or authorize a conversation by themselves.
- The server verifies the authenticated device belongs to one of the two immutable conversation participants and is active/not revoked.
- Peer account and target devices are derived server-side from the DirectConversation aggregate and current device registry.
- The internal MLS backing `mls_room_id` is not a Call Identity key, call authorization token or public conversation identifier.
- Contact acceptance, block policy and call eligibility while first-contact state is pending remain explicit pending decisions.

See `CALLS-DIRECT-CONVERSATION-API-SPEC.md` and `CALLS-DIRECT-CONVERSATION-MLS-LIFECYCLE.md`. No key format or cryptographic trust claim is approved by this integration note.
