# DirectConversation repository consumer audit — stage 3

- **Date:** 2026-12-03
- **Status:** Additional mobile fallback leak confirmed; retention/account lifecycle gap documented; DC-07 remains OPEN
- **Reviewed main:** `f3a14d6c0871dbd050b321bc7215c560ba64cab6`
- **Working branch:** `docs/calls-beta1-wbs-identity-control-2026-12-03`
- **Method:** Read-only GitHub source inspection of canonical Engine B, PostgreSQL store/schema, Flutter app/session/repository and existing documentation. No tests/builds executed.

## 1. Repository and PR revalidation

- Main remains `f3a14d6c0871dbd050b321bc7215c560ba64cab6`.
- Documentation branch compares as **49 commits ahead / 0 behind** main.
- PR #212 remains represented as an open Draft in the repository search result; its recorded base/head and 24-file documentation-only diff remain unchanged in the PR description. The stage-2 report is readable from the branch.
- PR #211 remains open Draft and was not modified.
- No production implementation, schema, migration, Flutter/Rust source, dependency, workflow, secret, infrastructure or deployment change was made.

## 2. Newly confirmed Flutter fallback leak

Canonical source inspected: `mobile/lib/app/inone_mobile_app.dart`, `mobile/lib/core/session/inone_session.dart`, `mobile/lib/core/data/inone_repositories.dart`.

The main Flutter app currently has this fallback behavior:
1. If the room-list request fails for an allowed network/timeout case, it calls `localMlsRoomIds()`.
2. Each returned local MLS group ID is converted to an `InOneRoom` with `roomId: roomId`, `name: roomId`, and `kind: 'group'`.
3. The app loads history/outbox by that room ID and creates `InOneChatPreview(id: row.roomId, ...)`.
4. The chat-opening and message-history paths then use the preview ID as the MLS room ID.

This is an additional concrete disclosure path: even if the server list and sync APIs are separated, a private backing MLS ID can still become a visible chat ID/name and navigation key after offline restoration.

Required design:
- Local MLS group IDs remain opaque native-only identifiers.
- Native MLS layer must expose an authorized mapping operation that accepts public `conversation_id` and resolves the backing group internally; do not return the backing ID to Flutter.
- DirectConversation local metadata must persist `conversation_id` separately from the private MLS group identity.
- Offline restoration must restore DirectConversation metadata from a dedicated encrypted local store/DTO; absence of metadata must fail closed rather than synthesizing a visible group from a raw MLS ID.
- Existing group/channel offline restoration remains compatible and unchanged.
- Migration must not infer a direct chat from “two MLS members” or from a group preview kind.

The current repository interface `myRooms()` calls only `GET /rooms/mine`; there is no DirectConversation list repository in the reviewed main source.

## 3. Retention and cleanup behavior found in canonical Engine B

### Existing cleanup scope

The server expiry sweep currently performs:
- `storage.purgeExpired(now)` for expired inbox/token/recovery-related records;
- `storage.clearExpiredCodes(now)`;
- `storage.purgeRetired(now)`, which retains approvals and invites for 30 days after their expiry before deletion;
- rejected organization request/document cleanup after 90 days from decision, followed by object-store removal;
- stale file cleanup through a deletion tombstone and object-store removal/retry.

The inspected cleanup functions do **not** define a retention or deletion policy for `room_events`, MLS group state, DirectConversation history, or a personal conversation aggregate. The generic room/event persistence is otherwise retained until another explicit operation acts on it.

### Account lifecycle

The reviewed canonical Engine B `server.js` and `store.js` contain device revocation and organization membership removal operations, but the inspected source has no account deletion route/store operation that performs a complete account-erasure lifecycle. Do not treat device revocation, logout, organization removal, or expiry sweep as account deletion.

