# InOne CI and quality report

Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. 21 workflow YAML files exist.

## Exact-main push snapshot

All 8 queried runs were requested by exact commit SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4; each head SHA was confirmed.

| Workflow | Run ID | Result |
|---|---:|---|
| Backend Docker Compose runtime acceptance | 51510717270 | PASS |
| OpenMLS client validation | 51510717335 | PASS |
| Dev Container Compose runtime validation | 51510717295 | PASS |
| Email delivery and PostgreSQL validation | 51510717317 | PASS |
| Validate recovered InOne P0 source | 51510717300 | PASS |
| Flutter mobile validation | 51510717426 | PASS |
| Flutter iOS validation | 51510717352 | FAIL workflow; only job CANCELLED |
| OpenMLS Flutter Rust Bridge generation | 51510717375 | IN PROGRESS at snapshot |

Snapshot: 6 PASS, 1 workflow failure/cancelled job, 1 IN PROGRESS. Do not call the iOS job a compiler failure: its job conclusion is cancelled and no compiler diagnostic was produced. FRB Linux generation job passed; iOS simulator compile was running and device compile pending.

## Workflow definitions

| Path | Exact-main push result |
|---|---|
| .github/workflows/backend-compose-acceptance.yml | PASS #51510717270 |
| .github/workflows/contact-card-auth-validation.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/contact-card-flutter-package.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/contact-card-integration-preflight.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/devcontainer-runtime.yml | PASS #51510717295 |
| .github/workflows/email-delivery-validation.yml | PASS #51510717317 |
| .github/workflows/feed-worker-cgroup-acceptance.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/flutter-ios-validation.yml | FAIL workflow; job CANCELLED #51510717352 |
| .github/workflows/flutter-mobile.yml | PASS #51510717426 |
| .github/workflows/import-approved-screens.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/inone-acceptance.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/ios-runner-capacity-diagnostic.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/mls-native-validation.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/openmls-092-sqlcipher-compat-prototype.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/openmls-client.yml | PASS #51510717335 |
| .github/workflows/openmls-frb-codegen.yml | IN PROGRESS #51510717375 |
| .github/workflows/openmls-legacy-migration-compat.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/openmls-sqlcipher-compat-prototype.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/organization-purge-p0.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/repository-change-integrity.yml | NOT RUN on exact-main push snapshot |
| .github/workflows/validate-published-p0.yml | PASS #51510717300 |

## Platform quality matrix

| Area | Evidence | Status |
|---|---|---|
| Flutter Android analysis/tests | Flutter mobile run success | AUTOMATED_TESTED |
| Android native build/Keystore smoke | Flutter mobile workflow success | AUTOMATED_TESTED in CI |
| Flutter iOS | Current run cancelled | BLOCKED / NOT VERIFIED |
| Rust/OpenMLS client | OpenMLS client run success | AUTOMATED_TESTED |
| FRB deterministic generation | Linux generation job success | AUTOMATED_TESTED |
| FRB iOS simulator/device | Simulator in progress, device pending | IN_PROGRESS |
| Backend/Node tests | Engine tests included in main workflows | AUTOMATED_TESTED |
| PostgreSQL integration | Email/Postgres and backend runtime runs pass | AUTOMATED_TESTED |
| Docker Compose runtime | Backend Compose run passes | RUNTIME_VERIFIED in CI harness only |
| Dev Container runtime | Devcontainer run passes | RUNTIME_VERIFIED in CI harness only |
| Physical multi-device MLS/calls | No evidence in these runs | NOT RUN |
| Desktop/web runtime | No exact-main run | NOT RUN |
| Security scanning/CodeQL/secret scan | Not established by this snapshot | NOT_AUDITED |

## Branch protection

Main is marked protected in branch listing. Direct protection-detail API returned 403 Resource not accessible by integration. Required status-check names, strictness, review rules and bypass permissions are NOT_AUDITED. A green push workflow does not prove required-check configuration.

No InOne exact-SHA acceptance gate run was present among the 8 main push runs. The remaining 13 workflow definitions had no run in this queried push snapshot; some are path/dispatch gated, so this means NOT RUN, not failure.
