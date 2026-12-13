# InOne API error and UX-state inventory — stage 10

**Status:** IN PROGRESS — source-level literal error extraction  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Canonical source:** `engine/src/server.js`  
**Related:** [21 API request/response field inventory](21-api-request-response-field-inventory-stage9.md)

## 1. Extraction result

Across 126 route-handler blocks, static extraction found:
- **273 distinct literal `error` strings**.
- **35 distinct literal `code` values**.
- Literal values only. Dynamic errors, helper-generated errors, errors in global middleware, and errors returned by external providers/workers may add more.
- This does not establish that every error response includes a stable machine-readable code.

The key UX risk is that a raw English `error` message is not a durable localization contract. The client must not depend on parsing human-readable server strings.

## 2. Stable literal error codes found

- `already_member`
- `cleanup_key_conflict`
- `device_revoked`
- `epoch_outdated`
- `feature_disabled`
- `join_request_mismatch`
- `join_request_not_pending`
- `last_owner`
- `link_exists`
- `link_own_side`
- `mls_approval_required`
- `mls_commit_required`
- `mls_commits_incomplete`
- `mls_membership_still_present`
- `not_member`
- `not_platform_owner`
- `operation_conflict`
- `operation_id_reused`
- `org_channels_disabled`
- `org_not_approved`
- `org_not_member`
- `org_purge_pending`
- `org_quota_exceeded`
- `org_role_required`
- `owner_transfer_conflict`
- `owns_rooms`
- `purge_in_progress`
- `purge_not_ready`
- `refresh_expired`
- `refresh_reused`
- `refresh_unknown`
- `room_scope_unavailable`
- `target_not_authorized`
- `to_device_queue_full`
- `welcome_device_revoked`

These are the stable literal code values observed in the inspected handler blocks. They need an explicit API error catalog with status, retryability, safe display policy and localized copy.

## 3. Per-route error inventory

The count is the number of distinct literal error strings found inside each handler block. It is not the number of branches or total possible errors.

