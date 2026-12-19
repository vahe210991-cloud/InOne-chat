# InOne Calls — device identity and DTLS binding protocol proposal v1

- Date: 2026-12-19
- Status: **DESIGN PROPOSAL — NOT CRYPTOGRAPHICALLY APPROVED; NOT IMPLEMENTED**
- Scope: Beta 1.0 personal 1:1 P2P calls.
- Parent decisions: ADR-CALLS-01, ADR-CALLS-03, CALLS-THREAT-MODEL.md.
- Current source boundary: CALLS-API-CONTRACTS-VERIFIED.md.
- No production media may be enabled on the basis of this proposal alone.

## 1. Security objective

A signaling service, push provider or TURN relay must not be able to substitute the remote participant's WebRTC endpoint and successfully establish media with an attacker-controlled endpoint. Each endpoint must prove possession of a dedicated call identity key belonging to the exact active InOne device, and must cryptographically bind that proof to the call context and the WebRTC DTLS certificate fingerprint used by the peer connection.

The server's bearer session, TLS connection, account ID, device ID string, push payload, SDP sender field or successful WebSocket connection is not by itself proof of peer identity.

## 2. Non-negotiable key separation

Each device requires a dedicated call-signing identity with its own enrollment, rotation, revocation and protected-storage lifecycle.

It MUST NOT reuse:
- MLS group secrets, message keys, KeyPackages or MLS signing material;
- the optional biometric step-up signing key;
- the revoked-device cleanup signing key;
- access/refresh tokens or any server bearer credential.

The source already has separate MLS, biometric and cleanup identity purposes. Existing device IDs are identifiers, not cryptographic proof. The call identity must therefore be a new namespace and server record, bound by foreign key to the exact account/device record.

Private call-key material is generated and used in the native Rust/platform layer. It is never returned to Dart, Flutter UI, JavaScript, logs, analytics or crash reports. Android Keystore and iOS Keychain/Secure Enclave are candidate protected providers; hardware-backed/non-exportable guarantees must be detected and reported rather than assumed. A device that cannot satisfy the approved key protection policy must expose a precise unsupported/unverified state and must not start media.

**Algorithm decision remains open.** P-256 is a candidate because the repository already has backend validation experience for P-256 public JWKs and mobile platform support, but that does not prove it is the correct call protocol choice. Ed25519 or another scheme must not be substituted without compatibility and cryptographic review. The final signature scheme, key encoding, deterministic transcript encoding, domain-separation labels and library versions require an independent cryptographic reviewer’s approval and published test vectors.

## 3. Enrollment and trust binding

Proposed lifecycle:

1. The device is enrolled through the existing authenticated device lifecycle. Call-key enrollment is a separate explicit operation, not an implicit side effect of login.
2. The native client generates a new call-only key pair in protected platform storage. The private key is non-exportable where the platform supports it.
3. The client submits only the public key, key ID, algorithm/scheme identifier, key version and platform capability evidence. Private JWK members or private key bytes are rejected.
4. The backend validates the public key and binds it to the exact account ID and device record. Enrollment/rotation requires the approved fresh-authentication/step-up policy.
5. The backend returns a versioned device-key certificate/record, with status and validity, through an authenticated identity-directory contract. The certificate must not be treated as trustworthy merely because it arrived over signaling.
6. Rotation is atomic: new key becomes active, old key is retired for new calls, and in-flight calls follow a defined transition policy. Device revocation atomically blocks new call credentials and signaling; active calls are terminated or explicitly re-authenticated under a reviewed policy. Default proposal: terminate active calls on revocation.
7. Removing a device removes its call-key authorization. Public-key retention needed for audit must not grant any access.

The trust model for authenticating the backend's device-key directory against a compromised signaling service is an unresolved P0 decision. It must be anchored in the approved InOne account/device identity model, not solved by trusting a key delivered by the same signaling channel. Do not reuse an MLS secret or existing signing key as a call key merely to fill this gap.

## 4. Per-call challenge and endpoint binding

For each call and each selected endpoint, the backend issues an independent cryptographically random, single-use challenge. The challenge is bound server-side to:
- protocol version and server audience;
- exact opaque call ID;
- exact account ID and active device record;
- endpoint role (caller or callee);
- exact peer account/device pair;
- selected media mode (audio/video);
- unique nonce, issue time and expiry;
- call state and current call generation.

