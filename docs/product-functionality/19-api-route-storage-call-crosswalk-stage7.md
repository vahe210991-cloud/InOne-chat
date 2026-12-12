# InOne HTTP route → storage-method crosswalk — stage 7

**Status:** IN PROGRESS — static handler-block extraction  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Handler:** `inone-development-archive-0.6.0/engine/src/server.js`  
**Route manifest:** [11-api-route-handler-inventory.md](11-api-route-handler-inventory.md)

## 1. Extraction result

- 126 route-handler blocks were traced to source ranges.
- 128 HTTP method/path pairs are represented because two handler blocks accept more than one method.
- 123 handler blocks contain at least one direct `storage.<method>()` call.
- 3 handler blocks have no direct `storage.*` call: health probe, conditional test UI, and recovery-link confirmation. The readiness probe uses the storage ping method.
- A handler can call shared helper functions, email/push workers, object storage or native protocol code not represented by a direct storage call. Therefore `NONE` means no direct store method in that handler block, not "no side effect" or "no persistence".

## 2. Per-handler mapping

The storage method names below are extracted from each handler block up to its matching closing brace. They are a source-level call map, not proof of the exact tables/transaction effects; those are mapped separately in [18-store-table-access-map-stage6.md](18-store-table-access-map-stage6.md).

