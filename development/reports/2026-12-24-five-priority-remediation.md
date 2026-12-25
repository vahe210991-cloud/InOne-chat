# Five-priority remediation — stage report

- Date: 2026-12-24
- Target main SHA: `5d5627db7e7cd7f827a2d4344ddbb0e486779ff4`
- Work branch snapshot before this report: `c377a27af942dc9a920e4635bb1b8ce2ed1652ad`
- Mode: feature implementation + documentation; no merge.
- State: **PARTIAL — five requested outcomes are not all complete.**

## 1. MLS release gate — source contradiction corrected

**Implemented on this branch:**
- `INONE_MLS_NATIVE_ENABLED` default changed from `true` to `false` in `mobile/lib/app/inone_mobile_app.dart`.
- Backend API contract test now asserts the fail-closed default.
- `mobile/README.md` corrected: ordinary builds default off; validation may opt in explicitly with `--dart-define=INONE_MLS_NATIVE_ENABLED=true`.
- Owner decision addendum in `docs/continuity/DECISIONS.md` clarifies that 2026-12-09 approval was validation-branch-only, not production/main enablement.
- No plaintext/Megolm fallback introduced.

**Status:** SOURCE FIX IMPLEMENTED; awaiting exact-SHA CI and owner review. Native MLS is not enabled by default.

## 2. iOS + FRB validation — pending exact SHA

PR workflows are expected to validate the same final PR head SHA:
- `Flutter iOS validation`: FRB generation, iOS simulator and unsigned device builds.
- `OpenMLS Flutter Rust Bridge generation`: deterministic FRB generation, Rust/Flutter tests and platform builds.
- `Native MLS client validation`: Rust/OpenMLS and iOS Keychain native target.
- Exact-SHA acceptance gate must wait for all applicable workflows.

A successful build is not physical-device acceptance. Any cancelled, failed, or still-running workflow remains non-PASS.

## 3. Physical MLS / multi-device / local deletion acceptance — NOT EXECUTABLE IN CI

No physical Android/iOS devices or device-lab credentials are available to this repository agent. CI can compile simulator/device artifacts and run automated tests, but cannot prove:
- Android Keystore and iOS Keychain persistence across process/device restart;
- SQLCipher key protection, database/WAL/journal purge and crash recovery on hardware;
- real two-device MLS Welcome, send/receive, epoch rotation and revocation;
- device-loss/recovery behavior on actual devices.

No physical acceptance is claimed. A device operator must run the documented matrix on at least two real devices and record OS/device/build SHA and results.

## 4. First-contact Accept/Block and provider authentication — PARTIAL / BLOCKED

### Provider authentication
Implemented:
- Engine B receives configured Google/Apple OAuth audience IDs from environment; syntax, uniqueness, maximum count and paired Google+Apple enablement (App Store 4.8) are validated.
- Added a non-production TEST_STUB path: `INONE_PROVIDER_TEST_STUB_ENABLED` defaults on outside production, can be explicitly disabled, and is rejected by both config loading and `createServer` when production is true.
- `POST /auth/provider/test-stub` requires a one-use server nonce and provider name only. The backend derives one environment-stable synthetic identity per provider with a domain-separated HMAC using the server-only PIN pepper and public URL; subjects use a reserved prefix and emails use `.test.invalid`. Caller-supplied subject/email/JWT/claims are ignored. P17 verifies identity stability across backend restarts. It returns `mode: TEST_STUB` and the explicit instruction to replace the stub with real credentials in the InOne Admin Panel before production.
- Startup emits a TEST STUB warning. `.env.example`, API contracts and provider-admin specification document the mode.
- Flutter `InOneSession.verifyProviderTestStub` is typed, checks the TEST_STUB marker and warning, requires the reserved test email domain for registration, and reuses the existing in-memory registration-ticket/proof-login path. The active SC-01 login now wires Google/Apple buttons to this flow only in debug builds, labels both buttons `TEST STUB`, displays the exact replacement warning, and routes new identities to SC-06 with the warning still visible. Release builds keep provider sign-in blocked pending native SDK integration.
- Added backend P13-P16 tests for synthetic identity, registration/linking, ignored caller claims, nonce/replay, disabled route and direct production server guard; added mobile session tests for linked and new-account flows and response validation.

