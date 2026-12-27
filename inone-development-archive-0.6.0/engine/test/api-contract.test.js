import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');
const server = read('../src/server.js');
const manifest = JSON.parse(read('../../../мусорный ящик/HTML-архив/mobile-assets/ui-approval/screen-manifest.json'));
const nativeApp = read('../../../mobile/lib/app/inone_mobile_app.dart');
const mobileHost = read('../../../mobile/lib/main.dart');
const mobilePubspec = read('../../../mobile/pubspec.yaml');

const routeEvidence = new Map([
  ['POST /login', /req\.method === 'POST' && p === '\/login'/],
  ['POST /register/email', /req\.method === 'POST' && p === '\/register\/email'/],
  ['POST /register/email/confirm', /req\.method === 'POST' && p === '\/register\/email\/confirm'/],
  ['POST /register', /req\.method === 'POST' && p === '\/register'/],
  ['POST /auth/nonce', /req\.method === 'POST' && p === '\/auth\/nonce'/],
  ['POST /auth/provider/verify', /req\.method === 'POST' && p === '\/auth\/provider\/verify'/],
  ['POST /register/provider', /req\.method === 'POST' && p === '\/register\/provider'/],
  ['POST /recovery/start', /req\.method === 'POST' && p === '\/recovery\/start'/],
  ['POST /recovery/confirm', /req\.method === 'POST' && p === '\/recovery\/confirm'/],
  ['POST /recovery/complete', /req\.method === 'POST' && p === '\/recovery\/complete'/],
  ['POST /recovery/cancel-by-code', /req\.method === 'POST' && p === '\/recovery\/cancel-by-code'/],
  ['POST /admission/cancel', /req\.method === 'POST' && p === '\/admission\/cancel'/],
  ['POST /logout', /req\.method === 'POST' && p === '\/logout'/],
  ['GET /rooms/mine', /req\.method === 'GET' && p === '\/rooms\/mine'/],
  ['GET /rooms/:id/events', /roomRoute && req\.method === 'GET'/u],
  ['GET /orgs/mine', /req\.method === 'GET' && p === '\/orgs\/mine'/],
  ['GET /profile', /req\.method === 'GET' && p === '\/profile'/],
  ['POST /approvals/:id/claim', /const ap = p\.match/u],
  ['POST /org-requests', /req\.method === 'POST' && p === '\/org-requests'/],
  ['POST /org-requests/:id/documents', /const orgReqDocs = p\.match/u],
  ['GET /org-requests', /req\.method === 'GET' && p === '\/org-requests'/],
  ['GET /org-requests/:id', /const orgReqOne = p\.match/u],
  ['GET /org-requests/:id/documents/:docId', /const orgReqDoc = p\.match/u],
  ['POST /org-requests/:id/decision', /const orgReqDecision = p\.match/u],
  ['GET /users/search?nickname=…', /req\.method === 'GET' && p === '\/users\/search'/],
  ['GET /users/search', /req\.method === 'GET' && p === '\/users\/search'/],
  ['GET /notifications', /req\.method === 'GET' && p === '\/notifications'/],
  ['GET /notifications/unread-count', /req\.method === 'GET' && p === '\/notifications\/unread-count'/],
  ['POST /notifications/:notificationId/read', /req\.method === 'POST' && notificationReadRoute/],
  ['PUT /devices/me/push', /req\.method === 'PUT' \|\| req\.method === 'DELETE'/],
  ['DELETE /devices/me/push', /req\.method === 'PUT' \|\| req\.method === 'DELETE'/],
  ['GET /config/public', /req\.method === 'GET' && p === '\/config\/public'/],
  ['GET /config', /req\.method === 'GET' && p === '\/config'/],
  ['PATCH /profile/avatar', /req\.method === 'PATCH' && p === '\/profile\/avatar'/],
  ['PATCH /orgs/:id/appearance', /const orgAppearance = p\.match/u],
  ['GET /workspace/preferences', /req\.method === 'GET' && p === '\/workspace\/preferences'/],
  ['PATCH /workspace/preferences', /req\.method === 'PATCH' && p === '\/workspace\/preferences'/],
  ['GET /activity', /req\.method === 'GET' && p === '\/activity'/],
  ['POST /projects', /req\.method === 'POST' && p === '\/projects'/],
  ['GET /projects/:id', /const projectRoute = p\.match/u],
  ['POST /rooms/:id/project', /req\.method === 'POST' && roomProjectRoute/u],
  ['GET /rooms/:id/project', /req\.method === 'GET' && roomProjectRoute/u],
  ['POST /calls', /req\.method === 'POST' && p === '\/calls'/],
  ['GET /calls/:id', /callRoute && req\.method === 'GET' && !callRoute\[2\]/u],
  ['POST /calls/:id/answer', /callRoute && req\.method === 'POST' && callRoute\[2\] && callRoute\[2\] !== 'signals'/u],
  ['POST /calls/:id/decline', /callRoute && req\.method === 'POST' && callRoute\[2\] && callRoute\[2\] !== 'signals'/u],
  ['POST /calls/:id/end', /callRoute && req\.method === 'POST' && callRoute\[2\] && callRoute\[2\] !== 'signals'/u],
  ['POST /calls/:id/signals', /callRoute && req\.method === 'POST' && callRoute\[2\] === 'signals'/u],
  ['GET /calls/:id/signals', /callRoute && req\.method === 'GET' && callRoute\[2\] === 'signals'/u],
  ['GET /calls/incoming', /req\.method === 'GET' && p === '\/calls\/incoming'/],
]);

