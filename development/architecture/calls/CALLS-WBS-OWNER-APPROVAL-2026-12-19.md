# Owner decision — Calls Beta 1.0 WBS addendum

- Decision date: 2026-12-19
- Decision: **APPROVED**
- Approved artifact: `development/architecture/calls/CALLS-WBS-ADDENDUM-PROPOSAL-v1.md`
- Scope: all seven internal Calls work-package weights and their stated deliverables, verification and exit criteria.

## Approved internal denominator

| Work package | Weight |
|---|---:|
| B1-CALL-01 Backend Call Control | 18% |
| B1-CALL-02 Authenticated Signaling | 14% |
| B1-CALL-03 Mobile RTC and UI | 20% |
| B1-CALL-04 Call Wake-up | 10% |
| B1-CALL-05 E2EE and Device Identity | 18% |
| B1-CALL-06 Media Quality and Resilience | 10% |
| B1-CALL-07 TURN and Operations | 10% |
| **Total** | **100%** |

The owner approved the seven weights and acceptance criteria without requested changes. This is an internal Calls denominator only. It does not add a seventh top-level category, modify WBS v1.1, change its six category weights, or alter the overall 42% implementation / 31% verification baseline.

## Accounting and security boundaries

- Approval of the denominator does not imply that any work package is implemented, verified or accepted. No Calls progress percentage is assigned by this decision.
- Each package is tracked as NOT STARTED / IN PROGRESS / BLOCKED / PASS, with implementation and verification evidence kept separate.
- A package is PASS only when its own exit criteria are met on the exact accepted SHA.
- Independent cryptographic review, native SDK compatibility evidence, physical Android/iOS acceptance and final owner release acceptance remain separate gates.
- The device identity protocol proposal remains NOT CRYPTOGRAPHICALLY APPROVED and NOT IMPLEMENTED. No unresolved algorithm, trust-anchor or encoding choice is approved by this WBS decision.
- Preserve all approved user-facing screens and controls. Security denials must be precise and scoped to the affected call/device; do not conceal functionality or introduce a blanket feature-off.

## Next gate

Commission an independent cryptographic review of `development/architecture/calls/CALL-DEVICE-IDENTITY-PROTOCOL-PROPOSAL-v1.md`. The review must explicitly assess the directory trust anchor under a compromised signaling service, device enrollment/rotation/revocation, signature scheme and key encoding, canonical transcript serialization/domain separation, challenge and replay semantics, actual WebRTC DTLS fingerprint extraction and verification, multi-device races, and cross-platform test vectors. The reviewer must be independent of the implementation author. Until a review is completed and findings are resolved, the protocol remains a proposal and production media must not be enabled on its basis.
