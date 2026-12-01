# InOne Contact Card package handoff

This directory records the reviewed upload `Ui dart card full.zip`.

## Source archive identity

- Uploaded archive: `Ui dart card full.zip`
- SHA-256: `fb20198f1ec78f7608b490da5eb217a011594b22279aaaad1fa7418928dd76ae`
- Size: 58,411 bytes
- Inner package: `inone_contact_card_package.zip`
- Inner package entries: 44
- Package root: `packages/inone_contact_card`
- API contract: `contact-cards.openapi.yaml`
- Source README: `inone_contact_card_README.md`

## Contents

The Flutter package contains:
- domain models, typed failures, repository interface and text sanitization;
- DTO parsing, API endpoints, transport interface, remote repository;
- share-link and vCard parsers;
- card view model and reusable Flutter UI;
- hy/ru/en strings and light/dark card styles;
- fixtures and unit/widget tests.

## Canonical design decision

This is the newest supplied Contact Card package and is the canonical implementation candidate. It supersedes the earlier one-off application screen in branch `feature/beta1-contact-card-mobile-2026-11-27`. Do not develop a second parallel card widget. The package is not yet integrated into the app.

## Audit

See [CONTACT-CARD-PACKAGE-AUDIT-2026-12-01.md](../CONTACT-CARD-PACKAGE-AUDIT-2026-12-01.md).

## Important status

The audit and this handoff record are committed on an isolated branch. The original binary upload has not been expanded into tracked source files in this commit; the exact archive identity above is recorded so it cannot be confused with an older package. Do not mark the Flutter package as imported or buildable from this branch until its 44 entries are added under `packages/inone_contact_card/`.
