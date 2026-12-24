# Provider authentication administration - physical screen specification

**Date:** 2026-12-24
**Status:** Owner-approved product direction; implementation contract required
**Scope:** InOne platform administration, Google and Apple sign-in

## Product requirement

Provider setup is operated from the real InOne platform-admin screens. Operators must not need to edit application source code, rebuild the mobile app, or commit credentials to Git to configure Google or Apple sign-in.

This is a server-side administration feature. The mobile client may display a non-secret status, but it must never receive provider secrets or be the source of truth.

## Physical screens

### PA-04 - Provider authentication overview

Add a dedicated **Authentication providers** entry to the existing platform administration area. The screen contains two provider cards: Google and Sign in with Apple.

Each card shows:
- Status: **TEST STUB (temporary)**, **Configured**, **Disabled**, or **Configuration error**.
- Last validation time and result.
- Public client identifier summary only, masked where appropriate.
- A visible production-readiness warning while stubbed or incomplete.
- Actions: Configure, Validate configuration, Disable (role-gated).

The test-stub warning must remain visible on the overview and detail screen:

> TEST STUB - temporary test mode only. Replace with real Google/Apple credentials in the InOne Admin Panel before production.

### PA-05 - Provider configuration detail

Fields are provider-specific and must be driven by the server's provider contract. Public OAuth client IDs may be displayed in masked form. Any client secret, private key, signing key, or other secret is write-only after save and must never be returned by read APIs.

Actions:
- Save configuration.
- Validate credentials against provider metadata/JWKS and configured audience/callback policy.
- Enable or disable the provider.
- View immutable audit history (actor, timestamp, provider, action, validation outcome; never secret values).

The screen must clearly distinguish **saved** from **validated** and **enabled**. Saving credentials alone must not enable sign-in.

## Test stub behavior

- Development/test only. Production configuration must reject stub mode at startup and at every relevant provider-auth entry point.
- The stub is labelled in UI, API status and audit history as TEST_STUB.
- The current first implementation exposes `POST /auth/provider/test-stub` only when the backend non-production flag is enabled. It requires a one-use server nonce and accepts only the provider name. The server derives one environment-stable synthetic identity per provider using a domain-separated HMAC with the server-only PIN pepper and configured public URL; the subject has a reserved `inone-test-stub` prefix and email uses `.test.invalid`. Caller-supplied subject, email, JWT and claims are ignored. The same identity survives process restarts when the environment's pepper and public URL remain unchanged.
- Stub identities use a reserved test namespace and cannot collide with or link to real provider identities.
- The stub must not contact Google or Apple and must not be represented as real OAuth.
- The stub is enabled by default only in development/test, can be explicitly disabled, and is rejected in staging/production unless the runtime is explicitly a development/test environment. Production configuration rejects an explicit enable flag. The route returns 404 when disabled and fails closed if configuration is invalid.
- No hard-coded client IDs, secrets, private keys, or test identities are added to source code.

## Server/API contract to implement

