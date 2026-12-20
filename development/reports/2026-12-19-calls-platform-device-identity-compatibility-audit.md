# Calls platform and device-identity compatibility audit

- Date: 2026-12-19
- Source baseline: `main` at `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Work branch: `calls/sdk-compatibility-spike-2026-12-19`
- Status: **SOURCE AUDIT COMPLETE; NO SDK SELECTED; NO CRYPTOGRAPHIC APPROVAL**
- Scope: inspect the existing Flutter/Rust platform layer, device-key lifecycle, and canonical Engine B call API before implementation.

## Executive result

The current main branch does not contain a WebRTC client implementation or a Flutter WebRTC dependency. The canonical mobile app has a Rust native-keyring foundation and P-256 ECDSA support for other, explicitly separate purposes, but the source does not prove a hardware-backed/non-exportable call signing identity. The current Engine B call API is account-scoped even though the authenticated session contains a device ID.

This means the next implementation slice can safely improve **device-scoped call ownership and atomic first-device answer**, but it cannot yet claim authenticated remote-device identity or MITM-resistant media. Keep the media security boundary closed per call until the dedicated call key, trust binding and DTLS fingerprint protocol are reviewed and implemented. Do not disable or hide call UI.

## 1. WebRTC SDK and DTLS capability

### Source evidence

- `mobile/pubspec.yaml` has no `flutter_webrtc`, WebRTC wrapper or other RTC package in its direct dependencies.
- `mobile/pubspec.lock` has no `flutter_webrtc`, `webrtc_interface` or WebRTC package entry.
- Repository code search on the source baseline returned no `RTCPeerConnection`, `createPeerConnection` or `RTCIceCandidate` implementation.
- No Android/iOS native peer-connection adapter or DTLS fingerprint extraction code was found in the repository source tree.
- The existing Calls REST API returns only the public Google STUN configuration. It has no native peer-connection lifecycle contract or TURN credential response.

### Conclusion

There is no source-backed basis to claim that either Android or iOS can currently create the required peer connection or expose the actual local/remote DTLS certificate fingerprint through this application.

### Work required before selecting an SDK

1. Evaluate candidate Flutter/native WebRTC stacks against the repository's pinned Flutter toolchain and minimum Android/iOS deployment targets.
2. Verify actual certificate fingerprint extraction from native peer-connection state, not merely parsing a caller-supplied SDP string.
3. Verify behavior on ICE restart, renegotiation, peer-connection replacement, background/foreground transitions and process death.
4. Verify audio route changes, permissions, interruption handling, codecs and hardware coverage.
5. Prove the selected SDK can be wrapped behind the Rust/native security boundary without exposing call private keys to Dart/Flutter/JS.
6. Add an Android/iOS CI smoke target and a physical-device acceptance matrix.

No SDK or version is selected by this audit.

## 2. Existing mobile cryptographic and storage primitives

### Source evidence

- `mobile/rust/Cargo.toml` already depends on `p256 = 0.14.0` with ECDSA support.
- The same crate uses `keyring-core`, `android-native-keyring-store` and `apple-native-keyring-store` (iOS `protected` feature).
- `mobile/rust/src/secure_store.rs` initializes the Android and iOS native keyring providers and creates distinct namespaces for MLS signing identity, revoked-device cleanup identity and account session tokens.
- The MLS identity API loads a serialized OpenMLS signing key pair from the protected store into process memory. This is a stored serialized key pair, not evidence of a non-exportable Secure Enclave/Android Keystore private key.
- The cleanup identity stores a P-256 private scalar in a distinct alias. It is deliberately separate from the MLS identity.
- The server's existing `POST /devices/signing-key` endpoint enrolls an optional P-256 public key for biometric step-up after the `enable-biometric` step-up action.
- The existing `POST /devices/cleanup-signing-key` endpoint enrolls a separate P-256 public key after `enroll-cleanup-key`; an existing different key is rejected with a conflict. Its purpose is revoked-device organization cleanup.
- The cleanup and biometric key routes and their store methods are not call-purpose APIs.

### Conclusion

The repository already contains useful implementation patterns for platform key storage, Rust-owned signing, device-scoped key aliases, challenge handling, and server-side public-key registration. These patterns can inform a dedicated call-only provider, but the existing key material must not be reused or repurposed.

The current source does not establish:
- Android hardware-backed key attestation or a StrongBox requirement;
- iOS Secure Enclave key generation and attestation;
- non-exportable signing through the existing `keyring-core` secret interface;
- cross-platform parity for a call-specific signature format;
- an identity-directory trust anchor that remains authentic when signaling/API infrastructure is malicious.

Do not infer hardware-backed protection from the words “native”, “protected”, “Keychain” or “Keystore”.

## 3. Existing device identity and enrollment patterns

The existing backend has a session-bound `userId` and `deviceId`. Device-scoped biometric challenge records bind the challenge to the account, device and action; the confirm route checks the current authenticated device matches the challenge device before signature verification.

This is a useful precedent for strict per-device authorization, but biometric step-up is not a call peer-authentication protocol. Its grant is short-lived and action-scoped, and its public key is not an approved call trust root.

The cleanup key flow is also purpose-specific. It has its own public-key table, immutable first enrollment semantics and cleanup-only challenge/ACK flow. It must remain separate.

## 4. Current Engine B call authorization gap

Source: `inone-development-archive-0.6.0/engine/src/server.js` around lines 1922–2041; `store.js` around 3302–3468; `store-memory.js` around 2050–2160; migration `0046-beta1-six-mobile-flows.sql`.

- `authed(req)` resolves both account and device identity.
- `POST /calls` currently passes only `d.userId` to `callCreate`.
- `GET /calls/incoming` passes only the account ID.
- `answer/decline/end` pass only the account ID to `callTransition`.
- Signaling append/read passes only the account ID.
- The SQL calls table has caller and callee account IDs, but no caller or callee device columns.
- `call_signals.sender_id` stores the account ID, not the sender device.
- A recipient's multiple active devices can all see the account's ringing invitation. The first successful answer changes account-level call state, but the exact winning device is not persisted.
- PostgreSQL and memory stores share the same account-scoped contract.

This is a real device-binding gap. Account session authentication does not prove which endpoint device owns the call, and it does not authenticate the remote DTLS peer.

## 5. Safe work that can proceed without a cryptographic primitive decision

The next backend slice should be implemented as a compatibility-preserving, device-scoped call-control change:

1. Add nullable `caller_device_id` and `callee_device_id` columns in a new additive migration. Historical calls remain readable and explicitly unbound; all new calls require a caller device ID.
2. Pass the authenticated `d.deviceId` from every call route into the storage layer. Never accept a device ID from request JSON as authority.
3. Bind call creation/idempotency to the caller account and caller device, so a second device cannot replay the first device's call intent as its own.
4. On Answer, atomically compare-and-set the callee device only while the call is ringing and the device is still active. The first valid device wins; competing devices receive an explicit answered-elsewhere result.
5. Once connecting, require the exact bound caller/callee device for signaling writes. Do not let a second device on the same account inject offer/answer/ICE.
6. Return signaling only to the opposite bound endpoint device. Keep ordinary account membership, organization purge, session revocation and call expiry checks.
7. Preserve end/decline semantics and define which device may terminate a ringing vs connecting call. Do not let an unbound device hijack an active call.
8. Mirror every invariant in the in-memory adapter and PostgreSQL adapter. Add concurrency tests for two devices answering simultaneously and negative tests for same-account/different-device signaling.
9. Add no route that enables media or claims a verified peer identity. This slice improves endpoint selection only; cryptographic identity and DTLS fingerprint binding remain a separate gate.

The exact public error code and backward-compatibility response for historical unbound calls must be frozen before code changes. Do not silently permit an unbound historical call to start media.

## 6. Explicit non-goals and prohibitions

- Do not reuse MLS signing identity, MLS group secrets, KeyPackages, biometric step-up key, cleanup key or session tokens for Calls.
- Do not select P-256 merely because the dependency is already present. Dependency presence is not a protocol decision.
- Do not implement fingerprint verification by trusting SDP text supplied by the peer or signaling server.
- Do not add `flutter_webrtc` until the native API, fingerprint extraction, platform lifecycle, dependency supply chain and exact SDK version are reviewed.
- Do not remove the recovery branch's temporary identity guard unless the secure replacement and positive/negative tests land in the same coherent change.
- Do not hide Answer, Decline, End, mute, speaker or camera controls. Show precise state and errors while keeping media fail-closed for the affected unverified call/device.

## 7. Verification status

| Item | Result |
|---|---|
| Flutter dependency/source inventory | PASS, source inspected |
| Rust native keyring/provider inventory | PASS, source inspected |
| Existing device key-purpose separation | PASS, source inspected |
| Existing Calls account-vs-device gap | PASS, source inspected |
| WebRTC SDK selected | NOT DONE |
| Actual Android/iOS DTLS fingerprint extraction | NOT AVAILABLE IN CURRENT SOURCE |
| Hardware-backed call key evidence | NOT AVAILABLE IN CURRENT SOURCE |
| Independent cryptographic review | NOT RUN |
| Builds/tests/physical-device checks | NOT RUN for this documentation audit |

## 8. Immediate next execution

Implement the device-scoped call-control foundation in canonical Engine B on a separate branch, with an additive migration, PostgreSQL/memory parity, atomic first-device Answer, and exact negative/concurrency tests. In parallel, run a bounded SDK compatibility spike through GitHub Actions after selecting candidates for evaluation. Keep the cryptographic trust anchor and signature scheme undecided until the independent review provides evidence.
