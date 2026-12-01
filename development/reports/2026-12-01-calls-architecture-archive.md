# 2026-12-01 — InOne Calls architecture archive

## Task and owner decisions

Prepared an architecture archive for the owner-approved release sequence:
- Beta 1.0: personal 1:1 voice/video calls from individual chats.
- Beta 2.0: separate InOne Conference product.
- Beta 3.0: paid conference capacity tiers.
- Organizer counts toward participant capacity.
- Guest admission is prohibited; registered InOne account is required.
- Conference recording may be started by organizer after participant notification, subject to regional legal policy.
- APNs/FCM are wake-up only; no media, call secrets, SDP or ICE in push.

## Source baseline and scope of audit

- Repository: vahe210991-cloud/InOne-chat
- Branch inspected: main
- Exact starting SHA: 1f3dc57443967222b7c15b0a3a9e3eb38254c699
- Main tree: 44299308f8cab2aa44d9786a92fcd8e1546bb06b
- The recursive tree contained 1,370 paths.
- No Calls/WebRTC implementation was identified by the scoped path search.
- mobile/pubspec.yaml did not declare a Flutter WebRTC dependency at the inspected SHA.
- Existing FCM/FID message push and device lifecycle are present. Existing ADR-004 and mobile/FIREBASE-PUSH-INTEGRATION.md remain authoritative for message notifications.
- Call-specific iOS PushKit VoIP delivery is a separate required design path; do not assume the current generic FCM/FID message push is equivalent.
- Static repository inspection only. No code was modified, no tests/builds/device checks were run, and no runtime behavior is claimed.

## Architecture decisions

- Beta 1.0: P2P WebRTC, own signaling, own coturn, no SFU for 1:1.
- Beta 2.0: own SFU (mediasoup candidate), conference service and frame-level E2EE.
- Beta 3.0: server-side entitlements and paid capacity.
- Audio: Opus. Video: negotiate H.264 Constrained Baseline and VP8; VP9/AV1 deferred pending device/SDK evidence.
- Adaptive quality prioritizes audio; video bitrate/FPS/resolution decrease first, video may pause while audio remains active.
- DTLS-SRTP is endpoint-to-endpoint for P2P, but its fingerprint must be authenticated against InOne device identity to defend against signaling MITM.
- For SFU, transport encryption alone is insufficient; use SFrame or verified equivalent.
- Recording is a distinct, explicitly visible recorder endpoint and an exception to the normal E2EE trust model.

## Published archive

See development/architecture/calls/README.md and the linked ADRs, threat model, roadmap, workstreams and draft contracts.

## Workstream assignment

The repository mandate currently names ChatGPT as the sole executor. The archive defines specialized role workstreams but does not claim external agents are assigned. ChatGPT remains accountable for architecture, implementation, integration, QA and reporting until the owner explicitly changes execution ownership.

## WBS / acceptance

WBS v1.1 weights and percentages were not modified. Before implementation, Calls must receive a versioned owner-approved WBS addendum. All future implementation and verification status must be evidence-based and tied to exact SHA.

## Publication metadata

- Starting main SHA: 1f3dc57443967222b7c15b0a3a9e3eb38254c699
- Main tree at start: 44299308f8cab2aa44d9786a92fcd8e1546bb06b
- Publication commit: recorded in docs/continuity/CURRENT-STATE.md after commit creation.
- Product source, migrations, workflows, secrets, mobile dependencies and runtime configuration were not changed.

- Archive publication commit: 9d290f3d7ab34ca7e7b86763c0d1e747a1e50447 (documentation-only commit on main; expected starting SHA verified).
- Continuity/index follow-up commit: recorded in SESSION-LOG and CURRENT-STATE after publication.
