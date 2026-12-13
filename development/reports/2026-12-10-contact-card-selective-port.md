# Contact Card selective integration port — 2026-12-10

- Base main SHA: 73b7caf499012c6752f44e312f13623451bffb3a
- Source PR #237 SHA: 426b419ed8ab54c11d511869c8944f63ffc3c26a
- Merge base: 334068b5f4078f1a41f887ce343e337593679f22
- Candidate branch: integration/contact-card-main-first-2026-12-10
- Strategy: selective patch from source PR, preserving main-owned DirectConversation and cleanup migrations.

## Migration mapping

- main 0038 cleanup retained unchanged.
- main 0039 DirectConversation retained unchanged.
- main 0040 Feed media lease fencing retained unchanged.
- Contact Card 0038 shares -> 0041.
- Contact Card 0039 owner publication -> 0042.
- Contact Card 0040 subject references -> 0043.
- SCHEMA_VERSION -> 0043-contact-card-subject-references.

## Changed paths

M	.devcontainer/docker-compose.yml
M	AGENTS.md
A	development/FEATURE-INTEGRATION-DEFAULTS.md
M	development/PROJECT-BRANCH-TREE.md
A	development/contact-card/MAIN-SYNC-AUTHORIZATION-SLICE.md
A	development/contact-card/contact-cards.openapi.yaml
M	inone-development-archive-0.6.0/engine/docker-compose.yml
A	inone-development-archive-0.6.0/engine/migrations/0041-contact-card-shares.sql
A	inone-development-archive-0.6.0/engine/migrations/0042-contact-card-owner-publication.sql
A	inone-development-archive-0.6.0/engine/migrations/0043-contact-card-subject-references.sql
M	inone-development-archive-0.6.0/engine/src/config.js
A	inone-development-archive-0.6.0/engine/src/contact-card/http-api.js
A	inone-development-archive-0.6.0/engine/src/contact-card/organization-authorizer.js
A	inone-development-archive-0.6.0/engine/src/contact-card/profile-service.js
A	inone-development-archive-0.6.0/engine/src/contact-card/profile-store.js
A	inone-development-archive-0.6.0/engine/src/contact-card/public-id.js
A	inone-development-archive-0.6.0/engine/src/contact-card/runtime.js
A	inone-development-archive-0.6.0/engine/src/contact-card/share-context-authorizer.js
A	inone-development-archive-0.6.0/engine/src/contact-card/share-service.js
A	inone-development-archive-0.6.0/engine/src/contact-card/share-store.js
A	inone-development-archive-0.6.0/engine/src/contact-card/share-token.js
M	inone-development-archive-0.6.0/engine/src/main.js
M	inone-development-archive-0.6.0/engine/src/migrate.js
M	inone-development-archive-0.6.0/engine/src/schema.sql
M	inone-development-archive-0.6.0/engine/src/server.js
M	inone-development-archive-0.6.0/engine/test/config.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-http-api.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-openapi-contract.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-organization-authorizer.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-profile-service.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-profile-store.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-runtime.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-server-integration.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-share-context-authorizer.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-share-service.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-share-store.test.js
A	inone-development-archive-0.6.0/engine/test/contact-card-share-token.test.js
M	inone-development-archive-0.6.0/engine/test/migrate.test.js
M	inone-development-archive-0.6.0/engine/test/org-management.test.js
M	mobile/lib/app/inone_mobile_app.dart
A	mobile/lib/core/contact_card/app_contact_card_transport.dart
A	mobile/lib/core/contact_card/contact_card_profile_settings.dart
A	mobile/lib/core/contact_card/inone_contact_card_settings_screen.dart
A	mobile/lib/core/contact_card/inone_contact_card_theme.dart
A	mobile/lib/core/contact_card/inone_my_contact_card_screen.dart
A	mobile/lib/core/contact_card/inone_organization_contact_card_settings_screen.dart
M	mobile/lib/core/network/api_client.dart
M	mobile/lib/core/session/inone_session.dart
M	mobile/lib/ui_dart_source/screens/main/inone_org_profile_screen.dart
M	mobile/lib/ui_dart_source/screens/main/inone_profile_screen.dart
M	mobile/lib/ui_dart_source/theme/inone_theme.dart
M	mobile/pubspec.lock
M	mobile/pubspec.yaml
A	mobile/test/core/contact_card/app_contact_card_transport_test.dart
A	mobile/test/core/contact_card/contact_card_profile_settings_test.dart
A	mobile/test/core/contact_card/contact_card_theme_test.dart
A	mobile/test/core/contact_card/inone_contact_card_settings_screen_test.dart
A	mobile/test/core/contact_card/inone_my_contact_card_screen_test.dart
A	mobile/test/core/contact_card/inone_organization_contact_card_settings_screen_test.dart
M	mobile/test/core/network/api_client_test.dart
A	packages/inone_contact_card/LICENSE-STATUS.md
A	packages/inone_contact_card/README.md
A	packages/inone_contact_card/l10n_snippets/README.md
A	packages/inone_contact_card/l10n_snippets/contact_card_en.arb
A	packages/inone_contact_card/l10n_snippets/contact_card_hy.arb
A	packages/inone_contact_card/l10n_snippets/contact_card_ru.arb
A	packages/inone_contact_card/lib/inone_contact_card.dart
A	packages/inone_contact_card/lib/src/data/contact_card_dto.dart
A	packages/inone_contact_card/lib/src/data/contact_card_endpoints.dart
A	packages/inone_contact_card/lib/src/data/contact_card_transport.dart
A	packages/inone_contact_card/lib/src/data/remote_contact_card_repository.dart
A	packages/inone_contact_card/lib/src/data/share_link_parser.dart
A	packages/inone_contact_card/lib/src/data/vcard_parser.dart
A	packages/inone_contact_card/lib/src/data/vcard_writer.dart
A	packages/inone_contact_card/lib/src/domain/contact_card.dart
A	packages/inone_contact_card/lib/src/domain/contact_card_failure.dart
A	packages/inone_contact_card/lib/src/domain/contact_card_repository.dart
A	packages/inone_contact_card/lib/src/domain/contact_card_share.dart
A	packages/inone_contact_card/lib/src/domain/text_sanitizer.dart
A	packages/inone_contact_card/lib/src/presentation/contact_card_view_model.dart
A	packages/inone_contact_card/lib/src/ui/inone_contact_card.dart
A	packages/inone_contact_card/lib/src/ui/inone_contact_card_strings.dart
A	packages/inone_contact_card/lib/src/ui/inone_contact_card_style.dart
A	packages/inone_contact_card/lib/src/ui/inone_contact_card_view.dart
A	packages/inone_contact_card/pubspec.yaml
A	packages/inone_contact_card/test/contact_card_core_test.dart

## Validation before publication

- Git patch application: PASS
- AGENTS append-only merge: PASS
- schema append-only assertion: PASS
- migration registry and sequence assertions: PASS
- JavaScript syntax checks: PASS
- git diff --check: PASS
- Runtime/backend/Flutter CI: pending on the candidate PR exact SHA.
