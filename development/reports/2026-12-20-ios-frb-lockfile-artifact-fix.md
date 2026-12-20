# iOS FRB artifact lockfile mismatch — 2026-12-20

## Evidence and root cause

PR #303 exact head `39eed0f9bf5a9f17bfdbe01205348d21d2c727aa` failed in workflow run [50495673496](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50495673496), job `155827590306`, step `Copy generated bridge files without committing`.

The failing assertion was:

```text
git show "$EXPECTED_SHA:mobile/pubspec.lock" | cmp - "$GENERATED/pubspec.lock"
stdin .../pubspec.lock differ: char 27797, line 950
```

The artifact packaging step copied the mutable runner working-tree `mobile/pubspec.lock` after the Android build. The validation job correctly expects the artifact to contain the exact committed lockfile. The source lockfile is already available by immutable SHA, as is done for `Cargo.lock`.

## Change

- Keep copying `mobile/pubspec.yaml` from the validated checkout.
- Populate artifact `pubspec.lock` directly from `git show "$EXPECTED_SHA:mobile/pubspec.lock"`.
- This prevents platform/build resolution from silently changing the lockfile embedded in the generated FRB artifact.
- No dependency versions or application source were changed.

## Validation status

- Source evidence: PASS; exact failing command and differing line recorded from the Actions job log.
- Fix committed: `8eaddf9eb243cc65f69114a3425de93717ce07ea`.
- Branch: `ci/fix-ios-frb-lockfile-artifact-2026-12-20`.
- Base: main `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`.
- Exact-SHA CI for the fix: PENDING at report creation.
- PR #303 remains Draft/open/unmerged; this isolated fix does not itself validate the full mobile integration.

## Previous five tasks

1. Complete device-scoped backend Calls control and signaling.
2. Define AIRK/RAK/DIK account identity architecture.
3. Harden F-01 API and enrollment lifecycle contracts.
4. Add the F-01 security acceptance matrix.
5. Validate the failing iOS FRB artifact transfer using the exact job log.

## Next five tasks

1. Verify this workflow fix on its exact PR SHA.
2. If green, port the fix into the PR #303 integration branch through a controlled main-first reconciliation and rerun all exact-SHA workflows.
3. Inspect any remaining PR #303 acceptance failures and fix only evidenced causes.
4. Reconcile PR #303 against current main while preserving all unique mobile implementation.
5. Keep cryptographic media activation blocked pending independent review and approved vectors.

## Disposition

This is a CI artifact-integrity fix, not proof of iOS compilation or mobile call acceptance. No WBS percentage changed. No merge was performed.
