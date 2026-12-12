# InOne planned, draft, placeholder and unimplemented functionality

**Status:** IN PROGRESS — initial classification only

This file prevents planned product capabilities from being mistaken for implemented functionality.

| Domain | Capability | Evidence | Classification / boundary |
|---|---|---|---|
| Calls | Personal 1:1 voice/video | `development/architecture/calls/` | DEFINED for Beta 1.0; current server/mobile implementation not found in previous audit; source recheck required |
| Conference | Group conference, SFU, screen share, recording | Calls ADRs/roadmap | PLANNED Beta 2.0 |
| Calls monetization | Conference tariffs and capacity tiers | Calls ADR | PLANNED Beta 3.0 |
| Feed | Timeline, posts, comments, reactions | Prior 2026-11-26 audit | Not present in canonical source reviewed then; scope decision unresolved |
| Profile expansion | General profile edit, public profile, avatar/cover lifecycle | Prior profile audit | Not implemented/contracted in reviewed source; privacy policy prevents assumptions |
| CRM | Leads, deals, Kanban and deal detail | Flutter placeholders + WBS | PLANNED Beta 2.0; no Beta 1.0 activation |
| Tasks | Task creation, assignment, observer, attachments/comments | Beta 2.0 WBS | PLANNED |
| Calendar | Events, participants, availability, recurrence | Beta 2.0 WBS and root Flutter screen sources | PLANNED / provenance and activation unverified |
| Cindy | AI assistant, model selection, files, correspondence and finance | Beta 2.0 WBS | PLANNED |
| Monetization | Free-first growth, creator economy and commercial offers | ADR-005 and strategy document | Strategy/defined direction; implementation not established |
| Propo | Cross-product identity/auth integration | integration brief | DEFINED draft; no live service contract verified |
| Web app | Full browser product experience | Owner platform target | REQUIREMENT; current browser production implementation not confirmed |

## Classification rules

- `DEFINED` means an explicit architecture/product decision exists; it does not mean code exists.
- `PLANNED` means roadmap or WBS item only.
- `PLACEHOLDER` means UI shell or static screen exists but no active feature integration is confirmed.
- `NOT FOUND` is scoped to the exact source snapshot and search performed; it is not a universal absence claim.
- Beta 2.0/3.0 items remain catalogued but must not be silently pulled into Beta 1.0.
