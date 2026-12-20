# F-01 security acceptance matrix — 2026-12-20

## Result
Created a source-backed test-design matrix for Account Identity F-01 and Calls B1-CALL-05. This is documentation only. No runtime code, SQL, migration, API route, cryptographic algorithm, key derivation or wire format was implemented or selected.

- Matrix: `development/architecture/calls/F-01-SECURITY-ACCEPTANCE-MATRIX-v1.md`
- Base `main`: `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`
- Branch: `calls/f01-security-acceptance-matrix-2026-12-20`
- Matrix commit: `3bc27d7ae188e25a6e508cb46cc2e955eee83329`
- WBS mapping: B1-CALL-05 (18%); no progress change.

## Acceptance criteria
- Root/recovery lifecycle positive and negative cases: specified, NOT RUN.
- Device enrollment/directory/revocation/transparency cases: specified, NOT RUN.
- Call identity/DTLS/signaling/replay/multi-device cases: specified, NOT RUN.
- API, persistence, crash and legacy compatibility cases: specified, NOT RUN.
- Independent cryptographic review: NOT RECEIVED.
- Reviewer-approved byte-level vectors: NOT AVAILABLE.
- Native Android/iOS and physical two-device acceptance: NOT RUN.

## Previous five tasks
1. Complete device-scoped backend call control and signaling.
2. Define the AIRK/RAK/DIK trust architecture.
3. Audit Engine B identity/device persistence and authorization.
4. Harden the F-01 OpenAPI contract and enrollment lifecycle.
5. Validate the OpenAPI contract and exact-SHA source integrity.

## Next five tasks
1. Complete PR #304 exact-SHA OpenMLS and acceptance checks.
2. Reconcile PR #304 with the new main SHA after PR #305 merge; rerun exact-SHA checks if branch changes.
3. Obtain independent cryptographic review; until then, protocol implementation remains BLOCKED.
4. After review, freeze algorithms/encoding/recovery/transparency and publish cross-platform test vectors.
5. Implement native identity provider and backend persistence/routes on a new main-based task branch, then execute this matrix incrementally.

## Disposition
F-01 and B1-CALL-05 remain NOT ACCEPTED. Keep media fail-closed for the exact unverified peer/device while keeping call UI and controls visible. No WBS percentage was increased. No merge was performed.
