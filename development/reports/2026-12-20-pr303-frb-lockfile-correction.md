# PR #303 FRB artifact lockfile correction — 2026-12-20

## Result
Backported the exact Flutter lockfile artifact-packaging correction from live main into PR #303's existing workflow file.

- WBS: Beta 1.0 QA/CI and mobile integration; Calls B1-CALL-03 verification support.
- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/303
- Branch: `recovery/beta1-six-flows-main-integration-2026-12-19`
- Previous head: `39eed0f9bf5a9f17bfdbe01205348d21d2c727aa`
- Fix commit: `d683a9dcb49673786dfd97ab6fb4c2f44525669a`
- Changed path: `.github/workflows/openmls-frb-codegen.yml`

## Evidence and diagnosis
The exact-SHA run on the previous head failed while the iOS job compared the generated artifact's `pubspec.lock` with the committed lockfile. Android dependency resolution had changed the runner working-tree copy before artifact packaging.

The failed command was:
`cmp "$GENERATED/pubspec.lock" mobile/pubspec.lock`

The correction packages the exact committed blob:
`git show "$EXPECTED_SHA:mobile/pubspec.lock" > "$artifact/pubspec.lock"`

This matches the existing Cargo.lock provenance approach. The complete workflow file was compared with the live-main version; the only semantic delta was this lockfile packaging correction. The updated file was fetched again and its blob SHA matched live main: `6aea807d0c7b1e1f3a505744bc31d3c13ed54721`.

## Verification
- Root cause: confirmed by exact GitHub Actions log.
- File write and remote read-back: PASS.
- Exact-SHA Actions on fix commit: NOT RUN. GitHub reports no check-runs/workflow runs for `d683a9dcb49673786dfd97ab6fb4c2f44525669a` at the time of this report.
- PR remains Draft/open/unmerged.
- Main was not modified.
- No product or cryptographic acceptance is claimed.

## Remaining work
- Restore/confirm an available Actions trigger for the new PR head, then run all required exact-SHA checks.
- Reconcile PR #303 with the current main commit after PR #307; do not discard its unique mobile work.
- Review the resulting complete PR diff and all exact-SHA checks before considering readiness.
- Calls identity binding remains unimplemented; no media/security gate is relaxed.

## Previous five tasks
1. Calls device-scoped backend control and signaling.
2. AIRK/RAK/DIK identity architecture.
3. Engine B identity/device source audit.
4. F-01 API/SQL contract and OpenAPI validation.
5. PR #307 exact-SHA lockfile artifact correction merged into main.

## Next five tasks
1. Obtain exact-SHA Actions for the corrected PR #303 head.
2. Reconcile PR #303 with current main while preserving all unique changes.
3. Revalidate Android/iOS, FRB, backend and repository integrity.
4. Obtain independent cryptographic review before F-01 protocol implementation.
5. Implement the approved device identity and call-binding stages with executable acceptance evidence.

## Acceptance
**PARTIAL / NOT ACCEPTED.** One CI failure cause is corrected in source. CI on the new SHA has not run; no merge is authorized or performed.
