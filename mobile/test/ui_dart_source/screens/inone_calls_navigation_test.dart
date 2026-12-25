import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_bottom_nav.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

void main() {
  testWidgets('Calls tab is visible and dispatches navigation', (tester) async {
    final selected = <InOneTab>[];

    await tester.pumpWidget(
      MaterialApp(
        theme: InOneTheme.light(),
        home: Scaffold(
          bottomNavigationBar: InOneBottomNav(
            selected: InOneTab.calls,
            onSelected: selected.add,
            availableTabs: const {
              InOneTab.feed,
              InOneTab.calls,
              InOneTab.messages,
              InOneTab.profile,
            },
          ),
        ),
      ),
    );

    expect(find.text(InOneBottomNav.callsLabel), findsOneWidget);
    await tester.tap(find.text(InOneBottomNav.callsLabel));
    expect(selected, [InOneTab.calls]);
  });
}
