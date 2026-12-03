# InOne Calls Beta 1.0 — DirectConversation boundary consistency review, stage 10

Date: 2026-12-03  
Branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`  
Status: documentation-only consistency review. No production code, schema, migration, dependencies, workflows, secrets or infrastructure changed. No tests/builds run.

## 1. Review scope

Cross-checked the approved DirectConversation ADR, REST API specification, MLS lifecycle specification, PostgreSQL specification and Rust↔Dart FFI v2 specification against the hard privacy boundary:

- public application selector is `conversation_id`;
- private MLS backing `rooms.room_id` identifier (used as OpenMLS GroupID bytes by the current client) is resolved and persisted only inside native Rust;
- no backing identifier may appear in Dart DTOs, FRB signatures, app-level JSON models, notifications, logs, diagnostics or support exports;
- legacy group APIs remain group/channel-only.

## 2. Discrepancy found and corrected

The earlier ADR/API/MLS lifecycle drafts allowed the private backing identifier to appear as `mlsGroupId` in application-visible responses or typed direct Welcome/removal DTOs. This contradicted the FFI v2 specification and the approved privacy boundary.

Documentation corrected:

- `CALLS-DIRECT-CONVERSATION-IMPLEMENTATION-ADR.md`: explicitly prohibits returning the backing identifier in application DTOs, Dart, FFI, notifications, diagnostics or user-visible responses.
- `CALLS-DIRECT-CONVERSATION-API-SPEC.md`: removed `mlsGroupId` from create/list/read application response contracts; direct Welcome/removal/sync DTOs now expose `conversationId` only.
- `CALLS-DIRECT-CONVERSATION-MLS-LIFECYCLE.md`: removed the direct `mlsGroupId` typed-scope field and defined the native-only delivery boundary.
- `CALLS-RUST-DART-FFI-V2-SPEC.md`: remains the source-of-truth FFI rule; private mapping is resolved and stored inside Rust.

A private transport-only envelope from the authenticated server to Rust is permitted where bootstrap/reconciliation requires the mapping. It must be decoded inside Rust and must never pass through Dart, FRB, app models, logs, diagnostics, notifications or support exports.

## 3. Remaining design gap

The exact server-to-native transport endpoint and envelope format are not yet specified. This must be designed and threat-reviewed before implementation. The application-visible create/list/read contract must not be weakened to solve this gap.

The design must also prove:
- authenticated account/device binding of the envelope;
- replay protection and binding-version/integrity checks;
- atomic persistence with the native MLS group/Welcome state;
- safe recovery when the local mapping or protected key is unavailable;
- no fallback to generic room APIs or automatic remapping.

## 4. Validation and boundaries

- Cross-document source review completed.
- Exact textual verification confirms no `mlsGroupId` field remains in the ADR/API/MLS lifecycle public DTO contracts.
- No tests, builds, migration rehearsal or cryptographic review were run.
- DirectConversation remains disabled.
- No production implementation or migration is authorized by this report.
- WBS v1.1 and global readiness remain unchanged.
- E2EE remains NOT PROVEN.

## 5. Next gate

Prepare the native-only server↔Rust binding transport design and threat model as a separate documentation deliverable. Do not implement the route, migration, Rust store or Dart bindings until the design is reviewed and implementation is explicitly authorized.
