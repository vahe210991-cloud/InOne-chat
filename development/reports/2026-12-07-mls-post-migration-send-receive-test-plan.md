# MLS post-migration send/receive acceptance tests

Date: 2026-12-07
Scope: PR #210, organization-scoped SQLCipher/OpenMLS migration
Status: test specification only; scenarios 6 and 7 are NOT yet implemented or passed.

## Why this test layer is required

The existing legacy migration compatibility test proves typed OpenMLS 0.8.1 to 0.9.2 state import, destination fingerprint/receipt persistence, and SQLCipher reopen. Existing crash-recovery tests exercise provider/application transactions and the migration journal state machine. These are valuable component tests, but they do not prove that a resumed application session can exchange an MLS application message through the organization route after a completed migration.

The new tests must exercise the application Client/MlsSession path and must not be replaced by provider-only create_message/process_message tests.

## Shared fixture requirements

- Start with a real legacy personal SQLCipher database containing a real OpenMLS group and room-owned application state.
- Open the personal source using its original key and open a distinct organization destination using its independent organization key and opaque storage ID.
- Run the actual journaled migration orchestration, not only migrate_legacy_group().
- Reach durable route cutover, close the process/client handles, then reopen the application session through the organization storage grant and organization database path.
- Keep the personal source available as a negative-control copy until assertions prove the organization route is authoritative.
- Use two real MLS members/devices with valid private credential/signature material so that the receiver can independently decrypt the sender's application message.
- Use an isolated deterministic local HTTP test server for the minimum server endpoints required by the Client path. Do not stub MLS cryptography or organization scope resolution.

## Test 6: send after migration and restart

Test name target: `organization_session_sends_mls_application_message_after_migration_restart`

1. Complete migration and durable route cutover for a real room.
2. Drop all source and destination client handles to force a genuine reopen boundary.
3. Reopen the account session and organization client using the opaque storage grant.
4. Call the public application send path with a stable client message ID and a unique plaintext payload.
5. Assert the server receives a valid serialized MLS application message for the expected room and epoch.
6. Assert the destination SQLCipher outbox stores the exact MLS ciphertext and epoch before network completion; assert sender ratchet advancement and outbox idempotency are durable across another close/reopen.
7. Assert the personal source database is not opened or selected by the route resolver for this organization room. Inject an unavailable/stale source path and prove the send still uses the organization destination.
8. Assert replay with the same operation ID does not create a second distinct MLS message; conflicting payload reuse is rejected.
9. Assert a missing destination key, invalid/revoked organization grant, or SQLCipher-open failure fails closed and never falls back to the personal source.

Pass criteria: the public application send path completes through the organization client after restart, with durable outbox/ratchet state and no personal-store fallback.

## Test 7: receive and decrypt after migration and restart

Test name target: `organization_session_receives_and_decrypts_mls_application_message_after_migration_restart`

1. Use the same migrated/reopened organization session and a second real MLS member with independent provider storage.
2. Have the second member create a real MLS application message for the migrated group at the expected epoch.
3. Deliver the serialized message through the normal sync/inbox path to the reopened organization client.
4. Assert the organization client processes the MLS message, decrypts the exact plaintext, and persists the resulting inbox/history row and processed-event marker in the organization SQLCipher database.
5. Close and reopen the organization client; assert the plaintext history remains available and the event is not decrypted/inserted twice.
6. Assert ACK behavior does not delete durable history and no personal source database receives the event or plaintext.
7. Negative controls: wrong room/group, stale epoch, malformed ciphertext, revoked/mismatched organization scope, and missing destination key must be rejected/quarantined according to the existing fail-closed policy without routing to personal storage.

Pass criteria: the public sync/receive path decrypts the independently generated MLS application message after restart, persists it in organization storage, and retains correct deduplication/ACK/history behavior.

## CI integration

Add a dedicated required workflow job for these two exact test names. It must:
- generate the real legacy fixture and any second-member credential fixture;
- run both tests independently with exact test filters;
- upload test logs and fixture metadata (never private keys or plaintext secrets);
- run on the PR head SHA and report that SHA in the job summary;
- fail if either test is missing, ignored, filtered out, or reports zero executed tests.

## Explicit non-goals

- Do not weaken `safeToPartition: false`, tombstone, ACK, purge, or organization grant checks.
- Do not delete the source database before the test has proven successful route cutover and restart.
- Do not classify the existing provider-only migration/fingerprint tests as passing test 6 or 7.
- Do not use mocked MLS encryption/decryption as acceptance evidence.

## Current status

- Test 6: NOT IMPLEMENTED; NOT RUN; NOT PASSED.
- Test 7: NOT IMPLEMENTED; NOT RUN; NOT PASSED.
- Existing migration, SQLCipher atomicity, fingerprint, and journal recovery tests remain component-level evidence only.
