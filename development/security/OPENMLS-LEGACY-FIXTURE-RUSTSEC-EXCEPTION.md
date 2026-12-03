# OpenMLS 0.8.1 legacy fixture RustSec exception

**Scope:** `development/openmls-legacy-fixture/Cargo.lock` only.

The fixture generator is an unpublished CI-only tool (`publish = false`) used to create a synthetic SQLCipher database in the historical OpenMLS 0.8.1 format. Its dependency graph is intentionally historical so the migration test exercises a real legacy storage format. It is not linked into the InOne application or shipped to users.

The 2026-12-03 RustSec report found the following 10 advisories in this generator's historical dependency graph. The exact advisory/package/version triples are recorded in `.github/security/openmls-legacy-fixture-rustsec-allowlist.json`.

This is a narrowly scoped risk acceptance for a test fixture, **not a claim that those upstream crates are fixed**. The CI audit still runs against this lockfile and fails closed if the report contains any additional or changed advisory. Every other tracked Cargo lockfile remains fully blocking and receives no exception.

Do not copy this exception to production manifests or lockfiles. Reassess it by **2027-01-03**, or earlier if the legacy fixture can be regenerated with patched dependencies while preserving OpenMLS 0.8.1 migration compatibility.