Still blocked:
- Repository Firebase client config contains no OAuth client IDs; Google `oauth_client` array is empty.
- No native Google/Apple credential SDK callback is wired in the active Flutter host. No client IDs/service IDs or provider-console configuration were supplied.
- Native provider sign-in cannot be called complete until real provider audiences, Android/iOS SDK callbacks, callback URL/nonce behavior and physical-device verification are configured.

### First-contact Accept/Block
Not implemented. Canonical Engine B has no relationship/contact-list/block service; `/contacts` belongs to Contact Card transport and is not a social contact graph. The active message model does not currently provide the recipient with authoritative sender-contact state.

Owner-approved scope:
- first message is delivered without waiting for recipient acceptance;
- if sender is not already a contact, show Accept and Block beside the sender;
- Accept creates the contact relationship;
- Block prevents direct personal messages and 1:1 calls only, in both directions while active;
- shared groups, group messages, Feed, discovery/search and all other behavior remain unchanged;
- do not invent unblock semantics.

Server-side enforcement is required for message send/delivery and call invite/answer/signaling. The owner decision does not authorize treating a two-member group as a direct conversation. Existing DirectConversation backing/domain must be reconciled before adding schema/routes; do not create a second ad-hoc relationship model.

## 5. Screen/API/backend crosswalk; Calls and Feed — PARTIAL

Added `development/reports/2026-12-24-92-screen-integration-crosswalk.md`:
- 92 approved UI classes;
- 92/92 destination files exist;
- 41 interaction-registry screen records;
- 34/92 approved classes matched to the interaction registry by basename;
- 181 registered action definitions;
- 23/92 approved classes directly referenced in the active host source;
- 27/92 approved classes have an API contract ID through the interaction registry.
The crosswalk explicitly distinguishes direct source reference from proven runtime reachability and literal route matches from dynamic route handlers.

Calls:
- Calls bottom-navigation tab is now exposed on the active main screens.
- Calls tab opens an honest blocked state; incoming call polling remains available.
- Chat-thread call action still routes to the existing audio-call screen.
- Added a widget test for Calls tab visibility and dispatch.
- Media remains blocked by the unapproved F-01 trust anchor, call-specific native signing, signed transcript and actual DTLS fingerprint binding. The protocol proposal is explicitly not approved for implementation/media enablement. No guard was removed.

Feed:
- Existing active host uses typed feed repository for feed page, likes and post detail.
- Detail screen uses typed comment read/create/edit/delete and like/unlike APIs.
- Production post creation/upload remains gated; no Feed worker, upload, or decoder was enabled.
- Feed search remains explicitly unavailable; no fake search API was added.

## Files changed

- `mobile/lib/app/inone_mobile_app.dart`
- `mobile/lib/core/session/inone_session.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_messages_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_profile_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_beta1_flow_screens.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_notifications_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_my_organizations_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_workspace_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_leave_organization_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_org_profile_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_feed_screen.dart`
- `mobile/lib/ui_dart_source/screens/main/inone_feed_post_detail_screen.dart`
- `mobile/lib/approved_ui/inone/screens/feed/inone_feed_screen.dart`
- `mobile/test/ui_dart_source/screens/inone_calls_navigation_test.dart`
- `mobile/test/core/session/provider_auth_test.dart`
- `inone-development-archive-0.6.0/engine/src/config.js`
- `inone-development-archive-0.6.0/engine/src/main.js`
- `inone-development-archive-0.6.0/engine/test/config.test.js`
- `inone-development-archive-0.6.0/engine/test/api-contract.test.js`
- `inone-development-archive-0.6.0/engine/.env.example`
- `mobile/README.md`
- `docs/continuity/CURRENT-STATE.md`
- `docs/continuity/DECISIONS.md`
- `docs/continuity/NEXT-SESSION.md`
- `mobile/API-CONTRACTS-BETA-1.md`
- `development/reports/2026-12-24-92-screen-integration-crosswalk.md`

## Non-claims / next gates

- No CI result for this final branch SHA until PR workflows complete.
- No physical-device test is claimed.
- No cryptographic protocol approval is claimed for Calls.
- No first-contact contact/block schema or API is claimed.
- No native Google/Apple SDK integration or live provider client ID is claimed.
- No Beta 1.0 acceptance is claimed.

