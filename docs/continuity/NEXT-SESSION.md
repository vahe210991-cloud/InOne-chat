[object Object]

- Independent review brief prepared: `development/architecture/calls/CALL-DEVICE-IDENTITY-INDEPENDENT-REVIEW-BRIEF-v1.md`. This is a reviewer instruction package, not an independent review result. The next gate still requires an external reviewer and an attributable findings report.



# Calls next execution after SDK/SDP compatibility spike — 2026-12-19

Read first:
- `development/reports/2026-12-19-calls-sdk-compatibility-and-sdp-binding-spike.md`
- `development/architecture/calls/CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`
- `development/architecture/calls/CALLS-API-CONTRACTS-VERIFIED.md`
- `development/architecture/calls/CALLS-WBS-OWNER-APPROVAL-2026-12-19.md`

1. Verify Flutter mobile and iOS workflows on the exact latest PR #303 SHA; inspect logs and fix only evidenced defects.
2. Add native Android/iOS integration tests for pre-`setRemoteDescription` fingerprint binding and DTLS certificate mismatch rejection.
3. Implement per-device call binding in Engine B: exact caller device, atomic first-valid recipient-device accept, sender-device-scoped signaling, revocation and PostgreSQL/in-memory parity. Keep media gated on cryptographic peer identity, not a global 503.
4. Implement a dedicated native call signing provider with Android Keystore / Apple Secure Enclave capability detection. Do not reuse existing MLS, cleanup, biometric or session keys.
5. Integrate the SDP parser with signed endpoint statements and mutual transcript confirmation; restore visible Answer and call controls with precise per-call/per-device results.

The SDK/SDP spike is source-based only. No Android/iOS physical-device acceptance, native DTLS tests, independent cryptographic review or production media acceptance is claimed.
