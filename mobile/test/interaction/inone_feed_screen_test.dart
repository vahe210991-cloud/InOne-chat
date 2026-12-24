import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_mobile/ui_dart_source/inone.dart' show InOneFeedHostScreen, InOneFeedPostDetailScreen;
import 'package:inone_mobile/ui_dart_source/widgets/inone_bottom_nav.dart' show InOneTab;
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart' as app_theme;
import 'package:inone_mobile/approved_ui/inone/theme/inone_theme.dart' as approved_theme;

const _postId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const _commentId = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const _secondCommentId = 'dddddddddddddddddddddddddddddddd';
const _newCommentId = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';

Map<String, dynamic> _postJson() => {
  'postId': _postId,
  'caption': 'A real Feed post',
  'audience': 'ALL',
  'author': {'nickname': 'Author'},
  'media': [],
  'commentsCount': 2,
  'likesCount': 3,
  'likedByMe': false,
  'createdAt': '2026-12-23T10:00:00Z',
  'updatedAt': '2026-12-23T10:00:00Z',
  'revision': 1,
  'isMine': false,
};

void main() {
  testWidgets('Feed timeline renders server data and keeps publishing disabled', (tester) async {
    final session = _FeedSession({
      'posts': [_postJson()],
      'nextCursor': null,
    });
    InOneFeedPost? opened;

    await tester.pumpWidget(MaterialApp(
      theme: approved_theme.InOneTheme.light(),
      home: InOneFeedHostScreen(
        repository: InOneRepositories(session),
        onOpenPost: (post) => opened = post,
        onNotifications: () {},
        onTab: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Լրահոս'), findsAtLeastNWidgets(1));
    expect(find.text('A real Feed post'), findsOneWidget);
    expect(find.text('Author'), findsOneWidget);
    expect(session.paths, ['/feed']);

    expect(find.bySemanticsLabel('Մեկնաբանություններ'), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Մեկնաբանություններ'));
    await tester.pumpAndSettle();
    expect(opened?.postId, _postId);

    await tester.tap(find.bySemanticsLabel('Ավելացնել հրապարակում'));
    await tester.pump();
    expect(find.textContaining('Հրապարակումների ստեղծումը կմիանա'), findsOneWidget);
    session.dispose();
  });

  testWidgets('D100 Feed dispatches navigation and notification actions', (tester) async {
    final session = _FeedSession({'posts': [], 'nextCursor': null});
    InOneTab? selected;
    var notificationsOpened = false;

    await tester.pumpWidget(MaterialApp(
      theme: approved_theme.InOneTheme.light(),
      home: InOneFeedHostScreen(
        repository: InOneRepositories(session),
        onOpenPost: (_) {},
        onNotifications: () => notificationsOpened = true,
        onTab: (tab) => selected = tab,
      ),
    ));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Հաղորդագրություններ'));
    expect(selected, InOneTab.messages);
    await tester.tap(find.bySemanticsLabel('Ծանուցումներ'));
    expect(notificationsOpened, isTrue);
    session.dispose();
  });

  testWidgets('D100 hides unsupported search and filters', (tester) async {
    final session = _FeedSession({'posts': [], 'nextCursor': null});

    await tester.pumpWidget(MaterialApp(
      theme: approved_theme.InOneTheme.light(),
      home: InOneFeedHostScreen(
        repository: InOneRepositories(session),
        onOpenPost: (_) {},
        onNotifications: () {},
        onTab: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.bySemanticsLabel('Որոնում'), findsNothing);
    expect(find.text('Բոլորը'), findsNothing);
    expect(find.text('Կազմակերպություն'), findsNothing);
    expect(find.text('Խմբեր'), findsNothing);
    session.dispose();
  });

  testWidgets('D100 retry action reloads the authenticated timeline', (tester) async {
    final session = _FeedSession(
      {'posts': [_postJson()], 'nextCursor': null},
      failFirstRequests: 1,
    );

    await tester.pumpWidget(MaterialApp(
      theme: approved_theme.InOneTheme.light(),
      home: InOneFeedHostScreen(
        repository: InOneRepositories(session),
        onOpenPost: (_) {},
        onNotifications: () {},
        onTab: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Չհաջողվեց բեռնել հրապարակումները։ Ստուգեք կապը և կրկին փորձեք։'), findsOneWidget);
    await tester.tap(find.text('Կրկին փորձել'));
    await tester.pumpAndSettle();
    expect(find.text('A real Feed post'), findsOneWidget);
    expect(session.paths, ['/feed', '/feed']);
    session.dispose();
  });

  testWidgets('Feed post detail supports comments, likes and owner comment controls', (tester) async {
    final session = _FeedDetailSession();
    var returnedToFeed = false;
    InOneTab? selectedTab;

    await tester.pumpWidget(MaterialApp(
      theme: app_theme.InOneTheme.light(),
      home: InOneFeedPostDetailScreen(
        repository: InOneRepositories(session),
        initialPost: InOneFeedPost.fromJson(_postJson()),
        onBack: () => returnedToFeed = true,
        onTab: (tab) => selectedTab = tab,
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Публикация'), findsOneWidget);
    expect(find.text('First comment'), findsOneWidget);
    expect(session.calls, contains('GET /feed/posts/$_postId'));
    expect(session.calls, contains('GET /feed/posts/$_postId/comments'));

    await tester.tap(find.text('Сообщения'));
    expect(selectedTab, InOneTab.messages);

    await tester.tap(find.widgetWithText(TextButton, '3'));
    await tester.pumpAndSettle();
    expect(session.calls, contains('PUT /feed/posts/$_postId/like'));
    expect(find.widgetWithText(TextButton, '4'), findsOneWidget);

    await tester.tap(find.text('Показать следующие комментарии'));
    await tester.pumpAndSettle();
    expect(find.text('Second comment'), findsOneWidget);

    await tester.enterText(find.byType(TextField), 'New comment');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(find.text('New comment'), findsOneWidget);
    expect(session.calls, contains('POST /feed/posts/$_postId/comments'));

    await tester.tap(find.text('Изменить').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Отмена'));
    await tester.pumpAndSettle();
    expect(find.text('First comment'), findsOneWidget);

    await tester.tap(find.text('Изменить').first);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, 'Edited comment');
    await tester.tap(find.widgetWithText(FilledButton, 'Сохранить'));
    await tester.pumpAndSettle();
    expect(find.text('Edited comment'), findsOneWidget);
    expect(session.calls, contains('PATCH /feed/comments/$_commentId'));

    await tester.tap(find.text('Удалить').first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Отмена'));
    await tester.pumpAndSettle();
    expect(find.text('Edited comment'), findsOneWidget);

    await tester.tap(find.text('Удалить').first);
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Удалить'));
    await tester.pumpAndSettle();
    expect(find.text('Edited comment'), findsNothing);
    expect(session.calls, contains('DELETE /feed/comments/$_commentId'));

    await tester.tap(find.bySemanticsLabel('Назад к ленте'));
    expect(returnedToFeed, isTrue);
    session.dispose();
  });

  testWidgets('Feed comment retries reuse the same idempotency key', (tester) async {
    final session = _FeedDetailSession(failCommentPostOnce: true);

    await tester.pumpWidget(MaterialApp(
      theme: app_theme.InOneTheme.light(),
      home: InOneFeedPostDetailScreen(
        repository: InOneRepositories(session),
        initialPost: InOneFeedPost.fromJson(_postJson()),
        onBack: () {},
        onTab: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'Retry this comment');
    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(session.idempotencyKeys, hasLength(1));

    await tester.tap(find.byIcon(Icons.send));
    await tester.pumpAndSettle();
    expect(session.idempotencyKeys, hasLength(2));
    expect(session.idempotencyKeys.first, session.idempotencyKeys.last);
    expect(find.text('Retry this comment'), findsOneWidget);
    session.dispose();
  });

  testWidgets('Feed post detail retries when the post read is temporarily unavailable', (tester) async {
    final session = _FeedDetailSession(failPostReadOnce: true);

    await tester.pumpWidget(MaterialApp(
      theme: app_theme.InOneTheme.light(),
      home: InOneFeedPostDetailScreen(
        repository: InOneRepositories(session),
        initialPost: InOneFeedPost.fromJson(_postJson()),
        onBack: () {},
        onTab: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Публикация недоступна или больше не существует.'), findsOneWidget);
    await tester.tap(find.text('Повторить'));
    await tester.pumpAndSettle();
    expect(find.text('First comment'), findsOneWidget);
    session.dispose();
  });

  testWidgets('Feed timeline shows an empty state for an empty server response', (tester) async {
    final session = _FeedSession({'posts': [], 'nextCursor': null});

    await tester.pumpWidget(MaterialApp(
      theme: approved_theme.InOneTheme.light(),
      home: InOneFeedHostScreen(
        repository: InOneRepositories(session),
        onOpenPost: (_) {},
        onNotifications: () {},
        onTab: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Դեռ հրապարակումներ չկան։'), findsOneWidget);
    session.dispose();
  });
}

class _FeedDetailSession extends InOneSession {
  _FeedDetailSession({
    this.failPostReadOnce = false,
    this.failCommentPostOnce = false,
  }) : super(baseUrl: 'https://api.inone.test');

  bool failPostReadOnce;
  bool failCommentPostOnce;
  final List<String> calls = [];
  final List<String> idempotencyKeys = [];

  Map<String, dynamic> _comment(String id, String body, int revision) => {
    'commentId': id,
    'postId': _postId,
    'body': body,
    'author': {'nickname': 'Commenter'},
    'createdAt': '2026-12-23T10:00:00Z',
    'updatedAt': '2026-12-23T10:00:00Z',
    'revision': revision,
    'isMine': true,
  };

  @override
  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    expect(authenticated, isTrue);
    calls.add('$method $path');
    if (method == 'GET' && path == '/feed/posts/$_postId') {
      if (failPostReadOnce) {
        failPostReadOnce = false;
        throw StateError('temporary post read failure');
      }
      return _postJson();
    }
    if (method == 'GET' && path == '/feed/posts/$_postId/comments?cursor=next') {
      return {'items': [_comment(_secondCommentId, 'Second comment', 1)], 'nextCursor': null};
    }
    if (method == 'GET' && path == '/feed/posts/$_postId/comments') {
      return {'items': [_comment(_commentId, 'First comment', 1)], 'nextCursor': 'next'};
    }
    if (method == 'PUT' && path == '/feed/posts/$_postId/like') {
      return {'postId': _postId, 'likedByMe': true, 'likesCount': 4};
    }
    if (method == 'PATCH' && path == '/feed/comments/$_commentId') {
      return _comment(_commentId, 'Edited comment', 2);
    }
    if (method == 'DELETE' && path == '/feed/comments/$_commentId') {
      return {'commentId': _commentId, 'deleted': true};
    }
    throw StateError('Unexpected Feed request: $method $path');
  }

  @override
  Future<Map<String, dynamic>> requestWithHeaders(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    expect(authenticated, isTrue);
    calls.add('$method $path');
    if (method == 'POST' && path == '/feed/posts/$_postId/comments') {
      final key = headers['idempotency-key'];
      expect(key, isNotEmpty);
      idempotencyKeys.add(key!);
      if (failCommentPostOnce) {
        failCommentPostOnce = false;
        throw StateError('temporary response failure after request send');
      }
      final requestBody = body as Map<String, dynamic>;
      return _comment(_newCommentId, requestBody['body'] as String, 1);
    }
    throw StateError('Unexpected Feed request with headers: $method $path');
  }
}

class _FeedSession extends InOneSession {
  _FeedSession(this.response, {this.failFirstRequests = 0})
      : super(baseUrl: 'https://api.inone.test');

  final Map<String, dynamic> response;
  final int failFirstRequests;
  int _requestCount = 0;
  final List<String> paths = [];

  @override
  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    expect(method, 'GET');
    expect(authenticated, isTrue);
    paths.add(path);
    if (_requestCount++ < failFirstRequests) {
      throw StateError('temporary network failure');
    }
    return response;
  }
}
