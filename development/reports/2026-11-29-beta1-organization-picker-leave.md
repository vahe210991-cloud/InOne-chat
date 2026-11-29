# Beta 1.0 organization UI integration

**Date:** 2026-11-29  
**Base:** `main` at `6a180ef2c9cb57cb00a603cb79e9e4944b59ecb9`  
**Scope:** native Flutter organization picker and leave-organization flow

## Screen 190 — My organizations

- Uses the authenticated `InOneOrganization` data already returned by `GET /orgs/mine`.
- Shows the organization name, server-provided role and status, and selected organization.
- Replaces the workspace-switching modal with a dedicated native route.
- Selecting an organization clears stale roster/count state and refreshes the count through the existing repository call.
- No member/project counts are fabricated. No create/search controls are shown because this host flow has no verified connected action for them.

## Screen 195 — Leave organization

- Adds a typed mobile repository call to the existing authenticated `POST /orgs/:id/leave` endpoint.
- Requires explicit confirmation before sending the request.
- On confirmed success, removes the organization from the in-memory picker list, clears the selected organization and roster state, and returns to the picker.
- The warning states only the documented effect: access to the organization's rooms is revoked.
- Maps the verified server policy conflicts:
  - `last_owner`: the last owner cannot leave.
  - `owns_rooms`: the user must transfer ownership of rooms first.
- The endpoint returns `{ left: true }`; malformed success payloads fail closed.
- No backend route or server behavior is changed.

## Screens 191–194 disposition

- Members and roles: retain the existing server-backed roster and owner/admin operations. The archive's extra display/invitation fields are not in the verified roster DTO.
- Organization settings: retain the existing settings flow; only `maxGroupMembers`, `channelsEnabled` and `fileQuotaBytes` are verified mutable fields.
- Journal: retain the existing settings and admin logs; do not invent display names or categories.
- Links: retain the existing list/propose/accept/revoke flow; do not claim unsupported project/file-sharing behavior.

## Safety

- No backend, identity, database, MLS, cryptographic or API-contract changes.
- No HTML/WebView screens restored.
- Existing organization profile, settings, logs, links and member administration remain connected.
- Automated validation is pending until GitHub Actions completes on the final PR head. No physical-device test is claimed.