| Method(s) | Path pattern | Handler line | Literal error variants | Stable literal codes |
|---|---|---:|---:|---|
| `GET, PUT` | `/objects/:fileId` | 543 | 18 | `not_member` |
| `GET` | `/healthz` | 773 | 0 | — |
| `GET` | `/readyz` | 776 | 0 | — |
| `POST` | `/auth/nonce` | 914 | 1 | — |
| `POST` | `/auth/provider/verify` | 922 | 5 | — |
| `POST` | `/register/provider` | 949 | 4 | — |
| `POST` | `/account/backup-email/start` | 987 | 5 | — |
| `POST` | `/account/backup-email/confirm` | 1008 | 7 | — |
| `POST` | `/account/backup-email/remove` | 1035 | 2 | — |
| `POST` | `/devices/signing-key` | 1049 | 3 | — |
| `POST` | `/devices/cleanup-signing-key` | 1068 | 4 | `cleanup_key_conflict` |
| `POST` | `/devices/signing-key/remove` | 1102 | 2 | — |
| `POST` | `/stepup/biometric/challenge` | 1111 | 4 | — |
| `POST` | `/stepup/biometric/confirm` | 1125 | 4 | — |
| `POST` | `/stepup/email/start` | 1142 | 5 | — |
| `POST` | `/stepup/email/confirm` | 1162 | 6 | — |
| `POST` | `/account/providers` | 1183 | 7 | — |
| `POST` | `/account/providers/remove` | 1206 | 4 | — |
| `POST` | `/register/email` | 1221 | 3 | — |
| `POST` | `/register/email/confirm` | 1240 | 6 | — |
| `POST` | `/register` | 1261 | 8 | — |
| `GET` | `/test-ui/*` | 1309 | 1 | — |
| `GET` | `/users/search` | 1315 | 4 | — |
| `GET` | `/profile` | 1331 | 1 | — |
| `PATCH` | `/profile/locale` | 1345 | 3 | — |
| `POST` | `/account/phone` | 1393 | 6 | — |
| `POST` | `/account/phone/confirm` | 1417 | 6 | — |
| `POST` | `/admission/cancel` | 1446 | 2 | — |
| `POST` | `/token/refresh` | 1458 | 4 | `device_revoked`, `refresh_expired`, `refresh_reused`, `refresh_unknown` |
| `POST` | `/logout` | 1481 | 1 | — |
| `POST` | `/files` | 1488 | 12 | `feature_disabled`, `org_quota_exceeded` |
| `POST` | `/files/:id/complete` | 1534 | 7 | — |
| `GET` | `/files/:id/url` | 1560 | 5 | — |
| `GET` | `/devices/mine` | 1575 | 1 | — |
| `PUT, DELETE` | `/devices/me/push` | 1580 | 4 | `feature_disabled` |
| `GET` | `/config` | 1598 | 1 | — |
| `GET` | `/config/public` | 1610 | 0 | — |
| `POST` | `/org-requests` | 1619 | 2 | — |
| `GET` | `/org-requests` | 1628 | 1 | — |
| `GET` | `/org-requests/:id` | 1634 | 2 | — |
| `POST` | `/org-requests/:id/documents` | 1646 | 8 | — |
| `GET` | `/org-requests/:id/documents/:id` | 1681 | 2 | — |
| `POST` | `/org-requests/:id/decision` | 1699 | 5 | `not_platform_owner` |
| `GET` | `/orgs/:id/members` | 1722 | 2 | — |
| `POST` | `/orgs/:id/members` | 1729 | 10 | `org_not_approved`, `org_role_required`, `purge_in_progress` |
| `POST` | `/orgs/:id/members/:id/role` | 1753 | 6 | `last_owner`, `org_role_required`, `purge_in_progress` |
| `DELETE` | `/orgs/:id/members/:id` | 1771 | 8 | `last_owner`, `operation_conflict`, `org_role_required`, `owns_rooms`, `purge_in_progress` |
| `POST` | `/orgs/:id/leave` | 1791 | 5 | `last_owner`, `operation_conflict`, `owns_rooms` |
| `POST` | `/org-purges/:id/mls-complete` | 1811 | 6 | `mls_commits_incomplete`, `mls_membership_still_present`, `purge_not_ready` |
| `GET` | `/org-purges/initiated` | 1829 | 1 | — |
| `GET` | `/org-purges/delegated` | 1834 | 1 | — |
| `GET` | `/org-purges/pending` | 1839 | 1 | — |
| `POST` | `/org-purges/cleanup/challenge` | 1847 | 3 | — |
| `POST` | `/org-purges/cleanup/list` | 1871 | 3 | — |
| `POST` | `/org-purges/cleanup/fetch` | 1888 | 4 | — |
| `POST` | `/org-purges/cleanup/ack` | 1909 | 4 | — |
| `GET` | `/mls/groups/:id/storage-scope` | 1931 | 3 | `room_scope_unavailable` |
| `POST` | `/org-purges/:id/ack` | 1955 | 3 | `purge_not_ready` |
| `GET` | `/orgs/:id/settings` | 1970 | 2 | — |
| `POST` | `/orgs/:id/settings` | 1977 | 7 | `org_not_approved`, `org_role_required` |
| `GET` | `/orgs/:id/settings/log` | 2002 | 2 | `org_role_required` |
| `GET` | `/orgs/:id/links` | 2013 | 2 | `org_role_required` |
| `POST` | `/orgs/:id/links` | 2021 | 5 | `link_exists`, `org_not_approved`, `org_role_required` |
| `POST` | `/orgs/:id/links/:id/:action` | 2037 | 7 | `link_own_side`, `org_role_required` |
| `GET` | `/orgs/:id/admin-log` | 2065 | 2 | `org_role_required` |
| `GET` | `/orgs/mine` | 2074 | 1 | — |
| `POST` | `/login` | 2085 | 8 | — |
| `GET` | `/approvals` | 2214 | 1 | — |
| `POST` | `/approvals/:id/:action` | 2225 | 5 | — |
| `POST` | `/pin/set` | 2273 | 1 | — |
| `POST` | `/pin/remove` | 2288 | 1 | — |
| `GET` | `/devices` | 2299 | 1 | — |
| `DELETE` | `/devices/:id` | 2307 | 2 | — |
| `POST` | `/keys/upload` | 2318 | 2 | — |
| `POST` | `/keys/query` | 2336 | 3 | — |
| `POST` | `/keys/claim` | 2353 | 5 | — |
| `PUT` | `/sendToDevice/:eventType/:txnId` | 2380 | 12 | `purge_in_progress`, `to_device_queue_full` |
| `GET` | `/sync` | 2456 | 2 | — |
| `POST` | `/rooms` | 2515 | 11 | `feature_disabled`, `org_channels_disabled`, `org_not_approved`, `org_not_member`, `org_purge_pending` |
| `PUT` | `/rooms/:id/name` | 2563 | 4 | — |
| `GET` | `/rooms/:id/members` | 2586 | 2 | — |
| `POST` | `/rooms/:id/members` | 2603 | 8 | `mls_commit_required`, `org_not_approved`, `org_not_member`, `purge_in_progress` |
| `POST` | `/rooms/:id/roles` | 2632 | 5 | — |
| `POST` | `/rooms/:id/capabilities` | 2648 | 5 | — |
| `POST` | `/rooms/:id/owner` | 2667 | 7 | `owner_transfer_conflict`, `purge_in_progress` |
| `DELETE` | `/rooms/:id/members/:id` | 2687 | 7 | `mls_commit_required`, `org_purge_pending` |
| `POST` | `/rooms/:id/settings` | 2719 | 4 | — |
| `POST` | `/rooms/:id/read` | 2741 | 4 | — |
| `GET` | `/rooms/mine` | 2757 | 1 | — |
| `GET` | `/rooms/search` | 2779 | 2 | — |
| `POST` | `/rooms/:id/join` | 2795 | 8 | `org_not_approved`, `org_not_member`, `org_purge_pending` |
| `GET` | `/rooms/:id/requests` | 2828 | 2 | — |
| `POST` | `/rooms/:id/requests/:id/:action` | 2838 | 4 | `mls_approval_required` |
| `POST` | `/rooms/:id/invites` | 2857 | 2 | — |
| `GET` | `/rooms/:id/invites` | 2876 | 2 | — |
| `POST` | `/rooms/:id/invites/:id/revoke` | 2887 | 3 | — |
| `POST` | `/invites/join` | 2898 | 5 | — |
| `POST` | `/mls/groups/:id/commits` | 2927 | 21 | `device_revoked`, `epoch_outdated`, `join_request_mismatch`, `join_request_not_pending`, `operation_id_reused`, `org_not_approved`, `purge_in_progress`, `target_not_authorized`, `welcome_device_revoked` |
| `POST` | `/mls/groups/:id/messages` | 3051 | 15 | — |
| `GET` | `/mls/removals` | 3115 | 1 | — |
| `GET` | `/mls/groups/:id/epoch` | 3121 | 3 | — |
| `GET` | `/mls/groups/:id/commits` | 3133 | 4 | — |
| `GET` | `/mls/welcomes` | 3147 | 2 | — |
| `POST` | `/mls/welcomes/:id/ack` | 3180 | 4 | — |
| `POST` | `/mls/key-packages` | 3214 | 2 | — |
| `GET` | `/mls/key-packages/count` | 3227 | 1 | — |
| `POST` | `/mls/key-packages/last-resort` | 3233 | 2 | — |
| `POST` | `/mls/key-packages/:id/claims` | 3243 | 11 | `already_member`, `target_not_authorized` |
| `DELETE` | `/mls/key-packages/claims/:id` | 3282 | 2 | — |
| `POST` | `/mls/key-packages/:id/claim` | 3292 | 5 | `org_not_member` |
| `POST` | `/rooms/:id/appearance` | 3315 | 3 | — |
| `POST` | `/rooms/:id/assets` | 3338 | 4 | — |
| `GET` | `/rooms/:id/assets/pending` | 3360 | 2 | — |
| `GET` | `/rooms/:id/assets/:id` | 3373 | 3 | — |
| `PUT` | `/rooms/:id/assets/:id` | 3385 | 3 | — |
| `DELETE` | `/rooms/:id/assets/:id` | 3400 | 3 | — |
| `GET` | `/rooms/:id/stickers` | 3412 | 2 | — |
| `POST` | `/rooms/:id/events/:id/:action` | 3422 | 14 | — |
| `POST` | `/rooms/:id/events` | 3461 | 9 | — |
| `GET` | `/rooms/:id/events` | 3481 | 2 | — |
| `POST` | `/recovery/start` | 3494 | 2 | — |
| `GET` | `/recovery/confirm` | 3564 | 1 | — |
| `POST` | `/recovery/confirm` | 3579 | 0 | — |
| `POST` | `/recovery/cancel-by-code` | 3601 | 3 | — |
| `POST` | `/recovery/cancel` | 3627 | 3 | — |
| `POST` | `/recovery/complete` | 3647 | 7 | — |

