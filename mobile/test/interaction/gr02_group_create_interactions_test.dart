import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_group_create_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

void main() {
  testWidgets('GR-02 screen back callback is available', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOneGroupCreateScreen(
      onBack: () => back++,
      onCreate: (_) async => false,
    )));

    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('GR-02 validates invitee before native MLS creation', (tester) async {
    var creates = 0;
    await tester.pumpWidget(_host(InOneGroupCreateScreen(
      onBack: () {},
      onCreate: (_) async {
        creates++;
        return false;
      },
    )));

    await tester.tap(find.text('Создать группу и пригласить'));
    await tester.pump();
    expect(creates, 0);
    expect(find.text('Введите корректный ID участника (до 255 символов).'), findsOneWidget);
  });

  testWidgets('GR-02 dispatches the trimmed invitee to the native MLS host', (tester) async {
    String? invitee;
    await tester.pumpWidget(_host(InOneGroupCreateScreen(
      onBack: () {},
      onCreate: (userId) async {
        invitee = userId;
        return false;
      },
    )));

    await tester.enterText(find.byKey(const ValueKey('inone-field-invitee')), '  @member:inone.test  ');
    await tester.tap(find.text('Создать группу и пригласить'));
    await tester.pumpAndSettle();

    expect(invitee, '@member:inone.test');
    expect(find.byType(InOneGroupCreateScreen), findsOneWidget);
  });

  testWidgets('GR-02 keyboard action dispatches the same create callback', (tester) async {
    String? invitee;
    await tester.pumpWidget(_host(InOneGroupCreateScreen(
      onBack: () {},
      onCreate: (userId) async {
        invitee = userId;
        return false;
      },
    )));

    await tester.enterText(find.byKey(const ValueKey('inone-field-invitee')), '@keyboard:inone.test');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();

    expect(invitee, '@keyboard:inone.test');
  });
}
