# Contact Card data-projection blockers

Updated: 2026-12-03

## Verified canonical data model

Source: inone-development-archive-0.6.0/engine/src/schema.sql and store.js. The canonical backend is confirmed by docs/continuity/BACKEND-SOURCE-OF-TRUTH.md.

| Source | Existing fields | Contact Card consequence |
|---|---|---|
| profiles | user_id, email, email_verified, nickname, created_at, locale | The schema comment explicitly says email is not shown to others. Do not project email. There is no updated_at, avatar, headline, description or public-contact preference. |
| phones | phone, verified, code_hash, code_attempts, code_expires_at, sends | This is a phone-verification/identity table. There is no field-level publication consent. Do not project phone numbers. |
| organizations | org_id, name, status, created_by, created_at | There is no organization-card content or publish flag. Only approved status is available. |
| org_members | org_id, user_id, role, joined_at | Current membership can be checked, but this does not imply that an organization has published a card. |
| contacts | no table found | No canonical contacts store was found in the schema. |
| profile timestamps | created_at only | The Contact Card DTO requires updatedAt. Do not relabel createdAt as updatedAt. |

The existing profile store returns email, emailVerified, nickname, createdAt and locale. The email must remain private. Internal user IDs, device IDs and session/MLS identifiers must never be exposed as InOne IDs.

## Owner decisions still required by the supplied package specification

The upstream integration status identifies D1-D4 as open:

- D1: authoritative source and public representation of the InOne ID.
- D2: which contact fields the owner may publish/share, and how permission is represented.
- D3: source and editing ownership for business-card data (headline, organization name, description and methods).
- D4: organization-card publication authority/flag and who may manage it.

These decisions are not inferred from verified email, verified phone, nickname, organization membership or the presence of a share token.

## Existing privacy boundary

The current project continuity decision is to preserve the existing privacy model: no public-by-default profiles, no new visibility preferences, and no expanded access without explicit owner approval. A missing policy means deny, not publish.

## Safe implementation boundary

- Keep the Contact Card service and share-token storage independent of profile/contact projection.
- Keep the HTTP adapter's buildMyCard, buildSubjectCard and addToContacts callbacks unbound until canonical policy and services are identified.
- Organization context must validate the canonical organization status and current membership/approved state. organizationId supplied by a client is a selector, not proof of authorization.
- Do not create a parallel contacts store merely to satisfy PUT /contacts. Reuse an owner-approved canonical contact service if one is added.
- Do not expose email or verified phone on a card without an explicit field-level owner decision and a corresponding backend allowlist.
- Do not invent an updatedAt value from createdAt.

## Activation status

The isolated HTTP adapter is a tested routing seam, not an active production API. The production router, card projectors, contact-add service and feature gate are still unbound. Until D1-D4 and the canonical route integration are resolved, the feature must remain disabled.
