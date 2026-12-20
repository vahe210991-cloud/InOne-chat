

## PR #293 / #299 synchronization — 2026-12-18

- Both PR branches now include live main `f8cd2ce65995c89f2706441938e5582cdf996658`; GitHub compare reports 0 behind and both PRs are mergeable.
- Integrated migration order: 0046 Beta 1 six mobile flows, 0047 Notifications Inbox. `migrate.js` markers and `SCHEMA_VERSION` now match the sorted migration files; both schema additions remain present.
- A duplicate-0046 migration-integrity failure on the pre-correction SHA was fixed. Fresh exact-head CI remains required; product/physical-device acceptance is still separate.
- PRs #293 and #299 remain Draft/open/unmerged. No merge into main was performed.


## Calls device identity review response — 2026-12-20

- Owner-uploaded Claude review is preserved verbatim at `development/reports/2026-12-19-independent-review-calls-device-identity-v1.md`; SHA-256: `5554c9f59d7de9553e117b21fb3cfb39d3f01466cb24783a0062fe0d8dd15f01`. It is a preliminary AI source review, not a signed independent cryptographer report; it did not test physical devices.
- Review response and revised work plan: `development/architecture/calls/CALL-DEVICE-IDENTITY-REVIEW-RESPONSE-v1.md`. Protocol v1 remains REJECTED for implementation/media enablement; trust anchor (F-01), native non-exportable signing keys (F-04), and physical DTLS fingerprint proof (F-05) remain open.
- PR #305 (`calls/device-scoped-control-2026-12-20`) head `78ce39a79f62269fcba3c7c7d7ed77db8d50f010`: all 9 returned exact-SHA pull_request workflows PASS. PR remains Draft/open/unmerged; no merge authorization has been given. Device-scoped control is not cryptographic peer authentication.
- PR #304 remains the documentation/review continuation. Its new review response does not approve an algorithm, trust anchor, wire format, native key provider or media activation.
- Do not merge the blanket 503/global identity-false guard as a permanent product solution. Keep approved call controls visible and report precise per-call/device errors; media remains fail-closed until signed device identity and actual DTLS fingerprint verification pass.
- Calls WBS internal weights 18/14/20/10/18/10/10 remain approved. Top-level WBS v1.1 and Beta 1.0 baseline 42% implementation / 31% verification are unchanged; no progress percentage is raised by this review.
