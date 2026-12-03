# Contact Card work isolation from PR #210

Date: 2026-12-03

## Verified baseline

- PR #210 is still open and draft; it is not merged.
- PR #210 currently changes 61 files.
- Contact Card working branch: `integration/contact-card-claude-package-2026-12-03`.
- At this checkpoint the Contact Card branch is 17 commits ahead of `main`, 0 behind.
- The current branch diff against `main` contains only:
  - `development/SESSION-LOG.md`
  - `development/agent-tasks/2026-12-03-contact-card-next-agent.md`
  - `development/reports/2026-12-03-contact-card-claude-package-integration-intake.md`
  - `docs/continuity/CURRENT-STATE.md`
  - `docs/continuity/NEXT-SESSION.md`

## PR #210 protected scope

Do not edit, rename, delete, or reformat any file currently changed by PR #210. This includes its workflows, organization purge/session/MLS/Rust/SQLCipher implementation, backend organization store and tests, and Flutter organization/session/MLS files.

Do not change PR #210's branch, commits, workflows, migrations, or pull request metadata. Do not cherry-pick Contact Card changes into PR #210.

Before every future Contact Card commit, compare its changed paths against the latest complete changed-file list for PR #210. If a path overlaps, stop and isolate or defer that change.

## Permitted independent Contact Card work

Subject to a fresh path-overlap check, work may proceed only in isolated paths that PR #210 does not currently modify:

- New package tree: `packages/inone_contact_card/**`
- New Contact Card API contract and integration notes under `development/contact-card/**`
- New Contact Card-specific backend files and migrations only after confirming their exact paths do not overlap PR #210 and they reuse the canonical backend ownership/membership stores.
- Existing mobile API transport adapter only if its exact file is absent from the latest PR #210 changed-file list; do not touch organization/session/MLS code.
- New Contact Card UI/source files only in newly created, dedicated paths. Do not wire them into app bootstrap or organization/session/profile files until those exact integration points have been checked against the latest PR #210 file list.

## Mandatory security and behavior invariants

- Preserve the unknown-sender flow: first message is delivered; recipient sees `Принять` and `Заблокировать`.
- Keep viewing a card, adding an InOne contact, saving a phone contact, and permission to message as separate actions.
- Never place internal IDs, passwords, PINs, session tokens, MLS credentials, keys, or secrets on a card.
- Persist only a cryptographic hash of share tokens. Return the raw token once; never persist or log it.
- Public token resolution must use host-provided IP/device-aware rate limiting and indistinguishable 404 responses for invalid, expired, revoked, or unavailable tokens.
- An unverified vCard subject must never create an InOne contact.
- An organization ID supplied by a caller is not authorization; verify membership and approved organization state through the canonical store.

## Validation policy

Do not claim tests are green until they have actually run against the exact commit being reported. Defer broad Flutter/backend/MLS integration checks until the isolated implementation is complete. No physical-device deletion verification is part of this Contact Card work or a reason to expand PR #210.

## Merge boundary

Keep all Contact Card commits on `integration/contact-card-claude-package-2026-12-03` (or a dedicated child branch if needed). Never merge to `main` without explicit owner authorization. PR #210 remains untouched.
