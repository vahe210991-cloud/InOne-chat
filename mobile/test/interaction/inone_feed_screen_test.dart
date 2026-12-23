import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_mobile/ui_dart_source/inone.dart' show InOneFeedHostScreen, InOneTab;
import 'package:inone_mobile/approved_ui/inone/theme/inone_theme.dart' as approved_theme;

const _postId = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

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

    expect(find.text('Լրահոս'), findsOneWidget);
    expect(find.text('A real Feed post'), findsOneWidget);
    expect(find.text('Author'), findsOneWidget);
    expect(session.paths, ['/feed']);

    await tester.tap(find.bySemanticsLabel('Добавить публикацию'));
    await tester.pump();
    expect(find.textContaining('Հրապարակումների ստեղծումը կմիանա'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel('Մեկնաբանություններ'));
    await tester.pumpAndSettle();
    expect(opened?.postId, _postId);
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

    await tester.tap(find.bySemanticsLabel('Сообщения'));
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
