import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_profile.dart';
import 'package:inone_mobile/core/data/inone_room.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/network/api_exception.dart';
import 'package:inone_mobile/core/session/inone_session.dart';

const _feedCommentId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const _feedPostId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
Map<String, dynamic> _feedPostJson() => {
  'postId': _feedPostId,
  'caption': 'A real Feed post',
  'audience': 'ALL',
  'author': {'nickname': 'Author'},
  'media': [
    {
      'mediaId': 'cccccccccccccccccccccccccccccccc',
      'kind': 'image',
      'position': 0,
      'readyAt': '2026-12-23T10:00:00Z',
    },
  ],
  'commentsCount': 2,
  'likesCount': 3,
  'likedByMe': false,
  'createdAt': '2026-12-23T10:00:00Z',
  'updatedAt': '2026-12-23T10:00:00Z',
  'revision': 1,
  'isMine': false,
};


void main() {
  test('requests the authenticated profile route and parses its response',
      () async {
    final session = _ProfileSession({
      'userId': 'user-1',
      'nickname': 'Test User',
      'email': 'user@example.test',
      'verificationLevel': 1,
      'providers': [],
      'backupEmail': null,
      'securityHints': ['no_backup_email'],
    });

    final profile = await InOneRepositories(session).profile();

    expect(session.method, 'GET');
    expect(session.path, '/profile');
    expect(session.authenticated, isTrue);
    expect(profile, isA<InOneProfile>());
    expect(profile.nickname, 'Test User');
    expect(profile.verificationLevel, 1);
    session.dispose();
  });


  test('requests authenticated rooms and parses the verified room DTO', () async {
    final session = _ProfileSession({
      'rooms': [
        {
          'roomId': 'room-1',
          'kind': 'group',
          'name': 'Project room',
          'role': 'member',
        },
      ],
    });

    final rooms = await InOneRepositories(session).myRooms();

    expect(session.method, 'GET');
    expect(session.path, '/rooms/mine');
    expect(session.authenticated, isTrue);
    expect(rooms, isA<InOneRoomList>());
    expect(rooms.rooms, hasLength(1));
    expect(rooms.rooms.single.roomId, 'room-1');
    expect(rooms.rooms.single.kind, 'group');
    expect(rooms.rooms.single.displayName, 'Project room');
    expect(rooms.rooms.single.role, 'member');
    session.dispose();
  });

  test('rejects a malformed rooms response instead of showing fake chats', () async {
    final session = _ProfileSession({'rooms': [{'roomId': ''}]});

    await expectLater(
      InOneRepositories(session).myRooms(),
      throwsA(isA<ApiException>().having(
        (error) => error.code,
        'code',
        'invalid_response',
      )),
    );
    session.dispose();
  });

  test('propagates unauthorized rooms responses from the existing session', () async {
    final session = _ProfileSession(
      const {},
      error: const ApiException(
        code: 'unauthorized',
        statusCode: 401,
        retryable: false,
      ),
    );

    await expectLater(
      InOneRepositories(session).myRooms(),
      throwsA(isA<ApiException>().having(
        (error) => error.statusCode,
        'statusCode',
        401,
      )),
    );
    expect(session.path, '/rooms/mine');
    expect(session.authenticated, isTrue);
    session.dispose();
  });

  test('loads organization request details through the authenticated route', () async {
    final session = _ProfileSession({
      'request': {'requestId': 'request-1'},
      'documents': [],
    });
    final result = await InOneRepositories(session).organizationRequest('request-1');
    expect(session.method, 'GET');
    expect(session.path, '/org-requests/request-1');
    expect(session.authenticated, isTrue);
    expect(result['request'], isA<Map<String, dynamic>>());
    session.dispose();
  });

  test('submits an explicit organization decision to the owner-gated route', () async {
    final session = _ProfileSession({'status': 'approved'});
    final result = await InOneRepositories(session).decideOrganizationRequest(
      'request/with space',
      decision: 'approve',
    );
    expect(session.method, 'POST');
    expect(session.path, '/org-requests/request%2Fwith%20space/decision');
    expect(session.authenticated, isTrue);
    expect(session.body, {'decision': 'approve'});
    expect(result['status'], 'approved');
    session.dispose();
  });

  test('updates the authenticated profile locale through session persistence', () async {
    final session = _ProfileSession({'locale': 'en'});
    final result = await InOneRepositories(session).updateLocale('en');

    expect(session.method, 'PATCH');
    expect(session.path, '/profile/locale');
    expect(session.authenticated, isTrue);
    expect(session.body, {'locale': 'en'});
    expect(session.locale, 'en');
    expect(result['locale'], 'en');
    session.dispose();
  });

  test('loads a typed Feed comments page with an opaque cursor', () async {
    final session = _ProfileSession({
      'items': [{
        'commentId': _feedCommentId,
        'postId': _feedPostId,
        'body': 'Hello',
        'author': {'nickname': 'Author'},
        'createdAt': '2026-12-23T10:00:00Z',
        'updatedAt': '2026-12-23T10:00:00Z',
        'revision': 1,
        'isMine': true,
      }],
      'nextCursor': 'signed.cursor',
    });
    final page = await InOneRepositories(session).feedComments(_feedPostId, cursor: 'opaque+cursor');
    expect(session.method, 'GET');
    expect(session.path, '/feed/posts/${_feedPostId}/comments?cursor=opaque%2Bcursor');
    expect(page.items.single.body, 'Hello');
    expect(page.items.single.authorNickname, 'Author');
    expect(page.items.single.isMine, isTrue);
    expect(page.nextCursor, 'signed.cursor');
    session.dispose();
  });

  test('loads the authenticated Feed timeline with an opaque cursor', () async {
    final session = _ProfileSession({
      'posts': [_feedPostJson()],
      'nextCursor': 'next+cursor',
    });

    final page = await InOneRepositories(session).feed(cursor: 'before+here');

    expect(session.method, 'GET');
    expect(session.path, '/feed?cursor=before%2Bhere');
    expect(session.authenticated, isTrue);
    expect(page.posts, hasLength(1));
    expect(page.posts.single.postId, _feedPostId);
    expect(page.posts.single.authorNickname, 'Author');
    expect(page.posts.single.media.single.kind, 'image');
    expect(page.posts.single.commentsCount, 2);
    expect(page.nextCursor, 'next+cursor');
    session.dispose();
  });

  test('loads own Feed posts and a single post through authenticated routes', () async {
    final session = _ProfileSession({
      'posts': [_feedPostJson()],
      'nextCursor': null,
    });

    final ownPage = await InOneRepositories(session).myFeedPosts();
    expect(session.method, 'GET');
    expect(session.path, '/feed/posts/mine');
    expect(ownPage.posts.single.postId, _feedPostId);

    session.response = _feedPostJson();
    final post = await InOneRepositories(session).feedPost(_feedPostId);
    expect(session.method, 'GET');
    expect(session.path, '/feed/posts/$_feedPostId');
    expect(post.audience, 'ALL');
    expect(post.isMine, isFalse);
    session.dispose();
  });

  test('rejects malformed Feed post DTOs and identifiers', () async {
    final session = _ProfileSession({'posts': [{'postId': 'not-an-id'}], 'nextCursor': null});
    await expectLater(
      InOneRepositories(session).feed(),
      throwsA(isA<ApiException>().having((error) => error.code, 'code', 'invalid_response')),
    );
    await expectLater(
      InOneRepositories(session).feedPost('not-an-id'),
      throwsArgumentError,
    );
    session.dispose();
  });

  test('creates a Feed comment with the required idempotency header', () async {
    final session = _ProfileSession({
      'commentId': _feedCommentId,
      'postId': _feedPostId,
      'body': 'Hello',
      'author': {'nickname': 'Author'},
      'createdAt': '2026-12-23T10:00:00Z',
      'updatedAt': '2026-12-23T10:00:00Z',
      'revision': 1,
      'isMine': true,
    });
    final comment = await InOneRepositories(session).createFeedComment(
      _feedPostId,
      body: 'Hello',
      idempotencyKey: 'feed-comment-key-000001',
    );
    expect(session.method, 'POST');
    expect(session.path, '/feed/posts/${_feedPostId}/comments');
    expect(session.body, {'body': 'Hello'});
    expect(session.headers, {'idempotency-key': 'feed-comment-key-000001'});
    expect(comment.commentId, _feedCommentId);
    session.dispose();
  });

  test('updates and deletes only the requested Feed comment', () async {
    final session = _ProfileSession({
      'commentId': _feedCommentId,
      'postId': _feedPostId,
      'body': 'Updated',
      'author': {'nickname': 'Author'},
      'createdAt': '2026-12-23T10:00:00Z',
      'updatedAt': '2026-12-23T10:01:00Z',
      'revision': 2,
      'isMine': true,
    });
    final comment = await InOneRepositories(session).updateFeedComment(
      _feedCommentId, body: 'Updated', expectedRevision: 1,
    );
    expect(session.method, 'PATCH');
    expect(session.path, '/feed/comments/${_feedCommentId}');
    expect(session.body, {'body': 'Updated', 'expectedRevision': 1});
    expect(comment.revision, 2);
    session.response = {'commentId': _feedCommentId, 'deleted': true};
    await InOneRepositories(session).deleteFeedComment(_feedCommentId);
    expect(session.method, 'DELETE');
    expect(session.path, '/feed/comments/${_feedCommentId}');
    session.dispose();
  });

  test('sets and removes a Feed post like using idempotent routes', () async {
    final session = _ProfileSession({
      'postId': _feedPostId, 'likedByMe': true, 'likesCount': 4,
    });
    final liked = await InOneRepositories(session).likeFeedPost(_feedPostId);
    expect(session.method, 'PUT');
    expect(session.path, '/feed/posts/${_feedPostId}/like');
    expect(liked.likesCount, 4);
    session.response = {'postId': _feedPostId, 'likedByMe': false, 'likesCount': 3};
    final unliked = await InOneRepositories(session).unlikeFeedPost(_feedPostId);
    expect(session.method, 'DELETE');
    expect(unliked.likedByMe, isFalse);
    session.dispose();
  });

  test('propagates unauthorized responses from the existing session', () async {
    final session = _ProfileSession(
      const {},
      error: const ApiException(
        code: 'unauthorized',
        statusCode: 401,
        retryable: false,
      ),
    );

    await expectLater(
      InOneRepositories(session).profile(),
      throwsA(isA<ApiException>().having(
        (error) => error.statusCode,
        'statusCode',
        401,
      )),
    );
    session.dispose();
  });

  test('propagates backend server errors', () async {
    final session = _ProfileSession(
      const {},
      error: const ApiException(
        code: 'server_error',
        statusCode: 500,
        retryable: true,
      ),
    );

    await expectLater(
      InOneRepositories(session).profile(),
      throwsA(isA<ApiException>().having(
        (error) => error.statusCode,
        'statusCode',
        500,
      )),
    );
    session.dispose();
  });

  test('rejects a successful response with an invalid profile shape', () async {
    final session = _ProfileSession({
      'userId': 'user-1',
      'nickname': 'Test User',
      'email': 'user@example.test',
      'verificationLevel': 'verified',
      'providers': [],
      'backupEmail': null,
      'securityHints': [],
    });

    await expectLater(
      InOneRepositories(session).profile(),
      throwsA(isA<ApiException>().having(
        (error) => error.code,
        'code',
        'invalid_response',
      )),
    );
    session.dispose();
  });

  test('loads typed notification feed with encoded filter and opaque cursor', () async {
    final session = _ProfileSession({
      'items': [
        {
          'id': 'notification-1',
          'type': 'room_message',
          'title': 'New message',
          'body': 'A room has a new message',
          'createdAt': '2026-12-14T10:00:00Z',
          'readAt': null,
          'mention': false,
          'target': {'type': 'room', 'id': 'room-1'},
          'display': {'icon': 'message'},
        },
      ],
      'nextCursor': 'opaque+cursor',
      'unreadCount': 1,
    });

    final page = await InOneRepositories(session).notifications(
      filter: 'unread',
      cursor: 'cursor+value',
    );

    expect(session.method, 'GET');
    expect(session.path, '/notifications?filter=unread&cursor=cursor%2Bvalue');
    expect(session.authenticated, isTrue);
    expect(page.items, hasLength(1));
    expect(page.items.single.id, 'notification-1');
    expect(page.items.single.unread, isTrue);
    expect(page.items.single.target.type, 'room');
    expect(page.nextCursor, 'opaque+cursor');
    expect(page.unreadCount, 1);
    session.dispose();
  });

  test('marks an owned notification read through its encoded id route', () async {
    final session = _ProfileSession({
      'ok': true,
      'readAt': '2026-12-14T10:01:00Z',
    });

    final readAt = await InOneRepositories(session).markNotificationRead('notice/one');

    expect(session.method, 'POST');
    expect(session.path, '/notifications/notice%2Fone/read');
    expect(session.authenticated, isTrue);
    expect(session.body, isA<Map<String, dynamic>>());
    expect(readAt, '2026-12-14T10:01:00Z');
    session.dispose();
  });

  test('loads account-scoped notification unread count', () async {
    final session = _ProfileSession({'unreadCount': 7});

    final count = await InOneRepositories(session).notificationUnreadCount();

    expect(session.method, 'GET');
    expect(session.path, '/notifications/unread-count');
    expect(session.authenticated, isTrue);
    expect(count, 7);
    session.dispose();
  });

  test('rejects malformed notification feed DTOs', () async {
    final session = _ProfileSession({
      'items': [{'id': 'missing-required-fields'}],
      'nextCursor': null,
      'unreadCount': 0,
    });

    await expectLater(
      InOneRepositories(session).notifications(),
      throwsA(isA<ApiException>().having(
        (error) => error.code,
        'code',
        'invalid_response',
      )),
    );
    session.dispose();
  });

}

class _ProfileSession extends InOneSession {
  _ProfileSession(this.response, {this.error})
      : super(baseUrl: 'https://api.inone.test');

  Map<String, dynamic> response;
  final ApiException? error;
  String? method;
  String? path;
  bool? authenticated;
  Object? body;
  Map<String, String>? headers;
  String _selectedLocale = 'hy';

  @override
  String get locale => _selectedLocale;

  @override
  Future<void> setLocale(String locale) async {
    method = 'PATCH';
    path = '/profile/locale';
    authenticated = true;
    body = {'locale': locale};
    if (error != null) throw error!;
    _selectedLocale = locale;
  }

  @override
  Future<Map<String, dynamic>> requestWithHeaders(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    this.method = method;
    this.path = path;
    this.body = body;
    this.headers = headers;
    this.authenticated = authenticated;
    if (error != null) throw error!;
    return response;
  }

  @override
  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    this.method = method;
    this.path = path;
    this.authenticated = authenticated;
    this.body = body;
    if (error != null) throw error!;
    return response;
  }
}