Before DirectConversation schema/API freeze, owner decisions are required for:
- account deletion request, grace/cancellation window and finalization;
- what happens to conversations where the deleting account is one of the immutable participants;
- whether the surviving participant retains readable history, receives a tombstone, or loses access after a defined policy;
- cryptographic erasure/key destruction versus database/object deletion, and what can actually be proven;
- retention of encrypted events, MLS commits, Welcome receipts, device-removal records, push deliveries, local caches and backups;
- legal/security audit metadata minimization and retention.

No automatic deletion of a conversation on account deletion should be inferred. The pair is immutable in Option C; the account lifecycle needs an explicit terminal-state model and a documented survivor policy.

### Organization administration and reports

- Organization member/role/settings/link operations are scoped through organization identifiers and queries such as `rooms.org_id = $1`. A DirectConversation row with NULL organization ownership is naturally outside these organization-scoped operations, but this is not a substitute for explicit route guards.
- Cross-organization membership cleanup likewise scopes room rows by the selected organization. Direct rows must never be swept into organization purge or membership reconciliation by an unqualified join.
- The generic organization admin log stores actor/action/target/detail and organization ID. DirectConversation diagnostics must not put `mls_room_id` in target/detail, exports, support reports or audit text.
- No dedicated DirectConversation admin/export/report surface exists in the reviewed main source. Any future platform support tooling must resolve by public `conversation_id`, apply participant/role authorization, and redact the private backing identifier from output.

### Object cleanup caveat

Rejected organization request metadata is deleted before the returned object keys are removed from object storage. This flow is not a DirectConversation retention mechanism. Its retry/atomicity characteristics must not be copied as a model for irreversible DirectConversation or account erasure without a durable deletion ledger/outbox and retry semantics.

## 4. Diagnostics and logging boundary

- HTTP request logging normalizes paths to an allowlisted root (and a small set of second segments); it does not intentionally persist raw room path identifiers in the request-log path.
- Request bodies are not written to the wire log. Message-bearing routes are specially classified to avoid logging message bodies.
- Error logging generally emits a bounded error code rather than request bodies.
- File-cleanup diagnostics include file IDs, not conversation IDs.
- This is a positive existing baseline, not proof that all downstream telemetry is safe. The repository-wide analytics/observability and Rust diagnostic sinks were not exhaustively traced in this stage.

Required rule: never log `mls_room_id`, MLS GroupID, raw local MLS room IDs, message/event payloads or a reversible mapping. If correlation is needed, use a separately keyed, purpose-limited opaque diagnostic token that cannot be joined to a public account identifier by log readers.

## 5. Consolidated negative route matrix — required before implementation

Every generic route below must be explicitly group/channel-only at the route boundary, before any mutation, serialization, object-store access or MLS processing. A member check alone is insufficient.

| Route family / operation | Required negative case for a DirectConversation backing row | Required positive control |
|---|---|---|
| `GET /rooms/mine` | Backing row absent from result; no `roomId` disclosure | Group/channel rows still returned |
| `POST /rooms` | Reject `direct_internal` kind | Group/channel creation unchanged |
| `/rooms/:id/*` metadata, name, members, roles, capabilities, settings, join, join requests, invites, visibility, appearance, assets, stickers, events and read markers | Reject internal row before authorization/mutation/serialization | Existing group/channel behavior preserved |
| `/mls/groups/:id/commits` | Reject internal row, including valid participant and valid bearer token | Generic group Commit continues to work |
| `/mls/groups/:id/messages`, epoch and commits-since | Reject internal row; do not expose MLS state through generic route | Group MLS read/write unchanged |
| `/mls/key-packages/:user/claims` | Reject internal row; do not fall through to org membership or generic claim | Group claim unchanged |
| `GET /sync` and legacy room signals | No internal ID in signal body, `rooms.changed`, cursors or compatibility fields | Existing group signal semantics unchanged |
| FCM/FID room-event delivery | Generic push helper refuses internal row; no `/rooms/{mls_room_id}` deep link | Group/channel push unchanged |
| `POST /files`, complete, URL and object download | Reject internal row before reservation, object access or file metadata disclosure | Group file policy unchanged |
| Organization admin, member removal, cross-org link cleanup, quota and purge | Internal row cannot be selected, changed or deleted as an organization room | Organization-scoped behavior unchanged |
| Retention, cleanup, backup, export and support tooling | No implicit inclusion or raw backing ID in public output; deletion must follow explicit DirectConversation policy | Existing group/channel retention behavior unchanged |
| Flutter room list, preview, navigation and notification routing | A local MLS ID cannot create a visible `InOneRoom`/chat preview or route key | Existing group/channel offline restore unchanged |
| Native MLS local storage/FFI | No public API returns backing ID to Dart; only narrow native operation resolves authorized conversation mapping | Existing group MLS APIs remain functional |

