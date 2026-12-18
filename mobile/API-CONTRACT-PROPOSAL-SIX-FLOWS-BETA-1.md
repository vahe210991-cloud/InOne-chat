# Beta 1.0 — API contract proposal for six missing mobile flows

**Status: OWNER APPROVED — 2026-12-15.**
**Owner scope confirmation:** 2026-12-15 — the owner confirmed all six flows belong to Beta 1.0. The owner also approved all six proposed defaults in section 8, including endpoint shapes and semantics at the proposal level. Implementation must still validate technical feasibility, update contracts for any discovered incompatibility, and keep security/CI gates mandatory.
**Base:** `main` `4cfea42b997424593972171d7c5dcc1434875360`
**Task branch:** `feat/beta1-six-missing-flows-2026-12-15`

This proposal is based on the active Flutter widgets and the current Engine B backend. Proposed routes below do not exist unless explicitly identified as existing. No client implementation may call a proposed route until this contract is approved and implemented by the backend.

## 1. CH-02 — Start an audio call

### Current evidence
The active chat-thread widget exposes an optional `onCall` callback. The current backend contract documents MLS room messaging and sync, but no call-session or WebRTC signaling API was found in the current server route inventory.

### Proposed Beta 1.0 behavior
- One-to-one **audio-only** call started from an existing direct conversation.
- Group calls and video are excluded from this proposal.
- The server coordinates call lifecycle and signaling only. Media is peer-to-peer WebRTC; the server never receives or stores audio.
- Caller and callee must be current members of the same direct room. Organization access, account/device status and room membership are rechecked on every mutation.
- A call is not an MLS message and must not be inserted into chat message history.
- Call state is ephemeral, expires after a short TTL, and is cleaned after end/decline/timeout.

### Proposed routes
- `POST /calls` — `{roomId, media:"audio", clientCallId}`; returns `{callId,state:"ringing",createdAt,expiresAt,iceServers}`.
- `POST /calls/:callId/answer` — callee only; returns `{state:"connecting"}`.
- `POST /calls/:callId/decline` — callee only; returns `{state:"declined"}`.
- `POST /calls/:callId/end` — either participant; returns `{state:"ended"}`.
- `POST /calls/:callId/signals` — authenticated participant submits a bounded, typed WebRTC offer/answer/ICE signal with server-assigned monotonic sequence.
- `GET /calls/:callId/signals?after=<sequence>` — participant retrieves the other side's bounded signal batch; a call-state/signal-available event is also placed in the existing authenticated device sync inbox. The SDP/ICE payload itself is not copied into the sync inbox.
- Call creation and signaling are rate-limited per account. A participant may have only one active call across caller/callee roles. Signaling revalidates live room membership and organization purge state.
- Call-state and pending-signal delivery should use the existing authenticated device sync stream, not a new unauthenticated socket.

### Required safeguards
- Only the two exact room members may read or mutate the call; no caller-supplied participant IDs.
- One active call per participant; reject conflicting calls with 409.
- Validate SDP/ICE payload sizes and types; rate-limit call creation and signaling.
- Do not log SDP, ICE credentials, access tokens or media.
- STUN/TURN configuration must come from protected deployment configuration. No TURN service or paid infrastructure is created by this task.
- If TURN credentials/configuration are unavailable, surface a typed call setup error; do not claim a call is connected.

## 2. CH-02 — Open the linked project

### Current evidence
The chat-thread header currently carries only `projectTitle` and `projectSubtitle`; it has no stable `projectId`. No canonical project read route or active project domain was found in the current Beta 1.0 server route inventory. CRM screens remain Beta 2.0 placeholders.

### Proposed Beta 1.0 behavior
- The chat banner opens a **read-only project overview** linked to the current conversation.
- A project must have a stable server-generated `projectId` and an explicit room-to-project association. Do not infer identity from title text.
- The overview contains only project identity, title, description/summary, status, dates and organization identity if those fields are approved and stored.
- No CRM pipeline, deal management, task/calendar workflow, or project mutation is introduced under this route.