## 4. Complete literal error-string appendix

The following 273 distinct strings were extracted from handler-local object literals. They are engineering evidence, **not approved user-facing copy**. Do not display them directly without a safe localization decision.

- MLS Commit is missing for one or more organization rooms
- PIN required
- SMS verification is not available yet
- a 22-character Firebase Installation ID is required
- a Welcome target device is no longer active
- a channel needs a name
- a legacy pending message requires reconciliation
- a link already exists
- a valid storage scope is required
- account has no verified email
- admins add only members
- already a member
- an admin cannot remove another admin
- an initial room member is being removed from this organization
- another removal operation is already in progress
- approval requires an MLS Add Commit and per-device Welcome
- asset not found
- backup email must differ from the main email
- biometric confirmation required to approve a device
- biometric is not enabled on this device
- both organizations must be approved
- cannot remove the last sign-in method
- capabilities must be a list of known capability names
- challenge belongs to another device
- challenge invalid or expired
- channel name is taken
- channels are disabled for this organization
- channelsEnabled must be true or false
- checksum does not match the declaration
- claimId must be 16-128 URL-safe characters
- cleanup assignment not found
- cleanup challenge not found
- cleanup proof rejected
- cleanup signing key is already registered with different public key
- clientMessageId: 1-64 letters, digits, _ or -
- clientOperationId was reused with a different request
- code expired
- code expired, request a new one
- confirm the link from the email first
- confirm with password
- contentBase64 is required
- current device/room authorization is no longer valid
- current room organization access is required
- current room organization authorization is required
- decision must be approve or reject
- delete window closed: 24 hours after sending
- delete window closed: the message was read
- device is no longer active
- device keys belong to another device
- device revoked
- device revoked; log in with a new device id
- deviceId required
- device_keys must be an object
- document is larger than 5 MiB
- document storage is not configured
- download link is invalid, expired, or bound to another device
- edit window closed: 24 hours after sending
- email already registered
- email and registrationToken required
- email must be a valid address
- epoch is outdated
- event already deleted
- event id must look like $123
- event not found
- event type and transaction ID are required and must be at most 128 characters
- feature disabled: channels
- feature disabled: files
- feature disabled: push
- field must be maxGroupMembers, channelsEnabled or fileQuotaBytes
- file is larger than declared
- file is not ready
- file is not ready, not yours, or not for this room
- file is not uploaded yet
- file is not waiting for upload
- file must be replaced to match the group visibility
- file upload belongs to another device
- fileQuotaBytes must be a positive integer or null
- filename or supported document MIME type is invalid
- forwarded must be a boolean
- group has no epoch yet
- group is full
- group not found
- identity provider verification is temporarily unavailable
- incomplete body
- initial room member is not eligible for this organization
- invalid claimId
- invalid cleanup challenge request
- invalid one-time key recipient map
- invalid or excessive to-device recipient count
- invalid to-device recipient map
- invite is not valid
- join request approval does not match the added member
- join request approval must add exactly its requester
- join request is no longer pending
- kind must be group or channel
- kind must be registration, authority or other
- kind must be text, sticker or gif
- link is already revoked
- link is not waiting for acceptance
- link state changed; reload and retry
- locale must be hy, ru or en
- member is being removed from this organization
- member removal is already coordinated by organization purge
- member removal is in progress
- message belongs to another group
- messages must be an object
- messages must be sent through /mls/groups/:id/messages
- method not allowed
- missing capability: edit_group_appearance
- missing capability: edit_group_name
- missing capability: edit_group_settings
- missing capability: edit_own_messages
- missing capability: forward_messages
- missing capability: invite_members
- missing capability: remove_members
- missing capability: send_messages
- missing capability: send_stickers_gifs
- name must be 2..120 characters
- new devices can be added after the recovery window closes
- new owner is being removed from this organization
- new owner is no longer a room member
- new owner must be a member of the group
- nickname has an invalid format
- nickname taken
- no active recovery
- no backup email is set
- no code requested
- no code was requested
- no code was requested for this address
- no code was requested for this email
- no such invite
- no such request
- nonce invalid or already used
- not a member
- not a room member
- not an organization member
- not authorized to claim this user KeyPackage
- not found
- not ready
- not the owner
- one_time_keys must be an object
- only devices that existed before the recovery can cancel
- only owners and admins add members
- only owners and admins change settings
- only owners and admins decide links
- only owners and admins propose links
- only owners and admins read links
- only owners and admins read the admin log
- only owners and admins read the log
- only owners change roles
- only the author can edit a message
- only the operation initiator can finalize MLS coordination
- only the owner can change capabilities
- only the owner can change roles
- only the owner can rename the room
- only the owner can transfer ownership
- only the platform owner decides
- operation id is already bound to another removal
- org role required to add this member
- org role required to remove this member
- organization is not approved
- organization purge is in progress
- organization purge operation is not ready
- organization storage quota exceeded
- owner cannot be removed
- owner has all capabilities
- owner role cannot be changed
- password recovery is disabled for accounts linked to Google or Apple
- password required to change the phone
- phone already used by another account
- phone required
- profile not found
- provider is not enabled
- provider is not linked
- provider must be fcm; iOS is routed through FCM to APNs
- provider must be google or apple
- publicKey is not a valid key
- publicKey must be an EC P-256 public key (JWK)
- purge operation is not ready for device cleanup
- purge operation not assigned to this device
- q must be 2 to 50 characters
- recipient to-device queue is full
- recovery expired
- refresh token expired
- refresh token reused: session revoked
- refresh token unknown
- registration ticket invalid or expired
- registration token expired
- registration token invalid
- request is already decided
- role must be admin or member
- role must be owner, admin or member
- room exists
- room is no longer open for joining
- room member addition requires an MLS Add Commit and Welcome
- room member removal requires an MLS Commit
- room not found
- room storage scope is unavailable
- room upload permission was revoked
- roomId is required for a KeyPackage reservation
- roomId is required for this kind
- roomId must be a string
- roomId required
- sender device is no longer active
- server room membership is not fully revoked
- sha256 must be 64 lowercase hex characters
- shared organization or active organization link required
- shortcode is already used in this group
- signature invalid
- since and signal_since must be non-negative integers
- since must be a non-negative integer
- size does not match the declaration
- storage quota exceeded
- target user is being removed from this organization
- target user is not eligible for this room
- targetOrgId must be another organization
- the last owner cannot be demoted
- the last owner cannot be removed
- the last owner cannot leave
- the proposing side cannot accept its own link
- this backup email is used by another account
- this provider account is linked to another InOne account
- this provider is already linked to your account
- this server accepts only encrypted events
- to-device content must be JSON serializable
- to-device message is too large
- to-device request is too large
- token required
- too many attempts
- too many attempts, try later
- too many cleanup challenge requests
- too many cleanup proof attempts
- too many codes for this phone, try tomorrow
- too many codes, try later
- too many confirmation requests, try later
- too many devices in one-time key claim
- too many key requests, try later
- too many pending sign-in requests
- too many recovery requests from this address
- too many registrations from this address
- too many requests, try later
- too many searches, try later
- too many to-device messages
- too many to-device messages, try later
- too many unfinished uploads
- too many users in device key query
- too many users in one-time key claim
- too many wrong codes, request a new one
- transfer ownership of the rooms first
- unauthorized
- unknown account
- unknown action
- unknown device
- unknown kind
- unknown request
- unknown user
- unknown user or organization
- upTo is ahead of the room
- upTo must look like $123
- upload is already in progress or no longer pending
- upload link is expired
- upload link is invalid
- upload reservation is no longer active
- uploading device is revoked
- use leave to leave the organization
- userId of another member is required
- welcome not found
- welcome not found for this storage scope
- welcome recipient is not a known account
- welcome recipient is not a member
- wrong code
- wrong credentials
- wrong identity code

