# F-01 / Calls idempotency test stage — 2026-12-20

## Scope
This stage ports the executable HTTP-level idempotency checks onto the current main line after PR #308 merged. It tests existing call-control behavior only and does not implement or approve F-01 cryptographic identity.

## Coverage
- Exact retry by the originating device returns the same call ID and does not create a duplicate incoming call.
- Reusing the same `clientCallId` for a different room is rejected with `call_idempotency_conflict`.
- Reusing the idempotency key from another device is rejected with `call_device_mismatch`.
- The suite is registered in both backend Node and PostgreSQL test scripts.

## Provenance and validation
- Original test was developed in PR #310, whose exact head `16be586795171335600845d43e67664c261a4c0c` had 19/19 checks PASS.
- PR #310 became stale after PR #308 merged and diverged by one commit from current main. The GitHub App path did not expose a safe rebase/update-branch operation.
- This branch was created from current main `f436510200c1936b2272938be19ae6f276ebd51d` and the test source was ported as a normal new file. It is not a synthetic merge or a claim that PR #310 itself is synchronized.
- Fresh exact-SHA Actions on this branch are required. No pass is claimed until they complete.

## Security boundary
This does not validate AIRK/RAK/DIK, cryptographic peer identity, signed device directories, transparency proofs, DTLS identity binding, or E2EE media.
