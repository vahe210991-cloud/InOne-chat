import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:inone_mobile/core/network/api_exception.dart';
import 'package:inone_mobile/ui_dart_source/inone.dart';

void main() {
  testWidgets('leave screen asks for confirmation before calling the API', (tester) async {
    var calls = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: InOneTheme.light(),
        home: InOneLeaveOrganizationScreen(
          organizationName: 'Alpha Studio',
          locale: 'en',
          onBack: () {},
          onTab: (_) {},
          onLeave: () async {
            calls++;
          },
          purgeReady: true,
        ),
      ),
    );

    expect(find.text('Alpha Studio'), findsOneWidget);
    expect(find.textContaining('erase all local data'), findsNothing);
    expect(calls, 0);
    await tester.tap(find.text('Leave organization').last);
    await tester.pumpAndSettle();
    expect(find.text('Leave organization?'), findsOneWidget);
    expect(find.textContaining('erase all local data'), findsOneWidget);
    expect(calls, 0);
    await tester.tap(find.text('Leave').last);
    await tester.pumpAndSettle();
    expect(calls, 1);
  });

  testWidgets('leave is disabled until organization data erasure is ready', (tester) async {
    var calls = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: InOneTheme.light(),
        home: InOneLeaveOrganizationScreen(
          organizationName: 'Alpha Studio',
          locale: 'ru',
          onBack: () {},
          onTab: (_) {},
          onLeave: () async {
            calls++;
          },
        ),
      ),
    );

    final button = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Выйти из организации'),
    );
    expect(button.onPressed, isNull);
    expect(find.textContaining('Выход временно недоступен'), findsOneWidget);
    expect(calls, 0);
  });

  testWidgets('last owner conflict is explained without hiding the screen', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: InOneTheme.light(),
        home: InOneLeaveOrganizationScreen(
          organizationName: 'Alpha Studio',
          locale: 'ru',
          onBack: () {},
          onTab: (_) {},
          onLeave: () async => throw const ApiException(
            code: 'last_owner',
            statusCode: 409,
            retryable: false,
          ),
          purgeReady: true,
        ),
      ),
    );

    await tester.tap(find.text('Выйти из организации').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Выйти').last);
    await tester.pumpAndSettle();

    expect(find.textContaining('Последний владелец'), findsOneWidget);
  });
}
