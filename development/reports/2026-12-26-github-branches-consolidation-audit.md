# GitHub branches and Pull Requests consolidation audit

**Audit date:** 2026-12-26  
**Repository:** [vahe210991-cloud/InOne-chat](https://github.com/vahe210991-cloud/InOne-chat)  
**Working branch:** `maintenance/branch-pr-consolidation-2026-12-26`  
**Base main SHA at audit start:** `22629af8746bb136421630038a3cb88bea955d6e`  
**Working branch created from:** same SHA above.  
**Scope:** GitHub API inventory. No local checkout used. No direct writes to `main`.

## Executive inventory

- Branch refs returned across paginated GitHub listing: **309** (includes `main` and the newly created maintenance branch).
- Open PRs: **58**.
- Closed PRs visible in the first three pages: **264**. Pagination beyond page 3 must be checked if page 3 is full.
- Main HEAD: `22629af8746bb136421630038a3cb88bea955d6e`.
- Working branch created successfully from this exact main SHA.
- CI on main exact SHA at inventory time: backend Docker Compose runtime acceptance **success**; Dev Container Compose runtime validation **success**; recovered P0 source validation **success**; Email/PostgreSQL validation **success**; Flutter iOS **queued**; Flutter mobile **in progress**; OpenMLS FRB generation **in progress**. These are not yet a complete final-main green gate.

## Method and evidence limits

This is an initial evidence-based inventory, not a final delete/merge authorization. Every branch SHA is recorded below. The listing endpoint does not return commit dates, ahead/behind counts, diffs or workflow results. Those must be obtained per SHA before classifying a branch as duplicate/obsolete or deleting it. A branch without an open PR is not automatically unnecessary. Closed PRs are not necessarily merged. Open PR presence does not establish that its implementation is complete.

## Branch inventory

| Branch | Last listed SHA | Protection | Open PR relation |
|---|---|---|---|
| `architecture/product-and-platform-blueprint-2026-11-13` | `05bc226526d9c984b6ccb2b9f44dbad8459dcd6e` | not protected | open PR |
| `artifacts/p0-bundles` | `b7695aac67d7bcfb8f3fff09e076adbcf2258331` | not protected | no open PR |
| `audit/account-organization-profiles-beta1-main-7d34b99-20261126` | `89252ee440d194284b3641f1733dff588c4ed749` | not protected | no open PR |
| `audit/behavioral-coverage-181-actions-2026-12-26` | `dd0003401f265d1a28039c105d2a3ea4403a5b4b` | not protected | open PR |
| `audit/beta1-beta2-full-audit-2026-11-09` | `acc0f65d133d370c197e0135a1e9376838f1422e` | not protected | open PR |
| `audit/beta1-g1-native-ui-2026-11-18` | `d658659deb8b28daaf7b29900fc5b4e73e7cf6c6` | not protected | no open PR |
| `audit/beta1-org-purge-p0-1-4-2026-11-30` | `25a1eb1750946990d2db264109db147f11ab64d8` | not protected | no open PR |
| `audit/beta2-identity-compatibility-2026-11-25` | `7fbe98daf3a49a8023d13f9e7fc68a5a183ef958` | not protected | open PR |
| `audit/calls-gate0-source-audit-2026-12-01` | `955db061b20d171a439771a8855c41b7548e63cf` | not protected | open PR |
| `audit/calls-post-merge-architecture-2026-12-09` | `1ad3734acec15d84bac26b1e08a7a7cf54305280` | not protected | no open PR |
| `audit/chat-groups-beta1-main-216c6d9-20261126` | `d083f0175a9684737091f05239be93321fec5039` | not protected | open PR |
| `audit/feed-profile-beta1-main-216c6d9-20261126` | `f539d38212bd1add9d811c3821575a3e3a000d88` | not protected | no open PR |
| `audit/independent-project-audit-2026-12-09` | `ea267b29d4b5cb24c55270c894e7cf0ed99e94e0` | not protected | open PR |
| `audit/inone-ci-coverage-overlap-2026-12-25` | `9847a6137251d3cc149ecdd017d26e855ed5272c` | not protected | no open PR |
| `audit/inone-full-project-inventory-2026-12-24` | `98704aec8dca3f755f588c9817fca1f5b3d771c8` | not protected | open PR |
| `audit/inone-functionality-catalog-2026-12-11` | `bedb7fd3c3bfcb012610035b95cbd16d53b31fab` | not protected | no open PR |
| `audit/onebot-stickybot-contract-readiness-2026-11-16` | `2dcf18eb1ca3eabebb6b19474f7d34e7961d84d7` | not protected | open PR |
| `audit/org-revocation-local-erasure-2026-12-08` | `2619fc9d9a4310e081d183c18066782c393b5317` | not protected | open PR |
| `audit/p2-push-profile-2026-11-20` | `0cba8a1661c68709e44e3dcca917b27dd9867141` | not protected | no open PR |
| `audit/stage-3-api-backend-2026-11-11` | `87c3dc1e9d8d397a54a7f1427f8a6bc544b6ba91` | not protected | no open PR |
| `automation/daily-audit-2026-11-09-1303` | `7f51c0cdd3ce83f5cb77ab00d9d991d7b949d6f1` | not protected | open PR |
| `backup/pr118-pre-main-sync-2026-11-21` | `9f18fc822213ab9d1b3b7df1eebe381757419a8d` | not protected | no open PR |
| `backup/pr-87-pre-main-sync-2026-11-22` | `eab331fa4efb36cc1f69e8f11ce0c4436fe4fee1` | not protected | no open PR |
| `calls/f01-call-idempotency-db-tests-2026-12-20` | `16be586795171335600845d43e67664c261a4c0c` | not protected | no open PR |
| `calls/f01-consolidated-architecture-and-tests-2026-12-21` | `d6bce3b47e5fcccf2574972f8f0091ee90f3cfd0` | not protected | no open PR |
| `calls/f01-existing-device-controls-tests-2026-12-20` | `5a09ccfa19ad7edfe0c7483016d2d81b7af2e7c7` | not protected | no open PR |
| `calls/f01-idempotency-current-main-2026-12-20` | `cf0bf4e0f5704f70d4460a0b885138f94beb0a94` | not protected | no open PR |
| `calls/f01-security-acceptance-matrix-2026-12-20` | `61e53e8595f2580fd3797a8a4e9ff21770bd778c` | not protected | no open PR |
| `calls/sdk-compatibility-spike-2026-12-19` | `0af6713e07b142e318fbcde0c707b18ddb962541` | not protected | no open PR |
| `chore/backend-single-source-2026-12-13` | `809fb5d1edfae72e5d10979cf66be27b4c1dd68d` | not protected | no open PR |
| `chore/ci-infrastructure-hardening-2026-11` | `a88533d96e661b4319f4fe4057a5869bfeea017f` | not protected | no open PR |
| `chore/codespaces-postgres18-current-engine-2026-11-20` | `ec0769861da8643129db9553e9534dedd7aa2cb0` | not protected | no open PR |
| `chore/feed-ui-source-drop-2026-12-12` | `79d415985600925ce3c201d3ba83b9b8609505be` | not protected | no open PR |
| `chore/github-actions-dependency-batch` | `09668d7bb1ab0c231bcc9e21e52c6e42d1f520bf` | not protected | no open PR |
| `chore/legacy-client-message-pending-audit-2026-11-20` | `9c1bc875abd1e65d83cfb3011fe6d0223bbcfcc2` | not protected | no open PR |
| `ci/contact-card-preflight-2026-12-10` | `1764218b8ec0c1e3bb1d1ac2ca04453413a5634c` | not protected | no open PR |
| `ci/g2-exact-head-validation-2026-11-18` | `ff0325b20a44dc8e5f96213eea28f259ffdad417` | not protected | no open PR |
| `ci/g2-mls-validation-2026-11-20` | `c3b04a656ce81c8b5304d739a6a9cd03a242b3c3` | not protected | no open PR |
| `ci/g2-pr128-exact-sha-2026-11-22` | `6470e4f4ff13e9e8e42457ccf52f8e86c911c5f7` | not protected | no open PR |
| `ci/inone-engine-validation-2026-11-07` | `e9bbe3ee44077aef9d11cf8804f6c760c727a89e` | not protected | no open PR |
| `ci/p1-complete-validation-artifacts-2026-11-19` | `af347004cad2165cf61c2b97396da6d623971bb5` | not protected | no open PR |
| `ci/verify-mls-fixes-2026-11-23` | `86cf08e3241e65086894697711882129fe4f556a` | not protected | no open PR |
| `ci/verify-mls-fixes-final-2026-11-23` | `69ba6adc66f6f5937c0568eb13c33da81e5ca085` | not protected | no open PR |
| `ci/verify-mls-processed-owner-9631909` | `9631909db8dfeeca61286a8797f65de9b6d76391` | not protected | no open PR |
| `cleanup/remove-duplicate-archive-readme-2026-11-11` | `a69ee05b288ff2e0270bcccdc8f6497c8539d17c` | not protected | no open PR |
| `cto/inone-audit-2026-11-08` | `a07815227ecf004628f5b3b94154a4f16de8d1bd` | not protected | no open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-0.9.4` | `994181e243abb0b1b6a2e9aca3e53b652a4c4c77` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-gcm-0.11.1` | `5af6543af84545315ab8d6e43db4ba276a6686f5` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/base64-0.23.1` | `ce0efe4f2221831f2908a9845800cd7ffd7c7bac` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ghash-0.6.0` | `8e2f13b2c43a0973a3943ae920de718e921255ce` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/rusqlite-0.43.0` | `ec43e87d2dc3f34cc4490321a08bc597982c6e21` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/serde-1.0.230` | `c5cad474d263bb51c289ff630836bac5e42f7593` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.3` | `7b5f0e7572c570f195c963b791f2a8be003b59c0` | not protected | open PR |
| `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.6.0` | `9ffe1b005629f073a7c5c3afc68e8d99a25aade4` | not protected | open PR |
| `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/base64-0.23.1` | `e7f827137aaa8dbd2064438e4c34dad4213fc320` | not protected | no open PR |
| `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/ureq-3.5.2` | `5021cbd4828e0edacef4f60ace813cba4bc5677d` | not protected | no open PR |
| `dependabot/cargo/mobile/rust/android-native-keyring-store-2.0.0` | `2c6827ca86235ae6d2f842c91297d461b41d4cab` | not protected | open PR |
| `dependabot/cargo/mobile/rust/base64-0.23.1` | `dac8982a9d3bf75a9a083f2a84fd0bbf4857583b` | not protected | open PR |
| `dependabot/cargo/mobile/rust/getrandom-0.4.3` | `de58243f928801a22e1fa9f4c29bbe0a744e8421` | not protected | open PR |
| `dependabot/cargo/mobile/rust/jni-0.22.5` | `c77aa03eb5444409c54993e5a68ad1b736e27fc8` | not protected | open PR |
| `dependabot/cargo/mobile/rust/rusqlite-0.43.0` | `2009f75659388b9f81e314ddd815302c17325d5b` | not protected | open PR |
| `dependabot/cargo/mobile/rust/serde-1.0.230` | `c038f78531430cf8523e1628dc0971fd6ec99220` | not protected | open PR |
| `dependabot/cargo/mobile/rust/sha2-0.11.3` | `8899bbce7cf279ca507dc0b17be7639bcf9c2a4b` | not protected | open PR |
| `dependabot/docker/inone-development-archive-0.6.0/engine/node-25-alpine` | `17ae6552720d6402d059f27f2f248f707ecc78c9` | not protected | no open PR |
| `dependabot/docker/inone-engine-poc-0.6.0/node-25-alpine` | `20e3197a37d2158842b587a25f1e7022801eae4a` | not protected | no open PR |
| `dependabot/github_actions/actions/download-artifact-8.0.2` | `5fba73147ff656fe96c45a08d031b63902f0140d` | not protected | no open PR |
| `dependabot/github_actions/actions/github-script-9.0.0` | `b3f5c11618753d2dcdda550fa8fe6a2cef79cf42` | not protected | no open PR |
| `dependabot/github_actions/actions/setup-node-7` | `6239151b13e99dbe768df97bcd8cf62c43a06929` | not protected | no open PR |
| `dependabot/github_actions/actions/upload-artifact-7.0.2` | `10742617593aa09dfcb419b2514e9ecc2f34ddb4` | not protected | no open PR |
| `dependabot/github_actions/anchore/sbom-action-0.24.4` | `4bd9b9533f52c878acd4f43c0de30365abbca6ac` | not protected | no open PR |
| `dependabot/github_actions/subosito/flutter-action-2.24.0` | `e1cb6b07475b32b2812983239d51c7b84cd600ca` | not protected | open PR |
| `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/firebase-admin-14.7.0` | `299f9368327c33424604fb2c876b3a71b7e70801` | not protected | open PR |
| `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.3.1` | `307e9cd5da051315b729a4c0833c2f9d21f8f37b` | not protected | open PR |
| `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.5.0` | `a7519368efbd965cfeae3043661658cb1611e24d` | not protected | open PR |
| `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.5.1` | `af23dab1b626695433b99764ccc96b834ede5b7e` | not protected | open PR |
| `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/ts-mls-2.0.0` | `eb43860a655b78294627b93452051d4f9bb9632c` | not protected | open PR |
| `development` | `9b2352235569484cf2e82e38167497dcf6de355d` | not protected | no open PR |
| `docs/always-visible-testable-ui-2026-12-18` | `77ae1673a02552eba052979b0d96c4c72fba9233` | not protected | no open PR |
| `docs/architecture-ai-agent-checks-policy-2026-11-27` | `907eb428210340a02dad315fb1fbf2a15ebea22a` | not protected | open PR |
| `docs/beta1-email-delivery-stage-report-2026-11-18` | `c7ed9f675318eb86c6ce6b8804af076c30645e05` | not protected | no open PR |
| `docs/beta1-email-delivery-stage-report-integration-2026-11-18` | `9494fba3980c832f3e63b3b70263688af5d4a8cc` | not protected | no open PR |
| `docs/beta1-full-readiness-checklist-2026-11-18` | `a65c99f547221c8e56bcb9687aed19698f18a2f9` | not protected | open PR |
| `docs/beta1-system-audit-ui-gap-plan-2026-11-12` | `235347012fd95844cac3d6f98f081143498d8880` | not protected | no open PR |
| `docs/bots-stickers-platform-2026-11-16` | `7044d39ff5a48ff7285453dac5100660e5accb9e` | not protected | open PR |
| `docs/calls-architecture-v2-2026-12-09` | `618ff915d25d49f8f4dea91c60efaaa901362f76` | not protected | no open PR |
| `docs/calls-beta1-wbs-identity-control-2026-12-03` | `180f364739183543aa79acb73a9968904d18e103` | not protected | no open PR |
| `docs/contact-card-main-sync-audit-2026-12-10` | `274f23db4e9eee707d4688cc0f833cd444b86efc` | not protected | no open PR |
| `docs/dev-report-2026-11-09-0809` | `95790e2c2e5f5c74cf50381364174023c7f34c85` | not protected | open PR |
| `docs/development-environment-2026-11-13` | `ae2a39f30138080df3a52e7664c70c621b80e568` | not protected | no open PR |
| `docs/feed-beta1-owner-scope-decision-2026-12-09` | `0fa0af26e2403f36e7adc6d9fadbf77397db5bf7` | not protected | no open PR |
| `docs/feed-beta1-scope-approval-20261126` | `3b83a5884273b5eb25b03c951890fece49ba433f` | not protected | open PR |
| `docs/feed-beta1-wbs-addendum-v1-2026-12-09` | `df0eca909d57810c40c1068607d563341d5f241d` | not protected | no open PR |
| `docs/feed-comments-likes-api-contract-2026-12-23` | `ca42e2b58875a4be6f9cff2ba4a8f8d82bb09bf0` | not protected | open PR |
| `docs/feed-integration-audit-2026-12-12` | `00b81961f22a9a4163e47b6fd21c0e2e8943e37a` | not protected | no open PR |
| `docs/feed-integration-closeout-2026-12-13` | `0f7a6e5d348bd2ec3557ddfaf890432a226d08e6` | not protected | no open PR |
| `docs/feed-social-decisions-2026-12-15` | `545b4beb2dd982f6fac7c0ad2a5214960eaaa623` | not protected | no open PR |
| `docs/flutter-screen-handoff-claude` | `8d7128957d8c1120e7c32cd5e04dc703ab300ce8` | not protected | no open PR |
| `docs/g1-native-ui-closeout-2026-11-18` | `a87c2617e9dfa40fe6c1cea0536d442c0987a027` | not protected | no open PR |
| `docs/github-app-only-workflow-2026-12-14` | `894110e9eb51bcd7cae2b78717ab8ad4b6e0a0f2` | not protected | no open PR |
| `docs/inone-architecture-skeleton-2026-11-18` | `43181f2d356e45538cd39e306cc92ea205138e6c` | not protected | no open PR |
| `docs/inone-identity-design-localization` | `26940241fc84e1a013d717d9a9a883bf5dbe2741` | not protected | no open PR |
| `docs/live-branch-inventory-2026-12-11` | `5c432e347407df9f37aa288f49327561180ddb46` | not protected | open PR |
| `docs/mandatory-ai-agent-protocol-2026-11-09` | `84ab61e924fea2d5126142fa26fbe71fe9a78a7c` | not protected | open PR |
| `docs/monetization-growth-strategy-2026-11-25` | `643912f45e438898ee1dc278c6f3b8baccf223b8` | not protected | no open PR |
| `docs/native-cleanup-status-reconciliation-2026-12-12` | `b2f3920c26f20d9f8c22204d82070d4eb17aa8bc` | not protected | no open PR |
| `docs/native-mls-main-ci-acceptance-2026-12-09` | `f77bb8a47e41d9e784a9890dac65ad7e1226d65d` | not protected | open PR |
| `docs/repository-branch-map-2026-11-18` | `b57a298239ee0bbc68d5230016cb2879f2a2acde` | not protected | no open PR |
| `docs/revoked-device-purge-recovery-design-2026-12-09` | `39c3c2a7419d64e294def99a2646854acda8b881` | not protected | no open PR |
| `docs/stage-4-native-mls-triage-2026-11-11` | `211ff4800311149117be3bc27fb1548bd6688ec6` | not protected | no open PR |
| `engine-poc` | `9b2352235569484cf2e82e38167497dcf6de355d` | not protected | no open PR |
| `feat/approved-org-members-roles-adapter` | `84cfde7d3dc892ace1610b72e455d05b4a80c553` | not protected | no open PR |
| `feat/auth-screen-backend-wiring-beta1-2026-11-26` | `6498d20c0020061ffcbc622ab7a988c604f262f7` | not protected | no open PR |
| `feat/auth-senior-backend-implementation-2026-11-26` | `c78927833dded9c2bd373c2f306d9eac61a7e4aa` | not protected | no open PR |
| `feat/beta1-approved-html-webview` | `20ac56b07b16f5e6fe9be81730398b37a6d8cfc9` | not protected | no open PR |
| `feat/beta1-backend-api-foundation` | `49d0ee43295615c71bba9dabf878f40cf4d4c3b4` | not protected | no open PR |
| `feat/beta1-chat-room-list-data` | `204893ebb9421f9b9ad8b1beb607165727ff254e` | not protected | no open PR |
| `feat/beta1-full-screen-api-harness` | `645bc579857d87fb5ac21d983fa189a4f330d87e` | not protected | no open PR |
| `feat/beta1-g2-mls-audit-2026-11-18` | `7133d9b3304d037ac1038a1ce0db5aa25b62c4e0` | not protected | no open PR |
| `feat/beta1-g2-org-admin-requests-2026-11-18` | `eab331fa4efb36cc1f69e8f11ce0c4436fe4fee1` | not protected | no open PR |
| `feat/beta1-native-dart-ui-g1-2026-11-18` | `dde4de9922a328c9016ad34e3e770cc234b50b45` | not protected | no open PR |
| `feat/beta1-six-missing-flows-2026-12-15` | `7f754db839518192ec3b8b251bafc1a822523c32` | not protected | open PR |
| `feat/beta1-ui-source-integration` | `fdd39d66ce05b1f598d57a928b705344e1963a27` | not protected | no open PR |
| `feat/branding-inone-app-icon-2026-11-26` | `b0bf3d91943e08003e2adcf9ab5a2cfb440e577f` | not protected | no open PR |
| `feat/branding-inone-icon-main-integration-2026-11-29` | `af7f6f5bf460caf1d372a5f4be4208d314ac6578` | not protected | no open PR |
| `feat/canonical-mls-g2-reconciliation-2026-11-21` | `32b94020d94660413aa16175880676de7745b174` | not protected | no open PR |
| `feat/claude-ui-beta1-integration` | `f522908e16c0a97bd5a988913196d9c63fa52340` | not protected | no open PR |
| `feat/connect-contact-card-screens` | `251c3826a5ba6e6fe950c665620ceb7ae03c19de` | not protected | no open PR |
| `feat/direct-conversation-backend-foundation-2026-12-09` | `c5466d64f69a0c57631bccf08059c705017aabd3` | not protected | no open PR |
| `feat/direct-conversation-native-capability-stage2-2026-12-09` | `aab2f9d380c877aa9df0af19905d83d6f95c7c83` | not protected | open PR |
| `feat/feed-comments-beta1-2026-12-22-v2` | `766a111ffe170b86f158b3a2b89d45125f88d1c4` | not protected | open PR |
| `feat/feed-comments-beta1-2026-12-22` | `7d4ca14fcb69132dc2fa86edb597709218cf7000` | not protected | no open PR |
| `feat/feed-domain-foundation-beta1-main-7d34b99-20261127` | `782645e9ead8837a3a3f7e7ff327dd0cb7aff69a` | not protected | no open PR |
| `feat/feed-encrypted-quarantine-api-integration-main-2026-12-22` | `c10df5e404a79fa87a0a95a4a2aeda8b3a5ee692` | not protected | no open PR |
| `feat/feed-encrypted-quarantine-api-integration-v2-2026-12-22` | `9a891bb3ae23e703435c1dc53d2106818a22c734` | not protected | no open PR |
| `feat/feed-upload-worker-e2e-acceptance-2026-12-22` | `2759069950d0086a1a01559e8a58703acf7dcf2a` | not protected | no open PR |
| `feat/flutter-ui-dart-migration-2026-11-14` | `54313a6672d951f002fa17c919e37b04e6f9eedc` | not protected | no open PR |
| `feat/import-all-92-approved-screens` | `de4832c00147ecc6800c4d1186b1522905a21f66` | not protected | no open PR |
| `feat/inone-phone-web-preview` | `47813bef486fce42531c0e84feccad89933d5d09` | not protected | open PR |
| `feat/issue-114-canonical-engine-b-ffi-2026-11-21` | `3984a222e50588038258064630cec2580d77c684` | not protected | no open PR |
| `feat/issue-114-engine-b-session-resume-2026-11-21` | `07cf74e3ae6b5f1dba6fb59425c1498259757d52` | not protected | no open PR |
| `feat/mls-attachment-aead-core-2026-11-15` | `79c81ef8c753de9109bf874d52154c307b103488` | not protected | no open PR |
| `feat/mls-encrypted-attachment-flow-2026-11-15` | `01841ab332aae1274a4926128986885a3e1da2dc` | not protected | no open PR |
| `feat/mobile-authenticated-file-download-transport-2026-11-15` | `65da29d049f4be6d91264da4901e0a86c1fe0e8e` | not protected | no open PR |
| `feat/mobile-authenticated-file-download-transport-v2-2026-11-15` | `019d1cad8484a140f6c6af5f02fd4abdda5da9cc` | not protected | no open PR |
| `feat/native-mls-persistent-ffi-2026-11-15` | `6460914ce198f658c528e95dccc467518b05c459` | not protected | no open PR |
| `feat/openmls-client-ci-baseline` | `7dcf8d3771b506582cf00cc2c5228838ff403da7` | not protected | no open PR |
| `feat/openmls-frb-bridge` | `bc0a2656fe63d5a5df15b3e02a0a4c0d1bcf8248` | not protected | no open PR |
| `feat/p2-push-repository-2026-11-20` | `4925123fd9aa420fbb1b872713cb349f6cda292d` | not protected | no open PR |
| `feat/recovery-confirmation-deep-links-2026-11-15` | `265fe5c069f55e78be199a914a34139123795854` | not protected | no open PR |
| `feat/ui-approval-webview-runtime-2026-11-09` | `7d356aa0b46d9e00a7b8391f657a08d173bc1764` | not protected | no open PR |
| `feature/a2-frb-contract-reconciliation-2026-11-20` | `cb154337de40fc03d9e90f39dd02fb2695e0673a` | not protected | no open PR |
| `feature/a2-frb-reconciliation-2026-11-19` | `083a4c92d1c07b3a724cb3c40a8c6c5ad0ff79ec` | not protected | open PR |
| `feature/beta1-contact-card-mobile-2026-11-27` | `7bc2166491949696ff2688b7878fdfb688a5d6f1` | not protected | no open PR |
| `feature/beta1-five-screens-isolated-2026-11-23` | `6ee1d570b07f52c1f632bb2757e86e64780eb09d` | not protected | no open PR |
| `feature/beta1-native-chats-screen-2026-11-12` | `cd98371c51333a9bf0058581dc4f512359922286` | not protected | no open PR |
| `feature/beta1-nonoverlap-profile-workspace-2026-11-23` | `0c87149ce8c5f49efa7dd0b97fb0b2e3f3cdbb67` | not protected | no open PR |
| `feature/beta1-org-picker-screen-2026-11-26` | `fe81bd08bd434ace6a65dcf79f05ccb9f31839ec` | not protected | no open PR |
| `feature/beta1-org-purge-p0-execution-2026-11-30` | `645a59b0902e67fc0e1fb0ee521f91b3be89ddb7` | not protected | no open PR |
| `feature/beta1-organization-picker-leave-main-2026-11-29` | `90ba96cfca2076ec2a08fc919de10f0b325918fb` | not protected | no open PR |
| `feature/beta1-profile-workspace-main-sync-2026-11-23` | `e961c7e8106ce243320419a13197af0edfc90033` | not protected | no open PR |
| `feature/beta1-screen-api-integration-2026-11-12` | `ed7d54754e658a257272722b1219b864c56b94d5` | not protected | no open PR |
| `feature/beta1-screen-backend-wiring-2026-11-23` | `984d9e2afa6734ac14269fdee6ad787df84b123b` | not protected | no open PR |
| `feature/contact-card-package-import-2026-12-02` | `d87e914dee276a31df6ad490c010fb3fac37f71f` | not protected | no open PR |
| `feature/contact-card-package-review-2026-12-01` | `227f6ee3473970506cfcced39c0a502ebf452219` | not protected | no open PR |
| `feature/email-delivery-service-2026-11-16-b1` | `1a21398a003e9dfe952ad2bef8ac7442c3194be3` | not protected | no open PR |
| `feature/email-delivery-service-2026-11-16` | `1df19a001acb5f8c4892471ca4eaa0696e02c54d` | not protected | no open PR |
| `feature/feed-native-screen-integration-2026-12-12` | `1ecbbdf594723b0bb93f4464a2799ffe5868fe61` | not protected | no open PR |
| `feature/firebase-native-platforms-2026-11-20` | `87c3ac1b4c35989721adffbbd785f98596cb75de` | not protected | no open PR |
| `feature/ios-unsigned-build-2026-11-22` | `bd160635fe98fa9435aecff0b3b49224758a08e1` | not protected | no open PR |
| `feature/p0-mls-crash-consistency-2026-11-20` | `d3a88cf15a35d7c24a03c793e92086633493b101` | not protected | no open PR |
| `feature/push-notifications-foundation-2026-11-21` | `25f6c4cbe37cf73a4bbb81104802c942dc48f66e` | not protected | no open PR |
| `feature/registration-email-live-smoke-2026-11-18` | `1b676a8c7ca86488e7b4dd32e009f3e43aff055a` | not protected | no open PR |
| `feature/stage-3-api-contracts-2026-11-11` | `28e9a94f3d2c7b86ed11d45ec2be92265ca0c635` | not protected | no open PR |
| `feature/stage-4-native-mls-runtime-2026-11-11` | `016ba75045412652d362fa8c94ee166bfa371c23` | not protected | no open PR |
| `feature/ui-dart-archive-stage1-2026-11-25` | `11e66827f02cf27277e41ed68de5e893280b2f2f` | not protected | open PR |
| `fix/a1-rust-ffi-concurrency-2026-11-19` | `7aa7e8b9c6e6c13ed5eb497b48732ece60407c5c` | not protected | no open PR |
| `fix/a2-temp-flutter-scaffold-and-ci-response-rule-2026-11-20` | `fb764cdab40364817b21febd633003adb3d46e7b` | not protected | no open PR |
| `fix/account-document-purge-retry-2026-12-08` | `151fb577b96ce1766232522f0c3ca1155b4cb120` | not protected | no open PR |
| `fix/android-keystore-runtime-smoke-2026-11-19` | `a1914689636403fcac91f84321773028bebdf24b` | not protected | no open PR |
| `fix/android-path-provider-jni-smoke-2026-11-19b` | `e353cc214622700ba0ef6ae89f12379c96efe2d0` | not protected | no open PR |
| `fix/android-path-provider-jni-smoke-2026-11-19c` | `2eb9978bff5d044d7c35b2ef1aed0a7c52695132` | not protected | no open PR |
| `fix/android-path-provider-jni-smoke-2026-11-19d` | `ce47f732cc4d7dd34a66e7d0b9e8be57c9da11a3` | not protected | no open PR |
| `fix/android-path-provider-jni-smoke-2026-11-19` | `a0f696cc757082a7db84483936595faedf2aeebf` | not protected | no open PR |
| `fix/api-error-disclosure-2026-11-16` | `aa1be7ef260e71750b1e469afe42d5e2436d870a` | not protected | no open PR |
| `fix/auth-pin-security-continuation-2026-12-04` | `f1e1d3d0e223982c6ae7d2de5a64bb7cacca365a` | not protected | no open PR |
| `fix/backend-backup-restore-verification-2026-11-21` | `69e534a2d1f6409fd7f24530af55d91b13f09255` | not protected | no open PR |
| `fix/backend-compose-runtime-acceptance-2026-11-21` | `7428648a05eb6955a063d500ed8ba58211103698` | not protected | no open PR |
| `fix/backend-files-restore-safety-2026-11-21` | `586d4ecb807e6efe2ab729693f3071a349a9df13` | not protected | no open PR |
| `fix/backend-revocable-file-downloads-2026-11-15` | `ecded3e8bcc549a5b5e95e15bad587ecbdd289f2` | not protected | no open PR |
| `fix/beta1-g2-device-bound-file-download-2026-11-18` | `ce0aef4582f6d8caa95b4e5328fe48aaf82ebc4c` | not protected | open PR |
| `fix/beta1-g2-document-lifecycle-auth-2026-11-19` | `8cfcf47c644067814e061cb1e6f3a37fcb5a0498` | not protected | open PR |
| `fix/beta1-p0-backend-2026-11-19` | `39a3d7ee92ed788980846f5c188af954c9d368ef` | not protected | no open PR |
| `fix/beta1-pretest-readiness-2026-11-16` | `273253f7eccb29087a17a85dc634f57ad1570eb5` | not protected | no open PR |
| `fix/beta1-test-readiness-2026-11-16b` | `a818fc1e8de8098c075b1031b5c77529fa2df917` | not protected | no open PR |
| `fix/beta1-test-readiness-2026-11-16` | `4b1bc7c282db6b0278aabf0621506dce06182dba` | not protected | no open PR |
| `fix/canonical-backend-identity-2026-11-21` | `fb3716da5bd9a5734964f9cd8d54c64d39231e7b` | not protected | no open PR |
| `fix/ci-pr-concurrency-2026-12-09` | `de80a3cc30aee7cb5ee13bb02f39ddfde8c5d8df` | not protected | no open PR |
| `fix/ci-readonly-rust-format-2026-11-16` | `2aaf8e33f4d00b1fa95c0deb857ac40f3300b2a2` | not protected | no open PR |
| `fix/cleanup-key-email-stepup-allowlist-2026-12-11` | `32998c1e2251adebb46e3872748649831df8111c` | not protected | no open PR |
| `fix/email-ci-server-regex-2026-11-17` | `624dfa4489eb6aafec16c7a3320523e74a0ad44b` | not protected | no open PR |
| `fix/email-delivery-shutdown-and-key-hardening-2026-11-17` | `6d48b3a62664ec9a2dcd332d8ce25858fe754cd7` | not protected | no open PR |
| `fix/email-delivery-test-readiness-2026-11-17` | `b0f0e66e61d006bf5ec33581b093ed676a397f54` | not protected | no open PR |
| `fix/email-outbox-key-canonicalization-2026-11-17` | `09d1e86141a4256258315bd8613987344b7a3e35` | not protected | no open PR |
| `fix/email-outbox-lease-renewal-2026-11-16` | `d3e17b995025535a6db23d580651d17ac7425790` | not protected | no open PR |
| `fix/feed-docker-cli-close-confirmation-2026-12-13` | `b95e6fe719b2f3f3cb65bd4b5fcde04126348659` | not protected | no open PR |
| `fix/feed-patch-integration` | `db6e472a004a5209a4c4d0dd3d7b17744e4b5089` | not protected | no open PR |
| `fix/g2-mls-ffi-hardening-2026-11-19` | `074e76014f33f46085d46cad93007a0fbc849215` | not protected | no open PR |
| `fix/issue-1-acceptance-evidence-2026-11-20` | `27927ad1ed9b2a0c7792d72d79c119dd2aeaadc8` | not protected | open PR |
| `fix/issue-1-inbox-boundaries-main-2026-11-20` | `9cc1519c1f37a3dc9da5218398b66e51ce66e935` | not protected | no open PR |
| `fix/issue-1-inbox-write-boundaries-2026-11-20` | `ece97565e76bb6edb531aeebda197ac7bd4f94b2` | not protected | no open PR |
| `fix/mls-a1-ffi-path-validation-2026-11-19` | `563b02da52bd7512240d16fa72886dbab5c87238` | not protected | no open PR |
| `fix/mls-welcome-storage-scope-2026-12-04` | `5a855838ef0dd727fdc74459c4f74a71da0b1aaa` | not protected | no open PR |
| `fix/openmls-client-fixture-2026-12-13` | `f206f5dac4c6b32a2e12048065a03ad72035c53d` | not protected | no open PR |
| `fix/p1-canonical-mls-utf8-inbox-2026-11-19` | `d9c0fb3e628829d17f055e782bde63f555548724` | not protected | no open PR |
| `fix/p1-mls-access-error-regressions-2026-11-19` | `7880a860fed33b56fc1ef81c94db931908157af5` | not protected | no open PR |
| `fix/p1-mls-resilience-tests-2026-11-19` | `c6b4845310d488cc08843e3343488044edb06fa0` | not protected | no open PR |
| `fix/profile-sec-mls-membership-revocation-2026-11-26` | `e13bc51b95f90acc4dbd8f4023fe2b9239b71aa8` | not protected | no open PR |
| `fix/purge-catalog-finalization-2026-12-08` | `c7111f1abd370156b5f81dd80868026592b80d99` | not protected | no open PR |
| `fix/reconcile-pr-116-117-after-119-2026-11-22` | `bfeb4e1080f1ef761fb86489c2faedbc83ed07e6` | not protected | no open PR |
| `fix/revoked-device-cleanup-auth-2026-12-09` | `2862b7b90c8e62e74e167395193189a9f674168d` | not protected | no open PR |
| `fix/revoked-device-org-local-erasure-2026-12-08` | `bdfc8e61133cb8867760fae77e8c6c4f57c670d3` | not protected | no open PR |
| `fix/security-hygiene-and-ci-2026-11-16` | `35e5729464f5d598f1c14fc234d0680d76a1cfc1` | not protected | no open PR |
| `fix/server-message-idempotency-atomic-2026-11-20` | `8370ca3c2e73a0c387a89c5016efa7d68a7c7c0e` | not protected | no open PR |
| `handoff/agent-continuation-2026-11-29` | `6e4fa8957958987d4ddb6909bc25d5c9a7672afc` | not protected | open PR |
| `integrate/pr59-on-current-flutter-2026-11-20` | `54313a6672d951f002fa17c919e37b04e6f9eedc` | not protected | no open PR |
| `integration/beta1-mls-g2-main-2026-11-22` | `97e1b14d9405f2dac4e1fafcfe3270fc2552825a` | not protected | no open PR |
| `integration/beta1-notifications-2026-12-17` | `ca900b453e06259902ba45dc0ae7e21a5016b13f` | not protected | no open PR |
| `integration/contact-card-claude-package-2026-12-03` | `1f7f28ffb971e11aef99032b12bb65366bff7b6d` | not protected | no open PR |
| `integration/contact-card-main-first-2026-12-10` | `d00d68a8e97e6411b020cf9694e3810c7d85aee4` | not protected | no open PR |
| `integration/contact-card-main-sync-2026-12-09` | `426b419ed8ab54c11d511869c8944f63ffc3c26a` | not protected | no open PR |
| `integration/feed-main-2026-12-13` | `80d0e99708e2fac5f5662f9842579d53fcc574d5` | not protected | no open PR |
| `integration/feed-main-candidate-2026-12-12` | `ab50d400f4f5a0b3afecf0e7551fe3734766b878` | not protected | no open PR |
| `integration/feed-main-candidate-v2-2026-12-12` | `29c8e70efb6dc7424d44d9c4291864fe7fb861c5` | not protected | no open PR |
| `integration/g2-engine-b-pr90-pr94-2026-11-22` | `91814c840da9e0b045d36afa7eec5091938e2199` | not protected | no open PR |
| `integration/g2-engine-b-pr90-pr94-main-sync-2026-11-22` | `408c4c89bfaf6d7e1aa3e8661c0a1dc30c908ac6` | not protected | no open PR |
| `integration/g2-engine-b-pr90-regression-port-2026-11-23` | `fe4367985e167d24892385fc35e06457c5969fe8` | not protected | no open PR |
| `integration/g2-org-requests-main-2026-11-22` | `154c6ba7283bf8f3b5a1b725ae5b3d706484384f` | not protected | open PR |
| `integration/g2-org-requests-main-sync-2026-11-23` | `a24a2b7321189d578b8af2192e29889c3cd6d4dd` | not protected | no open PR |
| `integration/g2-pr90-engine-b-main-2026-11-22-r1` | `6470e4f4ff13e9e8e42457ccf52f8e86c911c5f7` | not protected | no open PR |
| `integration/g2-pr90-engine-b-main-2026-11-22` | `ccc27fa749c6893dc715c7fca45ad74ebb85e274` | not protected | no open PR |
| `integration/pr131-on-main-2026-11-23` | `a24a2b7321189d578b8af2192e29889c3cd6d4dd` | not protected | no open PR |
| `lockfile-refresh-pr116` | `b3196bb73ef56ea1bf40153d222a86b19226885f` | not protected | no open PR |
| `main` | `22629af8746bb136421630038a3cb88bea955d6e` | protected | no open PR |
| `maintenance/branch-pr-consolidation-2026-12-26` | `22629af8746bb136421630038a3cb88bea955d6e` | not protected | no open PR |
| `planning/beta-2.0-cto-2026-11-24` | `a36bf3f04f6b9e87adb104c2da97283c92457489` | not protected | open PR |
| `planning/beta-2.0-roadmap` | `dd051d210dd382c0ae61b73edd7950176c39c1fb` | not protected | open PR |
| `recovery/beta1-six-flows-main-integration-2026-12-19` | `8f84f3fcdcd4b075ef85e64c024cdbd566374f9f` | not protected | no open PR |
| `recovery/p0-reimplementation` | `addd47da245b6452c9f700c7e10b8d0585aad295` | not protected | no open PR |
| `recovery/p0-wave3-applied` | `f6c88eb6c98a0195ed12ef11f76e376f73e4f1c9` | not protected | no open PR |
| `recovery/p0-wave3-rustfmt` | `c5f3c192acef0b6a7a8dc802fbe72c0adafbefb1` | not protected | no open PR |
| `recovery/p0-wave3-validation` | `2776a275a5b74a2458759beb106846262cc5c3f0` | not protected | no open PR |
| `recovery/p0-wave3-validation-rerun` | `762e3eca8ccb2e34965441114cc29b63083aa0f9` | not protected | no open PR |
| `recovery/source-artifacts-2026-11-08` | `f98a56f037449354f8567ef3d845ce9ff8c51df8` | not protected | open PR |
| `security/beta1-backend-remediation-2026-11-24` | `7b8af4f00c15db759253dd9ce7b7666dda9eab3b` | not protected | no open PR |
| `security/beta1-stage3-runtime-hardening-2026-11-25` | `802f9e5f2a7487be01a901b6c133f614163b85ec` | not protected | no open PR |
| `security/beta1-stage4-db-integrity-2026-11-25` | `c18532448bdc5a90c0067948c0122cc352453b67` | not protected | no open PR |
| `security/beta1-stage5-supply-chain-2026-11-25` | `9b93e535f58e2019ee9abebef81ed93aba84b95d` | not protected | no open PR |
| `security/beta1-stage5-supply-chain-main-2026-11-25` | `279048ff9344a7fe02240b12dffc1749bc352d72` | not protected | no open PR |
| `security/f01-f02-pg-verify-2026-11-10` | `08b0e8e74e183233a8a004e69adf68f9aec809dc` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-2026-12-09` | `7cf4612ec8f32c01953e0d8953ba6cef9a291007` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-clean-2026-12-10` | `475afcb47a826ac076c708967cb1e1f3a6527d60` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-final-2026-12-10` | `09e0325d557cfb8bb068ddbcff86fa472b7c956d` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-main-sync-2026-12-10` | `816220a980448fd3daa56c0f2c753ab8778f19f5` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-main-sync-final-2026-12-10` | `67a6d0139f0ac1c3c211c7a0c1b27fa45af79f1e` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-sync-2026-12-10` | `40537da6b07f9012ff842fbc15664bc1ada69e7e` | not protected | no open PR |
| `security/native-cleanup-key-enrollment-synced-2026-12-10` | `ab6327a487123a1a17bdee64b8de1ba1a5d32668` | not protected | no open PR |
| `security/native-cleanup-key-main-ready-2026-12-11` | `4d2b595985cc30f532437791325f1f135c0e801c` | not protected | no open PR |
| `security/openmls-092-compat-hardening-2026-11-27` | `f160c9647840266aa2969745a0fc14c269ca63ab` | not protected | no open PR |
| `security/prototype/openmls-092-sqlcipher-compat-2026-11-26` | `5f3c2e497be483090dc131c37a1019140cc9a9ba` | not protected | no open PR |
| `security/prototype-openmls-0.10-sqlcipher-2026-11-26` | `93547051116a6101a22ab5aaf420f2fe9fcda10a` | not protected | no open PR |
| `security/prototype-openmls-092-sqlcipher-compat-2026-11-26` | `8f9dea583020d4fbb25bd8e24f6b255385adb6a2` | not protected | no open PR |
| `security/prototype-openmls-signer-compat-2026-11-26` | `14a3b14ffc88a23bfa43f620ef437d1d6cd3c620` | not protected | no open PR |
| `security/remove-biometric-test-private-material-2026-12-10-v2` | `e56d17b6781b51e5613ca6a56a2c93521b4d5b84` | not protected | no open PR |
| `security/remove-biometric-test-private-material-2026-12-10` | `7670ed3eee73accb7fa28e3557effac766505a11` | not protected | no open PR |
| `security/revoked-device-cleanup-challenge-2026-12-09` | `6dd17e6388d4fc673344a594a385ad86713a9aaf` | not protected | no open PR |
| `security/revoked-device-cleanup-native-protocol-2026-12-11` | `ecbf78c86bca8172ff475eb74418632c0f485d42` | not protected | no open PR |
| `security/secretless-test-signature-vectors-2026-12-10` | `6c8044dc94e5e8a5ff71cb5156d2f1744398cb5d` | not protected | no open PR |
| `security/secretless-test-vectors-2026-12-10-v2` | `892cf2038fb7a39b2555dbde43adbcb5e2f44a77` | not protected | no open PR |
| `snapshot/p0-and-groups-2026-11-08` | `0111de3c1ad084e34517061f1b7bcc5a1df4c2f9` | not protected | open PR |
| `stage0/identity-engineering-readiness-2026-11-13` | `03d985d2d270a3e8bf8673c60db6063390af7df9` | not protected | open PR |
| `stage0/identity-readiness-2026-11-13` | `ca3fa8cbb0253ac2965b8464185d08b68aa24bbb` | not protected | no open PR |
| `task/beta1-stage4-mls-merge-audit-2026-11-14` | `817165485562fdf5bec06df0d013f846671d919b` | not protected | no open PR |
| `task/ui-archive-import-2026-11-09` | `27cbfe889aadfab7b585abb34009182dae06366c` | not protected | no open PR |
| `test/enable-native-mls-2026-12-09` | `18de33ced2dd1d76b9f25030abd3f843d2c7fcc9` | not protected | no open PR |
| `test/feed-upload-enabled-ci-2026-12-22` | `595a03f893e5eaedcda243315d7227bdfcf4f092` | not protected | no open PR |
| `test/profile-own-contract-privacy-2026-12-13` | `92c9356836ba98a904deea167f9dc21669d9904e` | not protected | no open PR |
| `tmp/beta1-pretest-rebase-2026-11-16` | `83f3ea7fe2ede2b33b52aedbbb268d6d35cf2216` | not protected | no open PR |
| `tmp/rebase-feed-post-lifecycle-2026-12-22` | `fd89183636fe47715fd2dadf1dbe6756c0ce782a` | not protected | no open PR |
| `tmp/rebase-feed-worker-cleanup-2026-12-22` | `8526a045f9e2684616d72100991380f59450649c` | not protected | no open PR |
| `tmp/rebase-feed-worker-e2e-2026-12-22` | `fa14960a94c870f41a805ee8a82936f0a49963d2` | not protected | no open PR |
| `tmp/rebase-pr71-2026-11-17` | `28f44b1e4870636331716fe38782bc88e420c262` | not protected | no open PR |
| `work/auth-pin-audit-post-main-2026-12-05` | `a9b0eb1e60c613f01896aa0c888d6ad14c9af841` | not protected | no open PR |
| `work/auth-security-beta1-post169-2026-11-29` | `1f3dc57443967222b7c15b0a3a9e3eb38254c699` | not protected | no open PR |
| `work/chat-groups-beta1-implementation-2026-11-26` | `b1c5c69a4bcdb4b39cd66a6762e59c1d87e5333f` | not protected | no open PR |
| `work/chat-groups-beta1-implementation-2026-11-27` | `6d7f66b132711af10caa0eead17a258fa7c06dea` | not protected | open PR |
| `work/chats-groups-contacts-beta1-2026-11-29` | `1f3dc57443967222b7c15b0a3a9e3eb38254c699` | not protected | no open PR |
| `work/feed-authenticated-upload-intake-2026-12-09` | `46d562408f37cb07676953e549534fa1891d4755` | not protected | no open PR |
| `work/feed-docker-cgroup-acceptance-2026-12-10` | `ae0cd19ec544f6e45e6358411c30380d72e75030` | not protected | no open PR |
| `work/feed-docker-termination-evidence-2026-12-10` | `588babc579312a0023ecdde5231bc0a0df66b48c` | not protected | no open PR |
| `work/feed-job-orchestration-2026-12-09` | `4316425ca512042b8c23ee85e00fbefc8cdbe4ce` | not protected | no open PR |
| `work/feed-lease-fencing-2026-12-09` | `07d4e7ba6912326747f44b39cd60cfc37a26f52d` | not protected | no open PR |
| `work/feed-media-profile-beta1-2026-11-29` | `a1f38bd4eca85da1698aaf929d657e5a860da3af` | not protected | no open PR |
| `work/feed-postgres-lease-adapter-2026-12-09` | `9ce1b56f88983010a299c25e42327d6a4c0e9a2b` | not protected | no open PR |
| `work/feed-supervisor-integration-clean-2026-12-09` | `4fd798cfd28885c81da5faa443862c1e3e827316` | not protected | no open PR |
| `work/feed-worker-shutdown-lifecycle-2026-12-09` | `785cc41b64ceb5aa2cd51936e239b15e4192da5d` | not protected | no open PR |
| `work/feed-worker-supervisor-cgroupv2-2026-12-09` | `61bfe3923c48149b6dc14ed57ab12ae439ed4454` | not protected | no open PR |
| `work/mls-key-material-ownership-2026-12-04` | `9680ba5ad908bd25fefc3d1ac05718fa3c181d16` | not protected | no open PR |
| `work/mls-membership-revocation-post169-2026-11-29` | `1f3dc57443967222b7c15b0a3a9e3eb38254c699` | not protected | no open PR |
| `work/mls-production-acceptance-2026-11-23` | `b0c0f04e26d7bb8eddb3768b9e622ed20f3247b2` | not protected | no open PR |

## Open Pull Requests

| PR | Title | Head branch | Exact head SHA | Base | State |
|---|---|---|---|---|---|
| [#355](https://github.com/vahe210991-cloud/InOne-chat/pull/355) | docs(audit): verify behavioral coverage of 181 InOne actions | `audit/behavioral-coverage-181-actions-2026-12-26` | `dd0003401f265d1a28039c105d2a3ea4403a5b4b` | `main` | draft |
| [#352](https://github.com/vahe210991-cloud/InOne-chat/pull/352) | docs(audit): full InOne project inventory and readiness audit | `audit/inone-full-project-inventory-2026-12-24` | `98704aec8dca3f755f588c9817fca1f5b3d771c8` | `main` | draft |
| [#347](https://github.com/vahe210991-cloud/InOne-chat/pull/347) | docs(feed): propose comments and likes API contract | `docs/feed-comments-likes-api-contract-2026-12-23` | `ca42e2b58875a4be6f9cff2ba4a8f8d82bb09bf0` | `main` | draft |
| [#346](https://github.com/vahe210991-cloud/InOne-chat/pull/346) | feat(feed): add audience-scoped comments API | `feat/feed-comments-beta1-2026-12-22-v2` | `766a111ffe170b86f158b3a2b89d45125f88d1c4` | `main` | draft |
| [#325](https://github.com/vahe210991-cloud/InOne-chat/pull/325) | build(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.3.1 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.3.1` | `307e9cd5da051315b729a4c0833c2f9d21f8f37b` | `main` | ready |
| [#324](https://github.com/vahe210991-cloud/InOne-chat/pull/324) | chore(deps): bump jni from 0.21.1 to 0.22.5 in /mobile/rust | `dependabot/cargo/mobile/rust/jni-0.22.5` | `c77aa03eb5444409c54993e5a68ad1b736e27fc8` | `main` | ready |
| [#323](https://github.com/vahe210991-cloud/InOne-chat/pull/323) | build(deps): bump firebase-admin from 14.6.0 to 14.7.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/firebase-admin-14.7.0` | `299f9368327c33424604fb2c876b3a71b7e70801` | `main` | ready |
| [#321](https://github.com/vahe210991-cloud/InOne-chat/pull/321) | build(deps-dev): bump @noble/curves from 2.0.1 to 2.5.2 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.5.1` | `af23dab1b626695433b99764ccc96b834ede5b7e` | `main` | ready |
| [#320](https://github.com/vahe210991-cloud/InOne-chat/pull/320) | chore(deps): bump subosito/flutter-action from 2.23.0 to 2.24.0 | `dependabot/github_actions/subosito/flutter-action-2.24.0` | `e1cb6b07475b32b2812983239d51c7b84cd600ca` | `main` | ready |
| [#299](https://github.com/vahe210991-cloud/InOne-chat/pull/299) | feat(beta1): implement six missing mobile flows | `feat/beta1-six-missing-flows-2026-12-15` | `7f754db839518192ec3b8b251bafc1a822523c32` | `main` | ready |
| [#291](https://github.com/vahe210991-cloud/InOne-chat/pull/291) | Bump sha2 from 0.10.9 to 0.11.3 in /mobile/rust | `dependabot/cargo/mobile/rust/sha2-0.11.3` | `8899bbce7cf279ca507dc0b17be7639bcf9c2a4b` | `main` | ready |
| [#290](https://github.com/vahe210991-cloud/InOne-chat/pull/290) | Bump rusqlite from 0.42.0 to 0.43.0 in /mobile/rust | `dependabot/cargo/mobile/rust/rusqlite-0.43.0` | `2009f75659388b9f81e314ddd815302c17325d5b` | `main` | ready |
| [#289](https://github.com/vahe210991-cloud/InOne-chat/pull/289) | Bump base64 from 0.22.1 to 0.23.1 in /mobile/rust | `dependabot/cargo/mobile/rust/base64-0.23.1` | `dac8982a9d3bf75a9a083f2a84fd0bbf4857583b` | `main` | ready |
| [#287](https://github.com/vahe210991-cloud/InOne-chat/pull/287) | Bump serde from 1.0.229 to 1.0.230 in /mobile/rust | `dependabot/cargo/mobile/rust/serde-1.0.230` | `c038f78531430cf8523e1628dc0971fd6ec99220` | `main` | ready |
| [#284](https://github.com/vahe210991-cloud/InOne-chat/pull/284) | Bump sha2 from 0.10.9 to 0.11.3 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.3` | `7b5f0e7572c570f195c963b791f2a8be003b59c0` | `main` | ready |
| [#282](https://github.com/vahe210991-cloud/InOne-chat/pull/282) | build(deps-dev): bump @noble/ciphers from 2.1.1 to 2.5.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.5.0` | `a7519368efbd965cfeae3043661658cb1611e24d` | `main` | ready |
| [#281](https://github.com/vahe210991-cloud/InOne-chat/pull/281) | Bump serde from 1.0.229 to 1.0.230 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/serde-1.0.230` | `c5cad474d263bb51c289ff630836bac5e42f7593` | `main` | ready |
| [#279](https://github.com/vahe210991-cloud/InOne-chat/pull/279) | Bump ureq from 2.12.1 to 3.6.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.6.0` | `9ffe1b005629f073a7c5c3afc68e8d99a25aade4` | `main` | ready |
| [#264](https://github.com/vahe210991-cloud/InOne-chat/pull/264) | docs: add live GitHub PR and branch inventory | `docs/live-branch-inventory-2026-12-11` | `5c432e347407df9f37aa288f49327561180ddb46` | `main` | draft |
| [#252](https://github.com/vahe210991-cloud/InOne-chat/pull/252) | docs(direct): audit Stage 2 native capability boundary | `feat/direct-conversation-native-capability-stage2-2026-12-09` | `aab2f9d380c877aa9df0af19905d83d6f95c7c83` | `main` | draft |
| [#249](https://github.com/vahe210991-cloud/InOne-chat/pull/249) | docs: reconcile Native MLS main status and CI acceptance | `docs/native-mls-main-ci-acceptance-2026-12-09` | `f77bb8a47e41d9e784a9890dac65ad7e1226d65d` | `main` | ready |
| [#235](https://github.com/vahe210991-cloud/InOne-chat/pull/235) | docs(audit): independent InOne project assessment | `audit/independent-project-audit-2026-12-09` | `ea267b29d4b5cb24c55270c894e7cf0ed99e94e0` | `main` | draft |
| [#226](https://github.com/vahe210991-cloud/InOne-chat/pull/226) | Audit revoked-device organization data erasure gaps | `audit/org-revocation-local-erasure-2026-12-08` | `2619fc9d9a4310e081d183c18066782c393b5317` | `feature/beta1-organization-picker-leave-main-2026-11-29` | draft |
| [#224](https://github.com/vahe210991-cloud/InOne-chat/pull/224) | build(deps): bump android-native-keyring-store from 1.0.0 to 2.0.0 in /mobile/rust | `dependabot/cargo/mobile/rust/android-native-keyring-store-2.0.0` | `2c6827ca86235ae6d2f842c91297d461b41d4cab` | `main` | ready |
| [#218](https://github.com/vahe210991-cloud/InOne-chat/pull/218) | build(deps-dev): bump ts-mls from 1.6.4 to 2.0.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/ts-mls-2.0.0` | `eb43860a655b78294627b93452051d4f9bb9632c` | `main` | ready |
| [#211](https://github.com/vahe210991-cloud/InOne-chat/pull/211) | [Draft] docs(calls): complete Gate 0 source audit | `audit/calls-gate0-source-audit-2026-12-01` | `955db061b20d171a439771a8855c41b7548e63cf` | `main` | draft |
| [#208](https://github.com/vahe210991-cloud/InOne-chat/pull/208) | docs(handoff): Beta 1.0 continuation for next AI agent | `handoff/agent-continuation-2026-11-29` | `6e4fa8957958987d4ddb6909bc25d5c9a7672afc` | `main` | draft |
| [#205](https://github.com/vahe210991-cloud/InOne-chat/pull/205) | build(deps): bump getrandom from 0.3.4 to 0.4.3 in /mobile/rust | `dependabot/cargo/mobile/rust/getrandom-0.4.3` | `de58243f928801a22e1fa9f4c29bbe0a744e8421` | `main` | ready |
| [#200](https://github.com/vahe210991-cloud/InOne-chat/pull/200) | chore(deps): bump ghash from 0.5.1 to 0.6.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ghash-0.6.0` | `8e2f13b2c43a0973a3943ae920de718e921255ce` | `main` | ready |
| [#197](https://github.com/vahe210991-cloud/InOne-chat/pull/197) | chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/base64-0.23.1` | `ce0efe4f2221831f2908a9845800cd7ffd7c7bac` | `main` | ready |
| [#192](https://github.com/vahe210991-cloud/InOne-chat/pull/192) | chore(deps): bump aes from 0.8.4 to 0.9.4 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-0.9.4` | `994181e243abb0b1b6a2e9aca3e53b652a4c4c77` | `main` | ready |
| [#189](https://github.com/vahe210991-cloud/InOne-chat/pull/189) | chore(deps): bump aes-gcm from 0.10.3 to 0.11.1 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/aes-gcm-0.11.1` | `5af6543af84545315ab8d6e43db4ba276a6686f5` | `main` | ready |
| [#184](https://github.com/vahe210991-cloud/InOne-chat/pull/184) | chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/rusqlite-0.43.0` | `ec43e87d2dc3f34cc4490321a08bc597982c6e21` | `main` | ready |
| [#177](https://github.com/vahe210991-cloud/InOne-chat/pull/177) | [Draft] docs(architecture): define AI-agent operating and test policy | `docs/architecture-ai-agent-checks-policy-2026-11-27` | `907eb428210340a02dad315fb1fbf2a15ebea22a` | `main` | draft |
| [#176](https://github.com/vahe210991-cloud/InOne-chat/pull/176) | feat(chats): complete Beta 1.0 chat, group and contact flows | `work/chat-groups-beta1-implementation-2026-11-27` | `6d7f66b132711af10caa0eead17a258fa7c06dea` | `main` | ready |
| [#172](https://github.com/vahe210991-cloud/InOne-chat/pull/172) | docs(feed): approve publications and news feed for Beta 1.0 | `docs/feed-beta1-scope-approval-20261126` | `3b83a5884273b5eb25b03c951890fece49ba433f` | `main` | draft |
| [#166](https://github.com/vahe210991-cloud/InOne-chat/pull/166) | [Draft] docs(audit): Beta 1.0 chats and groups implementation plan | `audit/chat-groups-beta1-main-216c6d9-20261126` | `d083f0175a9684737091f05239be93321fec5039` | `main` | draft |
| [#158](https://github.com/vahe210991-cloud/InOne-chat/pull/158) | [Draft] docs(ui): record Dart archive integration plan and dependencies | `feature/ui-dart-archive-stage1-2026-11-25` | `11e66827f02cf27277e41ed68de5e893280b2f2f` | `main` | draft |
| [#156](https://github.com/vahe210991-cloud/InOne-chat/pull/156) | [Draft] docs(identity): record WP-01 compatibility discovery | `audit/beta2-identity-compatibility-2026-11-25` | `7fbe98daf3a49a8023d13f9e7fc68a5a183ef958` | `main` | draft |
| [#149](https://github.com/vahe210991-cloud/InOne-chat/pull/149) | [Draft] docs(beta2): CTO roadmap and Identity Phase 1 foundation | `planning/beta-2.0-cto-2026-11-24` | `a36bf3f04f6b9e87adb104c2da97283c92457489` | `main` | draft |
| [#127](https://github.com/vahe210991-cloud/InOne-chat/pull/127) | [DRAFT] feat(beta1): integrate G2 organization requests on current main | `integration/g2-org-requests-main-2026-11-22` | `154c6ba7283bf8f3b5a1b725ae5b3d706484384f` | `main` | draft |
| [#110](https://github.com/vahe210991-cloud/InOne-chat/pull/110) | docs(mls): reconcile Issue #1 acceptance evidence | `fix/issue-1-acceptance-evidence-2026-11-20` | `27927ad1ed9b2a0c7792d72d79c119dd2aeaadc8` | `main` | draft |
| [#97](https://github.com/vahe210991-cloud/InOne-chat/pull/97) | [Draft] A2: FRB reconciliation audit and clean-generation baseline | `feature/a2-frb-reconciliation-2026-11-19` | `083a4c92d1c07b3a724cb3c40a8c6c5ad0ff79ec` | `main` | draft |
| [#89](https://github.com/vahe210991-cloud/InOne-chat/pull/89) | fix(g2): complete encrypted document lifecycle and authorization checks | `fix/beta1-g2-document-lifecycle-auth-2026-11-19` | `8cfcf47c644067814e061cb1e6f3a37fcb5a0498` | `feat/beta1-g2-org-admin-requests-2026-11-18` | ready |
| [#86](https://github.com/vahe210991-cloud/InOne-chat/pull/86) | fix(beta1): bind signed file downloads to active devices | `fix/beta1-g2-device-bound-file-download-2026-11-18` | `ce0aef4582f6d8caa95b4e5328fe48aaf82ebc4c` | `main` | draft |
| [#80](https://github.com/vahe210991-cloud/InOne-chat/pull/80) | docs(beta1): define full readiness checklist and acceptance gates | `docs/beta1-full-readiness-checklist-2026-11-18` | `a65c99f547221c8e56bcb9687aed19698f18a2f9` | `main` | draft |
| [#62](https://github.com/vahe210991-cloud/InOne-chat/pull/62) | docs(audit): OneBot and StickyBot API contract readiness | `audit/onebot-stickybot-contract-readiness-2026-11-16` | `2dcf18eb1ca3eabebb6b19474f7d34e7961d84d7` | `feature/email-delivery-service-2026-11-16-b1` | draft |
| [#60](https://github.com/vahe210991-cloud/InOne-chat/pull/60) | docs(architecture): propose OneBot platform and StickyBot | `docs/bots-stickers-platform-2026-11-16` | `7044d39ff5a48ff7285453dac5100660e5accb9e` | `main` | draft |
| [#51](https://github.com/vahe210991-cloud/InOne-chat/pull/51) | Identity Stage 0 — engineering readiness and contracts | `stage0/identity-engineering-readiness-2026-11-13` | `03d985d2d270a3e8bf8673c60db6063390af7df9` | `architecture/product-and-platform-blueprint-2026-11-13` | draft |
| [#50](https://github.com/vahe210991-cloud/InOne-chat/pull/50) | Architecture v0.1 — Propo, InOne Business and InOne | `architecture/product-and-platform-blueprint-2026-11-13` | `05bc226526d9c984b6ccb2b9f44dbad8459dcd6e` | `main` | draft |
| [#38](https://github.com/vahe210991-cloud/InOne-chat/pull/38) | docs: daily UI and P0 MLS status 2026-11-09 | `automation/daily-audit-2026-11-09-1303` | `7f51c0cdd3ce83f5cb77ab00d9d991d7b949d6f1` | `main` | draft |
| [#34](https://github.com/vahe210991-cloud/InOne-chat/pull/34) | docs(audit): full Beta 1.0 and Beta 2.0 functional audit | `audit/beta1-beta2-full-audit-2026-11-09` | `acc0f65d133d370c197e0135a1e9376838f1422e` | `main` | draft |
| [#33](https://github.com/vahe210991-cloud/InOne-chat/pull/33) | docs(development): mandate for all AI agents and timestamped reporting | `docs/mandatory-ai-agent-protocol-2026-11-09` | `84ab61e924fea2d5126142fa26fbe71fe9a78a7c` | `main` | draft |
| [#32](https://github.com/vahe210991-cloud/InOne-chat/pull/32) | docs(development): add timestamped 2026-11-09 status report | `docs/dev-report-2026-11-09-0809` | `95790e2c2e5f5c74cf50381364174023c7f34c85` | `main` | draft |
| [#29](https://github.com/vahe210991-cloud/InOne-chat/pull/29) | feat(web): add phone-ready InOne visual preview | `feat/inone-phone-web-preview` | `47813bef486fce42531c0e84feccad89933d5d09` | `feat/beta1-full-screen-api-harness` | draft |
| [#27](https://github.com/vahe210991-cloud/InOne-chat/pull/27) | product: Beta 2.0 and later roadmap candidates | `planning/beta-2.0-roadmap` | `dd051d210dd382c0ae61b73edd7950176c39c1fb` | `main` | draft |
| [#26](https://github.com/vahe210991-cloud/InOne-chat/pull/26) | recovery: preserve P0 snapshot and group feature requirements | `snapshot/p0-and-groups-2026-11-08` | `0111de3c1ad084e34517061f1b7bcc5a1df4c2f9` | `main` | draft |
| [#17](https://github.com/vahe210991-cloud/InOne-chat/pull/17) | Recovery: preserve P0 patches and Beta 1.0 handoff artifacts | `recovery/source-artifacts-2026-11-08` | `f98a56f037449354f8567ef3d845ce9ff8c51df8` | `main` | draft |

## Closed Pull Requests (first three API pages)

| PR | Title | Head branch | Recorded head SHA | Outcome |
|---|---|---|---|---|
| [#356](https://github.com/vahe210991-cloud/InOne-chat/pull/356) | test(auth): connect Flutter auth host to real Engine E2E | `test/auth-host-backend-e2e-2026-12-27` | `5a773044b38975670ce5a39854e0f7efa4eb57c6` | closed unmerged |
| [#354](https://github.com/vahe210991-cloud/InOne-chat/pull/354) | test: align screen inventory and wire uncovered Engine regressions | `test/align-screen-api-contracts-main-2026-12-25` | `39ea242314bdc08ad1657538d0844664a10b855c` | closed unmerged |
| [#353](https://github.com/vahe210991-cloud/InOne-chat/pull/353) | feat: advance InOne MLS, auth, Calls and screen integration gates | `work/inone-five-priority-remediation-2026-12-24` | `0881f8ede04d35dcea214637a97b8797511fcc8a` | closed unmerged |
| [#351](https://github.com/vahe210991-cloud/InOne-chat/pull/351) | test(ios): isolate native WebRTC fingerprint smoke timeout | `fix/ios-webrtc-smoke-diagnostics-2026-12-23` | `5d1e1deac009cb772574ea0a885fc272143237a6` | closed unmerged |
| [#350](https://github.com/vahe210991-cloud/InOne-chat/pull/350) | fix(feed): expose accessible post actions and align coverage audit | `fix/feed-semantics-and-coverage-2026-12-23` | `714566049fd1cf64d467e57ed07df8e8a7c5a566` | closed unmerged |
| [#349](https://github.com/vahe210991-cloud/InOne-chat/pull/349) | feat(feed): connect native Feed timeline and post interactions | `feat/flutter-feed-ui-beta1-2026-12-23` | `75cd56663d52a69966e55fc46ac9831fbd0e8d49` | closed unmerged |
| [#348](https://github.com/vahe210991-cloud/InOne-chat/pull/348) | feat(feed): implement comments and likes for Beta 1.0 | `feat/feed-comments-likes-beta1-2026-12-23` | `c80efef6730036c3042d173dde0d14eed0ca8b8c` | closed unmerged |
| [#345](https://github.com/vahe210991-cloud/InOne-chat/pull/345) | feat(feed): enforce server-side audience ACL | `feat/feed-audience-acl-beta1-2026-12-22` | `d317f5c2e2a1c0d5175698765cf0a62b36061e92` | closed unmerged |
| [#344](https://github.com/vahe210991-cloud/InOne-chat/pull/344) | docs(feed): approve audience and social interaction policy | `docs/feed-social-product-policy-2026-12-22` | `fbb0ad6a009c1388bbd94b829a60ca45109c5438` | closed unmerged |
| [#343](https://github.com/vahe210991-cloud/InOne-chat/pull/343) | feat(feed): implement transactional post lifecycle API | `feat/feed-post-lifecycle-beta1-2026-12-22` | `264ffebacf052b97a172de03997df9cd1a5d3f25` | closed unmerged |
| [#342](https://github.com/vahe210991-cloud/InOne-chat/pull/342) | test(feed): exercise standalone worker process with PostgreSQL | `test/feed-worker-process-postgres-e2e-2026-12-22` | `0d0f42820f6fddf766ef891f790122d9cb751688` | closed unmerged |
| [#341](https://github.com/vahe210991-cloud/InOne-chat/pull/341) | fix(feed): clean uncommitted artifacts after stale worker finalization | `fix/feed-worker-stale-output-cleanup-2026-12-22` | `887b951f1eb562503ae3768fdee5eb68ec9aac13` | closed unmerged |
| [#340](https://github.com/vahe210991-cloud/InOne-chat/pull/340) | fix(feed): reject symlink and hardlink storage aliases | `fix/feed-storage-symlink-hardlink-guards-2026-12-22` | `48eab6cd9cdd57f1c8e4ff29a3734326c97f7194` | closed unmerged |
| [#339](https://github.com/vahe210991-cloud/InOne-chat/pull/339) | feat(feed): connect upload intake to encrypted Feed quarantine | `feat/feed-encrypted-quarantine-api-integration-main-2026-12-22` | `c10df5e404a79fa87a0a95a4a2aeda8b3a5ee692` | closed unmerged |
| [#338](https://github.com/vahe210991-cloud/InOne-chat/pull/338) | feat(feed): connect upload intake to encrypted Feed quarantine | `feat/feed-encrypted-quarantine-api-integration-v2-2026-12-22` | `9a891bb3ae23e703435c1dc53d2106818a22c734` | closed unmerged |
| [#337](https://github.com/vahe210991-cloud/InOne-chat/pull/337) | test(feed): run backend and PostgreSQL suites with uploads enabled | `test/feed-upload-enabled-ci-2026-12-22` | `595a03f893e5eaedcda243315d7227bdfcf4f092` | closed unmerged |
| [#336](https://github.com/vahe210991-cloud/InOne-chat/pull/336) | feat(feed): isolate API upload in encrypted quarantine storage | `feat/feed-encrypted-quarantine-api-integration-2026-12-22` | `83fed7b5bddeb6103da1c910459a1807102468d2` | closed unmerged |
| [#335](https://github.com/vahe210991-cloud/InOne-chat/pull/335) | feat(feed): add owner-scoped upload status API | `feat/feed-upload-status-api-2026-12-22` | `8a2ac9ba41fb0fadaeb9e01fe9676c21e627fe32` | closed unmerged |
| [#334](https://github.com/vahe210991-cloud/InOne-chat/pull/334) | docs(feed): reconcile Beta 1.0 API contract and storage boundary | `docs/feed-api-contract-reconciliation-2026-12-22` | `0843074b1d7f914df58c7d5f39d0325ebb0f7a7b` | closed unmerged |
| [#333](https://github.com/vahe210991-cloud/InOne-chat/pull/333) | docs(feed): define Beta 1.0 product roadmap | `docs/feed-product-roadmap-2026-12-22` | `a2f1f253b630b1dd088c3a86de7beb06e4364945` | closed unmerged |
| [#332](https://github.com/vahe210991-cloud/InOne-chat/pull/332) | [Draft] feat(feed): prepare production worker lifecycle integration | `feat/feed-worker-runtime-bootstrap-2026-12-21` | `de2dba740b2b27d66e7ed789a0a47a58b46bac3c` | closed unmerged |
| [#331](https://github.com/vahe210991-cloud/InOne-chat/pull/331) | feat(mobile): integrate Beta 1.0 flows on current main | `integration/303-mainline-2026-12-21` | `f3a675214d318947dda776e45fdd1fdf7ea0d6b8` | closed unmerged |
| [#330](https://github.com/vahe210991-cloud/InOne-chat/pull/330) | chore(ci): refresh GitHub Actions dependency integration | `chore/github-actions-integration-refresh` | `abc2b7ddda035ccf02fa3d4479bf4230efcee9ff` | closed unmerged |
| [#329](https://github.com/vahe210991-cloud/InOne-chat/pull/329) | test(openmls): accept crypto-bigint patch versions above security floor | `fix/openmls-crypto-bigint-version-floor` | `b4384c1eda7e6cab19b3f22abaf850289dae49af` | closed unmerged |
| [#328](https://github.com/vahe210991-cloud/InOne-chat/pull/328) | chore(deps): batch verified backend npm updates | `chore/backend-npm-dependency-batch` | `247cc7adbc48c00d6516aebfc5024865995672f5` | closed unmerged |
| [#327](https://github.com/vahe210991-cloud/InOne-chat/pull/327) | chore(deps-dev): bump @noble/hashes from 2.4.0 to 2.5.1 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/hashes-2.5.1` | `f45d9bde98c921be2456265fa3e2463ee832ea5a` | closed unmerged |
| [#326](https://github.com/vahe210991-cloud/InOne-chat/pull/326) | chore(deps): bump nodemailer from 10.3.1 to 10.6.7 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.7` | `164e6cd0bfa380f98f9bc35b13f70a05939dc6a9` | closed unmerged |
| [#322](https://github.com/vahe210991-cloud/InOne-chat/pull/322) | chore(deps-dev): bump smtp-server from 3.21.3 to 3.22.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.22.0` | `38d3875aecbe159e490961be84f44a5c06f1b807` | closed unmerged |
| [#319](https://github.com/vahe210991-cloud/InOne-chat/pull/319) | chore(deps): bump libphonenumber-js from 1.13.15 to 1.13.19 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.19` | `5af8db058e375156b11c4a83e5d658d1ae364634` | closed unmerged |
| [#318](https://github.com/vahe210991-cloud/InOne-chat/pull/318) | chore(ci): batch verified GitHub Actions updates | `chore/github-actions-dependency-batch` | `09668d7bb1ab0c231bcc9e21e52c6e42d1f520bf` | closed unmerged |
| [#317](https://github.com/vahe210991-cloud/InOne-chat/pull/317) | feat(mobile): add typed Beta 1.0 flow models and repositories | `feat/mobile-beta1-typed-flows-2026-12-21` | `440ff407344e7a2a6d3dc1109609811876fd937d` | closed unmerged |
| [#316](https://github.com/vahe210991-cloud/InOne-chat/pull/316) | docs(calls): consolidate F-01 architecture and acceptance tests | `calls/f01-consolidated-architecture-and-tests-final-2026-12-21` | `d6bce3b47e5fcccf2574972f8f0091ee90f3cfd0` | closed unmerged |
| [#315](https://github.com/vahe210991-cloud/InOne-chat/pull/315) | docs(calls): consolidate F-01 architecture and acceptance tests | `calls/f01-consolidated-architecture-and-tests-2026-12-21` | `d6bce3b47e5fcccf2574972f8f0091ee90f3cfd0` | closed unmerged |
| [#314](https://github.com/vahe210991-cloud/InOne-chat/pull/314) | test(calls): verify signaling cursor recovery after disconnect | `calls/signaling-reconnect-cursor-tests-2026-12-21` | `0d21d74997669666b04b8ded91de0d0d79481834` | closed unmerged |
| [#313](https://github.com/vahe210991-cloud/InOne-chat/pull/313) | test(calls): verify idempotency after concurrency integration | `calls/f01-idempotency-after-concurrency-2026-12-20` | `3ed5df83081f70badf428a50223c894ff50ceaef` | closed unmerged |
| [#312](https://github.com/vahe210991-cloud/InOne-chat/pull/312) | test(calls): validate idempotent retries and device binding | `calls/f01-idempotency-current-main-2026-12-20` | `cf0bf4e0f5704f70d4460a0b885138f94beb0a94` | closed unmerged |
| [#311](https://github.com/vahe210991-cloud/InOne-chat/pull/311) | test(calls): cover concurrent idempotency and answer races | `calls/f01-concurrency-race-tests-2026-12-20` | `89ea1af4043ca23daf95c3a3d55afdaaa4779376` | closed unmerged |
| [#310](https://github.com/vahe210991-cloud/InOne-chat/pull/310) | test(calls): verify idempotent call retries across storage backends | `calls/f01-call-idempotency-db-tests-2026-12-20` | `16be586795171335600845d43e67664c261a4c0c` | closed unmerged |
| [#309](https://github.com/vahe210991-cloud/InOne-chat/pull/309) | test(identity): add executable F-01 device control coverage | `calls/f01-existing-device-controls-tests-2026-12-20` | `5a09ccfa19ad7edfe0c7483016d2d81b7af2e7c7` | closed unmerged |
| [#308](https://github.com/vahe210991-cloud/InOne-chat/pull/308) | test(calls): exercise device revocation through PostgreSQL | `calls/f01-postgres-device-revocation-tests-2026-12-20` | `421286e2428abacc5be0ef42f2637dd7cacad5ca` | closed unmerged |
| [#307](https://github.com/vahe210991-cloud/InOne-chat/pull/307) | ci(ios): preserve exact Flutter lockfile in FRB artifact | `ci/fix-ios-frb-lockfile-artifact-2026-12-20` | `7555758bae1671d4885ce513429273c95d229c3e` | closed unmerged |
| [#306](https://github.com/vahe210991-cloud/InOne-chat/pull/306) | docs(calls): add F-01 security acceptance matrix | `calls/f01-security-acceptance-matrix-2026-12-20` | `61e53e8595f2580fd3797a8a4e9ff21770bd778c` | closed unmerged |
| [#305](https://github.com/vahe210991-cloud/InOne-chat/pull/305) | feat(calls): bind call control and signaling to exact devices | `calls/device-scoped-control-2026-12-20` | `8984f64a3ce03363498e7d558727a156cf5db3c0` | closed unmerged |
| [#304](https://github.com/vahe210991-cloud/InOne-chat/pull/304) | docs(identity): define F-01 account root and Calls device trust architecture | `calls/sdk-compatibility-spike-2026-12-19` | `0af6713e07b142e318fbcde0c707b18ddb962541` | closed unmerged |
| [#303](https://github.com/vahe210991-cloud/InOne-chat/pull/303) | feat(mobile): restore Beta 1.0 six-flow integration on current main | `recovery/beta1-six-flows-main-integration-2026-12-19` | `8f84f3fcdcd4b075ef85e64c024cdbd566374f9f` | closed unmerged |
| [#302](https://github.com/vahe210991-cloud/InOne-chat/pull/302) | docs: keep all approved screens and actions visible for testing | `docs/always-visible-testable-ui-2026-12-18` | `77ae1673a02552eba052979b0d96c4c72fba9233` | closed unmerged |
| [#301](https://github.com/vahe210991-cloud/InOne-chat/pull/301) | feat(ui): add approved organization members adapter | `feat/approved-org-members-roles-adapter` | `84cfde7d3dc892ace1610b72e455d05b4a80c553` | closed unmerged |
| [#300](https://github.com/vahe210991-cloud/InOne-chat/pull/300) | feat(ui): import and connect the 92 approved InOne screens | `feat/import-all-92-approved-screens` | `383cc5213e4e8094753c97ce800bde2265eab52f` | closed unmerged |
| [#298](https://github.com/vahe210991-cloud/InOne-chat/pull/298) | docs: enforce GitHub App-only repository workflow | `docs/github-app-only-workflow-2026-12-14` | `894110e9eb51bcd7cae2b78717ab8ad4b6e0a0f2` | closed unmerged |
| [#297](https://github.com/vahe210991-cloud/InOne-chat/pull/297) | test(profile): lock own-profile identity and privacy boundaries | `test/profile-own-contract-privacy-2026-12-13` | `92c9356836ba98a904deea167f9dc21669d9904e` | closed unmerged |
| [#296](https://github.com/vahe210991-cloud/InOne-chat/pull/296) | docs: record Feed integration closeout and next implementation gate | `docs/feed-integration-closeout-2026-12-13` | `0f7a6e5d348bd2ec3557ddfaf890432a226d08e6` | closed unmerged |
| [#295](https://github.com/vahe210991-cloud/InOne-chat/pull/295) | Harden Feed Docker process-group exit confirmation | `fix/feed-docker-cli-close-confirmation-2026-12-13` | `b95e6fe719b2f3f3cb65bd4b5fcde04126348659` | closed unmerged |
| [#294](https://github.com/vahe210991-cloud/InOne-chat/pull/294) | Integrate remaining Feed lease lifecycle fixes on current main | `integration/feed-main-2026-12-13` | `80d0e99708e2fac5f5662f9842579d53fcc574d5` | closed unmerged |
| [#293](https://github.com/vahe210991-cloud/InOne-chat/pull/293) | test(mobile): add fail-closed interaction coverage system | `qa/mobile-interaction-coverage-2026-12-13` | `0ba55dc77add1b2096bd5770de6f3faf2c1f0bf4` | closed unmerged |
| [#292](https://github.com/vahe210991-cloud/InOne-chat/pull/292) | fix(ci): provision OpenMLS legacy fixture for client tests | `fix/openmls-client-fixture-2026-12-13` | `f206f5dac4c6b32a2e12048065a03ad72035c53d` | closed unmerged |
| [#288](https://github.com/vahe210991-cloud/InOne-chat/pull/288) | chore(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.3.1 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.2.0` | `3339a7efbe0b1530241eb1961b0bf65f0ae3c30a` | closed unmerged |
| [#286](https://github.com/vahe210991-cloud/InOne-chat/pull/286) | chore(deps-dev): bump smtp-server from 3.21.3 to 3.22.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.11` | `99dcd5c77086871a2fec6ee9776e650d1f58ed67` | closed unmerged |
| [#285](https://github.com/vahe210991-cloud/InOne-chat/pull/285) | chore(deps): bump nodemailer from 10.3.1 to 10.6.7 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.6` | `ed539c06b73cffe5cc41332659596d847dd48490` | closed unmerged |
| [#283](https://github.com/vahe210991-cloud/InOne-chat/pull/283) | chore(deps-dev): bump @noble/hashes from 2.4.0 to 2.5.1 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/hashes-2.5.0` | `4aac1a5e0f7515e961240ab75284331297f8fbc8` | closed unmerged |
| [#280](https://github.com/vahe210991-cloud/InOne-chat/pull/280) | Bump firebase-admin from 14.5.1 to 14.6.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/firebase-admin-14.6.0` | `67e8a04c56f023bfc226c7a9b92bd154a98565ae` | closed unmerged |
| [#278](https://github.com/vahe210991-cloud/InOne-chat/pull/278) | chore(deps-dev): bump @noble/curves from 2.0.1 to 2.5.1 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.5.0` | `a162299d628c83b31ff79487a79135a064e185c1` | closed unmerged |
| [#277](https://github.com/vahe210991-cloud/InOne-chat/pull/277) | Bump dtolnay/rust-toolchain from df2a88e9fe4098bad09cb42c3dec7187f15861fc to d915a31d3cb64096b97269d1c7dd6373c82e7d31 | `dependabot/github_actions/dtolnay/rust-toolchain-d915a31d3cb64096b97269d1c7dd6373c82e7d31` | `8071adaac0cd512f10b569b37753ccfe9790e0d0` | closed unmerged |
| [#276](https://github.com/vahe210991-cloud/InOne-chat/pull/276) | Bump actions/setup-node from 4 to 7 | `dependabot/github_actions/actions/setup-node-7` | `6239151b13e99dbe768df97bcd8cf62c43a06929` | closed unmerged |
| [#275](https://github.com/vahe210991-cloud/InOne-chat/pull/275) | chore(backend): enforce one canonical backend source | `chore/backend-single-source-2026-12-13` | `809fb5d1edfae72e5d10979cf66be27b4c1dd68d` | closed unmerged |
| [#274](https://github.com/vahe210991-cloud/InOne-chat/pull/274) | Connect personal and organization Contact Card screens | `feat/connect-contact-card-screens` | `251c3826a5ba6e6fe950c665620ceb7ae03c19de` | closed unmerged |
| [#273](https://github.com/vahe210991-cloud/InOne-chat/pull/273) | Integrate Feed upload intake on current main | `integration/feed-main-candidate-v2-2026-12-12` | `29c8e70efb6dc7424d44d9c4291864fe7fb861c5` | closed unmerged |
| [#272](https://github.com/vahe210991-cloud/InOne-chat/pull/272) | [Draft] feat(feed): integrate Feed worker and authenticated media intake with main | `integration/feed-main-candidate-2026-12-12` | `ab50d400f4f5a0b3afecf0e7551fe3734766b878` | closed unmerged |
| [#271](https://github.com/vahe210991-cloud/InOne-chat/pull/271) | docs(feed): current main and Feed integration audit | `docs/feed-integration-audit-2026-12-12` | `00b81961f22a9a4163e47b6fd21c0e2e8943e37a` | closed unmerged |
| [#270](https://github.com/vahe210991-cloud/InOne-chat/pull/270) | feat(contact-card): integrate on current main with preserved native lifecycle | `integration/contact-card-main-first-2026-12-10` | `d00d68a8e97e6411b020cf9694e3810c7d85aee4` | closed unmerged |
| [#269](https://github.com/vahe210991-cloud/InOne-chat/pull/269) | docs(security): reconcile native cleanup contract with mainline | `docs/native-cleanup-status-reconciliation-2026-12-12` | `b2f3920c26f20d9f8c22204d82070d4eb17aa8bc` | closed unmerged |
| [#268](https://github.com/vahe210991-cloud/InOne-chat/pull/268) | [DRAFT] Audit: InOne functionality catalog and source inventory | `audit/inone-functionality-catalog-2026-12-11` | `56018dc9efc3413cb422644ab7b73c91f2644523` | closed unmerged |
| [#267](https://github.com/vahe210991-cloud/InOne-chat/pull/267) | feat(security): integrate native revoked-device cleanup and email step-up | `security/native-cleanup-key-main-ready-2026-12-11` | `4d2b595985cc30f532437791325f1f135c0e801c` | closed unmerged |
| [#266](https://github.com/vahe210991-cloud/InOne-chat/pull/266) | fix(auth): restore cleanup-key email step-up enrollment | `fix/cleanup-key-email-stepup-allowlist-2026-12-11` | `32998c1e2251adebb46e3872748649831df8111c` | closed unmerged |
| [#265](https://github.com/vahe210991-cloud/InOne-chat/pull/265) | Integrate revoked-device cleanup transport into cleanup-key enrollment | `security/native-cleanup-key-enrollment-main-sync-2026-12-10` | `816220a980448fd3daa56c0f2c753ab8778f19f5` | closed unmerged |
| [#263](https://github.com/vahe210991-cloud/InOne-chat/pull/263) | feat(mls): add revoked-device cleanup transport | `security/revoked-device-cleanup-native-protocol-2026-12-11` | `ecbf78c86bca8172ff475eb74418632c0f485d42` | closed unmerged |
| [#262](https://github.com/vahe210991-cloud/InOne-chat/pull/262) | fix: sync native cleanup signing integration with main | `security/native-cleanup-key-enrollment-final-2026-12-10` | `09e0325d557cfb8bb068ddbcff86fa472b7c956d` | closed unmerged |
| [#261](https://github.com/vahe210991-cloud/InOne-chat/pull/261) | ci(contact-card): add main-first source preflight runner | `ci/contact-card-preflight-2026-12-10` | `1764218b8ec0c1e3bb1d1ac2ca04453413a5634c` | closed unmerged |
| [#260](https://github.com/vahe210991-cloud/InOne-chat/pull/260) | docs(contact-card): record main-first integration audit | `docs/contact-card-main-sync-audit-2026-12-10` | `274f23db4e9eee707d4688cc0f833cd444b86efc` | closed unmerged |
| [#259](https://github.com/vahe210991-cloud/InOne-chat/pull/259) | [Draft] chore(feed): sync main after DirectConversation foundation merge | `main` | `ddf700972fe4f32bf9c52bc10a8be9b7638753f2` | closed unmerged |
| [#258](https://github.com/vahe210991-cloud/InOne-chat/pull/258) | security: remove embedded biometric test private material | `security/remove-biometric-test-private-material-2026-12-10-v2` | `e56d17b6781b51e5613ca6a56a2c93521b4d5b84` | closed unmerged |
| [#257](https://github.com/vahe210991-cloud/InOne-chat/pull/257) | security: remove private material from biometric test fixtures | `security/secretless-test-vectors-2026-12-10-v2` | `892cf2038fb7a39b2555dbde43adbcb5e2f44a77` | closed unmerged |
| [#256](https://github.com/vahe210991-cloud/InOne-chat/pull/256) | fix: repair native cleanup signing integration | `security/native-cleanup-key-enrollment-clean-2026-12-10` | `475afcb47a826ac076c708967cb1e1f3a6527d60` | closed unmerged |
| [#255](https://github.com/vahe210991-cloud/InOne-chat/pull/255) | test(feed): isolated Docker cgroup v2 acceptance | `work/feed-docker-cgroup-acceptance-2026-12-10` | `ae0cd19ec544f6e45e6358411c30380d72e75030` | closed unmerged |
| [#254](https://github.com/vahe210991-cloud/InOne-chat/pull/254) | [Draft] fix(feed): require confirmed Docker worker cleanup | `work/feed-docker-termination-evidence-2026-12-10` | `588babc579312a0023ecdde5231bc0a0df66b48c` | closed unmerged |
| [#253](https://github.com/vahe210991-cloud/InOne-chat/pull/253) | security(mobile): provision native revoked-device cleanup signing key | `security/native-cleanup-key-enrollment-2026-12-09` | `7cf4612ec8f32c01953e0d8953ba6cef9a291007` | closed unmerged |
| [#251](https://github.com/vahe210991-cloud/InOne-chat/pull/251) | [Draft] fix(feed): drain heartbeat on worker shutdown | `work/feed-worker-shutdown-lifecycle-2026-12-09` | `785cc41b64ceb5aa2cd51936e239b15e4192da5d` | closed unmerged |
| [#250](https://github.com/vahe210991-cloud/InOne-chat/pull/250) | security: add revoked-device cleanup challenge protocol | `security/revoked-device-cleanup-challenge-2026-12-09` | `6dd17e6388d4fc673344a594a385ad86713a9aaf` | closed unmerged |
| [#248](https://github.com/vahe210991-cloud/InOne-chat/pull/248) | [Draft] feat(feed): add authenticated streaming media intake | `work/feed-authenticated-upload-intake-2026-12-09` | `46d562408f37cb07676953e549534fa1891d4755` | closed unmerged |
| [#247](https://github.com/vahe210991-cloud/InOne-chat/pull/247) | [Draft] feat(feed): add durable job intake and worker orchestration | `work/feed-job-orchestration-2026-12-09` | `4316425ca512042b8c23ee85e00fbefc8cdbe4ce` | closed unmerged |
| [#246](https://github.com/vahe210991-cloud/InOne-chat/pull/246) | feat(feed): add PostgreSQL lease fencing and READY persistence | `work/feed-postgres-lease-adapter-2026-12-09` | `9ce1b56f88983010a299c25e42327d6a4c0e9a2b` | closed unmerged |
| [#245](https://github.com/vahe210991-cloud/InOne-chat/pull/245) | docs: add Feed Beta 1.0 WBS addendum | `docs/feed-beta1-wbs-addendum-v1-2026-12-09` | `df0eca909d57810c40c1068607d563341d5f241d` | closed unmerged |
| [#244](https://github.com/vahe210991-cloud/InOne-chat/pull/244) | docs: approve Feed scope for Beta 1.0 | `docs/feed-beta1-owner-scope-decision-2026-12-09` | `0fa0af26e2403f36e7adc6d9fadbf77397db5bf7` | closed unmerged |
| [#242](https://github.com/vahe210991-cloud/InOne-chat/pull/242) | [Draft] feat(feed): add durable lease fencing contract | `work/feed-lease-fencing-2026-12-09` | `07d4e7ba6912326747f44b39cd60cfc37a26f52d` | closed unmerged |
| [#241](https://github.com/vahe210991-cloud/InOne-chat/pull/241) | [Draft] feat(feed): integrate isolated worker supervisor with Feed pipeline | `work/feed-supervisor-integration-clean-2026-12-09` | `4fd798cfd28885c81da5faa443862c1e3e827316` | closed unmerged |
| [#240](https://github.com/vahe210991-cloud/InOne-chat/pull/240) | [Draft] feat(feed): add Linux Docker cgroup v2 worker supervisor | `work/feed-worker-supervisor-cgroupv2-2026-12-09` | `61bfe3923c48149b6dc14ed57ab12ae439ed4454` | closed unmerged |
| [#239](https://github.com/vahe210991-cloud/InOne-chat/pull/239) | feat(direct): establish DirectConversation aggregate schema | `feat/direct-conversation-backend-foundation-2026-12-09` | `c5466d64f69a0c57631bccf08059c705017aabd3` | closed unmerged |
| [#238](https://github.com/vahe210991-cloud/InOne-chat/pull/238) | Enable Native MLS for owner-authorized CI validation | `test/enable-native-mls-2026-12-09` | `18de33ced2dd1d76b9f25030abd3f843d2c7fcc9` | closed unmerged |
| [#237](https://github.com/vahe210991-cloud/InOne-chat/pull/237) | [Draft] Contact Card backend and Flutter foundation on current main | `integration/contact-card-main-sync-2026-12-09` | `426b419ed8ab54c11d511869c8944f63ffc3c26a` | closed unmerged |
| [#236](https://github.com/vahe210991-cloud/InOne-chat/pull/236) | docs(calls): DirectConversation Architecture V2 | `docs/calls-architecture-v2-2026-12-09` | `618ff915d25d49f8f4dea91c60efaaa901362f76` | closed unmerged |
| [#234](https://github.com/vahe210991-cloud/InOne-chat/pull/234) | docs(calls): post-merge architecture re-audit | `audit/calls-post-merge-architecture-2026-12-09` | `1ad3734acec15d84bac26b1e08a7a7cf54305280` | closed unmerged |
| [#233](https://github.com/vahe210991-cloud/InOne-chat/pull/233) | ci: scope Actions concurrency by PR and preserve exact-SHA gates | `fix/ci-pr-concurrency-2026-12-09` | `de80a3cc30aee7cb5ee13bb02f39ddfde8c5d8df` | closed unmerged |
| [#232](https://github.com/vahe210991-cloud/InOne-chat/pull/232) | security: add dedicated device cleanup signing identity | `fix/revoked-device-cleanup-auth-2026-12-09` | `2862b7b90c8e62e74e167395193189a9f674168d` | closed unmerged |
| [#231](https://github.com/vahe210991-cloud/InOne-chat/pull/231) | [Draft] Design cleanup-only recovery for revoked devices | `docs/revoked-device-purge-recovery-design-2026-12-09` | `39c3c2a7419d64e294def99a2646854acda8b881` | closed unmerged |
| [#230](https://github.com/vahe210991-cloud/InOne-chat/pull/230) | [Draft] feat(feed): isolate encrypted quarantine and processed media storage | `work/feed-media-profile-beta1-2026-11-29` | `a1f38bd4eca85da1698aaf929d657e5a860da3af` | closed unmerged |
| [#229](https://github.com/vahe210991-cloud/InOne-chat/pull/229) | Fix revoked-device purge catalog finalization and startup smoke test | `fix/purge-catalog-finalization-2026-12-08` | `c7111f1abd370156b5f81dd80868026592b80d99` | closed unmerged |
| [#228](https://github.com/vahe210991-cloud/InOne-chat/pull/228) | [Draft] Make account document cleanup durable and retryable | `fix/account-document-purge-retry-2026-12-08` | `151fb577b96ce1766232522f0c3ca1155b4cb120` | closed unmerged |
| [#227](https://github.com/vahe210991-cloud/InOne-chat/pull/227) | Fix revoked-device organization database cleanup | `fix/revoked-device-org-local-erasure-2026-12-08` | `bdfc8e61133cb8867760fae77e8c6c4f57c670d3` | closed unmerged |
| [#225](https://github.com/vahe210991-cloud/InOne-chat/pull/225) | [Validation only] MLS processed-event room ownership fix | `ci/verify-mls-processed-owner-9631909` | `9631909db8dfeeca61286a8797f65de9b6d76391` | closed unmerged |
| [#223](https://github.com/vahe210991-cloud/InOne-chat/pull/223) | build(deps-dev): bump smtp-server from 3.21.3 to 3.21.9 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.9` | `51e54f942cf8587623c31634a0af0b6abaf1010f` | closed unmerged |
| [#222](https://github.com/vahe210991-cloud/InOne-chat/pull/222) | build(deps): bump nodemailer from 10.3.1 to 10.6.3 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.3` | `3647a6b67b4aca262ddababd6d8c9345075e1b48` | closed unmerged |
| [#221](https://github.com/vahe210991-cloud/InOne-chat/pull/221) | build(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.1.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.1.0` | `faf68049e5c2889c46a5eed2f9b30f4d99d9c3ff` | closed unmerged |
| [#220](https://github.com/vahe210991-cloud/InOne-chat/pull/220) | chore(deps): bump libphonenumber-js from 1.13.15 to 1.13.19 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.18` | `8fee4d657a09ec6fa586caa38d5bcd63d85625b6` | closed unmerged |
| [#219](https://github.com/vahe210991-cloud/InOne-chat/pull/219) | build(deps): bump actions/setup-node from 4 to 7 | `dependabot/github_actions/actions/setup-node-7.2.0` | `fe532a4c1c7a60aa646d2ca52ba684a8c6a9fd9f` | closed unmerged |
| [#217](https://github.com/vahe210991-cloud/InOne-chat/pull/217) | build(deps): bump node from 22-alpine to 25-alpine in /inone-development-archive-0.6.0/engine | `dependabot/docker/inone-development-archive-0.6.0/engine/node-25-alpine` | `17ae6552720d6402d059f27f2f248f707ecc78c9` | closed unmerged |
| [#216](https://github.com/vahe210991-cloud/InOne-chat/pull/216) | build(deps): bump node from 22-alpine to 25-alpine in /inone-engine-poc-0.6.0 | `dependabot/docker/inone-engine-poc-0.6.0/node-25-alpine` | `20e3197a37d2158842b587a25f1e7022801eae4a` | closed unmerged |
| [#215](https://github.com/vahe210991-cloud/InOne-chat/pull/215) | fix(security): make PIN and recovery mutations atomic | `work/auth-pin-audit-post-main-2026-12-05` | `a9b0eb1e60c613f01896aa0c888d6ad14c9af841` | closed unmerged |
| [#214](https://github.com/vahe210991-cloud/InOne-chat/pull/214) | Harden MLS legacy ownership inventory | `work/mls-key-material-ownership-2026-12-04` | `9680ba5ad908bd25fefc3d1ac05718fa3c181d16` | closed unmerged |
| [#213](https://github.com/vahe210991-cloud/InOne-chat/pull/213) | Fix MLS Welcome storage-scope isolation | `fix/mls-welcome-storage-scope-2026-12-04` | `5a855838ef0dd727fdc74459c4f74a71da0b1aaa` | closed unmerged |
| [#212](https://github.com/vahe210991-cloud/InOne-chat/pull/212) | [Draft] docs(calls): propose Beta 1.0 WBS and security contracts | `docs/calls-beta1-wbs-identity-control-2026-12-03` | `180f364739183543aa79acb73a9968904d18e103` | closed unmerged |
| [#210](https://github.com/vahe210991-cloud/InOne-chat/pull/210) | [Draft] Organization purge P0 implementation | `feature/beta1-org-purge-p0-execution-2026-11-30` | `645a59b0902e67fc0e1fb0ee521f91b3be89ddb7` | closed unmerged |
| [#209](https://github.com/vahe210991-cloud/InOne-chat/pull/209) | [Draft] CI workbench for organization purge P0 | `audit/beta1-org-purge-p0-1-4-2026-11-30` | `25a1eb1750946990d2db264109db147f11ab64d8` | closed unmerged |
| [#207](https://github.com/vahe210991-cloud/InOne-chat/pull/207) | feat(mobile): integrate organization picker and leave flow | `feature/beta1-organization-picker-leave-main-2026-11-29` | `90ba96cfca2076ec2a08fc919de10f0b325918fb` | closed unmerged |
| [#206](https://github.com/vahe210991-cloud/InOne-chat/pull/206) | feat(branding): integrate native InOne app icon | `feat/branding-inone-icon-main-integration-2026-11-29` | `af7f6f5bf460caf1d372a5f4be4208d314ac6578` | closed unmerged |
| [#204](https://github.com/vahe210991-cloud/InOne-chat/pull/204) | build(deps): bump jni from 0.21.1 to 0.22.4 in /mobile/rust | `dependabot/cargo/mobile/rust/jni-0.22.4` | `5f66d0095ae7ad36c126a0ada4ce84d9efd7348e` | closed unmerged |
| [#203](https://github.com/vahe210991-cloud/InOne-chat/pull/203) | build(deps): bump sha2 from 0.10.9 to 0.11.3 in /mobile/rust | `dependabot/cargo/mobile/rust/sha2-0.11.2` | `7b00dc1d669210835f68a884e6f8eb5f08c315a8` | closed unmerged |
| [#202](https://github.com/vahe210991-cloud/InOne-chat/pull/202) | build(deps): bump nodemailer from 10.3.1 to 10.6.3 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/nodemailer-10.6.1` | `da1a714994725838ca97b721222a4fbd9acb4120` | closed unmerged |
| [#201](https://github.com/vahe210991-cloud/InOne-chat/pull/201) | chore(deps): bump rusqlite from 0.42.0 to 0.43.0 in /inone-engine-poc-0.6.0/mobile-mls/mls-client | `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/rusqlite-0.43.0` | `a3ccaad34bd1622d3ca464a4c48954abda3abd24` | closed unmerged |
| [#199](https://github.com/vahe210991-cloud/InOne-chat/pull/199) | build(deps-dev): bump @noble/curves from 2.0.1 to 2.4.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/curves-2.4.0` | `ded2b1e8e778b14bb826989078f117eb8da6be69` | closed unmerged |
| [#198](https://github.com/vahe210991-cloud/InOne-chat/pull/198) | chore(deps): bump base64 from 0.22.1 to 0.23.1 in /inone-engine-poc-0.6.0/mobile-mls/mls-client | `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/base64-0.23.1` | `e7f827137aaa8dbd2064438e4c34dad4213fc320` | closed unmerged |
| [#196](https://github.com/vahe210991-cloud/InOne-chat/pull/196) | build(deps): bump @matrix-org/matrix-sdk-crypto-wasm from 18.9.0 to 19.1.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/matrix-org/matrix-sdk-crypto-wasm-19.0.1` | `fe0bc42d823e3af4cf6e39dacbc6b3814acb7f4a` | closed unmerged |
| [#195](https://github.com/vahe210991-cloud/InOne-chat/pull/195) | build(deps): bump ureq from 2.12.1 to 3.5.2 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/ureq-3.5.2` | `4313ad0411ba0cb9897c096ef31d7cbef01e97f7` | closed unmerged |
| [#194](https://github.com/vahe210991-cloud/InOne-chat/pull/194) | build(deps): bump ureq from 2.12.1 to 3.5.2 in /inone-engine-poc-0.6.0/mobile-mls/mls-client | `dependabot/cargo/inone-engine-poc-0.6.0/mobile-mls/mls-client/ureq-3.5.2` | `5021cbd4828e0edacef4f60ace813cba4bc5677d` | closed unmerged |
| [#193](https://github.com/vahe210991-cloud/InOne-chat/pull/193) | build(deps-dev): bump @noble/ciphers from 2.1.1 to 2.4.0 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/noble/ciphers-2.4.0` | `31240f12ebfdd53ba691f368380140a197205988` | closed unmerged |
| [#191](https://github.com/vahe210991-cloud/InOne-chat/pull/191) | build(deps-dev): bump smtp-server from 3.21.3 to 3.21.9 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/smtp-server-3.21.7` | `c8178b2c101b82e891ee6ae092703ed51fd03b77` | closed unmerged |
| [#190](https://github.com/vahe210991-cloud/InOne-chat/pull/190) | build(deps): bump actions/setup-node from 4.4.0 to 7.2.0 | `dependabot/github_actions/actions/setup-node-7.1.0` | `24f9816d94864af6d2b890b4a4f9e693065dfecb` | closed unmerged |
| [#188](https://github.com/vahe210991-cloud/InOne-chat/pull/188) | build(deps): bump libphonenumber-js from 1.13.15 to 1.13.18 in /inone-development-archive-0.6.0/engine | `dependabot/npm_and_yarn/inone-development-archive-0.6.0/engine/libphonenumber-js-1.13.17` | `ad9cb78863393fd3efd2423de6b2259d3f5d1195` | closed unmerged |
| [#187](https://github.com/vahe210991-cloud/InOne-chat/pull/187) | Bump actions/github-script from 7.1.0 to 9.0.0 | `dependabot/github_actions/actions/github-script-9.0.0` | `b3f5c11618753d2dcdda550fa8fe6a2cef79cf42` | closed unmerged |
| [#186](https://github.com/vahe210991-cloud/InOne-chat/pull/186) | chore(deps): bump sha2 from 0.10.9 to 0.11.3 in /inone-development-archive-0.6.0/engine/mobile-mls/mls-client | `dependabot/cargo/inone-development-archive-0.6.0/engine/mobile-mls/mls-client/sha2-0.11.2` | `54be729a3492c5d6f0cd25ff21fb94aca0237b87` | closed unmerged |
| [#185](https://github.com/vahe210991-cloud/InOne-chat/pull/185) | build(deps): bump actions/download-artifact from 4.3.0 to 8.0.2 | `dependabot/github_actions/actions/download-artifact-8.0.2` | `5fba73147ff656fe96c45a08d031b63902f0140d` | closed unmerged |
| [#183](https://github.com/vahe210991-cloud/InOne-chat/pull/183) | build(deps): bump anchore/sbom-action from 0.24.0 to 0.24.4 | `dependabot/github_actions/anchore/sbom-action-0.24.4` | `4bd9b9533f52c878acd4f43c0de30365abbca6ac` | closed unmerged |
| [#182](https://github.com/vahe210991-cloud/InOne-chat/pull/182) | chore(deps): bump actions/upload-artifact from 4.6.2 to 7.0.2 | `dependabot/github_actions/actions/upload-artifact-7.0.2` | `10742617593aa09dfcb419b2514e9ecc2f34ddb4` | closed unmerged |
| [#181](https://github.com/vahe210991-cloud/InOne-chat/pull/181) | chore(deps): bump actions/checkout from 4.2.2 to 7.0.1 | `dependabot/github_actions/actions/checkout-7.0.1` | `61c3cacd956e70f28605dde41fc1ff33ae3c7629` | closed unmerged |
| [#180](https://github.com/vahe210991-cloud/InOne-chat/pull/180) | build(deps): bump node from 22-alpine to 26-alpine in /inone-development-archive-0.6.0/engine | `dependabot/docker/inone-development-archive-0.6.0/engine/node-26-alpine` | `bbffed291787f11f0a5781c3dad54a14337d45aa` | closed unmerged |
| [#179](https://github.com/vahe210991-cloud/InOne-chat/pull/179) | build(deps): bump node from 22-alpine to 26-alpine in /inone-engine-poc-0.6.0 | `dependabot/docker/inone-engine-poc-0.6.0/node-26-alpine` | `4341956d6823614cbe51b9927aa9ae8ecb27d665` | closed unmerged |
| [#178](https://github.com/vahe210991-cloud/InOne-chat/pull/178) | build(deps): bump devcontainers/javascript-node from 1-22-bookworm to 5-26-bookworm in /.devcontainer | `dependabot/docker/dot-devcontainer/devcontainers/javascript-node-5-26-bookworm` | `38f674576401d319f5f07e933a8236a42e902b57` | closed unmerged |
| [#175](https://github.com/vahe210991-cloud/InOne-chat/pull/175) | feat(chats): complete Beta 1.0 chat, group and contact flows | `work/chat-groups-beta1-implementation-2026-11-26` | `0f9cc4c60e10c2ba08b52db0d0e8e96d603d81c8` | closed unmerged |
| [#174](https://github.com/vahe210991-cloud/InOne-chat/pull/174) | [Draft] feat(feed): add media-first Beta 1 domain foundation and API proposal | `feat/feed-domain-foundation-beta1-main-7d34b99-20261127` | `c2d43f91052f21d193a496a046f695c9d1011fb6` | closed unmerged |
| [#173](https://github.com/vahe210991-cloud/InOne-chat/pull/173) | [Draft] fix(mls): block membership revocation outside MLS commits | `fix/profile-sec-mls-membership-revocation-2026-11-26` | `e13bc51b95f90acc4dbd8f4023fe2b9239b71aa8` | closed unmerged |
| [#171](https://github.com/vahe210991-cloud/InOne-chat/pull/171) | feat(auth): wire Beta 1 registration, login and recovery screens | `feat/auth-screen-backend-wiring-beta1-2026-11-26` | `814e05ad68ce3ee95d843042469eee605c42aa3c` | closed unmerged |
| [#170](https://github.com/vahe210991-cloud/InOne-chat/pull/170) | [Draft] docs(audit): account and organization profiles Beta 1.0 plan | `audit/account-organization-profiles-beta1-main-7d34b99-20261126` | `89252ee440d194284b3641f1733dff588c4ed749` | closed unmerged |
| [#169](https://github.com/vahe210991-cloud/InOne-chat/pull/169) | [Draft] security(beta1): validate stable OpenMLS 0.9.2 with patched SQLCipher | `security/prototype/openmls-092-sqlcipher-compat-2026-11-26` | `5f3c2e497be483090dc131c37a1019140cc9a9ba` | closed unmerged |
| [#167](https://github.com/vahe210991-cloud/InOne-chat/pull/167) | [Draft] docs(audit): Beta 1.0 feed and profile implementation plan | `audit/feed-profile-beta1-main-216c6d9-20261126` | `f539d38212bd1add9d811c3821575a3e3a000d88` | closed unmerged |
| [#165](https://github.com/vahe210991-cloud/InOne-chat/pull/165) | [Draft] security(beta1): validate stable OpenMLS 0.9.2 with patched SQLCipher | `security/prototype-openmls-092-sqlcipher-compat-2026-11-26` | `8f9dea583020d4fbb25bd8e24f6b255385adb6a2` | closed unmerged |
| [#164](https://github.com/vahe210991-cloud/InOne-chat/pull/164) | test: extend OpenMLS 0.10 legacy signer compatibility prototype | `security/prototype-openmls-signer-compat-2026-11-26` | `14a3b14ffc88a23bfa43f620ef437d1d6cd3c620` | closed unmerged |
| [#163](https://github.com/vahe210991-cloud/InOne-chat/pull/163) | [Draft] security: prove OpenMLS 0.10 SQLCipher compatibility | `security/prototype-openmls-0.10-sqlcipher-2026-11-26` | `93547051116a6101a22ab5aaf420f2fe9fcda10a` | closed unmerged |
| [#162](https://github.com/vahe210991-cloud/InOne-chat/pull/162) | [Draft] feat(branding): add editable InOne app icon master | `feat/branding-inone-app-icon-2026-11-26` | `b0bf3d91943e08003e2adcf9ab5a2cfb440e577f` | closed unmerged |
| [#161](https://github.com/vahe210991-cloud/InOne-chat/pull/161) | [Draft] feat(mobile): add native organization picker screen | `feature/beta1-org-picker-screen-2026-11-26` | `fe81bd08bd434ace6a65dcf79f05ccb9f31839ec` | closed unmerged |
| [#160](https://github.com/vahe210991-cloud/InOne-chat/pull/160) | docs: approve Free-first monetization and Creator Economy strategy | `docs/monetization-growth-strategy-2026-11-25` | `643912f45e438898ee1dc278c6f3b8baccf223b8` | closed unmerged |
| [#159](https://github.com/vahe210991-cloud/InOne-chat/pull/159) | [Draft] security(beta1): Stage 5 supply-chain and production hardening | `security/beta1-stage5-supply-chain-main-2026-11-25` | `279048ff9344a7fe02240b12dffc1749bc352d72` | closed unmerged |
| [#157](https://github.com/vahe210991-cloud/InOne-chat/pull/157) | [Draft] security(beta1): Stage 5 supply-chain and production hardening | `security/beta1-stage5-supply-chain-2026-11-25` | `9b93e535f58e2019ee9abebef81ed93aba84b95d` | closed unmerged |
| [#154](https://github.com/vahe210991-cloud/InOne-chat/pull/154) | [Draft] security(beta1): Stage 4 database integrity and FCM race hardening | `security/beta1-stage4-db-integrity-2026-11-25` | `c18532448bdc5a90c0067948c0122cc352453b67` | closed unmerged |
| [#152](https://github.com/vahe210991-cloud/InOne-chat/pull/152) | [Draft] security(beta1): Stage 3 runtime, proxy, logging and JWKS hardening | `security/beta1-stage3-runtime-hardening-2026-11-25` | `802f9e5f2a7487be01a901b6c133f614163b85ec` | closed unmerged |
| [#136](https://github.com/vahe210991-cloud/InOne-chat/pull/136) | CI: produce unsigned iOS diagnostic IPA artifact | `feature/ios-unsigned-build-2026-11-22` | `bd160635fe98fa9435aecff0b3b49224758a08e1` | closed unmerged |
| [#135](https://github.com/vahe210991-cloud/InOne-chat/pull/135) | [Draft] security(beta1): combined Stage 1+2 authorization and file lifecycle remediation | `security/beta1-backend-remediation-2026-11-24` | `7b8af4f00c15db759253dd9ce7b7666dda9eab3b` | closed unmerged |
| [#134](https://github.com/vahe210991-cloud/InOne-chat/pull/134) | [Temporary CI] Verify MLS fixes at 69ba6ad | `ci/verify-mls-fixes-final-2026-11-23` | `69ba6adc66f6f5937c0568eb13c33da81e5ca085` | closed unmerged |
| [#133](https://github.com/vahe210991-cloud/InOne-chat/pull/133) | [Temporary CI] Verify MLS recovery fixes at 86cf08e | `ci/verify-mls-fixes-2026-11-23` | `86cf08e3241e65086894697711882129fe4f556a` | closed unmerged |
| [#132](https://github.com/vahe210991-cloud/InOne-chat/pull/132) | [Draft] MLS production acceptance: crash consistency, push, recovery and device gates | `work/mls-production-acceptance-2026-11-23` | `b0c0f04e26d7bb8eddb3768b9e622ed20f3247b2` | closed unmerged |
| [#131](https://github.com/vahe210991-cloud/InOne-chat/pull/131) | [Integration][CI validation] Beta 1.0 G2 organization requests + Engine B MLS | `feature/beta1-screen-backend-wiring-2026-11-23` | `984d9e2afa6734ac14269fdee6ad787df84b123b` | closed unmerged |
| [#130](https://github.com/vahe210991-cloud/InOne-chat/pull/130) | Draft: sync G2 Engine B Flutter integration onto current main | `integration/g2-engine-b-pr90-pr94-main-sync-2026-11-22` | `408c4c89bfaf6d7e1aa3e8661c0a1dc30c908ac6` | closed unmerged |
| [#129](https://github.com/vahe210991-cloud/InOne-chat/pull/129) | [Draft][CI mirror] Validate G2 PR #128 exact SHA | `ci/g2-pr128-exact-sha-2026-11-22` | `6470e4f4ff13e9e8e42457ccf52f8e86c911c5f7` | closed unmerged |
| [#128](https://github.com/vahe210991-cloud/InOne-chat/pull/128) | [Draft] G2: prepare selective PR #90 integration on canonical Engine B | `integration/g2-pr90-engine-b-main-2026-11-22-r1` | `6470e4f4ff13e9e8e42457ccf52f8e86c911c5f7` | closed unmerged |
| [#126](https://github.com/vahe210991-cloud/InOne-chat/pull/126) | [Draft] Reconcile G2 attachments with persistent Engine B after #119 | `integration/beta1-mls-g2-main-2026-11-22` | `97e1b14d9405f2dac4e1fafcfe3270fc2552825a` | closed unmerged |
| [#125](https://github.com/vahe210991-cloud/InOne-chat/pull/125) | [Draft] Reconcile PRs #116/#117 with post-#119 Engine B baseline | `fix/reconcile-pr-116-117-after-119-2026-11-22` | `bfeb4e1080f1ef761fb86489c2faedbc83ed07e6` | closed unmerged |
| [#124](https://github.com/vahe210991-cloud/InOne-chat/pull/124) | Draft: integrate persistent MLS Flutter operations on Engine B | `integration/g2-engine-b-pr90-pr94-2026-11-22` | `91814c840da9e0b045d36afa7eec5091938e2199` | closed unmerged |
| [#123](https://github.com/vahe210991-cloud/InOne-chat/pull/123) | fix(backend): harden FILES_DIR restore safety | `fix/backend-files-restore-safety-2026-11-21` | `586d4ecb807e6efe2ab729693f3071a349a9df13` | closed unmerged |
| [#122](https://github.com/vahe210991-cloud/InOne-chat/pull/122) | fix(backend): harden backup restore verification | `fix/backend-backup-restore-verification-2026-11-21` | `69e534a2d1f6409fd7f24530af55d91b13f09255` | closed unmerged |
| [#121](https://github.com/vahe210991-cloud/InOne-chat/pull/121) | test(backend): repair Docker Compose runtime acceptance | `fix/backend-compose-runtime-acceptance-2026-11-21` | `7428648a05eb6955a063d500ed8ba58211103698` | closed unmerged |
| [#120](https://github.com/vahe210991-cloud/InOne-chat/pull/120) | fix(backend): establish canonical InOne backend identity | `fix/canonical-backend-identity-2026-11-21` | `fb3716da5bd9a5734964f9cd8d54c64d39231e7b` | closed unmerged |
| [#119](https://github.com/vahe210991-cloud/InOne-chat/pull/119) | [Draft] MLS: persistent session lifecycle in canonical Engine B | `feat/issue-114-engine-b-session-resume-2026-11-21` | `07cf74e3ae6b5f1dba6fb59425c1498259757d52` | closed unmerged |
| [#118](https://github.com/vahe210991-cloud/InOne-chat/pull/118) | feat(push): durable FCM FID notifications and Flutter receive pipeline | `feature/push-notifications-foundation-2026-11-21` | `7e2f0afa8e52359f2f59004f95710689bdc0aa99` | closed unmerged |
| [#117](https://github.com/vahe210991-cloud/InOne-chat/pull/117) | [Draft] MLS: extend canonical Engine B key-store lifecycle contract | `feat/issue-114-canonical-engine-b-ffi-2026-11-21` | `3984a222e50588038258064630cec2580d77c684` | closed unmerged |
| [#116](https://github.com/vahe210991-cloud/InOne-chat/pull/116) | [Draft] Reconcile G2 MLS attachments with canonical engine | `feat/canonical-mls-g2-reconciliation-2026-11-21` | `32b94020d94660413aa16175880676de7745b174` | closed unmerged |
| [#115](https://github.com/vahe210991-cloud/InOne-chat/pull/115) | ci: harden GitHub Actions and validate Dev Container runtime | `chore/ci-infrastructure-hardening-2026-11` | `a88533d96e661b4319f4fe4057a5869bfeea017f` | closed unmerged |
| [#113](https://github.com/vahe210991-cloud/InOne-chat/pull/113) | [Draft] test(mls): crash recovery at every inbound inbox journal boundary | `fix/issue-1-inbox-boundaries-main-2026-11-20` | `9cc1519c1f37a3dc9da5218398b66e51ce66e935` | closed unmerged |
| [#112](https://github.com/vahe210991-cloud/InOne-chat/pull/112) | chore(devcontainer): use current engine and preserve PostgreSQL 16/18 split | `chore/codespaces-postgres18-current-engine-2026-11-20` | `ec0769861da8643129db9553e9534dedd7aa2cb0` | closed unmerged |
| [#111](https://github.com/vahe210991-cloud/InOne-chat/pull/111) | test(mls): prove crash consistency at inbox journal boundaries | `fix/issue-1-inbox-write-boundaries-2026-11-20` | `ece97565e76bb6edb531aeebda197ac7bd4f94b2` | closed unmerged |
| [#109](https://github.com/vahe210991-cloud/InOne-chat/pull/109) | [Ops] Add read-only audit for legacy MLS message reservations | `chore/legacy-client-message-pending-audit-2026-11-20` | `9c1bc875abd1e65d83cfb3011fe6d0223bbcfcc2` | closed unmerged |
| [#108](https://github.com/vahe210991-cloud/InOne-chat/pull/108) | [CI validation] G2 MLS fixes on exact source head | `ci/g2-mls-validation-2026-11-20` | `c3b04a656ce81c8b5304d739a6a9cd03a242b3c3` | closed unmerged |
| [#107](https://github.com/vahe210991-cloud/InOne-chat/pull/107) | [P0] Make server-side MLS message idempotency atomic | `fix/server-message-idempotency-atomic-2026-11-20` | `8370ca3c2e73a0c387a89c5016efa7d68a7c7c0e` | closed unmerged |
| [#106](https://github.com/vahe210991-cloud/InOne-chat/pull/106) | feat(mobile): connect Firebase Installation ID registration | `feature/firebase-native-platforms-2026-11-20` | `87c3ac1b4c35989721adffbbd785f98596cb75de` | closed unmerged |
| [#105](https://github.com/vahe210991-cloud/InOne-chat/pull/105) | [P0] Prove MLS SQLCipher crash consistency | `feature/p0-mls-crash-consistency-2026-11-20` | `d3a88cf15a35d7c24a03c793e92086633493b101` | closed unmerged |
| [#104](https://github.com/vahe210991-cloud/InOne-chat/pull/104) | feat(mobile): add typed device push token repository | `feat/p2-push-repository-2026-11-20` | `4925123fd9aa420fbb1b872713cb349f6cda292d` | closed unmerged |
| [#103](https://github.com/vahe210991-cloud/InOne-chat/pull/103) | docs(p2): audit push token and profile integration gaps | `audit/p2-push-profile-2026-11-20` | `0cba8a1661c68709e44e3dcca917b27dd9867141` | closed unmerged |
| [#102](https://github.com/vahe210991-cloud/InOne-chat/pull/102) | A2: deterministic FRB contract and platform reconciliation | `feature/a2-frb-contract-reconciliation-2026-11-20` | `cb154337de40fc03d9e90f39dd02fb2695e0673a` | closed unmerged |
| [#101](https://github.com/vahe210991-cloud/InOne-chat/pull/101) | ci: complete P1 validation triggers and retain evidence | `ci/p1-complete-validation-artifacts-2026-11-19` | `af347004cad2165cf61c2b97396da6d623971bb5` | closed unmerged |
| [#100](https://github.com/vahe210991-cloud/InOne-chat/pull/100) | fix(mls): harden incoming processing and access failures | `fix/p1-canonical-mls-utf8-inbox-2026-11-19` | `d9c0fb3e628829d17f055e782bde63f555548724` | closed unmerged |
| [#99](https://github.com/vahe210991-cloud/InOne-chat/pull/99) | test(mls): harden unreadable payload and durable inbox regressions | `fix/p1-mls-resilience-tests-2026-11-19` | `c6b4845310d488cc08843e3343488044edb06fa0` | closed unmerged |
| [#98](https://github.com/vahe210991-cloud/InOne-chat/pull/98) | test(mls): cover access failures without room desync | `fix/p1-mls-access-error-regressions-2026-11-19` | `7880a860fed33b56fc1ef81c94db931908157af5` | closed unmerged |
| [#96](https://github.com/vahe210991-cloud/InOne-chat/pull/96) | fix(beta1): close critical backend P0 authorization and atomicity gaps | `fix/beta1-p0-backend-2026-11-19` | `39a3d7ee92ed788980846f5c188af954c9d368ef` | closed unmerged |
| [#95](https://github.com/vahe210991-cloud/InOne-chat/pull/95) | fix(mls): harden Rust FFI lifecycle and panic boundaries | `fix/a1-rust-ffi-concurrency-2026-11-19` | `7aa7e8b9c6e6c13ed5eb497b48732ece60407c5c` | closed unmerged |
| [#94](https://github.com/vahe210991-cloud/InOne-chat/pull/94) | fix(android): bypass PathProvider JNI lookup in MLS runtime | `fix/android-path-provider-jni-smoke-2026-11-19d` | `ce47f732cc4d7dd34a66e7d0b9e8be57c9da11a3` | closed unmerged |
| [#93](https://github.com/vahe210991-cloud/InOne-chat/pull/93) | [Superseded] Android PathProvider JNI smoke fix | `fix/android-path-provider-jni-smoke-2026-11-19c` | `2eb9978bff5d044d7c35b2ef1aed0a7c52695132` | closed unmerged |
| [#92](https://github.com/vahe210991-cloud/InOne-chat/pull/92) | fix(android): restore native Keystore runtime smoke | `fix/android-keystore-runtime-smoke-2026-11-19` | `a1914689636403fcac91f84321773028bebdf24b` | closed unmerged |
| [#91](https://github.com/vahe210991-cloud/InOne-chat/pull/91) | [Superseded] Android PathProvider JNI smoke fix | `fix/android-path-provider-jni-smoke-2026-11-19b` | `e353cc214622700ba0ef6ae89f12379c96efe2d0` | closed unmerged |
| [#90](https://github.com/vahe210991-cloud/InOne-chat/pull/90) | [Draft] G2 MLS: persistent messaging, encrypted attachments and device-bound downloads | `fix/g2-mls-ffi-hardening-2026-11-19` | `074e76014f33f46085d46cad93007a0fbc849215` | closed unmerged |
| [#88](https://github.com/vahe210991-cloud/InOne-chat/pull/88) | ci(g2): validate exact G2 head | `ci/g2-exact-head-validation-2026-11-18` | `ff0325b20a44dc8e5f96213eea28f259ffdad417` | closed unmerged |
| [#87](https://github.com/vahe210991-cloud/InOne-chat/pull/87) | feat(beta1): connect G2 platform organization request screens | `feat/beta1-g2-org-admin-requests-2026-11-18` | `eab331fa4efb36cc1f69e8f11ce0c4436fe4fee1` | closed unmerged |
| [#85](https://github.com/vahe210991-cloud/InOne-chat/pull/85) | audit(beta1): start G2 native MLS acceptance | `feat/beta1-g2-mls-audit-2026-11-18` | `7133d9b3304d037ac1038a1ce0db5aa25b62c4e0` | closed unmerged |
| [#84](https://github.com/vahe210991-cloud/InOne-chat/pull/84) | docs(beta1): record G1 native UI merge and CI closeout | `docs/g1-native-ui-closeout-2026-11-18` | `a87c2617e9dfa40fe6c1cea0536d442c0987a027` | closed unmerged |
| [#83](https://github.com/vahe210991-cloud/InOne-chat/pull/83) | chore(bots): sync branch with main | `main` | `ef626c0d7c125f2f4c761e02992b475d1b2dd2e4` | closed unmerged |
| [#82](https://github.com/vahe210991-cloud/InOne-chat/pull/82) | feat(beta1): switch production mobile entry to native Dart UI | `feat/beta1-native-dart-ui-g1-2026-11-18` | `dde4de9922a328c9016ad34e3e770cc234b50b45` | closed unmerged |
| [#81](https://github.com/vahe210991-cloud/InOne-chat/pull/81) | audit(beta1): record G1 native UI blockers and migration path | `audit/beta1-g1-native-ui-2026-11-18` | `d658659deb8b28daaf7b29900fc5b4e73e7cf6c6` | closed unmerged |
| [#79](https://github.com/vahe210991-cloud/InOne-chat/pull/79) | feat(beta1): integrate verified Beta 1.0 platform history | `feature/email-delivery-service-2026-11-16-b1` | `1a21398a003e9dfe952ad2bef8ac7442c3194be3` | closed unmerged |
| [#78](https://github.com/vahe210991-cloud/InOne-chat/pull/78) | docs: record current Beta 1.0 integration evidence | `docs/beta1-email-delivery-stage-report-integration-2026-11-18` | `9494fba3980c832f3e63b3b70263688af5d4a8cc` | closed unmerged |
| [#77](https://github.com/vahe210991-cloud/InOne-chat/pull/77) | docs: record Beta 1.0 email delivery stage and merge gates | `docs/beta1-email-delivery-stage-report-2026-11-18` | `c7ed9f675318eb86c6ce6b8804af076c30645e05` | closed unmerged |
| [#76](https://github.com/vahe210991-cloud/InOne-chat/pull/76) | chore: sync Beta 1 screen/API base into email readiness branch | `feature/beta1-screen-api-integration-2026-11-12` | `ed7d54754e658a257272722b1219b864c56b94d5` | closed unmerged |
| [#75](https://github.com/vahe210991-cloud/InOne-chat/pull/75) | chore: sync latest main into email delivery readiness branch | `main` | `d9d699f1c7e27107123c8a019a780f7060531a08` | closed unmerged |
| [#74](https://github.com/vahe210991-cloud/InOne-chat/pull/74) | test(email): verify registration through PostgreSQL outbox and SMTP | `feature/registration-email-live-smoke-2026-11-18` | `1b676a8c7ca86488e7b4dd32e009f3e43aff055a` | closed unmerged |
| [#73](https://github.com/vahe210991-cloud/InOne-chat/pull/73) | fix(email): enforce canonical outbox encryption key encoding | `fix/email-outbox-key-canonicalization-2026-11-17` | `09d1e86141a4256258315bd8613987344b7a3e35` | closed unmerged |
| [#72](https://github.com/vahe210991-cloud/InOne-chat/pull/72) | fix(email): repair recovery URL syntax blocking validation | `fix/email-ci-server-regex-2026-11-17` | `624dfa4489eb6aafec16c7a3320523e74a0ad44b` | closed unmerged |
| [#71](https://github.com/vahe210991-cloud/InOne-chat/pull/71) | fix(email): harden outbox shutdown and encryption key parsing | `fix/email-delivery-shutdown-and-key-hardening-2026-11-17` | `6d48b3a62664ec9a2dcd332d8ce25858fe754cd7` | closed unmerged |
| [#70](https://github.com/vahe210991-cloud/InOne-chat/pull/70) | test: fix Email Delivery and Flutter validation readiness | `fix/email-delivery-test-readiness-2026-11-17` | `b0f0e66e61d006bf5ec33581b093ed676a397f54` | closed unmerged |
| [#69](https://github.com/vahe210991-cloud/InOne-chat/pull/69) | fix(beta1): close backend test-readiness gaps | `fix/beta1-test-readiness-2026-11-16b` | `a818fc1e8de8098c075b1031b5c77529fa2df917` | closed unmerged |
| [#68](https://github.com/vahe210991-cloud/InOne-chat/pull/68) | fix(ci): make Beta 1 validation safe and executable | `fix/beta1-test-readiness-2026-11-16` | `4b1bc7c282db6b0278aabf0621506dce06182dba` | closed unmerged |
| [#67](https://github.com/vahe210991-cloud/InOne-chat/pull/67) | fix: restore Beta 1 pre-test validation | `fix/beta1-pretest-readiness-2026-11-16` | `273253f7eccb29087a17a85dc634f57ad1570eb5` | closed unmerged |
| [#66](https://github.com/vahe210991-cloud/InOne-chat/pull/66) | fix(ci): remove write access from backend PR formatting job | `fix/ci-readonly-rust-format-2026-11-16` | `2aaf8e33f4d00b1fa95c0deb857ac40f3300b2a2` | closed unmerged |
| [#65](https://github.com/vahe210991-cloud/InOne-chat/pull/65) | fix(api): prevent internal error detail disclosure | `fix/api-error-disclosure-2026-11-16` | `aa1be7ef260e71750b1e469afe42d5e2436d870a` | closed unmerged |
| [#64](https://github.com/vahe210991-cloud/InOne-chat/pull/64) | fix(email): renew outbox leases during long SMTP sends | `fix/email-outbox-lease-renewal-2026-11-16` | `d3e17b995025535a6db23d580651d17ac7425790` | closed unmerged |
| [#63](https://github.com/vahe210991-cloud/InOne-chat/pull/63) | fix(security): remove test private keys and harden Flutter CI | `fix/security-hygiene-and-ci-2026-11-16` | `35e5729464f5d598f1c14fc234d0680d76a1cfc1` | closed unmerged |
| [#61](https://github.com/vahe210991-cloud/InOne-chat/pull/61) | feat(email): build durable Email Delivery service | `feature/email-delivery-service-2026-11-16-b1` | `1a21398a003e9dfe952ad2bef8ac7442c3194be3` | closed unmerged |
| [#59](https://github.com/vahe210991-cloud/InOne-chat/pull/59) | [Draft] MLS: complete encrypted attachment send and receive pipeline | `feat/mls-encrypted-attachment-flow-2026-11-15` | `01841ab332aae1274a4926128986885a3e1da2dc` | closed unmerged |
| [#58](https://github.com/vahe210991-cloud/InOne-chat/pull/58) | [Draft] Mobile: port persistent Rust MLS runtime and Flutter bridge | `feat/native-mls-persistent-ffi-2026-11-15` | `6460914ce198f658c528e95dccc467518b05c459` | closed unmerged |
| [#57](https://github.com/vahe210991-cloud/InOne-chat/pull/57) | [Draft] MLS: add AES-256-GCM attachment crypto core | `feat/mls-attachment-aead-core-2026-11-15` | `79c81ef8c753de9109bf874d52154c307b103488` | closed unmerged |
| [#56](https://github.com/vahe210991-cloud/InOne-chat/pull/56) | [Draft] Mobile: add authenticated transport for revocable file downloads | `feat/mobile-authenticated-file-download-transport-v2-2026-11-15` | `019d1cad8484a140f6c6af5f02fd4abdda5da9cc` | closed unmerged |
| [#55](https://github.com/vahe210991-cloud/InOne-chat/pull/55) | [Draft] Mobile: add authenticated transport for revocable file downloads | `feat/mobile-authenticated-file-download-transport-2026-11-15` | `65da29d049f4be6d91264da4901e0a86c1fe0e8e` | closed unmerged |
| [#54](https://github.com/vahe210991-cloud/InOne-chat/pull/54) | [Draft] Security: make file downloads device-bound and revocable | `fix/backend-revocable-file-downloads-2026-11-15` | `ecded3e8bcc549a5b5e95e15bad587ecbdd289f2` | closed unmerged |
| [#53](https://github.com/vahe210991-cloud/InOne-chat/pull/53) | docs: Stage 4 and Flutter MLS integration audit | `task/beta1-stage4-mls-merge-audit-2026-11-14` | `817165485562fdf5bec06df0d013f846671d919b` | closed unmerged |
| [#52](https://github.com/vahe210991-cloud/InOne-chat/pull/52) | Flutter-native Beta 1.0 migration and legacy HTML archival | `feat/flutter-ui-dart-migration-2026-11-14` | `54313a6672d951f002fa17c919e37b04e6f9eedc` | closed unmerged |
| [#49](https://github.com/vahe210991-cloud/InOne-chat/pull/49) | Beta 1.0: native Flutter Chats screen backed by rooms API | `feature/beta1-native-chats-screen-2026-11-12` | `cd98371c51333a9bf0058581dc4f512359922286` | closed unmerged |
| [#48](https://github.com/vahe210991-cloud/InOne-chat/pull/48) | Beta 1.0: screen API integration and typed Flutter registration slice | `feature/beta1-screen-api-integration-2026-11-12` | `ed7d54754e658a257272722b1219b864c56b94d5` | closed unmerged |
| [#47](https://github.com/vahe210991-cloud/InOne-chat/pull/47) | Docs: Beta 1.0 system audit, service map and UI gap plan | `docs/beta1-system-audit-ui-gap-plan-2026-11-12` | `235347012fd95844cac3d6f98f081143498d8880` | closed unmerged |
| [#46](https://github.com/vahe210991-cloud/InOne-chat/pull/46) | docs(report): record Stage 4 CI triage and current handoff | `docs/stage-4-native-mls-triage-2026-11-11` | `211ff4800311149117be3bc27fb1548bd6688ec6` | closed unmerged |
| [#45](https://github.com/vahe210991-cloud/InOne-chat/pull/45) | Stage 4 — Native MLS runtime hardening for Beta 1.0 | `feature/stage-4-native-mls-runtime-2026-11-11` | `016ba75045412652d362fa8c94ee166bfa371c23` | closed unmerged |
| [#44](https://github.com/vahe210991-cloud/InOne-chat/pull/44) | feat(api): add canonical Beta 1 API contracts and route guards | `feature/stage-3-api-contracts-2026-11-11` | `28e9a94f3d2c7b86ed11d45ec2be92265ca0c635` | closed unmerged |
| [#43](https://github.com/vahe210991-cloud/InOne-chat/pull/43) | chore: remove confirmed duplicate archive README | `cleanup/remove-duplicate-archive-readme-2026-11-11` | `a69ee05b288ff2e0270bcccdc8f6497c8539d17c` | closed unmerged |
| [#42](https://github.com/vahe210991-cloud/InOne-chat/pull/42) | [Draft] Security: verify F-01/F-02 org-link revocation races on PostgreSQL | `security/f01-f02-pg-verify-2026-11-10` | `08b0e8e74e183233a8a004e69adf68f9aec809dc` | closed unmerged |
| [#40](https://github.com/vahe210991-cloud/InOne-chat/pull/40) | feat(mls): connect persistent OpenMLS client to Flutter via FRB | `feat/openmls-frb-bridge` | `bc0a2656fe63d5a5df15b3e02a0a4c0d1bcf8248` | closed unmerged |
| [#39](https://github.com/vahe210991-cloud/InOne-chat/pull/39) | feat(mls): adopt Flutter session in persistent OpenMLS client | `feat/openmls-client-ci-baseline` | `7dcf8d3771b506582cf00cc2c5228838ff403da7` | closed unmerged |
| [#37](https://github.com/vahe210991-cloud/InOne-chat/pull/37) | Connect owner-approved HTML screens to Flutter WebView | `feat/ui-approval-webview-runtime-2026-11-09` | `7d356aa0b46d9e00a7b8391f657a08d173bc1764` | closed unmerged |
| [#36](https://github.com/vahe210991-cloud/InOne-chat/pull/36) | Import and verify owner-approved UI archive | `task/ui-archive-import-2026-11-09` | `27cbfe889aadfab7b585abb34009182dae06366c` | closed unmerged |
| [#35](https://github.com/vahe210991-cloud/InOne-chat/pull/35) | feat(ui): integrate owner-approved Beta 1.0 screen assets | `feat/beta1-ui-source-integration` | `fdd39d66ce05b1f598d57a928b705344e1963a27` | closed unmerged |
| [#31](https://github.com/vahe210991-cloud/InOne-chat/pull/31) | feat(ui): begin Claude screen handoff integration for Beta 1.0 | `feat/claude-ui-beta1-integration` | `f522908e16c0a97bd5a988913196d9c63fa52340` | closed unmerged |
| [#30](https://github.com/vahe210991-cloud/InOne-chat/pull/30) | feat(mobile): add typed authenticated chat room list | `feat/beta1-chat-room-list-data` | `204893ebb9421f9b9ad8b1beb607165727ff254e` | closed unmerged |
| [#28](https://github.com/vahe210991-cloud/InOne-chat/pull/28) | feat(mobile): unified 95-screen QA host and backend API test layer | `feat/beta1-full-screen-api-harness` | `645bc579857d87fb5ac21d983fa189a4f330d87e` | closed unmerged |
| [#25](https://github.com/vahe210991-cloud/InOne-chat/pull/25) | P0: durable MLS recovery, membership consistency and idempotent claims | `recovery/p0-reimplementation` | `addd47da245b6452c9f700c7e10b8d0585aad295` | closed unmerged |
| [#24](https://github.com/vahe210991-cloud/InOne-chat/pull/24) | P0 recovery: apply Rust 1.91 formatting and rerun full validation | `recovery/p0-wave3-rustfmt` | `c5f3c192acef0b6a7a8dc802fbe72c0adafbefb1` | closed unmerged |
| [#23](https://github.com/vahe210991-cloud/InOne-chat/pull/23) | feat(mobile): add typed backend API transport foundation | `feat/beta1-backend-api-foundation` | `49d0ee43295615c71bba9dabf878f40cf4d4c3b4` | closed unmerged |
| [#22](https://github.com/vahe210991-cloud/InOne-chat/pull/22) | feat(backend): publish restored P0 engine and MLS core | `recovery/p0-wave3-applied` | `f6c88eb6c98a0195ed12ef11f76e376f73e4f1c9` | closed unmerged |
| [#21](https://github.com/vahe210991-cloud/InOne-chat/pull/21) | feat(mobile): integrate approved InOne screens in Flutter WebView | `feat/beta1-approved-html-webview` | `20ac56b07b16f5e6fe9be81730398b37a6d8cfc9` | closed unmerged |
| [#20](https://github.com/vahe210991-cloud/InOne-chat/pull/20) | docs: add Flutter screen handoff contract for Claude | `docs/flutter-screen-handoff-claude` | `8d7128957d8c1120e7c32cd5e04dc703ab300ce8` | closed unmerged |
| [#19](https://github.com/vahe210991-cloud/InOne-chat/pull/19) | Recovery: validate P0 core with restored base reference client | `recovery/p0-wave3-validation-rerun` | `762e3eca8ccb2e34965441114cc29b63083aa0f9` | closed unmerged |
| [#18](https://github.com/vahe210991-cloud/InOne-chat/pull/18) | Recovery: validate and restore P0 backend + MLS core | `recovery/p0-wave3-validation` | `2776a275a5b74a2458759beb106846262cc5c3f0` | closed unmerged |
| [#15](https://github.com/vahe210991-cloud/InOne-chat/pull/15) | docs: record approved InOne identity, localization and design decisions | `cto/inone-audit-2026-11-08` | `a07815227ecf004628f5b3b94154a4f16de8d1bd` | closed unmerged |
| [#10](https://github.com/vahe210991-cloud/InOne-chat/pull/10) | CI: add Node, PostgreSQL and Rust validation workflow | `ci/inone-engine-validation-2026-11-07` | `e9bbe3ee44077aef9d11cf8804f6c760c727a89e` | closed unmerged |

## Initial risk findings

1. The repository has a large branch surface (309 refs), so deleting by age/name is unsafe.
2. Multiple parallel workstreams exist, including Feed, Calls, MLS, Identity, Flutter, CI and dependency updates. They require grouped diff review rather than blanket cleanup.
3. Several PRs are draft and some target non-main branches. Their base ancestry must be preserved when checking whether their work landed.
4. Dependabot branches exist for both current mobile paths and archived Engine/MLS paths. A package bump in an archive is not automatically a current product dependency.
5. Open PR #355 (`audit/behavioral-coverage-181-actions-2026-12-26`, head `dd0003401f265d1a28039c105d2a3ea4403a5b4b`) has a reported exact-SHA acceptance workflow failure in the available run history; do not treat prior CI as green. The run payload included a different tested commit SHA (`bc71b9b639f3a9545b7da3107a3581361ae7b590`), so the run must be reconciled with the PR's current head before any acceptance claim.
6. The main HEAD has several required workflows still queued/in progress at inventory time; final main acceptance cannot yet be asserted.

## Classification status

The branch list is complete for the four pages returned. Per-branch classification A/B/C/D/E remains **pending individual diff and SHA-specific CI review**. No branch has been deleted and no existing PR has been closed as part of this initial inventory. This conservative hold is intentional to avoid loss of unique work.

## Next actions

1. Compare every branch SHA against current main; record ahead/behind and changed paths.
2. Fetch commit metadata for branch tip dates and commit subjects.
3. Associate all PRs, including merged and closed-unmerged history, with branch refs.
4. Fetch exact-SHA workflow runs and check results for every candidate PR.
5. Inspect unassociated branches with unique commits before classifying.
6. Consolidate each complete independent feature into a fresh integration branch from current main.
7. Require mandatory checks on exact PR HEAD before merge; rebase/rebuild after any main movement.
8. Delete only branches proven fully redundant after merged content is confirmed.
9. Update continuity documents and publish final report after the consolidation phase.

## Snapshot totals

- Branch refs: 309
- Open PRs: 58
- Closed PRs in first three pages: 264
- Branch deletions: 0
- Existing PRs closed by this audit: 0
- Integrations merged by this audit: 0
- Main SHA at start: `22629af8746bb136421630038a3cb88bea955d6e`


## Targeted comparison and exact-SHA CI review — 2026-12-26

The following open PR heads were compared against the live `main` at `22629af8746bb136421630038a3cb88bea955d6e`. Counts are GitHub compare results, not estimates.

| PR | Head SHA | Ahead | Behind | Mergeable | Exact-head observed workflows | Initial decision |
|---|---|---:|---:|---|---|---|
| #355 behavioral coverage audit | `dd0003401f265d1a28039c105d2a3ea4403a5b4b` | 7 | 1 | yes | Repository integrity PASS; exact-SHA acceptance PASS; P0 source PASS | Useful docs/audit + roadmap. Candidate for clean integration; do not merge old stale branch without reconciling latest main. |
| #352 full project inventory | `98704aec8dca3f755f588c9817fca1f5b3d771c8` | 14 | 371 | yes | Repository integrity PASS; exact-SHA acceptance PASS; P0 source PASS | Useful audit material, but based on a significantly older main. Review each new audit artifact for overlap/currentness before selectively integrating. |
| #347 Feed comments/likes contract | `ca42e2b58875a4be6f9cff2ba4a8f8d82bb09bf0` | 10 | 511 | no | Repository integrity PASS; exact-SHA acceptance PASS; P0 source PASS | Useful contract and roadmap; stale base and not mergeable. Rebuild against current main and compare with implementation PR #346. |
| #346 Feed comments API implementation | `766a111ffe170b86f158b3a2b89d45125f88d1c4` | 35 | 512 | no | Repository integrity PASS; Compose PASS; Feed worker PASS; OpenMLS PASS; Dev Container PASS; P0 source FAIL; exact-SHA gate FAIL; Email/PostgreSQL FAIL; Native MLS FAIL | Important unique implementation candidate, but fails critical current exact-head checks and has stale base. Preserve; diagnose before integration. |
| #299 six missing mobile flows | `7f754db839518192ec3b8b251bafc1a822523c32` | 252 | 536 | no | Multiple recorded workflows PASS on this SHA, including exact-SHA acceptance, Flutter mobile/iOS, backend, PostgreSQL, MLS and FRB | Large useful historical implementation, but heavily diverged from current main and mergeability false. Must not merge wholesale; inspect unique changes and prior integration/closeout evidence. |

### Additional evidence and caveats

- PR #355's earlier run #51913102757 was a failure and reported a workflow tested commit `bc71b9b639f3a9545b7da3107a3581361ae7b590`, different from the current PR head. Later exact-head run IDs #51920930794 (Repository change integrity), #51920930829 (InOne exact-SHA acceptance gate), and #51920930830 (P0 source validation) all completed successfully for the current head SHA `dd0003401f265d1a28039c105d2a3ea4403a5b4b`. The later exact-head results supersede the earlier failure for that specific SHA.
- PR #346's failures are attached to exact head `766a111ffe170b86f158b3a2b89d45125f88d1c4`; do not merge it or describe its CI as green.
- PR #299's successful workflows are historical results for its exact head, not proof that the branch is compatible with current main. It is 536 commits behind by GitHub compare.
- Main SHA `22629af8746bb136421630038a3cb88bea955d6e` had, at inventory time, backend Compose, Dev Container, recovered P0 source and Email/PostgreSQL runs completed successfully; Flutter iOS was queued and Flutter mobile/FRB generation were in progress. These main runs must be rechecked after completion.
- No PR has been merged or closed and no source branch deleted by this audit. The maintenance branch contains the initial inventory report, follow-up CI/integration findings, and continuity updates; its current head must be read from GitHub because each documentation update advances the SHA.


## Integration work started after the inventory snapshot

### Behavioral coverage audit (#355 → #358)

- A clean integration branch `integration/behavioral-coverage-audit-2026-12-26` was created from current main `22629af8746bb136421630038a3cb88bea955d6e`.
- Source PR #355 changes were append-only in all five modified continuity files when compared with the original base SHA `4635398d0f2437edf52d99147b24006817344fd8`. Their suffixes were replayed onto current-main versions, rather than copying stale full files.
- Added source artifacts from #355: `development/reports/2026-12-26-behavioral-coverage-181-actions.md` and `development/roadmaps/2026-12-26-behavioral-coverage-remediation-plan.md`.
- Replacement PR: [#358](https://github.com/vahe210991-cloud/InOne-chat/pull/358), title “docs(audit): integrate 181-action behavioral coverage audit on current main”.
- PR #358 head at opening: `f1105dffc114480d8415eeda06554f8a0075e2a9`; base SHA: `22629af8746bb136421630038a3cb88bea955d6e`. PR is open, non-draft, and currently awaits checks. Repository change integrity passed. Exact-SHA acceptance and P0 validation were in progress at last check; do not merge until both complete successfully and all required checks are green.
- Source PR #355 remains open pending successful replacement PR #358. No branch deletion is available through the connected GitHub action set in this session; no branch deletion was attempted.

### Failure localization for Feed comments PR #346

Exact head: `766a111ffe170b86f158b3a2b89d45125f88d1c4`.

- P0 validation workflow #51128761779: Node suite, RustSec, Rust formatting, OpenMLS, Rust bridge, SBOM, lockfile generation and room-list regression passed; PostgreSQL integration suite failed.
- Exact-SHA acceptance workflow #51128762295 failed in its single “Verify PR head SHA and wait for every applicable validation workflow” step, consistent with upstream required workflow failures.
- Email/PostgreSQL workflow #51128761604: engine Node suite passed; PostgreSQL migration and durable email queue suite failed.
- Native MLS workflow #51128761751: source verification, canonical B MLS tests and FRB host tests passed; iOS Keychain native target build was cancelled. This is not a pass.
- Available job-step metadata localizes failures to PostgreSQL integration/migration-email suites and an incomplete iOS Keychain build, but does not expose test stdout or the failing assertion. The PostgreSQL workflow uploaded artifact `postgres-integration-evidence` (run #51128761779). Root cause is therefore **not yet established**, and no fix is claimed.
- Decision: preserve #346, do not merge; obtain artifact/log evidence and reproduce the PostgreSQL failures before modifying implementation.

### Current main exact-SHA workflows

For main SHA `22629af8746bb136421630038a3cb88bea955d6e`, latest observed:
- PASS: Backend Docker Compose runtime acceptance, Email delivery and PostgreSQL validation, Dev Container Compose runtime validation, recovered P0 source validation.
- IN PROGRESS: Flutter mobile validation, OpenMLS Flutter Rust Bridge generation, Flutter iOS validation.
- Final-main CI is not complete while these remain in progress.

## Work performed to date

- Audit/report branch #357 created and updated with inventory evidence; it remains Draft/open.
- Feature integration branch for behavioral coverage created; replacement PR #358 opened and marked ready for review to trigger checks.
- Five continuity files and two audit artifacts from #355 were replayed into #358 without replacing newer main file content.
- No feature PR merged, no old PR closed, and no old branch deleted. Consolidation remains in progress.


### Additional clean integrations prepared from passing Dependabot PRs

#### Archived Engine firebase-admin 14.7.0 (#323 → #359)

- Source PR #323 head `299f9368327c33424604fb2c876b3a71b7e70801`: 1 commit ahead / 2 behind current main; source exact-head Repository integrity, exact-SHA acceptance, P0, Backend Compose, Dev Container, OpenMLS, Native MLS and Email/PostgreSQL all passed.
- Source diff was verified semantically: exactly `firebase-admin` 14.6.0 → 14.7.0 in `package.json` and the four corresponding package-lock fields (root dependency, package version, tarball URL, integrity hash). No other dependency changes.
- Reapplied only those fields to a new branch from current main: `integration/firebase-admin-14.7.0-2026-12-26`.
- Replacement PR [#359](https://github.com/vahe210991-cloud/InOne-chat/pull/359), exact head `d9e80ad0216f579b301fda7ce9d041e631c19319`, marked ready. Backend Compose passed; Email/PostgreSQL, Native MLS, Flutter mobile and Dev Container were running; exact-SHA gate and repository integrity were queued at last check. No merge yet.

#### Pinned Flutter action v2.24.0 (#320 → #360)

- Source PR #320 head `e1cb6b07475b32b2812983239d51c7b84cd600ca`: 1 commit ahead / 526 behind current main. All recorded exact-head workflows passed: Flutter mobile, Flutter iOS, FRB generation, Contact Card package, exact-SHA acceptance, P0 and repository integrity.
- Source diff was verified as the same immutable action SHA replacement in five workflow files: `1a449444c387b1966244ae4d4f8c696479add0b2` → `65e5822761c45b7f5db6a348c78e39e77e3ff2dc`.
- Reapplied only that pin update to the five current-main workflow files in `integration/flutter-action-2.24.0-2026-12-26`.
- Replacement PR [#360](https://github.com/vahe210991-cloud/InOne-chat/pull/360), exact head `b57d360cc93404337b3b47bb48a901837aa334d0`, marked ready. Repository integrity was pending; Flutter mobile/iOS, Contact Card package, FRB, P0 and exact-SHA checks were queued at last check. No merge yet.

### Current integration PR matrix

| PR | Scope | Exact head | Last observed state | Merge decision |
|---|---|---|---|---|
| #358 | 181-action audit + roadmap | `f1105dffc114480d8415eeda06554f8a0075e2a9` | Repository integrity PASS; exact-SHA gate PASS; P0 still in progress | Wait for P0 and verify full required check set |
| #359 | firebase-admin 14.7.0 | `d9e80ad0216f579b301fda7ce9d041e631c19319` | Backend Compose PASS; several required workflows in progress/queued | Wait for all required checks |
| #360 | Flutter action v2.24.0 pin | `b57d360cc93404337b3b47bb48a901837aa334d0` | Checks queued/pending | Wait for all required checks |

No integration PR has been merged as of this report update. Source PRs #355, #323 and #320 remain open until their respective replacement PRs are fully green and merged.


## Live status refresh — 2026-12-26 23:31 +04

### Repository snapshot

- Branch enumeration was refreshed directly from GitHub REST API: pages 1–3 contain 100 refs each and page 4 contains 12 refs, **312 branch refs total**.
- Open PR enumeration: **60 open PRs** (GitHub API response).
- Main advanced after the behavioral audit integration to `39b25b84333dea7a3d5c75fee2d2e134d5c3e1a0`.
- No old branches have been deleted. The 312-branch snapshot includes the maintenance branch and three integration branches created during this work.

### Confirmed merge: behavioral coverage audit

- PR #358 merged successfully using squash merge. GitHub reports `merged=true`.
- Merge commit and current main SHA: `39b25b84333dea7a3d5c75fee2d2e134d5c3e1a0`.
- Exact PR head before merge: `f1105dffc114480d8415eeda06554f8a0075e2a9`.
- On that exact PR head: Repository change integrity PASS; InOne exact-SHA acceptance gate PASS; recovered P0 source validation PASS (including OpenMLS and PostgreSQL jobs).
- Source PR #355 was closed only after #358's merged=true confirmation. Its source branch remains present because no branch-deletion action is available.
- No workflow runs were returned for the new merge commit when queried by commit SHA; therefore do not claim CI ran on the post-squash main SHA. The successful checks cited above ran on the exact PR head immediately before merge.

### Current blockers: remaining two integration PRs

| PR | Exact head | Checks completed | Failures / blockers | Decision |
|---|---|---|---|---|
| #359 firebase-admin 14.7.0 | `d9e80ad0216f579b301fda7ce9d041e631c19319` | Repository integrity, Backend Compose, Dev Container, OpenMLS, P0, Email/PostgreSQL, Flutter iOS PASS | Flutter Android runtime smoke failed at “Keystore and SQLCipher lifecycle”; Native MLS iOS Keychain native target was cancelled; exact-SHA acceptance gate failed as a consequence | Do not merge; diagnose Android runtime failure and rerun iOS Keychain validation |
| #360 Flutter action v2.24.0 | `b57d360cc93404337b3b47bb48a901837aa334d0` | Repository integrity, Flutter mobile, FRB generation, Contact Card package, P0 PASS | Flutter iOS runtime smoke failed at “native WebRTC SDP fingerprint access”; exact-SHA acceptance gate failed | Do not merge; investigate iOS smoke. The same iOS smoke step also failed on the pre-existing main baseline SHA `22629af8746bb136421630038a3cb88bea955d6e`, so classify as baseline/main issue until proven introduced by this PR |

### Main baseline CI at the previous main SHA

For `22629af8746bb136421630038a3cb88bea955d6e`:
- PASS: Flutter mobile, Backend Compose, Email/PostgreSQL, Dev Container, P0 source validation.
- FAIL: Flutter iOS runtime smoke (“native WebRTC SDP fingerprint access”).
- FRB generation job itself succeeded; its separate iOS native assets compile job was cancelled. This is not a full pass for the overall FRB workflow.
- The merge commit `39b25b84333dea7a3d5c75fee2d2e134d5c3e1a0` has no workflow runs returned by the current commit-SHA query. Post-merge main validation remains outstanding.

### Current completion state

- 1 feature/audit PR merged (#358); 1 source PR closed after confirmed replacement (#355).
- 2 integration PRs remain open but blocked by exact-head CI failures (#359, #360).
- Inventory count is now 312 live branches and 60 open PRs.
- No other existing PRs closed and no existing branch refs deleted.
- The remaining 309 branch refs from the original inventory have not all received full per-branch diff/ancestry/CI classification. Do not present the inventory as complete at the analysis level.


### Final count correction at 23:32 +04

After PR #358 was merged and source PR #355 closed, a fresh GitHub API enumeration reports **60 open PRs**. The preceding 62 count was the snapshot taken before those two state transitions. Branch count remains 312.


## Authoritative update — 2026-12-27

- Live main: `7cae043ad278508c20c312b0ece30158a6b06a75`, after PR #359 merge.
- PR #359 merged; all 11 exact-head workflows passed on `a8f4c4f46f5d648f337e27242b5159ac7522a2c2`.
- PR #323 is closed without merge and its dependency-only change is superseded by #359. Its branch is retained.
- PR #360 remains open, separate and not superseded. Seven workflows passed on its exact head `e3f466692b063f56f0d18ede9e1ca73a60da1785`; branch synchronization with current main is still required before merge.
- PR #357 remains Draft/open. No unrelated PR closures or branch deletions. Full inventory classification is still incomplete.
