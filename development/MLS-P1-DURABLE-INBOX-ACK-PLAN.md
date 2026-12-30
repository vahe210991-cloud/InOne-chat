# MLS P1 — Durable Inbox and ACK Acceptance Plan

**Branch:** `fix/mls-p1-durable-inbox-ack`
**Base:** `main` after PR #377 squash merge
**Status:** Draft implementation/verification plan
**Rule:** Existing SQLCipher inbox code is not accepted by source inspection alone. Close this task only with exact-SHA runtime-backed tests.

## Context

PR #377 merged the real OpenMLS Remove Commit integration test. Its test explicitly documents that server-side event filtering does not by itself prove cryptographic exclusion of a removed member.

The current MLS client source already contains a durable `client_inbox` insertion path, pending-inbox limits, acknowledged-record retention, and crash failpoints. The next task is to verify the complete delivery/acknowledgement contract and fix only demonstrated defects.

## Scope

1. Trace the full receive path from server event fetch through MLS processing, SQLCipher inbox transaction, UI handoff, and acknowledgement.
2. Verify that ACK is sent only after the incoming event is durably committed locally.
3. Verify idempotent replay: duplicate server events must not create duplicate inbox rows or duplicate user-visible deliveries.
4. Inject failures before and after inbox transaction commit and before/after ACK; restart the client and verify recovery without loss or duplicate delivery.
5. Verify retry semantics for transient network failures and permanent malformed events. Invalid UTF-8/base64 or malformed ciphertext must not desynchronize the room or suppress later valid messages.
6. Verify inbox capacity and retention boundaries without deleting unacknowledged messages.
7. Keep SQLCipher keys inside native Rust/platform key-store boundaries; no plaintext fallback and no key exposure to Dart.

## Required evidence

- Named Rust integration tests against the real test Engine and SQLCipher-backed client.
- At least one process-boundary restart test for each critical crash window.
- Assertions against persisted SQLCipher rows and server-side event/ACK state, not only returned in-memory vectors.
- Negative assertions: no ACK before durable commit; no duplicate visible delivery after replay; no loss of unacknowledged events after restart.
- Exact-SHA GitHub Actions validation, including OpenMLS client and Native MLS workflows.
- Test failures must be diagnosed and fixed on the same candidate head before the PR can be considered mergeable.

## Out of scope for this PR

- Changing MLS ciphersuite or protocol semantics.
- Replacing the current SQLCipher storage model.
- Claiming cryptographic forward secrecy for removed members without a dedicated two-client ciphertext-decryption test.
- Physical Android/iOS acceptance, which remains a separate release gate.

## Completion rule

Do not mark this plan complete or close the related Beta 1.0 blocker until the implementation and runtime evidence above exist. A green generic CI run or source-only assertion is insufficient.