### Proposed routes and data
- Add `projectId` to the typed room/thread metadata response.
- `POST /projects` — organization owner/admin creates a project with bounded title/summary and an allowlisted status.
- `POST /rooms/:roomId/project` — organization owner/admin who also owns/administers the room links one project to the conversation; this is the explicit association, never inferred from title.
- `GET /rooms/:roomId/project` returns the linked project only when the caller is a current room member and a current member of the project organization.
- `GET /projects/:projectId` returns `{project:{projectId,orgId,title,summary,status,startAt,dueAt,updatedAt}}` to current organization members.
- Authorization is derived from current project organization membership and any room association; pending organization purge or revoked membership denies access.
- Opening a stale project reference returns a non-enumerating 404/403 and the client returns to the thread with a recoverable message.

### Explicit dependency
A project persistence model, project creation/ownership lifecycle and the source of the room-project association are not present in the current contract. Those must be added or identified before this flow can be implemented. The proposal does not assume the Beta 2.0 CRM models are suitable.

## 3. OR-01 — Edit organization cover

### Current evidence
The organization profile widget exposes `onEditCover`. Existing generic `POST /files` supports only personal `avatar` uploads without a room, while room appearance assets have separate room-scoped routes. No organization cover asset route was found.

### Proposed Beta 1.0 behavior
- Organization owner and admin may replace the organization cover; ordinary members are read-only.
- Cover is a public organization-profile image only to viewers already allowed to see that organization profile. No private document or member data is embedded.
- Upload uses the existing signed, device-bound file upload pipeline, extended with an organization-scoped cover kind and quota enforcement.
- The final association update is atomic; an uploaded but unattached asset is cleaned by the existing stale-upload lifecycle.

### Proposed routes
- Extend `POST /files` reservation with `{kind:"org_cover",orgId,size,sha256}`; authorize current owner/admin and enforce organization quota.
- Extend `POST /files/:fileId/complete` to recheck current owner/admin membership and device ownership before finalizing.
- Add `POST /orgs/:orgId/appearance` with `{coverAssetId:string|null}`; only owner/admin, validate that the asset is complete, owned by this organization and of kind `org_cover`.
- Add `coverAssetId` to the organization profile DTO and expose image bytes/URL only through the authenticated asset read mechanism.

## 4. PR-01 — Edit personal avatar

### Current evidence
The profile widget exposes `onEditAvatar`. Existing `POST /files` already supports a personal `avatar` upload reservation, signed device-bound upload and completion. The profile DTO does not currently expose an avatar asset association or mutation route.

### Proposed Beta 1.0 behavior
- A signed-in user may set or remove only their own avatar.
- Reuse the existing `kind:"avatar"` upload lifecycle; do not add a second binary upload implementation.
- Final association is changed only after upload completion and validation. Removing an avatar sets the association to null; it does not delete a shared object still referenced elsewhere.
- `GET /profile` returns `avatarAssetId` (nullable) and the client resolves it through the authenticated file read mechanism.

### Proposed route
- `PATCH /profile/avatar` — `{avatarAssetId:string|null}`; server verifies completed upload, owner account, owner device, asset kind, MIME/magic bytes, size and account quota before associating it.
- The route accepts no target user ID. Cross-account mutation is impossible by construction.

## 5. SC-00 — Customize workspace modules

### Current evidence
The Workspace widget exposes `onCustomize`, receives a module list and has no connected preferences repository or backend route.

### Proposed Beta 1.0 behavior
- Persist the authenticated account's module ordering and visibility across devices.
- Store only allowlisted stable module keys; never accept arbitrary route names or client-supplied API paths.
- Core navigation modules `messages` and `profile` are mandatory and cannot be hidden.
- Optional modules may be reordered/hidden only if they are already implemented and authorized for the account. A preference never grants feature access.
- Unknown/retired module keys are ignored or rejected with a typed 400; the client falls back to server defaults.

