# 2026-12-07 MLS send/receive integration implementation audit

Date: 2026-12-07
PR: #210
Branch: feature/beta1-org-purge-p0-execution-2026-11-30
Audited head: af64ba1d4c591e78bca82b6ecc77ceaecb37bad0
Status: implementation audit; acceptance tests 6 and 7 remain NOT IMPLEMENTED / NOT RUN / NOT PASSED.

## Findings

### Public application paths exist

The canonical Rust crate is `inone-development-archive-0.6.0/engine/mobile-mls/mls-client`.

- `Client::send_application_payload_with_id` is the public application send path. It validates a stable client message ID, enforces writability and room synchronization, persists an outbox row, creates and persists the MLS ciphertext, posts it to `/mls/groups/{room}/messages`, and persists the server event receipt.
- `Client::sync` is the public receive/synchronization path. It obtains room events and calls the internal event processor.
- `Client::process_event` uses a SQLCipher transaction-backed provider so MLS ratchet updates, inbox history and processed-event markers commit together.
- `Client::messages_for_room` reads durable history without consuming or ACKing it.
- `open_organization_client` opens a separate organization SQLCipher database using the bound opaque storage grant and protected organization key. It does not provide a personal-store fallback.

### Missing integration infrastructure

The existing `session_persistence_tests` module has only a low-level `TcpListener` import and tests persistence/key-store behavior. There is no reusable local HTTP server fixture, no two-member MLS fixture, and no test that drives the public send or sync HTTP paths across a migration/reopen boundary.

The existing migration tests exercise provider migration, SQLCipher atomicity, fingerprints, ownership preflight and journal recovery in component-level scenarios. They do not establish a complete `MlsSession` lifecycle through migration, durable route cutover, process/client close, reopen and application message exchange.

### Required implementation sequence

1. Build a deterministic local HTTP fixture for the actual endpoints called by the client send/sync paths. It must retain accepted MLS ciphertext and expose it to the second member through the normal room-events response. No MLS crypto or organization-scope resolver mocks.
2. Build two independent MLS members with distinct provider databases and valid credentials/signing material. Establish the same real group and a known epoch using actual OpenMLS operations.
3. Seed the migration source with that real group and its room-owned application state. Run the actual journaled personal-to-organization migration and reach durable route cutover.
4. Drop all client handles and reopen the destination through a valid organization grant.
5. Implement test 6 using `send_application_payload_with_id`, then assert server ciphertext, durable destination outbox/epoch, idempotency and no personal-store fallback.
6. Implement test 7 by delivering the second member's real ciphertext through the fixture's events endpoint and calling `sync`; assert exact plaintext, durable inbox/history and processed marker, deduplication after reopen, and ACK/history behavior.
7. Add an exact-SHA required workflow that runs both exact test names and fails if either test is absent, ignored or executes zero tests.

## Exact-SHA CI status observed during this audit

For `af64ba1d4c591e78bca82b6ecc77ceaecb37bad0`:
- Organization purge P0 validation: success
- OpenMLS legacy migration compatibility: success
- Native MLS client validation: success
- Validate recovered InOne P0 source: success
- Backend Docker Compose runtime acceptance: success
- Email delivery and PostgreSQL validation: success
- Dev Container Compose runtime validation: success
- Flutter mobile validation: in progress at the time of inspection
- OpenMLS Flutter Rust Bridge generation: in progress at the time of inspection
- Flutter iOS validation: reported failure by the exact-SHA gate; the job later appeared cancelled and its job log was unavailable through the GitHub Actions log endpoint. Root cause is therefore NOT established.
- InOne exact-SHA acceptance gate: failure because Flutter iOS validation was reported failed while the gate was polling.

No claim is made that the current head is fully green. The iOS failure must be diagnosed from a rerun with accessible logs before being classified as a source defect or infrastructure failure.

## Safety constraints

- Keep PR #210 Draft and unmerged.
- Do not weaken `safeToPartition: false`, tombstone, ACK, purge or organization grant checks.
- Do not delete the legacy source before route cutover and restart are proven.
- Never count provider-only tests as acceptance for test 6 or 7.

## Current acceptance status

- Test 6: NOT IMPLEMENTED; NOT RUN; NOT PASSED.
- Test 7: NOT IMPLEMENTED; NOT RUN; NOT PASSED.
- This audit records the implementation prerequisites and does not claim either test is complete.
