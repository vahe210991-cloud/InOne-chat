# F-01 enrollment proof contract review

- Date: 2026-12-20
- PR: #304
- Scope: API-level enrollment challenge/proof consistency review.
- Status: design-only correction; no runtime code changed.

## Finding

The enrollment start operation returns a one-time challenge, while the original `ProofRequest` contained only a signature. The persistence contract stores only a hash of the challenge. With no challenge bytes in the proof request, the server cannot both (a) compare the submitted challenge to the stored hash and (b) reconstruct the exact message to verify the DIK signature.

## Correction

`ProofRequest` now requires both `challenge` and `signature`.

The server-side contract is:
1. Hash the supplied challenge and compare it in constant time with the stored challenge hash.
2. Confirm the enrollment is still in the expected state and the challenge has not expired or been consumed.
3. Verify the DIK signature over the finalized domain-separated proof message.
4. Atomically consume the challenge and advance the enrollment state.
5. Reject replay, wrong challenge, expired challenge, wrong target session/device and duplicate proof.

The challenge is a public, short-lived nonce, not a secret. The exact signed-message encoding and domain separation remain blocked on independent cryptographic review.

## Validation and status

- OpenAPI validation is required in GitHub Actions through `.github/workflows/f01-openapi-contract.yml`.
- New exact-SHA checks must complete before this revision is accepted.
- No enrollment route or server implementation was changed.
- No SQL migration, native key provider or cryptographic algorithm was introduced.
- Independent AIRK/RAK review remains outstanding. PR #304 remains Draft/open/unmerged; no merge is requested.

## Additional API lifecycle findings

- The enrollment state machine included `denied`, but the API exposed no operation to reach that state. Added `POST /identity/enrollments/{enrollmentId}/deny`, restricted to the current AIRK-authorized primary device, with an atomic pending-approval transition and conflict handling for terminal states.
- Added a 256-entry response bound to the authenticated account's root-history list, matching the peer root-history bound and preventing unbounded response growth.
- These are API-contract changes only. The primary-device authorization proof, idempotency details and exact cryptographic signed-message formats remain subject to the independent protocol review.
