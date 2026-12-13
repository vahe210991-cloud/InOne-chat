import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/ui_dart_source/models/inone_models.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_messages_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_bottom_nav.dart';

const _alice = InOneChatPreview(
  id: 'alice',
  name: 'Alice',
  lastMessage: 'See you soon',
  time: '09:10',
  kind: InOneChatKind.person,
  unread: 2,
);
const _group = InOneChatPreview(
  id: 'study-group',
  name: 'Study group',
  lastMessage: 'Next meeting',
  time: '09:20',
  kind: InOneChatKind.group,
);

Widget _host({
  required ValueChanged<InOneChatPreview> onOpenChat,
  required VoidCallback onSearch,
  required ValueChanged<InOneTab> onTab,
  VoidCallback? onAdd,
}) =>
    MaterialApp(
      theme: InOneTheme.light(),
      home: InOneMessagesScreen(
        chats: const [_alice, _group],
        onOpenChat: onOpenChat,
        onSearch: onSearch,
        onTab: onTab,
        onAdd: onAdd,
      ),
    );

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('CH-01 group and unread filters change the visible chat rows',
      (tester) async {
    await tester.pumpWidget(_host(
      onOpenChat: (_) {},
      onSearch: () {},
      onTab: (_) {},
    ));

    expect(find.text('Alice'), findsOneWidget);
    expect(find.text('Study group'), findsOneWidget);

    await tester.tap(find.text('Groups'));
    await tester.pumpAndSettle();
    expect(find.text('Alice'), findsNothing);
    expect(find.text('Study group'), findsOneWidget);

    await tester.tap(find.text('Unread'));
    await tester.pumpAndSettle();
    expect(find.text('Alice'), findsOneWidget);
    expect(find.text('Study group'), findsNothing);
  });

  testWidgets('CH-01 tapping a chat row opens that exact chat preview',
      (tester) async {
    InOneChatPreview? opened;
    await tester.pumpWidget(_host(
      onOpenChat: (chat) => opened = chat,
      onSearch: () {},
      onTab: (_) {},
    ));

    await tester.tap(find.text('Alice'));
    await tester.pump();

    expect(opened?.id, _alice.id);
    expect(opened?.kind, InOneChatKind.person);
  });

  testWidgets('CH-01 header search action invokes the search callback',
      (tester) async {
    var searches = 0;
    await tester.pumpWidget(_host(
      onOpenChat: (_) {},
      onSearch: () => searches++,
      onTab: (_) {},
    ));

    await tester.tap(find.bySemanticsLabel('Search'));
    await tester.pump();

    expect(searches, 1);
  });

  testWidgets('CH-01 search bar invokes the same search callback',
      (tester) async {
    var searches = 0;
    await tester.pumpWidget(_host(
      onOpenChat: (_) {},
      onSearch: () => searches++,
      onTab: (_) {},
    ));

    await tester.tap(find.bySemanticsLabel('Find public groups'));
    await tester.pump();

    expect(searches, 1);
  });

  testWidgets('CH-01 profile navigation selects the profile tab',
      (tester) async {
    InOneTab? selected;
    await tester.pumpWidget(_host(
      onOpenChat: (_) {},
      onSearch: () {},
      onTab: (tab) => selected = tab,
    ));

    await tester.tap(find.bySemanticsLabel(InOneBottomNav.profileLabel));
    await tester.pump();

    expect(selected, InOneTab.profile);
  });

  testWidgets('CH-01 add action invokes the protected-chat host callback',
      (tester) async {
    var addCalls = 0;
    await tester.pumpWidget(_host(
      onOpenChat: (_) {},
      onSearch: () {},
      onTab: (_) {},
      onAdd: () => addCalls++,
    ));

    await tester.tap(find.bySemanticsLabel('New protected chat'));
    await tester.pump();

    expect(addCalls, 1);
  });

  testWidgets('CH-01 header filter action toggles the visible unread chat list',
      (tester) async {
    await tester.pumpWidget(_host(
      onOpenChat: (_) {},
      onSearch: () {},
      onTab: (_) {},
    ));

    await tester.tap(find.bySemanticsLabel('Toggle group filter'));
    await tester.pumpAndSettle();
    expect(find.text('Alice'), findsOneWidget);
    expect(find.text('Study group'), findsNothing);

    await tester.tap(find.bySemanticsLabel('Toggle group filter'));
    await tester.pumpAndSettle();
    expect(find.text('Alice'), findsOneWidget);
    expect(find.text('Study group'), findsOneWidget);
  });
}
