# InOne API and backend matrix

Target main SHA 5d5627db7e7cd7f827a2d4344ddbb0e486779ff4. Canonical Node backend inone-development-archive-0.6.0/engine/.

## Counts and limitations

- API contract: 90 endpoint/flow references; 67 unique textual forms.
- Server source: 75 explicit method + literal-path branches, plus regex/parameterized routes. This is not a normalized route count.
- Engine B tree 514 files; 52 SQL migration files; 145 Node test files. migrate.js declares 0053-feed-comments-likes.

## Explicit literal handlers

| # | Method/path | Source | DB mapping | Client mapping | Tests | Status |
|---:|---|---|---|---|---|---|
| 1 | GET /healthz | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 2 | GET /readyz | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 3 | GET /notifications/unread-count | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 4 | GET /notifications | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 5 | POST /files | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 6 | POST /auth/nonce | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 7 | POST /auth/provider/verify | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 8 | POST /register/provider | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 9 | POST /account/backup-email/start | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 10 | POST /account/backup-email/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 11 | POST /account/backup-email/remove | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 12 | POST /devices/signing-key | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 13 | POST /devices/cleanup-signing-key | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 14 | POST /devices/signing-key/remove | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 15 | POST /stepup/biometric/challenge | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 16 | POST /stepup/biometric/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 17 | POST /stepup/email/start | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 18 | POST /stepup/email/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 19 | POST /account/providers | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 20 | POST /account/providers/remove | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 21 | POST /register/email | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 22 | POST /register/email/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 23 | POST /register | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 24 | GET /users/search | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 25 | GET /profile | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 26 | PATCH /profile/avatar | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 27 | PATCH /profile/locale | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 28 | POST /account/phone | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 29 | POST /account/phone/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 30 | POST /admission/cancel | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 31 | POST /token/refresh | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 32 | POST /logout | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 33 | GET /devices/mine | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 34 | GET /calls/incoming | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 35 | POST /calls | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 36 | GET /workspace/preferences | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 37 | PATCH /workspace/preferences | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 38 | POST /projects | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 39 | GET /activity | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 40 | GET /config | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 41 | GET /config/public | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 42 | POST /org-requests | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 43 | GET /org-requests | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 44 | GET /org-purges/initiated | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 45 | GET /org-purges/delegated | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 46 | GET /org-purges/pending | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 47 | POST /org-purges/cleanup/challenge | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 48 | POST /org-purges/cleanup/list | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 49 | POST /org-purges/cleanup/fetch | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 50 | POST /org-purges/cleanup/ack | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 51 | GET /orgs/mine | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 52 | POST /login | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 53 | GET /approvals | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 54 | POST /pin/set | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 55 | POST /pin/remove | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 56 | GET /devices | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 57 | POST /keys/upload | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 58 | POST /keys/query | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 59 | POST /keys/claim | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 60 | GET /sync | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 61 | POST /rooms | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 62 | GET /rooms/mine | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 63 | GET /rooms/search | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 64 | POST /invites/join | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 65 | GET /mls/removals | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 66 | GET /mls/welcomes | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 67 | POST /mls/key-packages | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 68 | GET /mls/key-packages/count | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 69 | POST /mls/key-packages/last-resort | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 70 | POST /recovery/start | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 71 | GET /recovery/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 72 | POST /recovery/confirm | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 73 | POST /recovery/cancel-by-code | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 74 | POST /recovery/cancel | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |
| 75 | POST /recovery/complete | engine/src/server.js | NOT_AUDITED | NOT_AUDITED | Engine B suite; per-route mapping not verified | IMPLEMENTED_UNVERIFIED |

## Dynamic route families

- Organization request documents: /org-requests/:id/documents and nested reads.
- Rooms and MLS: sendToDevice, rooms/:id/events/assets, mls/*, MLS key-package claims.
- Calls: /calls/incoming, /calls, /calls/:id and signaling subroutes.
- Feed: /feed/posts, /feed, comment and like routes.

## Backend evidence

- migrate.js uses PostgreSQL, migration locking and schema versioning.
- store.js has explicit BEGIN/COMMIT/ROLLBACK transaction boundaries.
- Room write checks revalidate approved organization scope and pending purge state under locks.
- Engine tests cover identity, sessions, rooms, MLS, organizations, documents, files, Feed, Calls and notifications.
- Backend Docker Compose and PostgreSQL CI passed on exact main SHA; this does not prove every endpoint's client mapping or ACL.

## Mapping still required

Per route, trace authentication middleware, ownership/ACL, transaction and idempotency, exact DB tables/indexes, typed Flutter caller, error mapping, tests on current SHA and runtime proof. 90 contract mentions and 75 literal branches are not assumed to be 90/75 unique accepted API operations. No placeholder endpoint was added.
