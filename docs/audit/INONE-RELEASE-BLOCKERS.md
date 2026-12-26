# InOne release blockers

Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. Beta 1.0 NOT ACCEPTED. No remediation was performed.

| ID | Priority | Blocker | Evidence | Required proof | Status |
|---|---|---|---|---|---|
| RB-001 | P1 | Native MLS compile-time default true conflicts with false-until-accepted mandate | mobile/lib/app/inone_mobile_app.dart; AI-AGENT-MANDATE.md | Owner/security disposition and consistent build configuration | BLOCKED |
| RB-002 | P1 | Current-main iOS validation job cancelled | Run 51510717352 | Successful iOS validation on exact candidate SHA | BLOCKED |
| RB-003 | P1 | FRB iOS simulator/device compile incomplete | Run 51510717375 | Simulator and device builds plus artifact verification | IN_PROGRESS |
| RB-004 | P1 | Multi-device MLS rotation/recovery/revocation not physically accepted | OpenMLS CI green; no physical proof in this audit | Android+iOS two-device E2E | BLOCKED |
| RB-005 | P1 | Organization/local data purge remains fail-closed | _organizationPurgeReady=false | Target-device delete/ACK/retry/crash recovery and server reconciliation | BLOCKED |
| RB-006 | P1 | First-contact Accept/Block absent from active UI/API path | UI inventory and app shell review | Approved API, first-message controls and negative tests | NOT_STARTED |
| RB-007 | P1 | Native provider authentication not wired | SC-05 API-only; provider API contract | Native nonce/signature verification and end-to-end flow | BLOCKED |
| RB-008 | P1 | Calls audio media/device identity not accepted | CALL-00 source audit; REST signaling only | Native WebRTC, device identity, Android/iOS reconnect tests | BLOCKED |
| RB-009 | P1 | Feed production upload/worker/decoder intentionally gated | Feed worker source/owner gate | Separate authorization and worker/decoder/storage acceptance | BLOCKED BY POLICY |
| RB-010 | P1 | 92-screen navigation/action/API receipt matrix incomplete | 92 approved widgets; 41 interaction records; stale base SHA | Regenerated exact-main matrix and per-screen backend receipt | BLOCKED |
| RB-011 | P1 | Exact-SHA acceptance gate not observed on current-main push snapshot | Eight current-main runs | Required gate on exact proposed release SHA | NOT RUN |
| RB-012 | P2 | Notification inbox/settings route not accepted | API routes and UI sources exist | Reachability, typed read/unread/settings and push-open tests | NOT_AUDITED |
| RB-013 | P2 | Desktop target has no complete runtime evidence | Target OS decision; no desktop CI | Windows/macOS build, secure storage and plugin tests | NOT RUN |
| RB-014 | P2 | Required branch protection checks unreadable by current integration | Main protected flag; protection endpoint 403 | Owner/admin verification of required checks/reviews/bypass | NOT_AUDITED |
| RB-015 | P2 | 56 open PRs and high base divergence | PR compare inventory | Patch-by-patch disposition and selective port; no bulk merge | IN_PROGRESS |

## Next owner decisions

1. Resolve RB-001 before any native MLS release decision.
2. Complete iOS and FRB jobs on one exact SHA.
3. Complete physical two-device MLS and purge acceptance.
4. Implement first-contact Accept/Block.
5. Reconcile 92 widgets with active navigation and typed API/backend receipt.
