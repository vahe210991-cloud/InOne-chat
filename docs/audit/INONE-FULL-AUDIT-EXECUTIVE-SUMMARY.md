# InOne full-audit executive summary

Audit INONE-FULL-PROJECT-INVENTORY-001. Date 2026-12-24. Repository vahe210991-cloud/InOne-chat. main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. Branch audit/inone-full-project-inventory-2026-12-24. State PARTIAL / NOT COMPLETE.

## Snapshot

- Git tree 1,958 entries.
- Flutter source 209 Dart files.
- Approved UI 92 widget classes; interaction registry 41 records / 181 actions; its base SHA is stale relative to main.
- Backend Engine B 514 files, 52 SQL migrations and 145 Node test files.
- API contract 90 references; source scan 75 literal method/path branches plus dynamic routes.
- GitHub 56 open PRs (31 Draft, 21 Dependabot) and 306 branches.
- Current-main CI: 6 PASS, 1 cancelled/failure, 1 IN PROGRESS.

## Security findings

P0: 0 confirmed. P1: 1 release/security-gate conflict (native MLS default true against false-until-accepted mandate). P2: 0 confirmed. This is not a clean security certification; most threat classes remain NOT_AUDITED.

## Curated feature status counts

- AUTOMATED_TESTED: 13
- BLOCKED: 6
- IMPLEMENTED_UNVERIFIED: 10
- INTEGRATED: 7
- NOT_STARTED: 2
- NOT_AUDITED: 4
- PLANNED: 8
- IN_PROGRESS: 2

Counts describe the 52 curated feature rows in the master inventory, not a percentage or a claim that all possible product subfeatures were discovered.

## Release decision

Beta 1.0 NOT ACCEPTED. Beta 2.0 remains within approved preliminary WBS. Approved baseline unchanged: Beta 1.0 42% implementation / 31% verification; Beta 2.0 2% / 0%.

## Five most important next tasks

1. Resolve native MLS default/release-gate mismatch with owner/security approval.
2. Complete iOS and FRB iOS simulator/device checks on one exact SHA.
3. Regenerate exact-main interaction coverage and trace all 92 screens to navigation, API and backend receipt.
4. Complete physical two-device MLS, device revocation and local/organization purge acceptance.
5. Close Beta 1.0 product gaps: first-contact Accept/Block, Calls WebRTC/device identity, Feed media gates and provider authentication.

## NOT_AUDITED / incomplete

Complete 92-screen runtime/navigation; per-endpoint IDOR/ACL matrix; external crypto review and live pen test; physical Android/iOS MLS/recovery/purge/calls; production backup/restore and deployment; all branch ages and PR patch supersession; desktop/web runtime; required branch protection details (API 403). These gaps prevent audit completion.

No production code, API, schema, migration, CI rule, branch protection, PR or branch lifecycle was changed.


## Draft PR

Published as [Draft PR #352](https://github.com/vahe210991-cloud/InOne-chat/pull/352). It remains open and unmerged for owner review.