## 5. UX/UI error handling rules

1. **Prefer stable code over message.** UI localization keys must be based on machine-readable codes, not English text matching.
2. **Normalize missing codes.** Many literal errors are message-only. Add stable codes at the API boundary or provide a complete endpoint/status/error-category map before shipping localized UI.
3. **Keep security responses generic.** Login, registration, recovery and user-search errors must not reveal account existence, provider identity, email or phone ownership.
4. **Map HTTP status separately from copy.** 401 session expiry, 403 permission denial, 404 privacy/resource not found, 409 conflict/state transition, 410 expired proof, 413 size limit, 429 throttling and 503 disabled/unavailable service require distinct UX behavior.
5. **Retryability must be explicit.** 429/503 and transient delivery/network failures should expose safe retry timing where available; do not retry one-time proof or conflict errors blindly.
6. **Preserve form context.** Field validation errors should map to the relevant field; global authorization or state errors should use a page-level message.
7. **Do not leak implementation details.** SQL, storage, cryptographic, signature, provider or worker diagnostics belong in protected logs, not user-facing copy.
8. **Support all target locales.** Create approved Russian, English and Armenian copy for every user-visible error state; use neutral fallback only where the server returns an unknown code.

## 6. Next pass

- [ ] For each code/message, record HTTP status, route, validation condition, retryability and security disclosure risk.
- [ ] Add stable codes for message-only errors or document a safe endpoint/status mapping.
- [ ] Map all error codes to Flutter failure models and UI surfaces.
- [ ] Produce Russian, English and Armenian localization keys and copy for approved user-visible states.
- [ ] Add tests asserting code/status stability for all important error branches.
- [ ] Compare the client error parser with actual server response shapes and ensure unknown codes fail safely.
- [ ] Verify 401 refresh/logout, 429 retryAt, 409 reload/retry, 410 restart flow and 503 unavailable states in UI.

**Conclusion:** a first-pass literal error catalog now exists for all 126 handler blocks. Stable code coverage, localized copy, retryability and per-control error UX remain IN PROGRESS. No tests or endpoint calls were executed.
