# InOneContactCard package audit

**Date:** 2026-12-01  
**Source:** user upload `Ui dart card full.zip`  
**Repository baseline:** `main` at `f3a14d6c0871dbd050b321bc7215c560ba64cab6`  
**Status:** reviewed; not integrated into the application; no tests or builds run.

## 1. Package inventory

The upload contains:
- `inone_contact_card_package.zip`: Flutter package `packages/inone_contact_card`, including domain, data, presentation and UI layers, fixtures and tests;
- `contact-cards.openapi.yaml`: OpenAPI 3.1 API contract;
- `inone_contact_card_README.md`: integration guide and known limitations.

The package is designed as a standalone Flutter package with no third-party runtime dependencies. Its network boundary is `ContactCardTransport`; the host app is expected to provide one adapter around the existing authenticated API client.

## 2. Architecture assessment

The overall separation is sound and should be retained:
- domain models and typed failures do not depend on Flutter;
- DTO parsing sanitizes external strings and limits lengths;
- repository owns HTTP paths, idempotency headers, token resolution and status mapping;
- presentation logic determines actions from server-provided viewer permissions;
- the card widget is presentation-only and supports injected styles, strings, icons and avatar rendering;
- personal, business and organization cards share one geometry;
- the channel is outside the card face, so QR/NFC/link/Bluetooth do not fork the visual component.

The package is a better canonical base than the earlier one-off screen implementation. Do not maintain two parallel card widgets. The previous app-specific screen should be treated as superseded once this package is integrated and its adapter is wired.

## 3. Findings requiring resolution

### P1 — Backend contract is not live
The OpenAPI server is explicitly a placeholder (`https://api.inone.example`). The README and pending-contracts document state that all contact-card routes are pending. The package therefore cannot yet provide real card sharing end-to-end. It must remain feature-gated until backend routes, authorization and privacy projection are implemented and deployed.

### P1 — Required response fields are not enforced consistently
The OpenAPI schema requires `viewer` and `updatedAt` in `ContactCard`, but `contactCardFromJson` silently defaults a missing `viewer` to all-false and accepts a missing/invalid `updatedAt` as null. This hides backend contract drift. Make required-field handling consistent with the OpenAPI contract or deliberately relax the schema and document the compatibility rule.

### P1 — Add-to-contacts response invariant is ignored
OpenAPI requires `inContacts: true` in `AddToContactsResponse`. `addToContactsResultFromJson` currently ignores this field and can treat a response with `inContacts: false` as success. Validate the invariant before reporting success.

### P1 — Share token and URL response validation is incomplete
`createdShareFromJson` checks only that the token is non-empty and URL is HTTPS. It does not enforce the documented token alphabet/length, the configured trusted host, or that the returned URL is the expected `/c/{token}` URL. Add validation against a configured link host/base URL before displaying or exporting the URL. Never accept a server-returned arbitrary HTTPS host as a trusted InOne share destination.

### P1 — ID format must be reconciled before backend implementation
The OpenAPI contract marks organization, subject, share and contact IDs as UUID. Confirm that this matches the actual InOne persistence/API identifier convention before implementing the backend. Do not silently convert identifiers or introduce UUID-only parsing in the client.

### P2 — vCard import has a separate add-to-contacts path
Imported vCards intentionally have no InOne `subject`, while their viewer state permits adding. Such cards cannot use `RemoteContactCardRepository.addToContacts`, which requires a `SubjectRef`. The host app must route imported vCards to the device/address-book or existing local-contact import flow, and must not attempt a backend subject route.

### P2 — UI token and localization seams remain
`InOneContactCardStyle` duplicates raw color values and typography. The uploaded README correctly calls out replacement with the real design-system tokens and app localization. The style currently provides only `Noto Sans Armenian` as a font fallback; confirm the intended Noto Sans + Noto Sans Armenian family configuration in the app. Material icon and `Image.network` fallbacks should be replaced with project icon and cached-image widgets.

### P2 — Platform exchange and app integration are not included
The package does not implement QR rendering/scanning, NFC read/write, Bluetooth transport, Wallet passes, deep link routing, ModuleAvailability/feature gating, or an offline outbox. These are explicitly listed as unfinished in the source README. Wallet should remain a separate quick-access pass feature, not be described as NFC phone-to-phone emulation.

### P2 — OpenAPI contract still has integration decisions
The spec says `PUT /contacts/{subjectType}/{subjectId}` should reuse an existing contacts route if one exists. That route must be checked before backend work to avoid duplicate contact semantics. The `/c/{token}` link host and API prefix are placeholders and must be aligned with the real routing convention.

## 4. Security review

Positive controls present in the source:
- share token is sent to resolve in the POST body, not URL/query;
- implausible tokens are rejected locally;
- share request idempotency key is used;
- request/response wrappers redact request bodies and token in `toString`;
- 404 intentionally collapses invalid, expired, revoked and unauthorized-to-view shares;
- 429 is not retried automatically and Retry-After is bounded;
- external text is sanitized, lengths are bounded, avatar URLs require HTTPS, and launchable website/Telegram URLs are constrained;
- vCard photos are ignored and parsing is size-limited.

Security conditions before release:
- backend must enforce field visibility on every request and omit forbidden fields rather than return null/masked values;
- backend must store only a hash of share tokens, enforce expiry/revocation/rate limits and never log raw tokens;
- share URLs must use the configured canonical host;
- transport adapter must use the existing authenticated API client and must not log headers or bodies;
- add-to-contacts must remain a separate user action and must not imply permission to message;
- do not expose internal user IDs or secret credentials on a card.

## 5. Test and build status

The uploaded README reports 85 pure-Dart tests and a clean Dart 3.14 analysis from its author, but those results are not independently reproducible from this audit. It explicitly states that Flutter UI compilation, widget tests and the full Melos test run were not performed.

**No tests, analyzers, builds or GitHub Actions were run for this audit.** The package should not be marked production-ready on the basis of the uploaded report.

## 6. Recommended integration sequence

1. Treat this uploaded package as the canonical card implementation; retire the earlier standalone screen when package integration is ready.
2. Resolve P1 DTO and share URL validation issues.
3. Verify project identifier conventions and reuse the existing contacts API.
4. Merge the OpenAPI contract with backend ownership/privacy decisions and implement the server routes behind a disabled feature flag.
5. Add the one-file adapter to the current API client, preserving auth refresh and no-body-logging behavior.
6. Replace design-token, icon, localization and avatar seams with app-native implementations.
7. Add deep-link routing and QR support; implement NFC and BLE as separate platform tasks; implement Apple Wallet/Google Wallet pass issuance separately.
8. Only after source review is complete, run the package and application checks in the project-approved sequence.

## 7. Repository decision

This review is isolated on branch `feature/contact-card-package-review-2026-12-01`. It is not merged into `main`. The earlier card branch is not modified. No backend, MLS, chat, profile API or contact relationship behavior is changed by this audit.