## Calls source correction against current main

- Device-scoped call creation, answer winner, signaling read/write, revocation termination and per-device/IP abuse controls were already merged to main by PR #305 at merge SHA `8c8c7290c84f17c5eebbf2afd3cc2d61ea06dc60`. They are not reimplemented in this branch.
- The historical CALL-00 source audit dated 2026-12-19 predates that merge and must not be used as evidence that current main lacks device-scoped control.
- Current remaining Calls security gap is the cryptographic device identity trust anchor and signed endpoint/DTLS transcript, plus physical platform proof. The proposal remains explicitly unapproved for implementation/media enablement.

## Owner clarifications — 2026-12-24 follow-up

### Block scope is now decided
The owner confirmed that Block must prohibit **direct personal messages and 1:1 calls only**. First-message delivery remains unchanged; the recipient sees Accept/Block when the sender is not in contacts. Shared groups, group messages, Feed, discovery/search and all other behavior remain unchanged. Unblock behavior was not specified and must not be invented.

This is a product decision, not yet a backend implementation. The existing source still lacks the canonical social contact/block service and the personal direct-conversation backing domain. Enforcement must be server-side across message send/delivery and call invite/answer/signaling. The Calls architecture currently identifies that personal direct-chat authorization is not enforceable from the existing group/channel room schema; the block decision does not authorize treating a two-member group as a direct chat or bypassing that gate.

### Provider setup is an admin-panel feature
The owner confirmed that provider configuration must be operated from physical screens in the InOne platform admin panel, not source code. Temporary stubs must be explicit and must tell administrators to replace them with real credentials in the admin panel before production.

Added:
- Owner decision record in docs/continuity/DECISIONS.md.
- PA-04/PA-05 screen and backend contract in development/architecture/PROVIDER-AUTH-ADMIN-SCREENS.md.

Not yet implemented:
- Persistent admin-managed provider configuration and secret storage.
- PA-04/PA-05 physical admin screens.
- Safe synthetic test identity issuer / TEST_STUB runtime.
- Production rejection tests for stubs.
- Native Google/Apple SDK callbacks.

Security boundary: do not simply invent Google/Apple client IDs or accept caller-supplied mock JWT claims. A working stub must issue synthetic identities server-side, use a reserved test namespace, be impossible to enable in production, and never be represented as real provider OAuth. The existing environment-based audience allowlists are transitional and are not the requested admin-panel implementation.

### Next implementation order
1. Reconcile current platform-admin route authorization and audit-log conventions; design a server-side provider configuration store with write-only secret handling.
2. Implement TEST_STUB behind an explicit non-production-only mode, with server-issued synthetic test identities and tests proving production fail-closed behavior.
3. Add PA-04/PA-05 to the physical platform-admin UI and connect them to the protected backend contract.
4. Implement the contact graph/block domain and first-contact Accept/Block UI, with the approved narrow scope and server-side message/call enforcement.
5. Do not enable live provider sign-in until native Google/Apple callbacks and real credentials are configured and end-to-end tested.


## 6. PA-04 provider administration screen — initial physical host integration

- Added mobile/lib/ui_dart_source/screens/admin/pa04_provider_admin_screen.dart and exported it from mobile/lib/ui_dart_source/inone.dart.
- Added a platform-role-gated Authentication providers entry to the authenticated profile menu and a reachable providerAdmin route in mobile/lib/app/inone_mobile_app.dart.
- PA-04 displays Google and Sign in with Apple, distinguishes debug TEST STUB from production-blocked state, and prominently instructs administrators to replace the stub with real credentials in the InOne Admin Panel.
- Added mobile/test/interaction/pa04_provider_admin_screen_test.dart for provider visibility, TEST STUB copy, production warning and detail-action callback.
- Explicit boundary: PA-04 is a physical Flutter host screen, not yet a functional credential-management panel. PA-05 currently surfaces an explicit blocked notice; no secret is accepted, stored, or falsely reported as saved. The canonical backend has no verified persistent provider-admin configuration contract or approved secret-store facility. Existing OAuth audience IDs remain environment-configured. Do not implement a fake Save action or persist secrets in mobile storage.
- Required next backend work: define owner/admin authorization and step-up policy; select approved server-side secret facility; implement encrypted secret references, non-secret provider settings, append-only redacted audit, migration, API contract, validation/enable guards and PostgreSQL/memory tests. Then wire PA-05 and real admin operations.

