# 2026-12-03 — InOne Calls Beta 1.0 architecture preparation

## Task and baseline
- Repository: `vahe210991-cloud/InOne-chat`.
- Live main ref re-fetched: `f3a14d6c0871dbd050b321bc7215c560ba64cab6` (unchanged from supplied baseline).
- Task branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`, created directly from that SHA.
- PR #211: open, Draft, unmerged; head `955db061b20d171a439771a8855c41b7548e63cf`; two commits, no later PR commits observed. The PR remains untouched.
- PR #211 audit changes are not in main. The new proposal branch is main-based and references the audit as separate evidence.

## Actual deliverables
- Calls WBS v1.2 proposal with Calls-only planning weights, workstreams, dependencies, gates and blockers.
- Beta 1.0 acceptance matrix with 31 testable criteria.
- Dedicated per-device Call Identity protocol draft and separate threat model.
- Call Control REST/PostgreSQL/state-machine/sequence draft.
- Authenticated WebSocket signaling contract.
- Platform push, self-hosted coturn and WebRTC SDK compatibility plan.
- Continuity documents and Calls architecture index updated.

## Source/architecture constraints
- Canonical sources remain Engine B `inone-development-archive-0.6.0/engine`, Flutter `mobile/`, MLS client `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`.
- No product source, dependencies, migrations, workflows, secrets, infrastructure or deployments changed.
- No production API is claimed to exist. Proposed routes and schema must be reconciled with the exact Engine B schema/auth/room/device source before implementation.
- Call Identity is separate from MLS signing and biometric step-up keys. P-256 signing and ECDH suite are candidates, not finalized cryptographic selections.
- DTLS-SRTP plus fingerprint authentication is not presented as independently proven E2EE. FrameCryptor/key schedule and security guarantees remain open review gates.
- flutter_webrtc 1.7.0 remains a spike candidate only; no production dependency added.
- PushKit/CallKit, Android Telecom, TURN deployment and device behavior remain design-only.
- Existing FCM/FID message push is explicitly preserved.

## Acceptance / verification
- Documentation deliverables: prepared in isolated branch; remote commit/PR publication must be verified separately.
- Static consistency review: performed against current Calls ADRs, roadmap, API draft and WBS v1.1 baseline.
- Tests, builds, native device checks, SDK spike, PushKit/APNs delivery, TURN deployment/load and cryptographic review: **NOT RUN**.
- Gate 0 remains NOT COMPLETE. Calls architecture is NOT ACCEPTED for production implementation.
- WBS v1.1 unchanged: Beta 1.0 remains 42% implementation / 31% verification. No Calls progress credited.

## Five previous tasks
1. Owner-approved staged release boundary: personal 1:1 Calls in Beta 1.0, Conference in Beta 2.0, tariffs in Beta 3.0.
2. Publish Calls architecture archive and ADRs.
3. Perform Gate 0 static source audit (PR #211, Draft/unmerged).
4. Identify missing Call Control, signaling, device identity, native call lifecycle, WebRTC and coturn components.
5. Preserve existing message push and prohibit MLS/biometric key reuse.

## Five next tasks
1. Obtain owner decision on Calls WBS v1.2 and whether/how it is added to global Beta 1.0 accounting.
2. Complete exact Engine B source reconciliation for auth, room membership, device revoke, schema and transaction helpers.
3. Independently review/finalize Call Identity transcript, suite, media gate, key rotation and revocation semantics.
4. Freeze OpenAPI/SQL/AsyncAPI contracts only after schema and middleware mapping; do not implement beforehand.
5. Run the native flutter_webrtc compatibility spike, PushKit/CallKit and Android lifecycle tests on physical devices; design/prototype coturn after infrastructure approval.

## Publication
- Task branch: `docs/calls-beta1-wbs-identity-control-2026-12-03`.
- Base SHA: `f3a14d6c0871dbd050b321bc7215c560ba64cab6`.
- PR #211: https://github.com/vahe210991-cloud/InOne-chat/pull/211 (unchanged, Draft).
- This report is documentation-only. No merge or production implementation is authorized.


## GitHub publication record
- Publication commit: `a0e441877fd5e7c437253b7f570db47f46724b26`.
- Draft PR: https://github.com/vahe210991-cloud/InOne-chat/pull/212.
- PR #212 is OPEN / DRAFT / UNMERGED. Re-fetch its current head before further work.


## Follow-up — Engine B / Flutter source reconciliation (2026-12-03)

- Re-fetched current main and confirmed it remains at `f3a14d6c0871dbd050b321bc7215c560ba64cab6`; PR #211 and #212 remain open Draft/unmerged at the time of this follow-up.
- Read-only source reconciliation found a P0 blocker: Engine B's `rooms.kind` permits only `group` and `channel`; `POST /rooms` rejects `direct`; rooms are organization-bound. Flutter's mapper supporting a `direct` presentation value is not backend authorization evidence.
- Existing `/sync` and `sendToDevice` are not WebSocket signaling; cross-account to-device delivery is organization/link gated. Existing FCM FID push is message-only and remains unchanged.
- Existing `authed(req)` and PostgreSQL transaction/row-lock patterns are reusable foundations, but device revocation does not currently revoke Call keys/tickets/sockets/media.
- Added the detailed source reconciliation report and source-grounded addenda to the Call Control, Identity, threat model, WebSocket, push/TURN/SDK, acceptance matrix and WBS proposal documents.
- No product code, dependencies, migrations, workflows, secrets, infrastructure or deployments changed. No tests/builds/device checks or cryptographic review were run. E2EE remains NOT PROVEN.
- Next: trace the personal direct-chat path end-to-end. If no canonical backend domain exists, prepare an owner-review domain/schema decision before freezing Calls REST/SQL contracts.

## Owner decision update — 2026-12-03

The owner approved Option C for the personal conversation foundation: first-class DirectConversation aggregate with private explicit MLS backing mapping. Calls API proposals must use `conversation_id`, not generic `room_id`.

Detailed PostgreSQL, API, MLS lifecycle, migration and room-ID inventory documents are indexed in `development/architecture/calls/README.md`. This is architecture design only; no production schema/API/Flutter/MLS implementation is authorized by these documents.

DC-04..DC-09 remain pending, including MLS client verification, contact/block and call-eligibility policy, conversation close/restore/delete semantics, full room-ID consumer audit, migration rehearsal and independent security review. WBS v1.1 and global readiness remain unchanged. Tests/builds/device checks were not run; E2EE NOT PROVEN.