The client creates its WebRTC peer connection and obtains the DTLS certificate fingerprint from the actual local peer connection/SDP. It must not accept a caller-supplied or server-substituted fingerprint as local truth.

Each endpoint creates a canonical signed endpoint statement containing at minimum:
- protocol and schema version;
- server audience and purpose/domain-separation label;
- call ID and call generation;
- local account/device identity and role;
- exact remote account/device identity and expected role;
- media mode;
- local DTLS fingerprint algorithm and value;
- local ephemeral call-key/public-key commitment, if retained by the final reviewed design;
- challenge nonce, issued-at and expiry;
- one-time transcript identifier.

The native call identity key signs the canonical statement. The server verifies the signature against the registered public key for that exact active device and consumes the challenge atomically. Invalid signatures, stale challenges, wrong role, wrong device, wrong peer, altered call generation or revoked keys are rejected. Challenge consumption and call-state authorization must be transactionally race-safe.

The remote endpoint independently verifies the signature and device-key trust binding, checks every call/device/role/expiry field, and compares the fingerprint in the signed statement with the fingerprint actually offered by the remote WebRTC peer connection. Any mismatch prevents the peer connection from reaching a media-ready state.

## 5. Mutual transcript confirmation

A single signed offer is not enough to prove that both endpoints agree on the same pair of peers.

After both endpoint statements are available, each endpoint constructs the same ordered two-party transcript:
- protocol version and call generation;
- caller endpoint statement hash;
- callee endpoint statement hash;
- both account/device bindings;
- both DTLS fingerprints;
- both challenge identifiers and expiry bounds.

Each endpoint signs a confirmation over the hash of this complete transcript with a distinct confirmation domain-separation label. Media is permitted only after each side has verified:
1. the other endpoint statement signature and trust binding;
2. its own endpoint statement remains current and matches the local peer connection;
3. the peer fingerprint matches the actual remote DTLS fingerprint;
4. the other endpoint's confirmation signature matches the exact same transcript hash;
5. the server call state is still connecting and both device authorizations remain active.

The transcript serialization must be deterministic and unambiguous. Deterministic CBOR is a candidate, not yet selected. A canonical encoding, exact byte-level test vectors and cross-platform Rust/Android/iOS parity must be approved before implementation.

## 6. Signaling message authentication and replay protection

Every signaling event is bound to:
- protocol version, call ID and call generation;
- sender account/device ID and sender role;
- event type (offer, answer, ICE, reconnect or terminal action);
- strictly increasing per-device sequence number;
- expiry and unique event ID;
- hash of the exact payload bytes.

The native call identity key authenticates the envelope. The server independently enforces active call membership, exact device scope, event-type role rules, sequence monotonicity, size limits, expiry and idempotency. The receiver verifies the sender signature and rejects duplicate, stale, reordered-beyond-policy, cross-call, cross-generation or wrong-device events.

SDP and ICE remain signaling metadata, not media. Push contains no SDP/ICE, fingerprints, keys, TURN credentials or reusable call authorization. Do not log full SDP, ICE candidates/credentials, signatures, private keys or media.

## 7. Multi-device and device-revocation semantics

- Invitations are delivered only to currently active devices of the recipient account.
- The first valid accept performs an atomic compare-and-set from ringing to connecting and binds the call to the exact accepting device.
- Other recipient devices receive an answered-elsewhere terminal notification for their local invitation. They cannot attach to the winning peer session.
- Caller-side multi-device policy must also select one exact caller device before endpoint binding; the server must not silently allow several devices to share a call identity.
- A revoked or rotated-out device cannot obtain new challenges, send signaling, refresh call credentials or continue an active call after the revocation transaction commits.
- Replacing either endpoint device requires a new call generation and fresh challenges/signatures. Never splice a new device into an old transcript.
- Terminal call states cannot be resurrected by delayed offers, ICE candidates, retries or push delivery.

## 8. Failure behavior and visible UI

The UI keeps outgoing and incoming routes, Answer, Decline, End, mute, speaker, camera and audio-only controls visible and reachable.

A protected operation reaches the real backend/native path and returns a precise state, such as:
- device call identity not enrolled;
- device key revoked or rotated;
- peer device identity could not be authenticated;
- challenge expired or replayed;
- DTLS fingerprint mismatch;
- unsupported platform key protection;
- call already accepted on another device;
- call expired or already terminal;
- network/signaling transport unavailable.

