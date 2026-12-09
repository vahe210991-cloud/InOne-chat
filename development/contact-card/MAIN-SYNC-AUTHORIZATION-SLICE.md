# Contact Card main-sync authorization slice

Date: 2026-12-09
Branch: `integration/contact-card-main-sync-2026-12-09`
Base: `main` at `114e047b400ccbf7b57dfea14cf1fbdd3d068428`

## Why a clean branch was created

The previous Contact Card integration branch diverged from current `main`: GitHub comparison reported 112 commits ahead and 895 behind. The old branch was not a safe base for continued integration. A clean branch was created from the exact current main head. No changes were made to main.

## Implemented in this slice

- Ported the canonical organization manager authorizer and its focused tests.
- Added a canonical share-context authorizer.
- Personal shares are bound to the authenticated account and reject organization selectors.
- Business shares require an existing account, canonical membership and approved organization status. The subject remains the authenticated user.
- Organization shares require canonical owner/admin membership, approved status and a currently public organization Contact Card projection.
- Caller-supplied role and status claims are ignored.
- Added a dedicated GitHub Actions workflow for exact-SHA Node.js authorization tests.

## Verification status

The focused tests are committed but have not yet been executed by GitHub Actions on this clean branch. Do not claim this slice as CI-verified until the workflow reports success.

## Remaining integration work

- Port Contact Card backend modules, migrations and tests onto the current schema/migration chain, resolving version collisions rather than copying old migration numbers blindly.
- Wire the HTTP adapter into the current canonical server composition and use trusted request-derived rate-limit identity.
- Verify the current store/schema can support share/profile persistence without parallel contacts or organization data stores.
- Integrate mobile navigation and the package against current main APIs.
- Keep Contact Card disabled until the complete backend/mobile acceptance suite passes.

## Safety boundaries

- No Contact Card token or profile secret is stored in logs.
- Share-token storage remains hash-only.
- Contact-card viewing, adding a contact, saving an OS phone contact and permission to message remain separate operations.
- Existing unknown-sender first-message delivery and its accept/block UI must remain unchanged.
- No merge to main was performed.
