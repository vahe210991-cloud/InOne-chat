# F-01 / Calls idempotency test stage — 2026-12-20

## Scope
This stage adds HTTP-level idempotency checks to the current main after the concurrency race suite was merged in PR #311. It tests existing operational call-control behavior only and does not implement or approve F-01 cryptographic identity.

## Coverage
- Exact retry by the originating device returns the same call ID and does not create a duplicate incoming call.
- Reusing the same `clientCallId` for a different room is rejected with `call_idempotency_conflict`.
- Reusing the idempotency key from another device is rejected with `call_device_mismatch`.
- The suite is registered in both backend Node and PostgreSQL test scripts, alongside the concurrency race suite from PR #311.

## Provenance and validation
- The original test was developed in PR #310, whose exact head `16be586795171335600845d43e67664c261a4c0c` had 19/19 checks PASS.
- PR #310 became stale after PR #308 merged. Its test source was ported as a normal new file onto the current main.
- This branch is based on main `eeb316b6753831f7cf7a025b43eab86e7c4d3003`, which includes merged PR #311.
- Fresh exact-SHA Actions on this branch are required. No pass is claimed until they complete.

## Security boundary
This does not validate AIRK/RAK/DIK, cryptographic peer identity, signed device directories, transparency proofs, DTLS identity binding, or E2EE media.
