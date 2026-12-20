# Calls and F-01 consolidation on current main

**Date:** 2026-12-21
**Base:** `main` at `fd4fc50bf4a7ffcce1b5306c008a94892b63102e`
**Purpose:** consolidate the still-useful architecture, protocol contracts, security acceptance material and executable device-control tests from PRs #212, #234, #236, #303, #304, #306 and #309 without importing stale snapshots over current main.

## Source disposition

- **#212:** retain foundational Calls API/control contracts, WebSocket signaling contract, identity threat model, MLS lifecycle, migration plan and implementation ADR. Historical session logs and continuity snapshots are not copied.
- **#234:** retain the post-merge architecture re-audit report.
- **#236:** retain Direct Conversation V2 architecture, implementation plan, lifecycle, native-binding and negative-test material. These are reference/design artifacts, not proof that the described runtime is implemented.
- **#303:** retain the six-flow contract proposal, verified API contract inventory, current Calls/F-01 protocol and native-signing design material, WBS addendum and explicit owner-approved WBS record. The branch's mobile implementation is not copied wholesale: its call identity gate and old-base integration require a focused source-level port and fresh mobile validation. No blanket disabled flag or 503 guard is accepted.
- **#304:** retain AIRK/RAK identity architecture, Engine B integration and SQL contracts, OpenAPI draft, device-scoped control design, review response and independent cryptographic review package. These remain design contracts; no AIRK/RAK/DIK runtime implementation is claimed.
- **#306:** retain the F-01 security acceptance matrix and its audit report.
- **#309:** retain executable coverage of existing authenticated device listing, approval visibility, per-device revocation, session invalidation and account isolation. Register it in both Node and PostgreSQL test commands.

## Already present on main

The Beta 1 six-flow backend, migration 0046, the Beta 1 flow integration test and the call-control/idempotency/signaling-cursor test stages already exist on current main. They are not copied again from stale branches. In particular, #310/#312 coverage was superseded by #313 and merged.

## Explicit non-claims and remaining gates

1. F-01 AIRK/RAK/DIK, root-signed device certificates/directories, transparency witnesses, rollback/equivocation protection, recovery rotation and peer verification are not implemented by this consolidation.
2. The acceptance matrix is a test plan, not a passing test report.
3. The existing device-control suite is not cryptographic identity acceptance.
4. The #303 mobile integration is not accepted or merged by this PR. It requires a separate focused port onto current mobile architecture, removal of stale blanket gates, and exact-SHA Flutter/iOS/Android validation.
5. Physical Android/iOS call acceptance, push wake-up, TURN operations and resilient native WebRTC reconnect/ICE restart remain separate work.

## Verification

All checks must execute in GitHub Actions against the final PR head SHA. No local clone, local build or local test execution is used. This PR must remain unmerged until every required exact-head check is green and review is complete.

## CI repair

- Removed trailing whitespace identified by the first exact-SHA integrity run. The updated branch head must pass a fresh complete Actions run group.
