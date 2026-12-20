# F-01 existing device controls — 2026-12-20

## Result

Added executable HTTP integration coverage for the device/session controls that already exist in Engine B. This is a first runnable subset of the F-01 acceptance programme, not implementation or acceptance of cryptographic account identity.

- Base `main`: `e5fdc43cf2c8bc5257d947ee6bf149037b6f0503`
- Branch: `calls/f01-existing-device-controls-tests-2026-12-20`
- Test: `inone-development-archive-0.6.0/engine/test/f01-device-controls.test.js`
- Test registration: `inone-development-archive-0.6.0/engine/package.json`
- WBS mapping: B1-CALL-05 (18%) / F-01 device lifecycle prerequisites. No progress change.

## Coverage added

1. Unauthenticated `GET /devices` is rejected.
2. Authenticated device directory is scoped to the current account.
3. A newly approved device appears in the account's active device list.
4. Revoking one device invalidates its access and refresh sessions.
5. Revoked devices disappear from the active directory; repeat revocation returns 404.
6. Another account cannot revoke a device by guessing its device ID and remains unaffected.

The same test file is registered in both `npm test` and `npm run test:db`, so the configured Actions Node and PostgreSQL suites can exercise the memory and PostgreSQL stores respectively.

## Security boundary

These tests cover existing session/device authorization and revocation only. They do not test AIRK/RAK/DIK keys or certificates, root-signed directory snapshots, rollback/equivocation, transparency witnesses, recovery rotation, peer verification, or Calls DTLS identity binding. Those remain BLOCKED until the corresponding implementation and reviewed protocol/test vectors exist.

## Verification

- Source review against live main: PASS.
- Test authored and registered: PASS.
- GitHub Actions execution on final branch SHA: NOT RUN at report creation; no local execution was performed.
- F-01 cryptographic acceptance: NOT ACCEPTED.
- Merge: not requested or performed.

## Five previous tasks

1. Define the F-01 identity-root architecture and recovery boundaries.
2. Draft the F-01 API and SQL integration contracts.
3. Audit current Engine B device/session storage and revocation behavior.
4. Publish the 60-case F-01 / Calls security acceptance matrix in PR #306.
5. Confirm the exact-SHA CI baseline and separate executable tests from design-only cases.

## Five next tasks

1. Verify this test suite on the exact PR head through GitHub Actions, including PostgreSQL.
2. Fix any reproducible failures and rerun all applicable checks on the new exact SHA.
3. Extend existing-code tests for enrollment approval/replay and per-device call control where actual contracts support them.
4. Implement the approved F-01 cryptographic protocol only after independent review, approved algorithms/encoding/KDF and test vectors.
5. Add executable AIRK/RAK/DIK, signed-directory, transparency and Calls DTLS binding suites as those implementations land.

## Acceptance

The test code is committed in this branch. This stage is NOT ACCEPTED until exact-SHA Actions pass. No merge is authorized by this report.
