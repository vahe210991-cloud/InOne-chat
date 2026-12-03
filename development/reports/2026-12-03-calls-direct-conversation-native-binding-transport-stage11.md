# InOne Calls Beta 1.0 — Native DirectConversation binding transport, stage 11

Date: 2026-12-03  
Branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`  
Status: documentation-only design proposal. No production code, schema, migration, dependencies, workflows, secrets or infrastructure changed. No tests/builds run.

## 1. Completed

Created `development/architecture/calls/CALLS-DIRECT-CONVERSATION-NATIVE-BINDING-TRANSPORT-THREAT-MODEL.md`.

The proposal defines:
- native-only endpoint `GET /native/direct-conversations/{conversation_id}/binding`;
- account/device identity derived from the authenticated session, never caller-supplied;
- a fresh Rust-generated 256-bit request nonce and one-time response matching;
- short-lived response validity, monotonic binding version and immutable mapping checks;
- private backing `rooms.room_id` string delivered only in a native Rust transport response; the current client uses its UTF-8 bytes as the OpenMLS GroupID;
- strict Rust-side schema, nonce, timestamp, account/device scope and local mapping validation;
- no-store/cache exclusion, no response-body logging, APM/crash redaction and safe error codes;
- replay, enumeration, revoked-device, stale mapping, concurrency and process-compromise threat analysis;
- server, Rust and end-to-end acceptance tests.

Updated:
- `CALLS-DIRECT-CONVERSATION-API-SPEC.md` with a separate native-only transport route and reference to the threat model;
- `CALLS-RUST-DART-FFI-V2-SPEC.md` to require the authenticated request and response parsing to remain inside Rust, with no Dart HTTP response path.

## 2. Critical unresolved prerequisite

The current documentation does not prove that the production Rust layer can make authenticated HTTPS requests using the existing session/token lifecycle without routing response bodies through Dart or introducing an unsafe token copy.

This must be verified against the exact auth/session/network source before implementation. If the current architecture cannot meet this boundary, stop and return to design review; do not use Dart as a workaround.

Also pending:
- canonical MLS GroupID type and encoding confirmation;
- device proof-of-possession capability review (no custom scheme proposed);
- transaction/lock-order verification against device revocation and MLS operations;
- native SQLCipher atomicity confirmation;
- deployment-level CDN/proxy/APM/logging exclusion evidence;
- approved recovery behavior for missing/corrupt mapping or unavailable platform key.

## 3. Security boundaries

- The private backing `rooms.room_id` string is permitted only in server storage/trusted service memory, the TLS-protected response consumed by Rust, short-lived Rust memory and protected native storage.
- It is prohibited from Dart, Flutter HTTP models/interceptors, FRB, notifications, app logs, diagnostics, crash/analytics payloads and support exports.
- TLS and nonce controls protect transport/replay but do not prevent a fully compromised device or instrumented process from inspecting native memory.
- This is a design proposal, not proof of E2EE or completed security acceptance.

## 4. Validation

- Cross-checked ADR, REST API, MLS lifecycle and FFI v2 specifications.
- Confirmed the API and lifecycle public contracts no longer define an `mlsGroupId` DTO field.
- Confirmed the private field is explicitly confined to the native transport envelope in the new design.
- No tests, builds, migration rehearsal, infrastructure inspection or independent security review were run.

## 5. Repository and release status

- DirectConversation remains disabled.
- No production code, migration, dependency, workflow, secret or infrastructure change.
- WBS v1.1 and global readiness unchanged.
- PR #211 untouched.
- PR #212 remains OPEN / DRAFT.
- Implementation remains unauthorized by this document.

## 6. Next gate

Perform a source-level audit of the existing Rust authentication/network stack and token lifecycle. Report whether it can satisfy the native-only transport contract, identify the exact files/functions and gaps, and do not implement until the owner/security review is complete.
