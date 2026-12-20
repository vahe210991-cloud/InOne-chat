# F-01 independent cryptographic review package prepared

- Date: 2026-12-20
- Branch: `calls/sdk-compatibility-spike-2026-12-19`
- PR: [#304](https://github.com/vahe210991-cloud/InOne-chat/pull/304)
- Status: **REVIEW PACKAGE PREPARED / NO REVIEW RESULT RECEIVED**

## Completed

- Prepared `development/architecture/calls/F-01-AIRK-RAK-INDEPENDENT-CRYPTO-REVIEW-BRIEF-v1.md`.
- The brief targets the selected AIRK/RAK/DIK architecture and includes the OpenAPI and SQL contracts, actual Engine B source, native Android/iOS key custody and Calls DTLS fingerprint binding.
- Added explicit attack scenarios for account takeover, recovery-secret theft, root rotation, directory rollback/equivocation, transparency split-view, concurrent state transitions, QR bootstrap and media binding.
- Requires an attributable report from a qualified reviewer independent of the design author/implementer, exact source SHAs and evidence, verdict, ranked findings and test vectors.
- Preserved the earlier independent-review brief as historical Calls protocol context. The owner-uploaded preliminary AI review remains context only, not an independent cryptographer result.

## Gate status

- No external reviewer was contacted by this repository change.
- No independent report has been received.
- AIRK/RAK crypto suite, encoding, mnemonic/KDF, witness quorum and platform key floor remain unapproved.
- No implementation, migration 0048, runtime routes, native key provider, tests or physical-device acceptance were added/run.
- PR #304 remains Draft/open/unmerged. No WBS progress increase or Calls media enablement.
