# Call device native signing provider — design proposal v1

- Date: 2026-12-19
- Status: **IMPLEMENTATION DESIGN PROPOSAL / NOT CRYPTOGRAPHICALLY APPROVED / NOT IMPLEMENTED**
- Scope: dedicated InOne Calls device identity key only.
- Related: `CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`, `CALL-DEVICE-IDENTITY-INDEPENDENT-REVIEW-BRIEF-v1.md`, `2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`.

## 1. Goal and non-goals

Provide a platform-native signing capability for a call-only device key without exporting private key bytes into Dart, Flutter, JavaScript, logs, telemetry or generic Rust secret storage.

This design does not select the signature algorithm, trust anchor, transcript encoding, attestation policy or enrollment protocol. Those remain subject to independent cryptographic review and explicit owner approval. P-256 is mentioned only as a platform compatibility candidate because Apple's Secure Enclave is restricted to NIST P-256; it is not selected by this document.

## 2. Provider contract

The application-facing API should be algorithm-versioned and handle-based:

- `capabilities()`: report supported key algorithms, hardware security level, attestation availability, background-use restrictions and provider version. Report unknown when the platform cannot establish a property.
- `createKey(keyPurpose, keyVersion, policy)`: generate a new private key inside the platform provider; return an opaque key handle and encoded public key.
- `getPublicKey(handle)`: return only the public key and provider metadata.
- `sign(handle, purpose, exactMessageBytes)`: sign the exact caller-supplied bytes inside the platform provider and return only the signature.
- `deleteKey(handle)`: delete the private key and all provider metadata for that call identity.
- Optional `attest(handle, freshChallenge)`: return platform attestation material only where available and after a separately approved verification policy exists.

There must be no `exportPrivateKey`, `importPrivateKey`, scalar getter, seed getter or generic `loadSecretBytes` operation in this API. Key handles are opaque, scoped to the current account/device and call-key version, and are not accepted as proof of identity without the approved directory/trust-anchor protocol.

All methods return typed, stable errors such as `hardware_unavailable`, `key_not_found`, `device_locked`, `user_presence_required`, `unsupported_algorithm`, `attestation_unavailable`, `key_revoked` and `provider_failure`. Do not silently downgrade a hardware-backed request to software storage.

## 3. Android candidate provider

Use Android Keystore directly for key-pair generation and signing, not a generic SharedPreferences credential wrapper:

1. Generate the asymmetric key pair with `KeyPairGenerator` using provider `AndroidKeyStore`.
2. Apply explicit signing purpose, digest, curve/size and user-auth policy only after the cryptographic scheme is approved.
3. Query `KeyInfo.getSecurityLevel()` on supported API levels (and `isInsideSecureHardware()` on older supported levels) to distinguish StrongBox, Trusted Environment/TEE and software.
4. Detect StrongBox support using `PackageManager.FEATURE_STRONGBOX_KEYSTORE`. If StrongBox was explicitly required and generation throws `StrongBoxUnavailableException`, return a precise capability error. Do not silently claim StrongBox.
5. If policy allows TEE fallback, generate a new key under that explicit tier and report the actual level. Never relabel a TEE key as StrongBox.
6. Where attestation is required, request a fresh server challenge during generation and obtain the certificate chain from the Android Keystore. Server verification must validate the full chain, trusted root, security level, challenge binding, application identity and revocation status. Merely receiving an attestation chain is not verification.

The Android key handle is an alias or opaque provider ID. Rust may pass the handle through JNI to a native signing operation, but private key material must never be serialized back into Rust/Dart.

## 4. Apple candidate provider

Use Security.framework / Secure Enclave key references directly:

1. Attempt generation with `SecKeyCreateRandomKey` and `kSecAttrTokenIDSecureEnclave`, using the approved key type/size and explicit access-control policy.
2. Persist the key as a non-synchronizable, device-local keychain item with an application tag that is scoped to the InOne Calls purpose and key version.
3. Retain/use a `SecKey` reference for signing. Export only the public key via `SecKeyCopyPublicKey`; do not call private-key external representation APIs.
4. If Secure Enclave creation is unavailable, return `hardware_unavailable` or an accurately reported lower capability only if a separately approved fallback policy permits it.
5. Do not equate ordinary Keychain/Protected Data storage with Secure Enclave key generation. A keychain item can hold key material that must be copied into process memory for use; that is not the same guarantee as an enclave-held private key.
6. The provider must detect lock-state/access-control failures and report them. Do not prompt for biometrics on an incoming-call background path unless the product and security design explicitly requires it.