Verification: source added; Flutter widget tests authored but NOT RUN in this environment. Exact-SHA GitHub Actions for the final commit must be checked. No physical-device acceptance is claimed.

WBS: Beta 1.0 Frontend Flutter and approved UI (25%) and API↔UI integration (15%); no percentage change. The screen is a partial UI route only and does not meet Definition of Done.

Five previous tasks: (1) keep MLS disabled-by-default; (2) validate provider TEST_STUB backend guards; (3) validate provider session flow and ticket secrecy; (4) retain explicit native Google/Apple callback blocker; (5) preserve existing platform-admin role gate.

Five next tasks: (1) reconcile platform owner/admin permissions and step-up requirements; (2) choose approved server-side secret storage/encryption and key rotation design; (3) add persistent provider config + audit migration and store contract; (4) add protected read/write/validate/enable/disable API with negative tests; (5) implement PA-05 typed repository + form and run exact-SHA Flutter/backend CI.

- Branch: work/inone-five-priority-remediation-2026-12-24
- Implementation commit before report update: 5d823142fdb5854b1f01b0bfb8b097e6e18bab18
- PR: https://github.com/vahe210991-cloud/InOne-chat/pull/353 (Draft, unmerged)


## 7. PA-05 provider configuration backend and encrypted persistence

Implemented on the existing remediation branch:

- Added migration 0054 and matching fresh-database schema for PostgreSQL provider configuration and audit tables.
- Added AES-256-GCM encryption service. OAuth secrets are encrypted server-side with a fresh 12-byte nonce, 16-byte authentication tag and provider/version AAD. PostgreSQL stores ciphertext only plus key ID. Decrypted plaintext buffer is cleared after validation parsing.
- Added infrastructure keyring configuration via INONE_PROVIDER_CONFIG_KEYRING_JSON and INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID. Keys must be 32 bytes (base64 or hex); up to eight IDs permit rotation. No key values are committed.
- Added PostgreSQL and memory store contracts for save/get/list/validation/disable/audit. Save resets validation and always disables the provider. Audit records contain fixed redacted details only; PostgreSQL rejects UPDATE, DELETE and TRUNCATE.
- Added protected APIs: GET /platform/providers, GET /platform/providers/:provider, PUT /platform/providers/:provider, POST validate/enable/disable, GET audit. Owner/admin role required; all mutations require dedicated manage-platform-providers step-up and are rate-limited. Read responses mask client IDs and never return secret material. Responses are no-store.
- Validation performs bounded HTTPS OIDC discovery checks with issuer/JWKS host pinning. It explicitly reports metadata/configuration-only validation, not proof that client secret/private key exchange succeeds.
- Enable intentionally returns 409 native_callbacks_pending. When provider-config service is active, /auth/provider/verify returns 503 native_provider_callbacks_pending; environment client IDs cannot bypass the admin-managed gate. TEST_STUB remains separate and development/test-only.
- Added service, API, key-rotation, keyring config and PostgreSQL immutable-audit tests. Test suites registered in package scripts.
- PA-04 copy now reflects that backend API exists. PA-05 Flutter form/repository remains not connected.

**Verification:** tests authored and registered, not yet executed locally. Exact-SHA GitHub Actions must pass. No production keyring configured and no live OAuth secret entered. No provider can be enabled until native callbacks exist.

**WBS:** Backend/API (20%) and Data model/PostgreSQL (15%) progress not yet recalculated pending CI. Frontend PA-05 and API↔UI integration remain incomplete.

**Next five tasks:** (1) run and fix exact-SHA backend/DB/migration/mobile CI; (2) implement PA-05 Flutter typed repository and write-only provider form with step-up; (3) connect PA-04 status, masked IDs, validation and redacted audit; (4) implement native Google/Apple SDK callbacks and real token exchange verification; (5) add two-device end-to-end acceptance and only then consider provider enable.

- Latest implementation commit at report update start: 520203cc8faaa02e58f86fddd2c94c8da11d89ec
- Branch: work/inone-five-priority-remediation-2026-12-24
- PR #353 remains Draft and unmerged.


