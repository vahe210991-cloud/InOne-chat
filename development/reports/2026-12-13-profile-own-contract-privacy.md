# Own-profile contract and privacy-boundary regression pass — 2026-12-13

## Scope

Canonical source: `inone-development-archive-0.6.0/engine/`; mobile typed client under `mobile/lib/core/data/`.

## Existing server contract observed

- `GET /profile` requires `authed(req)`; the subject is taken from `d.userId`, not a caller-supplied user ID.
- The response is assembled from the account summary plus persisted locale, platform role presentation hint and device-scoped security hints.
- Current response keys are: `userId`, `nickname`, `email`, `verificationLevel`, `providers`, `backupEmail`, `securityHints`, `locale`, `platformRole`.
- `GET /users/search` requires an authenticated session, account/address rate limits, valid exact nickname and `sharesOrgOrLink`. A target outside an approved shared organization or active organization link receives the same 404 as a missing user. The response contains only `userId`, `nickname`, `verificationLevel`.
- The Flutter client already parses `InOneProfile` strictly and routes `InOneRepositories.profile()` through the authenticated `InOneSession`.

## Regression coverage added in PR #297

- Exact search response allowlist.
- Denial of search for unrelated accounts without approved shared organization/active link.
- Exact own-profile response allowlist.
- Caller-supplied query `userId` cannot override the authenticated account.
- Missing authentication is denied.
- Revoked device cannot read `GET /profile`.

## Deliberate non-changes

- No `GET /users/:id/profile` or public-profile API.
- No profile edit, avatar or cover API.
- No new public/private visibility, block or follow semantics.
- Existing privacy variant В remains unchanged.

## Validation status

PR #297 is pending. No PASS is claimed until all applicable GitHub Actions checks complete successfully on its final exact head SHA. PROFILE-CORE-001 remains IN PROGRESS until merge.