### Positive DirectConversation-only controls

The dedicated DirectConversation resolver must:
- resolve only by opaque `conversation_id`;
- authenticate the account and device and verify participant membership/status;
- load the private mapping in the same transaction/authorization boundary;
- reject closed/deleted/blocked/ineligible states according to owner-approved policy;
- pass the backing MLS ID only to the native MLS adapter;
- never serialize it in REST, sync, push, Flutter navigation, analytics, admin reports or support exports.

## 6. Required adversarial test cases (source plan only; NOT RUN)

1. A valid participant requests every generic room/MLS/file route with the private backing ID: all fail closed without side effects.
2. A nonparticipant requests the same routes: no existence oracle; response policy is consistent with the approved route contract.
3. Generic list, sync, push, admin log, export and error/log snapshots are scanned for the backing ID and MLS GroupID: zero occurrences.
4. Direct list/sync/push responses are scanned for the backing ID: only `conversation_id` may appear.
5. Offline app startup with only a local MLS backing group but no valid DirectConversation mapping: no chat preview/navigation item is synthesized.
6. Offline app startup with a valid mapping: Flutter sees only `conversation_id`; native MLS operations resolve the backing ID internally.
7. Account deletion begins, is cancelled, resumes after process restart, and finalizes with both participants online/offline; no premature history loss or stale device access.
8. Retention sweep runs repeatedly and after object-store failure; deletion is idempotent and durable, with no partial erasure falsely reported as complete.
9. Organization leave/purge, link revocation, admin removal and quota scans do not mutate DirectConversation rows.
10. Device revoke racing with KeyPackage claim, Commit, Welcome ACK and send: no package is issued to a revoked device and pending leaf removal is durably scheduled.

## 7. Stage-3 conclusion and gate status

- **New P0 integration finding:** Flutter offline fallback can surface raw local MLS room IDs as visible chat IDs/names and navigation keys. Must be redesigned before DirectConversation can be enabled.
- **Retention/account lifecycle:** no complete account-deletion or personal-conversation retention policy exists in the reviewed canonical Engine B source. DC-06 remains OPEN.
- **Admin/cleanup:** organization-scoped operations are mostly filtered by org ID, but they do not establish a safe DirectConversation lifecycle; explicit exclusion and separate support/report policy are required.
- **Diagnostics:** current request logging is normalized and body-suppressing, but telemetry/diagnostic sinks still need a dedicated repository-wide verification.
- **DC-07:** remains OPEN. Stage 3 adds the offline restoration leak and lifecycle/cleanup evidence, but it is not an exhaustive source-level proof of every route, script, telemetry sink or export.
- **DC-04:** remains PARTIALLY VERIFIED. Direct-specific bootstrap and opaque ID mapping are still not implemented/verified.
- **DC-05/DC-06:** remain PENDING owner decisions.
- **DC-08/DC-09:** migration rehearsal and independent security/cryptographic review remain NOT DONE.

## 8. Change control and validation

- Read-only GitHub source inspection and documentation authoring only.
- No tests, builds, analyzers, device checks, migration rehearsal, deployment or cryptographic review run.
- No production source, schema, migration, Flutter, Rust, dependency, workflow, secret or infrastructure changed.
- PR #211 untouched. PR #212 remains Draft/unmerged.
- WBS v1.1, global readiness and Beta 1.0 scope unchanged.
- E2EE remains **NOT PROVEN**.
