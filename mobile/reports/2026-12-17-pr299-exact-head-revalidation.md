# PR #299 exact-head revalidation — 2026-12-17

## Live GitHub checkpoint

- PR: #299, Draft / open / unmerged.
- Branch: `feat/beta1-six-missing-flows-2026-12-15`.
- Observed head before this checkpoint: `dc751779bccf000ce663f96f566b7700e99a4e92`.
- The head has no GitHub Actions workflow runs and no commit check runs recorded for either `pull_request` or `push` at inspection time. Earlier-SHA results are not acceptance evidence for this head.

## Revalidation of previously reported Flutter analyzer defects

- `inone_audio_call_screen.dart` currently declares `bool _pollInFlight = false`; polling checks, sets and clears it in a `try/finally` block. The old “missing _pollInFlight” diagnostic is therefore stale relative to the inspected branch source, but a fresh analyzer run is still required.
- The current `InOneAudioCallScreen` host construction uses named arguments matching the widget constructor. The prior “extra positional argument” diagnostic is not independently reproducible from the old line number because the source has moved. A fresh `flutter analyze` result on the new exact head is required before closing this item.
- No Flutter, Rust/OpenMLS or Rust Bridge result is inferred from source inspection.

## Required next validation

- Run Flutter analysis and tests on the exact new PR head.
- Run Native MLS, OpenMLS client, Rust Bridge generation and Rust integration tests on the exact new PR head.
- Inspect every failed job log. Fix source/dependency defects only; do not weaken RustSec, MLS, formatting or exact-SHA gates.
- Keep physical Android/iOS audio-call acceptance as a separate release gate.
- Preserve both `0046-beta1-six-mobile-flows` and `0046-notifications-inbox` migrations and their combined schema/migration markers when integrating with PR #293.

## Disposition

Draft / NOT ACCEPTED. No merge, deployment, production server start, TURN provisioning or acceptance claim.
