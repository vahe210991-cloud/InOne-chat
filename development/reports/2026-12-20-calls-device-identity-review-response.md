# Calls device identity review response — stage report

- Date: 2026-12-20
- Workstream: InOne Calls Beta 1.0, primarily B1-CALL-05 (E2EE and Device Identity), with dependencies B1-CALL-01/02/03/07.
- Branch: `calls/sdk-compatibility-spike-2026-12-19`
- PR: [#304](https://github.com/vahe210991-cloud/InOne-chat/pull/304), Draft/open/unmerged.
- Main base: `da4b8b2bbd01cf00f6510cc61e03d94082385ba1`.
- PR #305 device-control candidate: `78ce39a79f62269fcba3c7c7d7ed77db8d50f010`.

## 1. Actual result

1. Read the uploaded Claude review directly from the conversation attachment.
2. Preserved the report verbatim in `development/reports/2026-12-19-independent-review-calls-device-identity-v1.md`.
3. Verified the preserved UTF-8 source SHA-256: `5554c9f59d7de9553e117b21fb3cfb39d3f01466cb24783a0062fe0d8dd15f01`.
4. Added `development/architecture/calls/CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md` with F-01..F-12 disposition, candidate trust-anchor questions, owner-visible-function boundary, native signer/DTLS acceptance gates and implementation order.
5. Updated Calls architecture index and continuity CURRENT-STATE, NEXT-SESSION and SOURCE-OF-TRUTH.
6. No production source, API, database migration, key provider or media runtime was changed in this stage.

## 2. Review conclusion and dispositions

The Claude report is a preliminary AI-assisted source review, not a signed independent cryptographer opinion. It did not test physical Android/iOS devices and does not satisfy the external independent-review acceptance gate. Its verdict rejects protocol proposal v1 for implementation and media enablement.

- F-01 trust anchor: OPEN / P0. AIK + TOFU + signed device-list is retained as a candidate only. Bootstrap, multi-device authority, recovery, root rotation, anti-equivocation and first-contact UX remain unresolved.
- F-02 unsafe account-scoped signaling on main: PR #305 contains device-scoped authorization changes but is not merged. Do not merge a permanent global 503 or global identity-false feature-off. Keep approved controls visible and keep media fail-closed per unverified call/device.
- F-03 device binding: implemented in PR #305 candidate; not merged.
- F-04 native non-exportable signing: OPEN. Generic keyring storage of secret bytes is not accepted as a non-exportable signing key.
- F-05 DTLS fingerprint runtime proof: OPEN. Physical Android/iOS tests are required.
- F-06 revoke during direct P2P: server call-state termination is in PR #305 candidate; signed keepalive and maximum residual media window remain OPEN.
- F-07 P-256, F-08 fixed binary encoding: candidates only, not approved.
- F-09 TURN, F-10 device/IP rate limits, F-11 safe logs/retention and F-12 native/Rust parsing boundary: OPEN/follow-up as recorded in the review response.

## 3. Exact-SHA verification evidence for the prior PR #305 candidate

On PR #305 head `78ce39a79f62269fcba3c7c7d7ed77db8d50f010`, all 9 workflow runs returned for `pull_request` completed with conclusion `success`:

| Workflow | Run |
|---|---:|
| OpenMLS client validation | [50537004859](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537004859) |
| Repository change integrity | [50537003600](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003600) |
| Contact Card canonical authorization | [50537004127](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537004127) |
| Backend Docker Compose runtime acceptance | [50537003907](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003907) |
| Validate recovered InOne P0 source | [50537003596](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003596) |
| Dev Container Compose runtime validation | [50537003602](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003602) |
| Email delivery and PostgreSQL validation | [50537003603](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003603) |
| Native MLS client validation | [50537003595](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003595) |
| InOne exact-SHA acceptance gate | [50537003613](https://github.com/vahe210991-cloud/InOne-chat/actions/runs/50537003613) |

This evidence applies only to PR #305's exact SHA. It does not validate the new documentation commits in PR #304 and does not constitute cryptographic or physical-device acceptance.

## 4. Acceptance criteria

| Criterion | Status |
|---|---|
| Uploaded source read and preserved verbatim | PASS |
| Source checksum recorded | PASS |
| All F-01..F-12 findings dispositioned | PASS (analysis/documentation only) |
| Trust anchor and crypto choices approved | NOT APPROVED |
| Native non-exportable signing key implemented | NOT RUN |
| DTLS fingerprint proven on physical Android/iOS | NOT RUN |
| Signed keepalive/revocation liveness implemented | NOT RUN |
| Independent signed cryptographer review | NOT RUN |
| Production media enabled | NOT APPROVED |
| PR #304 exact-SHA CI after this documentation update | PENDING |
| PR #305 merge | NOT AUTHORIZED |

## 5. WBS and progress

- B1-CALL-05: review response and trust-anchor work plan documented; no implementation completion is claimed.
- B1-CALL-02: device-scoped authorization is distinct from cryptographic signaling authentication.
- B1-CALL-03: visible controls remain required; media security and physical-device evidence remain open.
- B1-CALL-07: TURN/operations remain open.

The approved internal Calls weights remain 18/14/20/10/18/10/10. Top-level WBS v1.1 and Beta 1.0 baseline remain 42% implementation / 31% verification. **No percentage is increased by this documentation stage.**

## 6. Five previous tasks

1. Engine B call API/source audit — PR #304.
2. Flutter WebRTC/DTLS compatibility source inspection — PR #304.
3. Device-scoped call control implementation — PR #305 candidate.
4. PostgreSQL/in-memory parity and revocation/race coverage — PR #305 candidate.
5. Owner-uploaded identity review intake and preservation — completed in this stage.

## 7. Five next tasks

1. Owner decision on trust-root bootstrap, multi-device root authority and recovery.
2. Independent cryptographer review of the trust-anchor model before protocol freeze.
3. Approve signature algorithm, encoding, domain separation and platform version policy only after review.
4. Implement dedicated native call signing providers and signed device-directory/challenge lifecycle.
5. Run physical Android/iOS DTLS fingerprint, ICE restart, TURN and revocation-liveness acceptance.

## 8. Remaining-work checklist

- [ ] Obtain owner decisions recorded in the review response.
- [ ] Obtain signed independent cryptographer report.
- [ ] Reconcile PR #305 with live main and receive explicit merge authorization.
- [ ] Implement trust-root and signed device-directory lifecycle.
- [ ] Implement native call signing with honest hardware capability reporting.
- [ ] Validate actual remote DTLS certificate/fingerprint correlation on physical devices.
- [ ] Implement signed keepalive and define measured revocation termination bounds.
- [ ] Complete device/IP abuse controls, TURN and privacy/logging work.
- [ ] Run all adversarial tests and exact-SHA Actions before any release decision.

## 9. Non-claims

No product source implementation, cryptographic protocol approval, external expert audit, physical-device test, production media activation, TURN provisioning, merge or WBS progress increase is claimed.


## 10. Additional source inspection: existing device approvals

A direct read of Engine B `server.js` on main SHA `da4b8b2bbd01cf00f6510cc61e03d94082385ba1` (new-device login and `/approvals` handlers) confirms that the existing approval flow uses a six-digit code plus a one-time `pollSecret` claim. The existing device authorizes session enrollment, but the flow does not sign the new device's call public key, create an account root, or publish a signed device-list version. Therefore `/approvals` is not an F-01 trust anchor. It may be reused for UX/delivery only after a separate cryptographic authorization layer is designed and reviewed.
