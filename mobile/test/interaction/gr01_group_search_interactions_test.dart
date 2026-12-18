import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_room.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_group_search_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

InOnePublicRoom _room({
  String id = 'room-1',
  String name = 'Open group',
  String joinPolicy = 'open',
}) => InOnePublicRoom(
      roomId: id,
      name: name,
      joinPolicy: joinPolicy,
      members: 12,
    );

void main() {
  testWidgets('GR-01 screen back callback is available', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOneGroupSearchScreen(
      onBack: () => back++,
      onSearch: (_) async => const [],
      onJoin: (_) async => 'joined',
    )));

    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('GR-01 search validates the query and renders public groups', (tester) async {
    var searches = 0;
    String? submitted;
    await tester.pumpWidget(_host(InOneGroupSearchScreen(
      onBack: () {},
      onSearch: (query) async {
        searches++;
        submitted = query;
        return [_room()];
      },
      onJoin: (_) async => 'joined',
    )));

    await tester.tap(find.text('Искать'));
    await tester.pump();
    expect(searches, 0);
    expect(find.text('Введите от 2 до 50 символов.'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('inone-field-query')), '  open  ');
    await tester.tap(find.text('Искать'));
    await tester.pumpAndSettle();

    expect(searches, 1);
    expect(submitted, 'open');
    expect(find.text('Open group'), findsOneWidget);
    expect(find.text('12 участников · Свободное вступление'), findsOneWidget);
  });

  testWidgets('GR-01 keyboard search submits the normalized query', (tester) async {
    String? submitted;
    await tester.pumpWidget(_host(InOneGroupSearchScreen(
      onBack: () {},
      onSearch: (query) async {
        submitted = query;
        return [_room()];
      },
      onJoin: (_) async => 'joined',
    )));

    await tester.enterText(find.byKey(const ValueKey('inone-field-query')), 'team');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();

    expect(submitted, 'team');
    expect(find.text('Open group'), findsOneWidget);
  });

  testWidgets('GR-01 open join dispatches the exact room and refreshes rooms', (tester) async {
    String? joinedRoom;
    var refreshed = 0;
    await tester.pumpWidget(_host(InOneGroupSearchScreen(
      onBack: () {},
      onSearch: (_) async => [_room()],
      onJoin: (roomId) async {
        joinedRoom = roomId;
        return 'joined';
      },
      onJoined: () async { refreshed++; },
    )));

    await tester.enterText(find.byKey(const ValueKey('inone-field-query')), 'open');
    await tester.tap(find.text('Искать'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Вступить'));
    await tester.pumpAndSettle();

    expect(joinedRoom, 'room-1');
    expect(refreshed, 1);
    expect(find.text('Вы вступили'), findsOneWidget);
  });

  testWidgets('GR-01 approval-only join records a request without opening history', (tester) async {
    String? joinedRoom;
    var refreshed = 0;
    await tester.pumpWidget(_host(InOneGroupSearchScreen(
      onBack: () {},
      onSearch: (_) async => [_room(id: 'approval-1', name: 'Approval group', joinPolicy: 'approval')],
      onJoin: (roomId) async {
        joinedRoom = roomId;
        return 'requested';
      },
      onJoined: () async { refreshed++; },
    )));

    await tester.enterText(find.byKey(const ValueKey('inone-field-query')), 'approval');
    await tester.tap(find.text('Искать'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Запросить'));
    await tester.pumpAndSettle();

    expect(joinedRoom, 'approval-1');
    expect(refreshed, 0);
    expect(find.text('Заявка отправлена'), findsOneWidget);
  });
}
