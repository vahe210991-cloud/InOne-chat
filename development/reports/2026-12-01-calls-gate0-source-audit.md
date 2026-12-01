# 2026-12-01 — InOne Calls Gate 0 source audit

## Task

Perform the next Gate 0 step for InOne Calls: inspect the current canonical backend/mobile implementation, validate the proposed RTC SDK candidate, identify implementation blockers and publish a source audit.

## Repository baseline

- Repository: `vahe210991-cloud/InOne-chat`
- Base branch: `main`
- Exact base SHA: `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- Task branch: `audit/calls-gate0-source-audit-2026-12-01`
- Task branch created directly from the exact main SHA.
- Canonical backend: `inone-development-archive-0.6.0/engine`.
- Canonical mobile app: `mobile/`.
- Canonical MLS client: Engine B under `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`.

## Actual result

Published a focused static source audit in `development/architecture/calls/CALLS-GATE0-SOURCE-AUDIT.md`.

Confirmed:
- Engine B is HTTP-only in the inspected server source; no WebSocket signaling or Calls API exists.
- Flutter has no WebRTC or native call lifecycle dependency.
- Existing FCM/FID pipeline is for message notifications; it does not implement iOS PushKit VoIP wake-up.
- Existing access tokens are device-bound, but no general call-specific device signing identity exists.
- MLS signing key and biometric ECDSA key have different purposes and must not be reused as call identity.
- `flutter_webrtc 1.7.0` is the recommended first prototype candidate, not an approved production dependency.
- No coturn deployment or TURN credential service was found.

## Priority blockers

- P0: Call Control API/state machine and PostgreSQL schema.
- P0: authenticated WebSocket signaling.
- P0: dedicated call device identity key lifecycle.
- P0: iOS PushKit VoIP + CallKit lifecycle.
- P0 planning: owner-approved versioned Calls WBS addendum.
- P1: Android native call lifecycle, Flutter WebRTC integration, coturn.

## Acceptance status

- Static source review: completed for documented paths/search terms.
- Runtime/build/device/codec/cryptographic checks: NOT RUN.
- Calls implementation: NOT STARTED by this audit.
- Gate 0: NOT COMPLETE.
- WBS v1.1 and percentages: unchanged.
- No product source, dependency, migration, workflow, infrastructure, secret or deployment changes.
- No server was started and no paid cloud resources were created.

## Next work

1. Prepare the versioned owner-approved Calls WBS addendum and acceptance matrix.
2. Design the dedicated call identity key lifecycle.
3. Produce exact Call Control and signaling contracts from Engine B.
4. Run the Flutter WebRTC native compatibility spike.
5. Design coturn and platform-specific call wake-up delivery.

See the full [Gate 0 source audit](../architecture/calls/CALLS-GATE0-SOURCE-AUDIT.md) for source references, recommendations and verification limits.


## Publication

- Audit content commit: `cf9d174bfee309b23d1226ecb1790e348be64692`.
- Branch: `audit/calls-gate0-source-audit-2026-12-01`.
- The report and architecture audit are available on the task branch; main was not modified.
