import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/network/api_exception.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_people_search_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_widgets.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late _RecordingSession session;
  late InOneRepositories repository;

  setUp(() {
    session = _RecordingSession();
    repository = InOneRepositories(session);
  });

  tearDown(() => session.dispose());

  testWidgets('SR-01 back action returns to workspace', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () => back++,
    )));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(back, 1);
  });

  testWidgets('SR-01 search button submits a nickname and renders the matching user', (tester) async {
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();

    expect(session.requests.single['path'], '/users/search?nickname=mariam');
    expect(find.byWidgetPredicate((widget) => widget is Text && widget.data == 'mariam'), findsOneWidget);
    expect(find.text('Уровень подтверждения 2'), findsOneWidget);
  });

  testWidgets('SR-01 keyboard submit runs the same nickname search', (tester) async {
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();

    expect(session.requests.single['path'], '/users/search?nickname=mariam');
    expect(find.byWidgetPredicate((widget) => widget is Text && widget.data == 'mariam'), findsOneWidget);
  });

  testWidgets('SR-01 result action forwards the exact user ID to the MLS host callback', (tester) async {
    String? openedUserId;
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
      onOpenChat: (userId) => openedUserId = userId,
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Написать'));
    expect(openedUserId, '@mariam:inone.test');
  });

  testWidgets('SR-01 keeps the write action disabled without a native MLS host callback', (tester) async {
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();

    final writeAction = tester.widget<InOneButton>(
      find.ancestor(
        of: find.text('Написать'),
        matching: find.byType(InOneButton),
      ),
    );
    expect(writeAction.onPressed, isNull);
  });

  testWidgets('SR-01 shows not-found without exposing whether scope access was denied', (tester) async {
    session.failure = const ApiException(
      code: 'not_found',
      statusCode: 404,
      retryable: false,
    );
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();

    expect(find.text('Пользователь не найден'), findsOneWidget);
    expect(find.textContaining('organization'), findsNothing);
  });

  testWidgets('SR-01 renders the documented rate-limit state', (tester) async {
    session.failure = const ApiException(
      code: 'rate_limited',
      statusCode: 429,
      retryable: true,
    );
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();

    expect(find.text('Слишком много запросов. Подождите и попробуйте снова'), findsOneWidget);
  });

  testWidgets('SR-01 validates malformed nicknames before calling the API', (tester) async {
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'ab');
    await tester.tap(find.text('Найти'));
    await tester.pumpAndSettle();

    expect(session.requests, isEmpty);
    expect(find.textContaining('от 3 до 20 символов'), findsOneWidget);
  });

  testWidgets('SR-01 keeps the loading state visible while the request is pending', (tester) async {
    final pending = Completer<Map<String, dynamic>>();
    session.pending = pending;
    await tester.pumpWidget(_host(InOnePeopleSearchScreen(
      repository: repository,
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), 'mariam');
    await tester.tap(find.text('Найти'));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    pending.complete({
      'userId': '@mariam:inone.test',
      'nickname': 'mariam',
      'verificationLevel': 1,
    });
    await tester.pumpAndSettle();
    expect(find.byWidgetPredicate((widget) => widget is Text && widget.data == 'mariam'), findsOneWidget);
  });
}

class _RecordingSession extends InOneSession {
  _RecordingSession() : super(baseUrl: 'https://api.inone.test');

  final requests = <Map<String, dynamic>>[];
  Map<String, dynamic> response = {
    'userId': '@mariam:inone.test',
    'nickname': 'mariam',
    'verificationLevel': 2,
  };
  Object? failure;
  Completer<Map<String, dynamic>>? pending;

  @override
  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    requests.add({
      'method': method,
      'path': path,
      'body': body,
      'authenticated': authenticated,
    });
    if (failure != null) throw failure!;
    final requestPending = pending;
    if (requestPending != null) return requestPending.future;
    return response;
  }
}