The following are proposed logical operations; stable route names and schemas must be assigned during implementation after reconciling the existing /platform/* authorization and audit conventions:

1. Read provider status (no secret material).
2. Create/update provider configuration (platform owner/admin permission, server-side validation, secret write-only).
3. Validate saved provider configuration (server-side network validation with bounded timeout/response size).
4. Enable/disable a provider (server-side role check and production readiness guard).
5. Read provider configuration audit history (redacted).

All mutations require authenticated platform administration, CSRF/origin protections consistent with existing admin routes, idempotency where retries are possible, and append-only audit events. A client must not be able to elevate its role by sending a role field.

## Storage and secret handling

- Persist non-secret settings and secret references in the canonical backend store.
- Store secret bytes only in the approved server-side secret facility/encrypted secret store. Do not return them from GET endpoints, logs, metrics, exception messages, exports or audit records.
- Rotation must support replacing a secret without first reading the old value.
- Restrict access to the provider configuration service to platform-authorized backend code.
- Do not use mobile secure storage as the shared provider secret store.

## Native app integration

Google and Apple SDK callbacks remain a separate mobile integration task. The admin screen must not claim that provider login works end-to-end merely because credentials validate server-side.

The mobile login screen should show only providers that are enabled and whose server-side status is CONFIGURED and validated. In a development environment, an explicitly enabled TEST_STUB may expose a clearly labelled test-only action; it must never be styled or named as Google/Apple sign-in.

## Acceptance criteria

- A platform administrator can reach PA-04/PA-05 from the physical InOne admin UI.
- Stub status and warning are visible without opening details.
- Production rejects stub mode, including attempts to call provider verification directly.
- Stub mode accepts only server-issued synthetic test identities; caller-supplied arbitrary identities are rejected.
- Real credentials can be entered, saved, validated, rotated and disabled from the admin UI without source changes.
- Secrets are never returned after save and never appear in logs/audit.
- Unauthorized roles cannot read or mutate configuration.
- Provider login is not shown as production-ready until real credentials, validation and native SDK callback integration are complete.
- Tests cover role denial, production stub rejection, arbitrary-identity rejection, secret redaction, audit behavior and provider enable/disable lifecycle.

## Current implementation boundary

This document records the approved product behavior and implementation contract. The current PR branch now has a non-production-only synthetic TEST_STUB endpoint with one-use nonce enforcement, server-minted environment-stable identities, `.test.invalid` email addresses, explicit response/startup warnings and production configuration rejection tests. The provider audience allowlists for real OAuth are still sourced from environment variables. The branch does not yet have a persistent admin-managed provider configuration store, PA-04/PA-05 physical screens, real native Google/Apple SDK callbacks, or a mobile UI for the test-only action. A debug-only TEST STUB path is now wired to the existing SC-01 login and SC-06 provider-nickname screens, with persistent warning copy; release builds keep native provider sign-in blocked. Do not claim production readiness until the admin and native integration gates are closed.


## PA-05 backend implementation update (2026-12-24)

The backend implementation now provides the following protected server-side operations:

- `GET /platform/providers` and `GET /platform/providers/:provider`: platform owner/admin only; no secret material is returned; client IDs are masked in read responses.
- `PUT /platform/providers/:provider`: platform owner/admin only, with action-specific step-up confirmation. Accepts provider client IDs and provider-specific secret payload, encrypts the secret JSON and replaces the stored value. Save always resets validation and leaves the provider disabled.
  - Google secret payload: `{ clientSecret }`; Apple secret payload: `{ teamId, keyId, privateKey }` where privateKey is validated as P-256 PKCS#8 PEM. Full client IDs are accepted on write but masked in read responses.
- `POST /platform/providers/:provider/validate`: action-specific step-up; checks bounded OIDC discovery metadata over HTTPS, issuer and JWKS host. It reports `validationScope=oidc_metadata_and_configuration_only` and `credentialExchangeVerified=false`. This is deliberately not represented as proof that the OAuth client secret/private key is accepted by Google/Apple.
- `POST /platform/providers/:provider/disable`: action-specific step-up and audit.
- `POST /platform/providers/:provider/enable`: deliberately returns `409 native_callbacks_pending`. Native Google Android/iOS and Apple Android/iOS callback paths are implemented, but activation remains fail-closed until exact-SHA CI, real credential exchange and end-to-end device acceptance are complete.
- `GET /platform/providers/:provider/audit`: owner/admin only; redacted audit history.

All provider-admin reads are `Cache-Control: no-store`. Mutations require owner/admin role and the dedicated `manage-platform-providers` step-up action; attempts are rate-limited. A caller-supplied role is never accepted. When the persistent provider-config service is active, `GET /auth/provider/config` exposes only public client IDs for providers that are both enabled and metadata-validated. `POST /auth/provider/verify` verifies ID tokens against the admin-managed client IDs and provider JWKS; environment OAuth IDs cannot bypass the admin-managed gate. Provider Enable remains blocked until native SDK callbacks and end-to-end mobile verification are complete, so the current runtime advertises no provider and returns `503 provider_not_enabled`. TEST_STUB remains a separate development/test-only flow.

### Secret storage and key rotation

- Migration `0054-provider-auth-config` adds PostgreSQL `provider_auth_configs` and `provider_auth_config_audit`.
- Secret payloads are encrypted with AES-256-GCM, a fresh 96-bit nonce, 128-bit authentication tag and provider/version AAD. Only ciphertext, nonce, tag and key ID are persisted.
- The key ring is supplied through infrastructure secrets as `INONE_PROVIDER_CONFIG_KEYRING_JSON`, with `INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID` selecting the write key. Each value is a 32-byte base64 or 64-character hex key. Do not commit this key ring or place it in the mobile app.
- During rotation, retain old key IDs in the ring while existing records still reference them. Set the new active key ID, then re-save each provider's credentials from PA-05 so ciphertext is written under the new key. Verify all provider records reference the new key ID before removing an old key.
- The audit table stores actor, provider, action, outcome, fixed redacted detail and timestamp only. Blocked Enable attempts are recorded as failure events; no secret values enter the audit. PostgreSQL triggers reject UPDATE, DELETE and TRUNCATE.
- Secret replacement is write-only: GET, audit, logs and status responses never return secret bytes. Save does not enable a provider.

### Explicit remaining boundary

The API, storage and Flutter PA-04/PA-05 form/repository are connected. Provider metadata validation is not an OAuth client-secret exchange test. Native SDK callbacks and real end-to-end sign-in remain blocked; provider enable is therefore intentionally unavailable.


## PA-05 Flutter screen wiring follow-up

The API, encrypted storage and Flutter PA-04/PA-05 screens are now connected on the remediation branch. PA-04 reads protected status and opens PA-05. PA-05 accepts provider-specific credentials, obtains password or one-use email step-up, saves write-only secrets, validates provider metadata, disables providers and reads redacted audit. Secret controllers are cleared after successful save. Full client IDs are re-entered when replacing configuration because reads return masked summaries. No production keyring or live OAuth secret is configured. No provider can be enabled until native callbacks exist.


## Native verification adapter milestone

The backend now has a verification adapter that reads the enabled provider's public client-ID allowlist from the encrypted admin-managed configuration record and validates the ID token signature, issuer, audience, expiry, subject, verified email and one-use nonce against the provider JWKS. `GET /auth/provider/config` exposes only enabled, metadata-validated public client IDs; it never returns provider secrets. The provider verifier cache is invalidated when a configuration is saved. This does **not** enable real sign-in: PA-05 Enable still returns `409 native_callbacks_pending`, and the public config remains empty until native Google/Apple SDK callbacks, client platform configuration and end-to-end acceptance are complete.


## Platform-specific native OAuth identifiers (migration 0055)

PA-05 now stores separate public client identifiers for Android and iOS instead of treating the two platform audiences as interchangeable. Google configuration uses the Android OAuth client ID and iOS OAuth client ID in their respective fields. Apple configuration uses the Android Services ID and iOS App ID (Bundle ID). The encrypted secret remains server-side. `GET /auth/provider/config` returns only the per-platform public IDs for providers that are both enabled and metadata-validated. Existing legacy records are read compatibly as the same allow-list for both platforms, but new PA-05 saves require both platform IDs. The migration does not enable either provider; Enable remains blocked pending native callback integration and real-device acceptance.

For Google specifically, PA-05 also requires the shared **Web server client ID**. Android Credential Manager and the iOS Google SDK request ID tokens with this server audience; the backend accepts that server ID as the Google token audience rather than accepting the Android/iOS app IDs as interchangeable token audiences. The platform-specific Android/iOS IDs are used to configure the native SDKs themselves. Legacy configurations remain readable, but new Google configurations must provide all three public IDs plus the encrypted client secret.


## Native SDK callback design constraints

- **Google Android:** use Android Credential Manager per authentication attempt, passing the server-issued nonce to `GetGoogleIdOption.setNonce()` and the configured Google Web server client ID to `setServerClientId()`. The Android app OAuth ID remains separately configured for package/signing identity. Do not rely on a generic custom-scheme redirect: Google's current Android guidance disables custom URI schemes by default.
- **Google iOS:** use Google Sign-In 9.x with the per-request nonce overload, the iOS OAuth client ID, and the same Web server client ID as token audience. The reversed iOS client-ID URL scheme must be registered in the generated app's Info.plist at build time; it cannot be changed after installation by a server response.
- **Apple iOS:** use AuthenticationServices with the server nonce SHA-256 hashed in the Apple authorization request. The iOS App ID (Bundle ID) must match the ID-token audience and the app must have the Sign in with Apple entitlement/capability.
- **Apple Android:** implemented through the Apple Services ID, registered HTTPS return URL, server-side code exchange and PKCE-bound return-to-app handoff. Exact-SHA CI and real Apple credential/device acceptance remain prerequisites to enabling it.

The server-issued nonce remains the only nonce source. Each native attempt must fetch a fresh nonce before opening the provider UI and pass that exact nonce into the SDK. Native callbacks and the corresponding platform registration are not yet implemented; this section is the implementation contract, not a claim of completed sign-in.


## Protected iOS provider build configuration

The generated iOS scaffold now has a build-time configuration hook for Google Sign-In. A protected build environment may supply all three public values:

- `INONE_GOOGLE_IOS_CLIENT_ID`
- `INONE_GOOGLE_SERVER_CLIENT_ID`
- `INONE_GOOGLE_REVERSED_CLIENT_ID`

The scaffold script validates that the reversed URL scheme corresponds to the iOS client ID, then writes `GIDClientID`, `GIDServerClientID` and the URL scheme into the generated `Runner/Info.plist`. It preserves the existing `inone` recovery scheme and refuses partial or mismatched values. If the values are absent, it leaves the app unconfigured and emits a clear warning. The values are public OAuth identifiers, not client secrets; they are not committed to Git. The encrypted provider secret remains server-side in PA-05.

This is build-time registration groundwork only. It does not implement Google Sign-In callbacks, does not enable provider login, and does not replace the requirement to obtain a fresh backend nonce before every native authentication attempt. The build pipeline must be supplied with the matching public IDs from PA-05; the native callback implementation and device acceptance remain separate gates.


## Android Google Credential Manager callback

The generated Android host now registers the `com.inone.app/provider_auth` method channel and uses AndroidX Credential Manager with `GetGoogleIdOption`. The callback accepts only a short-lived backend nonce and the PA-05 Web server client ID, passes both into the Google credential request, extracts only the Google ID token, and returns that token transiently to Flutter. The Flutter adapter obtains a fresh nonce immediately before opening the native UI and submits the same nonce and token to `POST /auth/provider/verify`. It does not persist or log the token.

The native host adds AndroidX Credential Manager 1.5.0 and Google Identity 1.1.1 to the generated app. The Android app OAuth client ID remains separately configured in PA-05 and must match the package/signing-certificate registration in Google Cloud. The server Web client ID is the ID-token audience.

This Android callback is an implementation milestone, not permission to enable the provider. Provider activation remains blocked until CI validates the generated Kotlin/Gradle project, iOS Google callback is implemented, Apple iOS and Android paths are complete, and end-to-end device acceptance verifies the entire login/registration/re-login lifecycle. The current backend config intentionally returns no enabled provider.


## iOS Google Sign-In callback

The generated iOS host now links the official GoogleSignIn 10.1.0 package directly into the Runner target through Swift Package Manager (Flutter 3.44+ default) and installs a Flutter method-channel callback in `AppDelegate.swift`. The callback requires the fresh backend nonce, iOS OAuth client ID and Web server client ID. Before opening the Google UI it checks that both public IDs exactly match the values injected into the installed app's `Info.plist`. It then calls the SDK's nonce-aware sign-in API and returns only the transient ID token to Flutter. URL callbacks are forwarded to `GIDSignIn.sharedInstance.handle(url)`.

Flutter's native provider adapter now supports Android and iOS. It loads only enabled, PA-05-managed public IDs, requests a new backend nonce immediately before opening the native UI, and submits the returned ID token with that exact nonce to backend verification. The ID token is not written to app storage or logs.

This does not enable Google sign-in by itself. Google Android/iOS and Apple iOS/Android callback paths are now implemented. PA-05 Enable remains blocked pending successful exact-SHA CI, real credential exchange and end-to-end device acceptance for cancellation, new registration, existing-account login, logout and repeat login. Real Google IDs must be supplied through protected build variables; do not put OAuth client secrets in the mobile app or repository.


## iOS Sign in with Apple callback

The same generated AppDelegate now implements Apple AuthenticationServices. It requests the iOS bundle identifier from the enabled PA-05 provider config, verifies it against `Bundle.main.bundleIdentifier`, obtains a fresh backend nonce, and sets Apple's request nonce to SHA-256(raw nonce). The signed identity token is returned transiently to Flutter and verified by the backend against the original raw nonce (the verifier accepts the SHA-256 nonce claim). The Runner entitlements include the Sign in with Apple `Default` capability declaration.

The Flutter adapter routes release Apple authentication through this callback on iOS and through the Services ID HTTPS flow on Android. Apple Developer account configuration and provisioning must enable Sign in with Apple for the app's Bundle ID; the entitlement declaration alone does not grant that capability. PA-05 Enable remains blocked until exact-SHA CI, real credential exchange and device acceptance are complete.


## Android Sign in with Apple Services ID callback

Android uses Apple's HTTPS OAuth flow rather than pretending that the iOS AuthenticationServices SDK exists on Android. PA-05's Apple Android client ID is the Apple Services ID. The Apple Developer configuration must register the exact callback URI `https://<configured-public-api-host>/auth/provider/apple/callback` and associate the Services ID with the primary App ID.

The app requests a server-generated authorization URL. The backend stores one-use state, nonce, redirect URI and the app's PKCE S256 challenge for five minutes. Apple returns an authorization code to the HTTPS callback using `form_post`. The backend exchanges that code directly with `https://appleid.apple.com/auth/token`, generating the ES256 client-secret JWT server-side from the encrypted Team ID, Key ID and P-256 private key. The ID token is verified against Apple's JWKS, issuer, Services ID audience, signature, expiry, verified email and the stored nonce.

After verification, the backend redirects to the InOne Android deep link with a short-lived one-use opaque ticket. Android redeems that ticket with its in-memory PKCE verifier; the server checks the S256 challenge before issuing the existing provider proof or registration ticket. The authorization code, Apple client secret, private key and ID token are never sent to Flutter or included in the app redirect.

The callback host must be HTTPS and reachable by Apple. Do not use a localhost callback or an unregistered host. The private key remains encrypted in the provider configuration store and is used only on the backend. PA-05 Enable remains blocked until exact-SHA CI, real Apple credential exchange and physical Android/iOS acceptance pass. TEST STUB remains explicitly non-production.
