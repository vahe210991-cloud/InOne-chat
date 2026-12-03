# InOne Calls Beta 1.0 — Native binding implementation blueprint, stage 13

Date: 2026-12-03  
Branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`  
Status: documentation-only implementation blueprint. No source code, schema, migration, dependencies, workflows, secrets or infrastructure changed. No tests/builds run.

## 1. Completed

Created `development/architecture/calls/CALLS-DIRECT-CONVERSATION-NATIVE-BINDING-IMPLEMENTATION-PLAN.md`.

The blueprint specifies:
- the end-to-end `conversation_id → native Rust → authenticated binding route → protected local mapping → OpenMLS` flow;
- exact source areas for Rust client, SQLCipher mapping, FFI/Dart boundary and Engine B route;
- a dedicated body-discarding HTTP error path that preserves the existing token-refresh behavior without leaking response bodies;
- the native-only request nonce and strict response validation;
- transaction/lock requirements against device revocation;
- local mapping storage and atomicity questions;
- direct/group sync and Welcome isolation;
- server, Rust, FFI and mobile test requirements;
- TLS root and CSPRNG verification gates.

## 2. Source-derived identifier correction

Verified in the canonical Rust client:
- group creation uses `GroupId::from_slice(room_id.as_bytes())`;
- group restore/reload uses the same conversion;
- Welcome processing checks the OpenMLS GroupID against the server `room_id`.

Therefore, the private backing identifier is the opaque TEXT `rooms.room_id` string; its exact UTF-8 bytes are the OpenMLS GroupID in the current implementation. The native transport response is specified as `backingRoomId`, not a separately encoded binary GroupID. Documentation was aligned across ADR, API, PostgreSQL, MLS lifecycle, FFI and threat model.

## 3. Key implementation hazards

- The existing generic Rust request helper includes HTTP error response bodies in returned error strings. It cannot be reused unchanged for the private binding route.
- The existing Rust `ureq` client and token refresh path make native transport feasible; Dart `ApiClient` must not receive the response.
- Current locked TLS dependencies include rustls and WebPKI roots; platform trust-store integration is not established.
- Existing device authentication rejects revoked devices, but current revocation orchestration is not atomic with all MLS cleanup. The new binding route needs a transactionally locked active-device check.
- SQLCipher mapping and OpenMLS group/Welcome persistence must share an atomic durability boundary or a proven journal/recovery mechanism.

## 4. Boundaries

- Documentation only; no implementation or tests.
- DirectConversation remains disabled.
- No migrations, dependency updates or infrastructure changes.
- PR #211 untouched.
- WBS v1.1 and global readiness unchanged.
- E2EE is not proven.

## 5. Next gate

Owner/security review of the native transport threat model and implementation blueprint. Only after that review and explicit implementation authorization should code changes begin. The first implementation slice should be the isolated native binding request/parser and its negative leak tests, still behind an inactive feature flag.