| HTTP method(s) | Path pattern | Server source lines | Direct storage methods |
|---|---|---:|---|
| `GET, PUT` | `/objects/:fileId` | 543-677 | `claimFileUpload`, `deviceRecord`, `getFile`, `getRoom`, `markFileUploaded`, `roomOrg` |
| `GET` | `/healthz` | 773 | NONE — no direct `storage.*` call in handler |
| `GET` | `/readyz` | 776-783 | `ping` |
| `POST` | `/auth/nonce` | 914-920 | `issueAuthToken` |
| `POST` | `/auth/provider/verify` | 922-947 | `consumeAuthToken`, `issueAuthToken`, `providerLinkFind` |
| `POST` | `/register/provider` | 949-983 | `consumeAuthToken`, `createVerifiedAccount`, `issueAuthToken`, `searchNickname`, `userIdByEmail` |
| `POST` | `/account/backup-email/start` | 987-1006 | `emailCodeUpdateWithOutbox`, `profileGet` |
| `POST` | `/account/backup-email/confirm` | 1008-1033 | `backupEmailGet`, `backupEmailSaveWithOutbox`, `emailCodeUpdate`, `profileGet` |
| `POST` | `/account/backup-email/remove` | 1035-1046 | `backupEmailRemoveWithOutbox`, `profileGet` |
| `POST` | `/devices/signing-key` | 1049-1065 | `signingKeySet` |
| `POST` | `/devices/cleanup-signing-key` | 1068-1100 | `cleanupSigningKeyGet`, `cleanupSigningKeySet` |
| `POST` | `/devices/signing-key/remove` | 1102-1109 | `signingKeyDelete` |
| `POST` | `/stepup/biometric/challenge` | 1111-1123 | `issueAuthToken`, `signingKeyGet` |
| `POST` | `/stepup/biometric/confirm` | 1125-1140 | `consumeAuthToken`, `issueAuthToken`, `signingKeyGet` |
| `POST` | `/stepup/email/start` | 1142-1160 | `emailCodeUpdateWithOutbox`, `profileGet` |
| `POST` | `/stepup/email/confirm` | 1162-1182 | `emailCodeUpdate` |
| `POST` | `/account/providers` | 1183-1204 | `consumeAuthToken`, `linkProvider`, `profileGet`, `setPasswordHash` |
| `POST` | `/account/providers/remove` | 1206-1218 | `providerLinksOf`, `unlinkProvider` |
| `POST` | `/register/email` | 1221-1238 | `emailCodeUpdateWithOutbox`, `userIdByEmail` |
| `POST` | `/register/email/confirm` | 1240-1259 | `emailCodeUpdate`, `userIdByEmail` |
| `POST` | `/register` | 1261-1306 | `createVerifiedAccount`, `emailCodeUpdate`, `phoneOwner`, `phoneUpdate`, `searchNickname`, `userIdByEmail` |
| `GET` | `/test-ui/*` | 1309-1314 | NONE — no direct `storage.*` call in handler |
| `GET` | `/users/search` | 1315-1329 | `searchNickname` |
| `GET` | `/profile` | 1331-1343 | `platformRoleOf`, `profileGet`, `signingKeyGet` |
| `PATCH` | `/profile/locale` | 1345-1352 | `profileLocaleSet` |
| `POST` | `/account/phone` | 1393-1415 | `accountHash`, `phoneOwner` |
| `POST` | `/account/phone/confirm` | 1417-1443 | `phoneGet`, `phoneUpdate`, `verifiedPhoneOwner` |
| `POST` | `/admission/cancel` | 1446-1457 | `deviceWaitDelete`, `deviceWaitsOf`, `userIdByEmail` |
| `POST` | `/token/refresh` | 1458-1480 | `consumeRefreshToken`, `deviceRecord`, `endSession` |
| `POST` | `/logout` | 1481-1487 | `deletePushToken`, `endSession` |
| `POST` | `/files` | 1488-1532 | `getRoom`, `orgSettings`, `reserveFile`, `roomOrg` |
| `POST` | `/files/:id/complete` | 1534-1558 | `getFile`, `getRoom`, `markFileReady` |
| `GET` | `/files/:id/url` | 1560-1574 | `getFile`, `getRoom` |
| `GET` | `/devices/mine` | 1575-1579 | `listDevicesFor` |
| `PUT, DELETE` | `/devices/me/push` | 1580-1597 | `deletePushToken`, `setPushToken` |
| `GET` | `/config` | 1598-1609 | `flagVersion` |
| `GET` | `/config/public` | 1610-1612 | `flagOverrides`, `flagVersion` |
| `POST` | `/org-requests` | 1619-1627 | `createOrgRequest` |
| `GET` | `/org-requests` | 1628-1633 | `listOrgRequests`, `platformRoleOf` |
| `GET` | `/org-requests/:id` | 1634-1645 | `getOrgRequest`, `listOrgRequestDocuments`, `logOrgRequest`, `platformRoleOf` |
| `POST` | `/org-requests/:id/documents` | 1646-1680 | `addOrgRequestDocument`, `getOrgRequest` |
| `GET` | `/org-requests/:id/documents/:id` | 1681-1698 | `getOrgRequest`, `getOrgRequestDocument`, `logOrgRequest`, `platformRoleOf` |
| `POST` | `/org-requests/:id/decision` | 1699-1715 | `decideOrgRequest`, `platformRoleOf` |
| `GET` | `/orgs/:id/members` | 1722-1728 | `listOrgMembers`, `orgRoleOf` |
| `POST` | `/orgs/:id/members` | 1729-1752 | `addOrgMemberAtomic`, `orgRoleOf`, `orgStatus` |
| `POST` | `/orgs/:id/members/:id/role` | 1753-1770 | `changeOrgMemberRoleAtomic`, `orgRoleOf` |
| `DELETE` | `/orgs/:id/members/:id` | 1771-1790 | `createOrgPurgeOperation` |
| `POST` | `/orgs/:id/leave` | 1791-1806 | `createOrgPurgeOperation` |
| `POST` | `/org-purges/:id/mls-complete` | 1811-1828 | `advanceOrgPurgeAfterMls` |
| `GET` | `/org-purges/initiated` | 1829-1833 | `listInitiatedOrgPurges` |
| `GET` | `/org-purges/delegated` | 1834-1838 | `listDelegatedOrgPurges` |
| `GET` | `/org-purges/pending` | 1839-1844 | `listPendingOrgPurgesForDevice` |
| `POST` | `/org-purges/cleanup/challenge` | 1847-1870 | `issueOrgPurgeCleanupChallenge`, `rateHit` |
| `POST` | `/org-purges/cleanup/list` | 1871-1887 | `cleanupSigningKeyGetById`, `consumeOrgPurgeCleanupChallenge`, `listPendingOrgPurgeCleanupAssignments`, `rateHit` |
| `POST` | `/org-purges/cleanup/fetch` | 1888-1908 | `cleanupSigningKeyGetById`, `consumeOrgPurgeCleanupChallenge`, `getPendingOrgPurgeForDevice`, `rateHit` |
| `POST` | `/org-purges/cleanup/ack` | 1909-1929 | `acknowledgeOrgPurgeForDevice`, `cleanupSigningKeyGetById`, `consumeOrgPurgeCleanupChallenge`, `rateHit` |
| `GET` | `/mls/groups/:id/storage-scope` | 1931-1954 | `getRoom`, `roomOrg` |
| `POST` | `/org-purges/:id/ack` | 1955-1965 | `acknowledgeOrgPurgeForDevice` |
| `GET` | `/orgs/:id/settings` | 1970-1976 | `orgRoleOf`, `orgSettings` |
| `POST` | `/orgs/:id/settings` | 1977-2001 | `orgRoleOf`, `orgSettings`, `orgStatus`, `setOrgSettingAtomic` |
| `GET` | `/orgs/:id/settings/log` | 2002-2009 | `listOrgSettingsLog`, `orgRoleOf` |
| `GET` | `/orgs/:id/links` | 2013-2020 | `orgLinksFor`, `orgRoleOf` |
| `POST` | `/orgs/:id/links` | 2021-2036 | `createOrgLink`, `logAdminAction`, `orgRoleOf`, `orgStatus` |
| `POST` | `/orgs/:id/links/:id/:action` | 2037-2062 | `getOrgLink`, `logAdminAction`, `orgRoleOf`, `revokeOrgLink`, `transitionOrgLinkStatus` |
| `GET` | `/orgs/:id/admin-log` | 2065-2072 | `listAdminActions`, `orgRoleOf` |
| `GET` | `/orgs/mine` | 2074-2084 | `listUserOrgs`, `orgPurgeForMember` |
| `POST` | `/login` | 2085-2211 | `accountHash`, `addDevice`, `backupEmailGet`, `consumeAuthToken`, `createApproval`, `deviceRecord`, `deviceWaitCreateWithOutbox`, `deviceWaitDelete`, `deviceWaitGet`, `devicesOfUser`, `phoneGet`, `profileGet`, `profileLocaleSet`, `providerLinksOf`, `recoveryGet`, `recoveryUpdate`, `recoveryUpdateWithOutbox`, `throttledLogin`, `userIdByEmail` |
| `GET` | `/approvals` | 2214-2222 | `listPendingApprovals` |
| `POST` | `/approvals/:id/:action` | 2225-2270 | `addDevice`, `consumeApproval`, `decideApproval`, `deviceRecord`, `readApprovalForClaim`, `signingKeyGet` |
| `POST` | `/pin/set` | 2273-2286 | `hasPin`, `setPin` |
| `POST` | `/pin/remove` | 2288-2296 | `removePin` |
| `GET` | `/devices` | 2299-2304 | `devicesOfUser` |
| `DELETE` | `/devices/:id` | 2307-2315 | `deviceRecord` |
| `POST` | `/keys/upload` | 2318-2334 | `addOneTimeKeys`, `countOneTimeKeys`, `putDeviceKeys` |
| `POST` | `/keys/query` | 2336-2351 | `queryDeviceKeysForUser` |
| `POST` | `/keys/claim` | 2353-2378 | `claimOneTimeKey` |
| `PUT` | `/sendToDevice/:eventType/:txnId` | 2380-2454 | `deviceRecord`, `enqueueToDevice`, `hasActiveOrgPurgeForUser`, `recordSend`, `releaseSend` |
| `GET` | `/sync` | 2456-2512 | `countOneTimeKeys`, `deliveredMax`, `drainQueue`, `hasActiveOrgPurgeForUser`, `markDelivered`, `orgPurgeForRoom` |
| `POST` | `/rooms` | 2515-2559 | `channelNameTaken`, `createRoom`, `getRoom`, `hasAccount`, `orgSettings` |
| `PUT` | `/rooms/:id/name` | 2563-2583 | `channelNameTaken`, `getRoom`, `roomKind`, `setRoomName` |
| `GET` | `/rooms/:id/members` | 2586-2602 | `getRoom`, `getRoomAsset` |
| `POST` | `/rooms/:id/members` | 2603-2629 | `addRoomMember`, `getRoom`, `hasAccount`, `mlsGroupEpoch`, `roomOrg` |
| `POST` | `/rooms/:id/roles` | 2632-2645 | `getRoom`, `setRoomAdmin` |
| `POST` | `/rooms/:id/capabilities` | 2648-2662 | `getRoom`, `setRoomCapabilities` |
| `POST` | `/rooms/:id/owner` | 2667-2686 | `getRoom`, `transferRoomOwner` |
| `DELETE` | `/rooms/:id/members/:id` | 2687-2714 | `getRoom`, `mlsGroupEpoch`, `orgPurgeForMember`, `removeRoomMember`, `roomOrg` |
| `POST` | `/rooms/:id/settings` | 2719-2737 | `clearJoinRequests`, `getRoom`, `setRoomSettings` |
| `POST` | `/rooms/:id/read` | 2741-2753 | `getRoom`, `roomLastSeq`, `setReadUpTo` |
| `GET` | `/rooms/mine` | 2757-2778 | `roomsOfUser` |
| `GET` | `/rooms/search` | 2779-2791 | `orgPurgeForMember`, `searchPublicRooms` |
| `POST` | `/rooms/:id/join` | 2795-2824 | `createJoinRequest`, `getRoom`, `joinPublicRoomOpen` |
| `GET` | `/rooms/:id/requests` | 2828-2835 | `getRoom`, `listJoinRequests` |
| `POST` | `/rooms/:id/requests/:id/:action` | 2838-2853 | `deleteJoinRequest`, `getRoom` |
| `POST` | `/rooms/:id/invites` | 2857-2875 | `createInvite`, `getRoom` |
| `GET` | `/rooms/:id/invites` | 2876-2884 | `getRoom`, `listInvites` |
| `POST` | `/rooms/:id/invites/:id/revoke` | 2887-2895 | `getRoom`, `revokeInvite` |
| `POST` | `/invites/join` | 2898-2923 | `addRoomMember`, `createJoinRequest`, `findInviteByTokenHash`, `getRoom`, `hasJoinRequest`, `roomOrg`, `useInvite` |
| `POST` | `/mls/groups/:id/commits` | 2927-3048 | `getRoom`, `hasAccount`, `hasJoinRequest`, `mlsApplyCommit`, `mlsCommitOperation`, `mlsPendingRemovalDevices`, `roomOrg` |
| `POST` | `/mls/groups/:id/messages` | 3051-3114 | `appendClientMessageEvent`, `appendRoomEvent`, `getFile`, `getRoom`, `mlsGroupEpoch` |
| `GET` | `/mls/removals` | 3115-3119 | `mlsPendingRemovalsFor` |
| `GET` | `/mls/groups/:id/epoch` | 3121-3131 | `getRoom`, `mlsGroupEpoch`, `orgPurgeForRoom` |
| `GET` | `/mls/groups/:id/commits` | 3133-3146 | `getRoom`, `mlsCommitsSince`, `orgPurgeForRoom` |
| `GET` | `/mls/welcomes` | 3147-3178 | `getRoom`, `mlsPendingWelcomes`, `roomOrg` |
| `POST` | `/mls/welcomes/:id/ack` | 3180-3212 | `getRoom`, `mlsAckWelcome`, `mlsPendingWelcomes`, `roomOrg` |
| `POST` | `/mls/key-packages` | 3214-3226 | `mlsAvailableCount`, `mlsStoreKeyPackages` |
| `GET` | `/mls/key-packages/count` | 3227-3231 | `mlsAvailableCount` |
| `POST` | `/mls/key-packages/last-resort` | 3233-3241 | `mlsStoreLastResort` |
| `POST` | `/mls/key-packages/:id/claims` | 3243-3280 | `getRoom`, `hasAccount`, `mlsClaimKeyPackages`, `roomOrg` |
| `DELETE` | `/mls/key-packages/claims/:id` | 3282-3290 | `mlsReleaseKeyPackageClaim` |
| `POST` | `/mls/key-packages/:id/claim` | 3292-3311 | `mlsClaimKeyPackages` |
| `POST` | `/rooms/:id/appearance` | 3315-3334 | `getRoom`, `getRoomAsset`, `setRoomAppearance` |
| `POST` | `/rooms/:id/assets` | 3338-3356 | `addRoomAsset`, `getRoom`, `listRoomStickers` |
| `GET` | `/rooms/:id/assets/pending` | 3360-3368 | `getRoom`, `listRoomAssets` |
| `GET` | `/rooms/:id/assets/:id` | 3373-3383 | `getRoom`, `getRoomAsset` |
| `PUT` | `/rooms/:id/assets/:id` | 3385-3399 | `getRoom`, `getRoomAsset`, `replaceRoomAsset` |
| `DELETE` | `/rooms/:id/assets/:id` | 3400-3408 | `deleteRoomAsset`, `getRoom` |
| `GET` | `/rooms/:id/stickers` | 3412-3419 | `getRoom`, `listRoomStickers` |
| `POST` | `/rooms/:id/events/:id/:action` | 3422-3458 | `appendRoomEvent`, `findRoomEvent`, `getRoom`, `mlsGroupEpoch`, `redactRoomEvent` |
| `POST` | `/rooms/:id/events` | 3461-3480 | `appendRoomEvent`, `getRoom` |
| `GET` | `/rooms/:id/events` | 3481-3491 | `getRoom`, `roomEventRows` |
| `POST` | `/recovery/start` | 3494-3562 | `backupEmailGet`, `hasAccount`, `phoneGet`, `profileGet`, `providerLinksOf`, `recoveryUpdateWithOutbox`, `userIdByEmail` |
| `GET` | `/recovery/confirm` | 3564-3577 | NONE — no direct `storage.*` call in handler |
| `POST` | `/recovery/confirm` | 3579-3599 | `recoveryUpdate` |
| `POST` | `/recovery/cancel-by-code` | 3601-3626 | `backupEmailGet`, `devicesOfUser`, `profileGet`, `recoveryCancelGet`, `recoveryCancelWithOutbox`, `recoveryGet`, `userIdByEmail` |
| `POST` | `/recovery/cancel` | 3627-3645 | `backupEmailGet`, `devicesOfUser`, `profileGet`, `recoveryCancelWithOutbox`, `recoveryGet` |
| `POST` | `/recovery/complete` | 3647-3696 | `accountHash`, `backupEmailGet`, `hasPin`, `profileGet`, `providerLinksOf`, `recoveryCompleteWithOutbox`, `recoveryUpdate`, `userIdByEmail` |

