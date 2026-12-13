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

## Current implementation audit

- Account rate limits: implemented (12/hour and 40/day).
- Per-object cap: implemented (100 MiB total; images are additionally capped at 20 MiB).
- 1 GiB per-account aggregate quota: **not implemented**.
- Atomic in-flight reservations and reconciliation: **not implemented**.
- Successful-processing quarantine deletion lifecycle: **not implemented**.
- 72-hour terminal-failure cleanup and confirmed-deletion accounting: **not implemented**.
- Server-wide storage ceiling / low-disk protection: **not implemented**.
- Default-closed route gate: implemented in PR #273. The operator flag `INONE_FEED_UPLOAD_ENABLED=true` is an explicit opt-in, not permission to enable production intake before the missing controls are delivered.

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