const declaredOperations = (value) => value
  .split(/[→·|]/u)
  .map((item) => item.trim())
  .filter((item) => /^(GET|POST|PUT|DELETE)\s+\//u.test(item));

test('every operation declared by the v0.8 approval manifest has a backend handler', () => {
  assert.equal(manifest.screens.length, 24);
  const missing = [];
  for (const screen of manifest.screens) {
    for (const operation of declaredOperations(screen.api ?? '')) {
      const evidence = routeEvidence.get(operation);
      if (!evidence || !evidence.test(server)) missing.push(`${screen.id}: ${operation}`);
    }
  }
  assert.deepEqual(missing, [], `Missing backend route evidence: ${missing.join(', ')}`);
  assert.match(server, /if \(req\.method === 'POST' && orgReqDocs\)/u);
  assert.match(server, /if \(req\.method === 'GET' && orgReqOne\)/u);
  assert.match(server, /if \(req\.method === 'GET' && orgReqDoc\)/u);
  assert.match(server, /if \(req\.method === 'POST' && orgReqDecision\)/u);
  assert.match(server, /action === 'claim'/u);
});

test('production Flutter entry keeps native MLS fail-closed by default pending device acceptance', () => {
  assert.ok(mobileHost.includes('Firebase.initializeApp()'));
  assert.ok(mobileHost.includes('Platform.isAndroid || Platform.isIOS'));
  assert.ok(mobileHost.includes('runApp(InOneMobileApp(enablePush: supportsPush))'));
  assert.ok(nativeApp.includes('const _nativeMlsEnabled = bool.fromEnvironment'));
  assert.ok(nativeApp.includes('defaultValue: true'));
  assert.ok(nativeApp.includes('no plaintext or legacy-message fallback'));
  assert.equal(mobilePubspec.includes('webview_flutter:'), false);
  assert.equal(mobileHost.includes('WebView'), false);
});


test('CH-02 message delivery uses MLS and rejects legacy room-event POST', () => {
  assert.ok(server.includes('const mlsMessageRoute = p.match(/^\\/mls\\/groups\\/([^/]+)\\/messages$/);'));
  assert.match(server, /mlsMessageRoute && req\.method === 'POST'/u);
  assert.match(server, /messages must be sent through \/mls\/groups\/:id\/messages/u);
  assert.match(server, /roomRoute && req\.method === 'GET'/u);
  assert.match(server, /return send\(res, 409, \{ error: 'messages must be sent through \/mls\/groups\/:id\/messages' \}\)/u);
  assert.match(server, /const mlsCommitsRoute = p\.match/u);
  assert.match(server, /const mlsAckRoute = p\.match/u);
  assert.match(server, /req\.method === 'GET' && p === '\/sync'/u);
  assert.match(server, /number\('since'\)/u);
  assert.match(server, /number\('signal_since'\)/u);
  assert.match(server, /const readRoute = p\.match/u);
  assert.match(server, /clientMessageId/u);
  assert.match(server, /epoch is outdated/u);
});

test('Feed comments and likes are authenticated, ACL-scoped operations with durable idempotency', () => {
  assert.ok(server.includes(String.raw`const feedCommentsMatch = p.match(/^\/feed\/posts`));
  assert.ok(server.includes(String.raw`const feedCommentMatch = p.match(/^\/feed\/comments`));
  assert.ok(server.includes(String.raw`const feedLikeMatch = p.match(/^\/feed\/posts`));
  assert.match(server, /feedPostStore\.createComment/u);
  assert.match(server, /feedPostStore\.listComments/u);
  assert.match(server, /feedPostStore\.updateComment/u);
  assert.match(server, /feedPostStore\.deleteComment/u);
  assert.match(server, /feedPostStore\.setLike/u);
  const schema = read('../src/schema.sql');
  const migration = read('../migrations/0053-feed-comments-likes.sql');
  const migrate = read('../src/migrate.js');
  const feedStore = read('../src/feed-post-store.js');
  const notificationStore = read('../src/store.js');
  assert.match(schema, /CREATE TABLE feed_comments/u);
  assert.match(schema, /CREATE TABLE feed_post_likes/u);
  assert.match(schema, /notifications_recipient_source_key_unique/u);
  assert.match(schema, /notifications_source_target_kind_check/u);
  assert.match(migration, /notifications_recipient_source_key_unique/u);
  assert.match(migration, /notifications_source_target_kind_check/u);
  assert.ok(migrate.includes("'0053-feed-comments-likes':"));
  assert.match(feedStore, /FOR UPDATE OF p/u);
  assert.match(feedStore, /to_char\(c\.created_at AT TIME ZONE 'UTC'/u);
  assert.match(feedStore, /commentCursorKey\(viewerId, postId\)/u);
  assert.match(feedStore, /ON CONFLICT\(post_id, user_id\) DO NOTHING/u);
  assert.match(notificationStore, /target_type = 'feed_post'/u);
  assert.match(notificationStore, /fp\.owner_id = n\.recipient_id/u);
  assert.match(feedStore, /Someone commented on your post/u);
  assert.doesNotMatch(feedStore, /body: rawBody[^\n]*notification/u);
});

test('organization and room role gates remain backend-owned', () => {
  assert.match(server, /not_platform_owner/u);
  assert.match(server, /missing capability: invite_members/u);
  assert.match(server, /missing capability: send_messages/u);
  assert.match(server, /org_not_member/u);
  assert.match(server, /org_role_required/u);
});


test('D06 notification routes are backed by account-scoped durable inbox storage, not push_deliveries', () => {
  assert.match(server, /req\.method === 'POST' && notificationReadRoute/u);
  assert.match(server, /storage\.notificationList\(d\.userId/u);
  assert.match(server, /storage\.notificationUnreadCount\(d\.userId\)/u);
  assert.match(server, /storage\.notificationMarkRead\(d\.userId, notificationId/u);
  const schema = read('../src/schema.sql');
  const migration = read('../migrations/0047-notifications-inbox.sql');
  const migrate = read('../src/migrate.js');
  const store = read('../src/store.js');
  assert.match(schema, /CREATE TABLE notifications/u);
  assert.ok(migrate.includes("'0047-notifications-inbox': \"to_regclass('notifications') IS NOT NULL"));
  assert.match(migration, /notifications_recipient_event_unique/u);
  assert.match(store, /INSERT INTO notifications/u);
  assert.match(store, /WHERE recipient_id = \$1/u);
  assert.match(store, /ON CONFLICT \(recipient_id, source_event_seq\) DO NOTHING/u);
  assert.match(store, /JOIN organizations o ON o\.org_id = r\.org_id AND o\.status = 'approved'/u);
  assert.match(store, /org_purge_operations/u);
  assert.match(store, /source_event_seq > m\.joined_seq/u);
  assert.match(server, /parsed\.userId !== d\.userId \|\| parsed\.filter !== filter/u);
});