## 3. Crosswalk interpretation

- **Direct handler call**: a method appears as `storage.<method>()` inside the route block.
- **Indirect behavior**: shared helpers may call storage or enqueue email/push work; follow the helper body before concluding no persistence.
- **Object transfer**: `GET/PUT /objects/:fileId` is handled by `handleObjectRequest`, outside the ordinary JSON route branches. It calls file/device/room storage methods and signed-object logic.
- **Worker-owned queues**: email and push delivery tables are handled by worker modules and may be invoked from a route through injected services; route handler method lists do not show worker-internal SQL.
- **DirectConversation**: no route in the 126 handler inventory references a DirectConversation method. The three migration 0039 tables have no current server/store/memory SQL caller found.

## 4. Next validation

For every row:
1. Open each listed storage method and record exact tables, columns and transaction/lock behavior.
2. Trace shared helper/service calls and injected workers.
3. Map the route to auth/role/capability requirements in document 12.
4. Map route to exact test names/assertions in document 13.
5. Map route to typed repository, session or native bridge method and reachable UI control in documents 15/16.
6. Mark route as user-facing, admin, integration, system-only, test-only or operational.

**Conclusion:** every handler block now has a direct storage-call disposition. Exact table/transaction, test and UI mapping remains IN PROGRESS; no tests were executed.
