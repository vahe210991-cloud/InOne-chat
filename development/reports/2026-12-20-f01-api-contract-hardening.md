# F-01 API contract hardening report

- Date: 2026-12-20
- PR: #304
- Branch: `calls/sdk-compatibility-spike-2026-12-19`
- Scope: non-cryptographic API-contract review and CI validation only.

## Findings addressed

1. Peer directory retrieval existed, but peer root-rotation history had no authorized read operation. Added `GET /identity/subjects/{identitySubjectId}/roots`, using the same relationship authorization and 404 concealment as peer-directory reads.
2. Transparency retrieval exposed checkpoint and consistency data but did not identify the exact identity event or provide its inclusion proof. Added required `eventId`, inclusion proof fields and the source tree size for consistency verification.
3. Mutation responses did not distinguish a committed directory/root change from a change whose independent transparency evidence was still pending. Added explicit `transparencyState` to identity, directory and root-history records, and HTTP 202 responses for committed-but-not-yet-witnessed genesis, enrollment, directory update and root rotation. Clients must not treat pending/unavailable evidence as peer-verified.
4. Added `.github/workflows/f01-openapi-contract.yml` using pinned Redocly CLI 1.34.5. Updated the exact-SHA acceptance gate so it waits for this workflow whenever the OpenAPI contract or its validator changes.

## Validation

- First validator run on the prior contract revision, exact SHA `abac07f9348872b9f7f3b7b8b8d1743e37da227c`: PASS. Redocly reported the OpenAPI document valid with one non-blocking warning that the Info object has no license field. No project license was invented to silence the warning.
- After contract hardening, validation was queued for exact SHA `ecfd6ca107c5889141b964526216f538312a26d4`; that revision was superseded by the acceptance-gate update.
- Latest PR head at report preparation: `e48a4a72734a128efa816cee44b3dac7f383f0f7`. Exact-SHA OpenAPI, integrity and acceptance checks were queued/in progress; do not treat them as passed until final results are recorded.
- GitHub Actions runner performed validation. No local clone, local Git, build or test was used.

## Boundaries and remaining blockers

- This stage changes design contracts and CI only. No Engine B route, SQL DDL, migration 0048, store, native key provider, crypto algorithm, wire codec or runtime behavior was implemented.
- The new peer root-history and inclusion-proof contracts still require independent protocol review and implementation-level threat analysis.
- Signature suite, canonical encoding, recovery derivation, certificate and rotation serialization, witness registry/quorum and platform hardware floor remain unresolved.
- No independent AIRK/RAK review has been received. No WBS progress increase or media activation is claimed.
- PR #304 remains Draft/open/unmerged; `main` is unchanged.
