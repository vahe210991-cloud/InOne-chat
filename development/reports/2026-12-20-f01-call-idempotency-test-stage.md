# F-01 / Calls existing-control test stage — 2026-12-20

## Scope

This stage adds executable HTTP-level acceptance tests for existing Engine B call-control behavior. It does not implement or approve the F-01 cryptographic identity protocol.

## PR #308 — device revocation lifecycle

- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/308
- Branch: `calls/f01-postgres-device-revocation-tests-2026-12-20`
- Exact head: `421286e2428abacc5be0ef42f2637dd7cacad5ca`
- Base: current main `e5fdc43cf2c8bc5257d947ee6bf149037b6f0503`
- Test exercises authenticated HTTP device revocation after a call has reached connecting.
- Assertions: call ends, revoked device session is invalidated, revoked device ID cannot silently log in again, participant call slots are released.
- Included in backend Node and PostgreSQL test commands.
- Exact-SHA checks: 19/19 PASS, including Backend Node suite, PostgreSQL integration suite, Rust/MLS validations, Compose runtime, and exact-SHA acceptance/integrity checks.
- PR remains Draft/open/unmerged. No merge authorization is implied.

## PR #310 — call idempotency and device binding

- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/310
- Branch: `calls/f01-call-idempotency-db-tests-2026-12-20`
- Initial exact head `dc1b680eeb1f1511afc3444446c53f4e9c1706d7`; corrected test head `c45c181ca586bf030104fdd526636a449415835b`.
- Base: current main `e5fdc43cf2c8bc5257d947ee6bf149037b6f0503`
- Tests exact HTTP retry returns the same call ID, clientCallId reuse for another room is rejected, and the idempotency key is bound to the originating device.
- Included in backend Node and PostgreSQL test commands.
- First exact-SHA run caught an incorrect expected HTTP status in the new-device replay assertion: the API correctly returns HTTP 409 with `call_device_mismatch`. The assertion was corrected. Fresh exact-SHA Actions on `c45c181ca586bf030104fdd526636a449415835b` are required; no pass is claimed.

## Security boundary

These tests cover existing operational call-control semantics only. They do not validate AIRK/RAK/DIK, cryptographic peer identity, signed device directories, transparency proofs, DTLS identity binding, or E2EE media. The 60 F-01 acceptance-matrix cases remain NOT RUN until their required implementations exist.

## Merge disposition

Neither PR was merged. PR #308 is CI-green on its exact SHA and GitHub reports it mergeable, but it remains Draft and requires owner authorization before merge. PR #310 awaits exact-SHA CI.
