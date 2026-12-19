# InOne Calls — WBS and device-identity design stage

- Date: 2026-12-19
- Stage: Calls WBS addendum proposal and call device-identity protocol proposal
- Live main SHA: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`
- Work branch: `recovery/beta1-six-flows-main-integration-2026-12-19`
- Work branch HEAD at report preparation: `479676eb8a5674af50846e203d00c58052b1a2ae`
- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/303
- Status: **DESIGN PROPOSALS PUBLISHED; OWNER APPROVAL AND INDEPENDENT CRYPTOGRAPHIC REVIEW PENDING**
- Runtime code changed: NO
- WBS v1.1 changed: NO

## 1. Result

Published two versioned proposals:

1. `development/architecture/calls/CALLS-WBS-ADDENDUM-PROPOSAL-v1.md`
2. `development/architecture/calls/CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`

The WBS proposal divides the Calls Beta 1.0 workstream into seven packages with a proposed internal 100% denominator: Backend Call Control 18%, Authenticated Signaling 14%, Mobile RTC/UI 20%, Call Wake-up 10%, E2EE/Device Identity 18%, Media Quality/Resilience 10%, TURN/Operations 10%. These are proposals only. They do not create a new top-level Beta 1.0 WBS category, alter the existing category weights, or change the approved 42% implementation / 31% verification baseline. No Calls percentage is assigned pending owner approval.

The protocol proposal defines a dedicated call-only device signing key, per-call challenge, signed endpoint statement, mutual transcript confirmation, DTLS fingerprint matching, per-event signaling authentication, replay protection, device-scoped multi-device acceptance and revocation behavior. It explicitly forbids reuse of MLS/chat, biometric step-up or revoked-device cleanup keys.

## 2. Security decisions intentionally left open

The proposal does not pretend that unresolved cryptographic choices are settled. Before implementation acceptance, independent review must decide:

- the device-key trust anchor against a compromised signaling service;
- signature algorithm and cross-platform protected-key support;
- deterministic transcript encoding and exact signature domain separation;
- whether the selected native WebRTC SDK exposes the actual DTLS certificate fingerprint on Android and iOS;
- caller-side multi-device selection and in-flight key rotation policy;
- challenge TTL, sequence/reordering window, retention and clock-skew bounds.

P-256 and deterministic CBOR are listed only as candidates, not accepted production choices. No custom cryptographic implementation or media enablement is authorized by these design notes.

## 3. Repository constraints preserved

- The canonical Engine B source and current API inventory remain the implementation reference.
- No production routes, schema, mobile code or runtime behavior changed in this stage.
- WBS v1.1, its six top-level weights and baseline percentages remain untouched.
- The blanket branch-only call 503 and Flutter hard-coded false gate remain identified as regressions requiring secure replacement, not product behavior to merge.
- All approved call controls must remain visible and reachable; invalid calls fail closed per call/device with a precise error.
- PR #303 remains Draft/open/unmerged. No merge or change to live main was made.

## 4. Acceptance matrix

| Criterion | Status | Evidence |
|---|---|---|
| WBS addendum drafted with measurable work packages and proposed weights | PASS as proposal | `CALLS-WBS-ADDENDUM-PROPOSAL-v1.md` |
| Owner approval of addendum | BLOCKED / pending | No approval received in this stage |
| Call identity protocol documented | PASS as proposal | `CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md` |
| Independent cryptographic review | NOT RUN | Requires independent reviewer |
| Native WebRTC SDK / DTLS fingerprint compatibility | NOT RUN | Android/iOS capability prototype not executed |
| Runtime implementation | NOT RUN | This was a documentation/design stage |
| Automated tests/builds | NOT RUN | No code changed |
| Physical Android/iOS two-device acceptance | NOT RUN | Not attempted |
| WBS v1.1 preserved | PASS | Baseline file not modified |

## 5. Five preceding actions

1. Re-read the repository mandate, WBS v1.1, working rules and continuity state.
2. Re-verified the canonical Engine B call routes and persistence against live main.
3. Published the CALL-00 source audit and verified current API inventory.
4. Confirmed that the existing biometric, MLS and cleanup signing identities have distinct purposes and cannot be silently repurposed.
5. Reconciled the Calls design with ADR-CALLS-01/02/03 and the current device-key lifecycle documents.

## 6. Five next actions

1. Obtain explicit owner approval or requested changes to the proposed Calls WBS weights and criteria.
2. Obtain independent cryptographic review of the device trust anchor, signature scheme, transcript encoding and DTLS binding.
3. Select and verify the native WebRTC SDK against Android/iOS protected-key and DTLS-fingerprint requirements.
4. Freeze versioned REST and signaling contracts plus cross-platform byte-level test vectors.
5. Implement B1-CALL-01 in canonical Engine B with per-device authorization, PostgreSQL/memory parity and adversarial tests; remove blanket gating only in the same secure implementation change.

## 7. Five-stage progress accounting

This stage completed proposal documentation only. It does not count as implementation or verification completion under WBS v1.1. Beta 1.0 remains at the previously approved baseline of 42% implementation / 31% verification; this stage does not recalculate it. Calls-specific progress remains unscored until the addendum is explicitly approved.