Apple Secure Enclave restrictions (including P-256-only key support and hardware availability) must be reflected in capability reporting, not hidden behind a generic `secure_storage=true` boolean.

## 5. Rust and Flutter boundary

- Rust owns the provider abstraction and protocol orchestration, but never receives private key bytes from Android Keystore or Secure Enclave.
- Android operations cross JNI using the app's initialized Android context and a narrowly scoped native module.
- iOS operations use Security.framework through a native Rust binding or a small audited Swift/Objective-C bridge. The exact integration mechanism must be proven in the generated iOS project and CI.
- Flutter/Dart may request a key operation through the Rust API, but receives only opaque handles, public keys, signatures and capability metadata.
- Do not use `PlatformKeyStore::load_device_signing_identity`, `load_cleanup_signing_identity`, MLS key material, biometric step-up keys, access tokens or refresh tokens for call signing.
- Keep the existing MLS and cleanup key namespaces unchanged.

## 6. Capability and policy model

Do not collapse platform security into a boolean. Report a typed level, for example:

- `hardware_strongbox`
- `hardware_tee`
- `secure_enclave`
- `software_keystore`
- `encrypted_credential_store`
- `unavailable`
- `unknown`

These labels describe observed provider capability only. They do not independently authenticate a device, prove an uncompromised OS, or establish the call-key directory trust anchor.

The final protocol must decide whether each level is accepted, rejected or requires user-visible confirmation. This design makes no policy choice.

## 7. Lifecycle and adversarial tests

Required provider tests:

- key generation produces a new key and stable public key for the handle;
- private key material cannot be exported through any exposed API;
- signing and verification match the selected protocol's cross-platform vectors;
- a wrong purpose/domain is rejected by the protocol layer;
- handle substitution across accounts/devices is rejected;
- delete makes the handle unusable and removes provider state;
- revoked device cannot sign or refresh call credentials;
- device lock, app backgrounding, process restart and reboot have deterministic outcomes;
- Android StrongBox/TEE/software capability is reported truthfully;
- Android attestation challenge and certificate chain are verified server-side;
- iOS Secure Enclave availability and key references are verified on physical devices;
- backup/restore, reinstall, device migration and key rotation do not clone or silently restore private call keys;
- concurrent create/delete/sign operations are race-safe.

## 8. Open decisions that remain outside this design

1. Signature algorithm, hash, key size and exact public-key encoding.
2. Trust anchor for the call-device public-key directory under a compromised signaling/API service.
3. Whether StrongBox, TEE and Secure Enclave are mandatory or capability tiers.
4. Android attestation trust roots, revocation checks and app/device policy.
5. iOS access-control flags and background-call behavior.
6. Key enrollment, rotation, recovery, revocation consistency and multi-device policy.
7. Exact serialization and domain-separation labels for signed endpoint statements.
8. Whether call-key signatures require fresh user presence for any operation.

## 9. External platform references

- Android Keystore system, key security levels and StrongBox: https://developer.android.com/privacy-and-security/keystore
- Android hardware-backed key attestation and verification requirements: https://developer.android.com/privacy-and-security/security-key-attestation
- Apple Secure Enclave key generation and non-exportable key use: https://developer.apple.com/documentation/security/protecting-keys-with-the-secure-enclave
- Apple Secure Enclave token identifier: https://developer.apple.com/documentation/security/ksecattrtokenidsecureenclave
- Apple SecKeyCreateRandomKey: https://developer.apple.com/documentation/security/seckeycreaterandomkey%28_%3A_%3A%29

## 10. Disposition

This document is an implementation design proposal only. It does not approve P-256 or any other signature scheme, does not establish the trust anchor, and does not authorize production call media. Implementation begins only after the protocol's cryptographic choices and trust model are approved. Platform compatibility spikes and non-production tests may proceed in parallel.
