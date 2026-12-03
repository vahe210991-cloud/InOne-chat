# Contact Card publication model and remaining authorization boundaries

Updated: 2026-12-03
Owner approval: received

## Approved model

1. Public InOne ID is separate. Each user card has a 128-bit random public ID encoded as 22 base64url characters. It is not derived from account IDs, phone numbers, email, device IDs or session/MLS identifiers.
2. Routing subject reference is separate again. A UUIDv4 subject_ref is used only to route card lookups. It is not the public InOne ID and is never substituted for the visible InOne ID.
3. Personal card fields are opt-in independently. Display name, InOne ID, headline, organization name and description each have a separate publication flag. Every flag defaults false.
4. Contact methods are individually controlled. Phone, email, website, Telegram and address values are managed as card methods. Every method has is_published=false by default. Existing verified email and phone values are not copied into a card and are never exposed automatically.
5. Organization cards require explicit publication. Organization card and each contact method default private. Publishing records the actor and timestamp. Public projection requires both is_published=true and organizations.status='approved'.
6. A missing setting is private. A share token alone does not override field-level publication choices.

## Implemented schema and services

- Migration 0037 adds contact_card_user_profiles, contact_card_user_methods, contact_card_organization_profiles and contact_card_organization_methods.
- Migration 0038 adds unique opaque subject_ref values independent of visible public InOne IDs.
- profile-store.js uses fixed field allowlists and parameterized SQL. Public user projection does not query profile email or the phone-verification table.
- profile-service.js generates opaque public IDs, scopes personal edits to the authenticated actor, and requires an injected organization-manager authorization callback. Publishing additionally requires canonical organization status approved.
- Public card projection maps internal account/organization IDs to opaque subject references. Internal IDs are not returned in public DTOs.
- Owner settings and contact-method routes are present in the isolated HTTP adapter and OpenAPI contract. They are not production-active until the canonical router registers the adapter and injects real authorization callbacks.

## Remaining integration boundaries

- The canonical engine still has no contacts table/service. Do not create a second contacts system. The /contacts adapter callback remains unbound.
- Organization owner/admin authorization must be wired to canonical organization membership, not caller-supplied organizationId or role claims.
- Share issuance must use canonical organization status and membership authorization as well.
- Existing profile email and verified phone remain private.
- updated_at is the Contact Card profile data's own timestamp; created_at is not reused as an update timestamp.

## Validation

Latest exact-SHA GitHub Actions run: https://github.com/vahe210991-cloud/InOne-chat/actions/runs/47069798920

- 56 backend Contact Card tests passed.
- 6 migration registry/integrity tests passed.
- 3 PostgreSQL migration acceptance tests passed.
- Flutter analyze and 21 app tests passed.
- Standalone package analyze and 7 tests passed.
