# InOne Feed Beta 1.0: quota and retention policy

**Status:** approved product policy; implementation is fail-closed and not yet eligible for Beta activation.
**Scope:** authenticated Feed media intake and quarantine storage in PR #273.
**Decision:** Balanced quota model; terminal-failure retention is 3 days.

## Approved limits

| Control | Limit | Enforcement scope |
|---|---:|---|
| Upload attempts | 12 per rolling hour | Account |
| Upload attempts | 40 per rolling 24 hours | Account |
| Individual media object | 100 MiB | Request |
| Aggregate temporary/quarantine storage | 1 GiB | Account |
| Terminally failed quarantine object | 3 days (72 hours) | From durable terminal-failure timestamp |

The existing API already has durable account rate-limit windows configured at 12/hour and 40/day. Those limits remain part of the approved policy. Image uploads retain the stricter 20 MiB image cap already enforced by intake.

## Required implementation contract

1. **Atomic reservation:** reserve the declared byte length against the account's 1 GiB temporary-storage budget before accepting the stream. Reservation must be serialized in PostgreSQL (row lock or equivalent atomic conditional update) so concurrent uploads cannot oversubscribe the account.
2. **Reservation lifecycle:** every reservation has a server-generated ID, bounded expiry, and explicit state. Commit it to actual quarantine usage only after the object write and durable job enqueue are confirmed. Release it on a confirmed failed upload. Preserve it when the database outcome is ambiguous until reconciliation proves it is unused.
3. **Accounting:** count queued, processing, quarantined, and terminal-failure objects until their bytes are physically deleted and deletion is confirmed. Do not decrement quota merely because a DB row changes state.
4. **Worker success:** after a successful processing/finalization flow, delete the original quarantine object only after the durable final artifact is committed and verified. Record deletion confirmation before releasing its byte accounting.
5. **Terminal failure:** persist a terminal-failure timestamp using database time. Keep the object for 72 hours. A retry that legitimately reopens the job must clear the terminal timestamp and expiry. The retention deadline is not extended by repeated cleanup attempts.
6. **Cleanup:** a bounded, idempotent cleanup worker selects only expired terminal failures, uses row locking with SKIP LOCKED, deletes the object, then records confirmed deletion and releases quota. A failed object deletion must leave the accounting charged and be retried.
7. **Global protection:** account quotas do not replace a server-wide storage ceiling and an operator low-disk watermark. Intake must fail closed when either is reached.
8. **Observability:** expose aggregate counters and cleanup failures without logging owner identifiers, object keys, media bytes, or credentials.
9. **No unsafe activation:** the upload route remains disabled by default until reservation, accounting, success cleanup, terminal retention cleanup, and exact-head tests are all operational.

## Implementation status in PR #273 (work in progress; not release-ready)

- Account rate limits: implemented (12/hour and 40/day).
- Per-object cap: implemented (100 MiB total; images are additionally capped at 20 MiB).
- Atomic account quota reservation: implemented in PostgreSQL by serialized account-row updates; the 1 GiB budget includes used and in-flight reserved bytes.
- Global capacity reservation: implemented under a locked global ledger row. The effective disk headroom check subtracts all pending reservations from observed free space, conservatively preventing parallel uploads from oversubscribing the low-disk watermark.
- Reservation lifecycle: pending, committed, cleaning and released states; object-key idempotency; 30-minute default bounded expiry; ambiguous DB outcomes preserve the reservation/object until a locked lookup resolves them.
- Physical accounting: account/global used bytes are charged when media/job/reservation commit atomically and released only after object-store removal plus a read-back absence check.
- Successful processing: orchestration finalizes READY first, removes the quarantine source, confirms absence, then records the accounting release. The cleanup worker also reconciles READY objects left behind by a crash.
- Terminal failure: PostgreSQL clock sets a durable timestamp and a 72-hour deadline. Retry clears both timestamps. Cleanup claims only expired failed jobs, with bounded SKIP LOCKED batches and exponential retry backoff.
- Abandoned reservations: cleanup worker removes expired uncommitted objects and releases reserved bytes only after absence is confirmed.
- Global protection: operator must configure `INONE_FEED_STORAGE_MAX_BYTES` and `INONE_FEED_STORAGE_MIN_FREE_BYTES`; no arbitrary production values are supplied. Uploads fail closed if either is absent, if the disk watermark is reached, or if the global ceiling is reached.
- Legacy rows without a trusted byte receipt are recorded in `feed_storage_unaccounted_objects` and block new intake until explicitly reconciled. They are not silently counted as zero.
- Default-closed route gate remains mandatory. `INONE_FEED_UPLOAD_ENABLED=true` alone is insufficient: valid global storage settings and a persistent filesystem object store are also required.

This status is a code-change inventory, not a claim that all acceptance gates have passed. Recheck exact-head CI and PostgreSQL/Docker evidence before changing the release status.

## Acceptance tests required before enabling intake

- Concurrent uploads whose combined declared size exceeds 1 GiB: only reservations fitting within quota succeed.
- Exactly 1 GiB accepted; one byte beyond rejected.
- Aborted/invalid uploads release reservations only after object deletion is confirmed.
- Ambiguous PostgreSQL commit preserves bytes and reservation until reconciliation.
- Worker success deletes quarantine bytes only after durable final artifact confirmation.
- Terminal failures are retained before 72 hours and deleted at/after 72 hours.
- Retry before expiry clears terminal retention state without double-counting.
- Cleanup crash/retry is idempotent; failed physical deletion does not release quota.
- Server-wide ceiling and low-disk watermark reject intake.
- Route returns 503 by default and is enabled only through explicit operator configuration.
- All PostgreSQL, isolated worker, and exact-head CI checks pass.

**Release rule:** This PR may document and prepare the policy, but Feed upload intake is not Beta-ready and must remain disabled until every missing lifecycle control and acceptance test above passes.

## Operator configuration and recovery notes

The global ceiling and low-disk watermark are intentionally operator-defined because Beta 1.0 has no approved production-wide numeric limits. Set both as positive integer byte counts in the deployment secret/configuration environment. Leave upload disabled until the values reflect the actual volume capacity and operational reserve.

The 0045 migration backfills known receipt sizes. Any pre-existing Feed media row without `source_byte_length` is placed in `feed_storage_unaccounted_objects`; the reservation path rejects new intake while this table contains rows. Do not delete these rows or reset the global counter to bypass the guard. Reconcile each object against the actual storage volume and preserve its media/job lifecycle before clearing the corresponding ledger entry.

## Upload idempotency contract

`POST /feed/media` requires an `Idempotency-Key` header containing 16–128 characters from `A-Z a-z 0-9 . _ ~ -`. The server persists only its SHA-256 hash, scoped to the authenticated owner. Replaying a committed key with the same declared length returns the existing media/job and does not reserve or store bytes again. Reusing the key with a different declared length returns 409. A concurrent request while the first upload is pending returns 409 and does not touch the in-flight object. An abandoned reservation can be retried with the same key only after cleanup confirms the old object absent and releases the reservation.