The UI must not claim the call connected, hide Answer, silently return, fake a successful action or use a global default-off switch. It must not bypass the authoritative guard. Media remains fail-closed for the specific unverified call/device.

## 9. Proposed backend data model (logical; no migration implied)

- `call_device_keys`: key ID, account ID, device FK, public key, scheme, key version, status, created/rotated/revoked timestamps and platform capability metadata.
- `call_challenges`: challenge ID, call ID/generation, account/device FK, role, purpose, nonce hash, issued/expiry/consumed timestamps.
- `call_endpoint_bindings`: call ID/generation, device FK, endpoint statement hash, DTLS fingerprint, challenge ID, signature verification state and timestamps.
- `call_signaling_events`: call ID/generation, sender device FK, sequence, event ID, payload hash/payload, signature and expiry.

The exact schema, retention, public-key directory response, foreign keys, locking order and memory-store parity must be derived from canonical Engine B patterns before implementation. Do not copy the logical names into migrations without review.

## 10. Required adversarial verification

- MITM substitutes its own SDP/DTLS fingerprint while preserving the original signaling session.
- Signaling server replays an old endpoint statement, challenge, confirmation or ICE event.
- Cross-call, cross-account, cross-device and caller/callee role substitution.
- Multi-device accept race and caller-device replacement race.
- Key rotation/revocation concurrent with challenge issuance, accept and active media.
- Expired challenge, duplicate challenge consumption and invalid-signature guessing.
- Downgrade to older protocol, weaker signature scheme, unbound fingerprint or plaintext media.
- SDP fingerprint differs from the actual remote DTLS certificate.
- One endpoint has unsupported protected key storage or missing private key.
- Reconnect/ICE restart cannot resurrect terminal calls or reuse stale transcript generations.
- No private key, SDP, ICE credential, media payload or raw push token appears in logs/analytics/crash reports.
- PostgreSQL and in-memory adapters enforce identical authorization and state invariants.
- Rust/native test vectors match backend verification byte-for-byte on Android and iOS.

## 11. Open P0 decisions before implementation

1. Which existing InOne account/device trust root authenticates a device call public key against a malicious signaling service, without reusing MLS/chat secrets or repurposing another key?
2. Which signature scheme and protected-key capabilities are supported across the minimum Android/iOS matrix?
3. Is deterministic CBOR suitable for the native/backend stack, or is another canonical encoding already standardized in the repository?
4. Can the selected Flutter/native WebRTC SDK expose the actual DTLS certificate fingerprint reliably on both platforms and keep the certificate stable for the peer connection lifetime?
5. What is the exact multi-device caller selection policy and key-rotation behavior for in-flight calls?
6. What are the challenge TTL, event sequence/reordering window, retention and clock-skew limits based on the deployment threat/operations model?

No code should guess these values or silently pick a cryptographic primitive. The design review must answer them and publish interoperable test vectors.

## 12. Review and implementation gates

- Architecture review: compare this proposal with ADR-CALLS-01/02/03 and current Engine B/device identity source.
- Independent cryptographic review: assess key hierarchy, trust anchor, transcript encoding, signature domains, replay handling, DTLS fingerprint extraction, revocation and failure semantics.
- Native SDK review: prove Android/iOS support for protected signing keys and DTLS fingerprint extraction before choosing a dependency.
- Contract freeze: publish REST/OpenAPI, signaling/AsyncAPI and deterministic test vectors.
- Implementation: add dedicated key lifecycle, per-device server authorization and native signing/verification. Remove the recovery branch's blanket 503 and hard-coded false UI gate only in the same coherent change set that supplies the secure replacement and positive/negative tests.
- Acceptance: exact-SHA CI, independent review closure, two-device Android/iOS physical tests and owner release acceptance.

## 13. Current status

- Protocol proposal: written; **NOT CRYPTOGRAPHICALLY APPROVED**.
- Dedicated call key: NOT IMPLEMENTED.
- Per-device call authorization: NOT IMPLEMENTED.
- DTLS binding: NOT IMPLEMENTED.
- Independent review: NOT RUN.
- Production media security acceptance: NOT ACCEPTED.
