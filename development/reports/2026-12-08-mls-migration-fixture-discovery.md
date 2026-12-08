# 2026-12-08 MLS migration acceptance fixture discovery

PR: #210
Branch: feature/beta1-org-purge-p0-execution-2026-11-30
Inspected source head: 9a0baf336de93a59076a40100bee4dc62ff1789b

## Correction to the 2026-12-07 audit

The earlier audit incorrectly concluded that no reusable two-member/local-server integration fixture existed. A deeper repository inspection found that the canonical Engine B MLS client crate already contains a reusable real-server fixture and real two-member MLS scenarios:

- `tests/common/mod.rs`: shared `Engine` child-process harness, deterministic database paths, login helper, and incoming-message assertions.
- `tests/engine/start-engine.mjs`: starts the actual Engine server with the in-memory store on a loopback ephemeral port. It exposes deterministic fault-injection/control commands to integration tests.
- `tests/scenario.rs`: real Alice/Bob/Carol MLS members, actual invitations and Welcome processing, public `send_application_payload_with_id`, `sync`, restart persistence, offline catch-up, and incoming ACK coverage.
- The fixture imports the actual server implementation from the Engine source tree. It is not a mocked HTTP response layer.

This corrects only the infrastructure finding. It does not change the acceptance status of tests 6 and 7.

## What is still missing

The existing scenario fixture demonstrates real MLS send/receive and restart independently, but it does not currently drive the organization migration lifecycle:

1. No test combines an actual legacy OpenMLS 0.8.1 group with the journaled personal-to-organization migration.
2. No fixture scenario proves durable route cutover and re-open through the catalog-bound organization grant.
3. No test proves the public send and receive paths resolve to the organization client after that cutover.
4. The current test-engine harness needs a narrowly scoped, test-only way to provision an approved organization and an organization-owned room while preserving the real server authorization and room-scope routes. It must not add a production bypass or mock the scope response.

## Revised implementation path

1. Extend the existing `tests/common` / `tests/engine/start-engine.mjs` fixture rather than creating a second HTTP server.
2. Add a test-only organization provisioning command that uses the in-memory store's existing organization/member primitives and a real server-owned room record. Keep it inaccessible to production builds and do not let it fabricate client-side storage grants.
3. Create the test room through the actual authenticated API and verify `GET /mls/groups/{room}/storage-scope` returns the expected organization scope to an authorized member.
4. Exercise the actual `MlsSession` journaled migration path with a real legacy group, destination SQLCipher store, opaque storage ID, durable route cutover, handle drop and reopen. If the current test boundary prevents reusing the existing child-process server, factor the process fixture into a test-only shared harness without mocking the API.
5. Add test 6 and test 7 as required exact-name tests. Keep actual MLS crypto, the backend HTTP routes, organization grant validation and SQLCipher persistence live.
6. Assert ciphertext at the server boundary, destination-only writes after cutover, plaintext at the receiving member, durable inbox/history/processed state, idempotency/deduplication and no personal-store fallback.

## CI reruns

On 2026-12-08, requested targeted reruns of:
- the cancelled iOS Keychain native target job;
- the Android build job that previously failed while Maven Central returned HTTP 429 for `org.jetbrains:annotations:13.0`.

At the time this note was written, both parent workflows had returned to `in_progress`. No rerun result is claimed here.

## Acceptance and safety status

- Test 6: NOT IMPLEMENTED / NOT RUN / NOT PASSED.
- Test 7: NOT IMPLEMENTED / NOT RUN / NOT PASSED.
- Existing real-server MLS scenarios are useful prerequisites, not substitutes for post-migration acceptance.
- PR #210 remains Draft and unmerged.
- No migration, purge, ACK, ownership-preflight, or organization-grant guard was weakened.

## Follow-up source inspection: mobile-session harness already launches Engine B

A second inspection of `mobile/rust/src/api/session.rs` found an existing integration test,
`injected_key_store_reopens_real_sqlcipher_session_after_restart`, which already starts the
canonical Engine B script at
`engine/mobile-mls/mls-client/tests/engine/start-engine.mjs` (resolved from
`CARGO_MANIFEST_DIR`). It registers and authenticates against that real server, injects
persistent test `KeyStore` and `ControlKeyStore` implementations, constructs a real
`MlsSession` through the private `open_session_with_key_store` seam, closes it, and
reopens it through `resume_session_with_key_store`.

This is the correct integration seam for acceptance tests 6 and 7. The previous concern
that the Engine B fixture and `MlsSession` live in separate crates does not require a
new bridge: the mobile Rust crate already owns a test that launches the exact Engine B
server process and exercises the real session lifecycle. Keep the new tests in the
existing `session.rs` test module (or a child test module under the same crate), reuse
the canonical Engine B server script, and avoid exposing the private migration method or
creating another HTTP server.

### Remaining implementation work

- Extend the existing Engine B test process control protocol with narrowly scoped
  test-only organization/room provisioning and assertions, backed by the existing
  in-memory store primitives. Production routes and authorization must remain unchanged.
- Build a genuine legacy MLS room fixture before the server reports organization scope;
  then perform the server-owned organization association through an explicit test-only
  store operation, not by fabricating a client grant or stubbing the scope endpoint.
- Reuse the real `MlsSession` test key stores and private lifecycle seam to run migration,
  verify durable catalog cutover, close all handles, and resume the session.
- Add the exact acceptance tests 6 and 7 through public `MlsSession` send/sync APIs,
  asserting server ciphertext, organization destination persistence, sender/receiver
  state, idempotency/deduplication, and no personal-store fallback.
- Until these tests execute and pass on the PR head, tests 6 and 7 remain
  NOT IMPLEMENTED / NOT RUN / NOT PASSED.