### Proposed routes
- `GET /workspace/preferences` — `{moduleOrder:string[],hiddenModuleIds:string[],updatedAt}`.
- `PATCH /workspace/preferences` — `{moduleOrder:string[],hiddenModuleIds:string[]}`; full replacement, bounded list, unique allowlisted keys, mandatory modules preserved.
- Defaults are generated server-side from currently enabled modules and account capabilities. No Beta 2.0 CRM module is enabled by this proposal.

## 6. SC-00 — See all activity

### Current evidence
Workspace shows a short recent-activity list and exposes `onSeeAll`. The existing D06 notifications contract is a separate inbox, and the current initial D06 producer scope is room-message activity. No general activity timeline endpoint was found.

### Proposed Beta 1.0 behavior
- Provide a separate chronological **activity timeline**, not a replacement for notifications and not a second push-delivery queue.
- Activity records contain safe metadata and typed target references only. Never include message text, MLS ciphertext, file contents, access tokens, private organization metadata or arbitrary URLs.
- List only events the authenticated account is currently authorized to see. Re-check access when a target is opened.
- Proposed initial event taxonomy: room message activity (sender excluded), organization member/role changes, organization profile changes, project created/updated/status changed, and call lifecycle summaries (missed/ended). The server emits only event types for which a durable source event exists.
- Cursor is opaque, account-bound, stable-order and bounded. Account switch/logout clears local cache and late responses are discarded.

### Proposed route
- `GET /activity?cursor=<opaque>&limit=<bounded>` — returns `{items:[{id,type,title,summary,createdAt,target}],nextCursor}`.
- `target` is a typed allowlisted reference such as `{type:"room",id}`, `{type:"organization",id}` or `{type:"project",id}`; never a URL.
- A durable outbox or same-transaction event insert is required for producer reliability and deduplication.
- Activity access is independently authorized; access to a feed record never grants access to its target.

## 7. Shared errors, security and acceptance

All routes require bearer authentication except signed object PUT URLs issued by the existing upload mechanism. Preserve the existing API error envelope and HTTP status/code. Required cases include 401, non-enumerating 404 for inaccessible resources, 403 capability denial, 409 stale/conflicting state, 413 size/quota, 429 rate limit with retry metadata, and retryable 5xx/transport errors.

Required test layers:
- Backend route/store/migration tests, including PostgreSQL concurrency and authorization-negative tests.
- Flutter DTO/repository tests and widget interaction tests for loading, success, empty, error, retry, cancellation and stale-session behavior.
- Upload tests for MIME/magic bytes, size/quota, device ownership, role revocation between reservation and completion, stale upload cleanup and cross-account isolation.
- Calls tests for call races, unauthorized participants, duplicate signals, expiry, disconnect and TURN configuration absence.
- Activity tests for deduplication, cursor tampering/account binding, membership revocation and no content leakage.
- Exact-SHA CI for backend, Flutter, Android/iOS builds and repository integrity.
- Physical Android/iOS call acceptance is required before declaring voice calls release-ready. The owner retains final product acceptance.

## 8. Owner decisions (APPROVED 2026-12-15)

The owner explicitly approved all six proposed defaults:

1. Calls: one-to-one audio-only WebRTC; no video or group calls in Beta 1.0.
2. Project: read-only overview, with a new stable project entity and explicit room-project association; CRM functionality remains Beta 2.0.
3. Organization cover: owner/admin only.
4. Personal avatar: the signed-in account may set/remove its own avatar.
5. Workspace customization: persist order/visibility across devices; Messages and Profile cannot be hidden.
6. Activity: separate timeline from Notifications, with the event taxonomy listed above and no message content.

**Decision recorded:** all six decisions above are approved. This document is the accepted product/API baseline for implementation. It does not claim that routes or source implementations already exist. If repository constraints require a material contract change, document it and request a new owner decision before proceeding with that change.