## 8. PA-04/PA-05 Flutter integration

- Added typed InOneProviderAdminRepository and typed provider/audit response models.
- PA-04 now loads provider status from protected backend API, shows configured/validated/error status, encryption-key readiness, and navigates to the provider-specific PA-05 screen.
- PA-05 Google form accepts full client IDs + write-only OAuth client secret. Apple form accepts client IDs, Team ID, Key ID and private key PEM. Full client IDs are shown masked from server; admins re-enter complete values for replacement.
- PA-05 supports password or one-use email step-up, encrypted save, metadata validation, provider disable, and redacted audit timeline. Secret fields and step-up data are cleared after successful mutation/disposal.
- Provider Enable remains unavailable and visibly blocked until native SDK callbacks and end-to-end token verification exist. TEST STUB warning persists in debug screens. Encryption keyring readiness is surfaced from backend; infrastructure key is never entered in the mobile app.
- Added widget tests for PA-04 API status and PA-05 write-only/blocked-activation UI.

**Verification:** Flutter tests authored but not yet executed; exact-SHA Flutter CI must pass. No production keyring or real credentials have been configured. No provider is enabled.


## Next-step follow-up: provider verification adapter and CI triage

- Added `GET /auth/provider/config`, which exposes only public client IDs for providers that are enabled and metadata-validated. It never returns encrypted provider secrets.
- `POST /auth/provider/verify` now selects the admin-managed provider configuration when the persistent service is active and verifies ID-token signature, issuer, audience, expiry, subject, verified email and one-use nonce using the provider JWKS. The verifier cache is invalidated when credentials are saved.
- Provider activation remains blocked (`409 native_callbacks_pending`) until native Google/Apple SDK callbacks and end-to-end acceptance exist. Since no provider can currently be enabled, the public client config remains empty and real provider login stays fail-closed (`503 provider_not_enabled`). Environment client IDs cannot bypass the admin-managed configuration.
- CI log triage identified two incorrect TEST_STUB assertions, an unused PA-05 field, and an extra blank line at the end of `schema.sql`. Corrections were committed. New exact-SHA Actions results have not yet appeared, so these changes are not marked verified.

- The Flutter session now exposes `issueProviderNonce()` before SDK authentication and requires that exact nonce in `verifyProviderIdentity()`. It no longer mints a nonce after the provider token has already been created, preventing an unbound nonce/token pair. The mobile tests cover the pre-issued nonce flow.
- The backend OIDC verifier now enforces `azp` when multiple audiences are present and rejects mismatched authorized-party claims.
- Added an HTTP integration test that saves and metadata-validates provider credentials through PA-05 APIs, test-enables the record only inside the fixture, confirms the public config exposes client IDs but no secrets, then verifies a signed provider ID token through `POST /auth/provider/verify` using the admin-managed config.


## Native provider integration preparation: platform-specific OAuth audiences

- Added migration `0055-provider-platform-client-ids` and synchronized `schema.sql`/`SCHEMA_VERSION`.
- PA-05 now collects Android and iOS public OAuth identifiers separately. Google fields are Android OAuth client ID and iOS OAuth client ID; Apple fields are Android Services ID and iOS App ID (Bundle ID). Secret material remains encrypted server-side and is never returned to mobile.
- PostgreSQL and memory stores persist the platform map while preserving the combined audience allow-list for token verification. Legacy configurations remain readable with the previous combined list mapped to both platforms.
- `GET /auth/provider/config` exposes the platform-specific public identifiers only when a provider is enabled and metadata-validated. Enable remains blocked and no real provider is enabled.
- Added service, API and PostgreSQL assertions for platform separation, invalid/missing platform IDs, persistence and correct audience verification. CI for this new migration/UI change is pending.
- Added `InOneSession.providerClientIds(provider)` to read only the enabled provider's Android/iOS public IDs from `/auth/provider/config`; the typed mobile test verifies no Authorization header or secret data is sent/returned.
- PA-05 now also requires the Google Web server client ID. The native clients use their platform IDs for SDK setup and request an ID token with the shared server audience; the backend verifies Google ID tokens against that server ID only. Legacy combined client-ID records remain compatible during rollout.


## Native provider build configuration groundwork

