# InOne Beta 1.0 / Beta 2.0 readiness

Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. WBS v1.1 preserved; no weights or scope changed.

## Approved baseline

| Release | Implementation | Verification | Scope |
|---|---:|---:|---|
| Beta 1.0 | 42% | 31% | Owner-approved WBS v1.1 |
| Beta 2.0 | 2% | 0% | Preliminary owner-approved WBS v1.1 |

These are baseline values, not recalculated progress.

## Beta 1.0

| Block | Scope | Current status | Main acceptance gap |
|---|---|---|---|
| Registration/login | Approved | AUTOMATED_TESTED | Complete Android/iOS journey; iOS workflow cancelled |
| Recovery/PIN/sessions/devices | Approved | IMPLEMENTED_UNVERIFIED | Multi-device recovery, secure storage and revocation runtime |
| People search | Approved | INTEGRATED | Cross-user privacy matrix and exact route recheck |
| First-contact Accept/Block | Owner-defined requirement | NOT_STARTED | Missing active backend/UI workflow |
| Personal/group chat | Approved | AUTOMATED_TESTED | Physical two-device MLS E2E and interaction coverage |
| MLS security/storage | Approved | BLOCKED for release | iOS build, secure storage, rotation, recovery and purge acceptance |
| Organizations/requests/roles | Approved | AUTOMATED_TESTED | Full screen reachability and file ACL/purge runtime |
| Organization documents | Approved | AUTOMATED_TESTED | Revocation races and production storage provider |
| Push/in-app notifications | Approved | IMPLEMENTED_UNVERIFIED | Real APNs/FCM delivery and reachable inbox/settings |
| Feed publication | Owner-approved Beta 1.0 | IMPLEMENTED_UNVERIFIED | Host UI/API chain and publication runtime |
| Feed comments/likes | Owner-approved 2026-12-23 | AUTOMATED_TESTED backend | Active Flutter detail/comments route and UI acceptance |
| Feed media | Release-gated | BLOCKED | Production upload/worker/decoder remains disabled pending separate approval |
| Calls audio-only | Approved Beta 1.0 | BLOCKED | Native WebRTC, device identity and physical calls |
| Profile/Contact Card | Approved | INTEGRATED | Visual parity, privacy and cross-account negative tests |
| Workspace/project/activity | Owner scope in PR #299 | IN_PROGRESS | Selective port to current main and exact-SHA validation |
| Desktop | Beta 1.0 target decision | IN_PROGRESS | Windows/macOS builds, plugin/security compatibility and runtime |

## Beta 2.0

| Block | Source found | Status | Blocker |
|---|---|---|---|
| CRM | Leads/Kanban/Deal widgets imported | PLANNED | No accepted domain API/schema or active route |
| Cindy AI | Access/history widgets imported | PLANNED | No accepted AI backend/model contract |
| Tasks | Task list/create/detail widgets imported | PLANNED | No accepted API/schema/permissions |
| Calendar | Calendar widgets imported | PLANNED | No accepted calendar API/schema |
| Collaboration extras | Preliminary candidate docs | NOT_AUDITED | Exact approved scope for events/polls/bots/pins not reconciled |
| Beta 2 QA/security/operations | WBS row | PLANNED | Domain-specific acceptance not started |

## Future roadmap

- Web client: post-Beta 1.0.
- OneBot/StickyBot: architecture and contract proposals only.
- InOne Business: separate product architecture proposal; scope/API acceptance required.
- Video calls: not part of Beta 1.0 audio-only Calls scope.
- Global search: not established by People Search.

## Release decision

Beta 1.0 NOT ACCEPTED. Beta 2.0 remains in approved preliminary scope and must not be moved into Beta 1.0. No percentage is inferred from Dart files, imported widgets or green CI.
