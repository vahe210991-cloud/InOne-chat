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

    await tester.tap(find.bySemanticsLabel('Ավելացնել հրապարակում'));
    await tester.pump();
    expect(find.textContaining('Հրապարակումների ստեղծումը կմիանա'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel('Մեկնաբանություններ'));
    await tester.pumpAndSettle();
    expect(opened?.postId, _postId);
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
  _FeedSession(this.response) : super(baseUrl: 'https://api.inone.test');

  final Map<String, dynamic> response;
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
    return response;
  }
}