- Added a generated-iOS Info.plist configuration hook that accepts the three Google public IDs only through protected build environment variables (`INONE_GOOGLE_IOS_CLIENT_ID`, `INONE_GOOGLE_SERVER_CLIENT_ID`, `INONE_GOOGLE_REVERSED_CLIENT_ID`). It validates the reversed URL scheme, writes the native Google keys and preserves the InOne recovery URL scheme.
- Partial or mismatched IDs fail the build; missing IDs leave Google iOS unconfigured with an explicit warning. No OAuth IDs, client secrets or Apple signing material are committed to Git.
- Added Python unit tests for missing/complete/partial/mismatched/duplicate-scheme cases and wired them into iOS scaffold generation.
- This is build-time registration groundwork, not native SDK callback integration. Google/Apple login remains blocked until callback implementation and device acceptance are complete.


## Android Google Credential Manager callback milestone

- Generated Android `MainActivity` now registers a provider method channel backed by AndroidX Credential Manager and Google Identity. It requests a Google ID token using the backend nonce and PA-05 Web server client ID, returns only the transient token to Flutter, and never logs or persists it.
- Added `InOneNativeProviderAuthenticator` to fetch the per-platform PA-05 config, issue a fresh nonce immediately before native UI, and send the returned token with the same nonce to backend verification.
- Release Android Google sign-in now routes through this adapter. Debug remains explicitly TEST_STUB. Release Apple and iOS Google remain blocked. Since the backend Enable operation is still blocked, production sign-in remains unavailable.
- Added mobile tests for nonce/audience propagation, backend token verification, disabled-provider fail-closed behavior and unsupported platforms. Exact-SHA CI for the newest commit is pending.


## iOS Google Sign-In callback milestone

- Added generated iOS AppDelegate integration with GoogleSignIn 10.1.0 through the Runner target's Swift Package Manager dependency. Flutter 3.47.9 emits no Podfile, so the generator links the package in `project.pbxproj` instead of assuming CocoaPods. The native callback checks iOS and Web client IDs against the generated Info.plist, then calls the SDK nonce-aware sign-in method with a fresh server nonce. OAuth return URLs are forwarded to the SDK.
- Flutter's native provider adapter now supports Android and iOS, obtains the platform-specific PA-05 public IDs and sends the returned ID token plus the exact nonce to backend verification.
- Added a Flutter test asserting iOS client ID, server audience and nonce are passed to the native callback before token verification. Provider Enable remains blocked; Apple callbacks and device acceptance are still pending.
- New exact-SHA CI for commit `e49fcb827745f0e22abc00a0a8918b46b2e9e937` is in progress/queued. Do not claim this implementation passes until the iOS simulator build and Flutter tests finish.


## iOS Sign in with Apple callback milestone

- Generated AppDelegate now integrates AuthenticationServices. The callback validates the PA-05 iOS client ID against the installed bundle ID, sends SHA-256(raw backend nonce) to Apple, and returns only the transient signed identity token. The backend verifies the token against the same raw one-use nonce; its provider verifier explicitly accepts the SHA-256 nonce claim.
- Runner entitlements now declare `com.apple.developer.applesignin = Default`. This is only the Xcode capability declaration; the Apple Developer App ID and provisioning profile must also enable Sign in with Apple.
- Flutter routes release Apple sign-in through the native callback on iOS and verifies the returned token with the backend. Tests cover nonce/client-ID propagation and relay-email registration result.
- Android Apple Services ID HTTPS redirect/callback is now implemented with server-side ES256 client-secret generation, Apple code exchange, ID-token verification and PKCE-bound app return. Provider Enable remains blocked pending exact-SHA CI, real credential exchange and device acceptance.


### GoogleSignIn 10.1.0 dependency alignment

GoogleSignIn was upgraded from 9.2.0 to 10.1.0 after checking its official release notes: 10.1.0 adds AppCheckCore 12.x compatibility for Firebase 13 under SwiftPM, while 9.2.0 had a GTMSessionFetcher constraint conflict with the app's Firebase 13.1.1 line. The generated Xcode project now sets all build configurations to iOS 15.0, matching the current Firebase/MLS minimum and GoogleSignIn 10.1.0. The generator syntax issue in the verification block was caught by CI and corrected; fresh exact-SHA validation is running.
