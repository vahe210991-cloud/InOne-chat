# Calls signaling reconnect cursor tests — 2026-12-21

## Scope
Adds PostgreSQL-backed HTTP regression tests for resuming call signaling after a client connection interruption. This stage validates the existing sequence cursor contract; it does not implement a WebSocket reconnect manager, ICE restart, or native WebRTC lifecycle.

## Coverage
- Caller offer and multiple ICE candidates are persisted with monotonically increasing signaling sequence numbers.
- A callee that resumes polling with its last processed cursor receives only later events, without a gap.
- Repeating the same cursor is non-destructive and returns the same pending signal records.
- A caught-up cursor returns an empty page.
- Signal polling remains bound to the device that won the atomic answer; a second device receives `call_answered_elsewhere`.
- Negative, malformed, overlong, and unsafe integer cursors are rejected.

## Validation
- New suite: `test/calls-signaling-reconnect-db.test.js`.
- Registered in both backend `test` and `test:db` commands.
- Exact-head GitHub Actions checks are required. No pass is claimed until every applicable check completes successfully on the final PR head.

## Boundaries
- Tests exercise existing HTTP/PostgreSQL signaling behavior only.
- No claim of production WebRTC reconnect, ICE restart, media continuity, push wake-up, or physical-device acceptance.
- No AIRK/RAK/DIK, peer cryptographic identity, DTLS fingerprint authentication, or E2EE media approval.
