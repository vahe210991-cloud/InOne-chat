import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:inone_mobile/ui_dart_source/screens/admin/pa04_provider_admin_screen.dart';

void main() {
  testWidgets('PA-04 exposes both providers and explicit TEST STUB warning', (tester) async {
    var opened = '';
    await tester.pumpWidget(MaterialApp(
      home: InOneProviderAdminScreen(
        isDebugBuild: true,
        onBack: () {},
        onOpenDetails: (provider) => opened = provider,
      ),
    ));

    expect(find.text('Authentication providers'), findsOneWidget);
    expect(find.text('Google'), findsOneWidget);
    expect(find.text('Sign in with Apple'), findsOneWidget);
    expect(find.textContaining('TEST STUB'), findsOneWidget);
    expect(find.textContaining('replace it with real Google/Apple'), findsOneWidget);
    expect(find.textContaining('No credentials are accepted or saved'), findsOneWidget);

    await tester.tap(find.text('Google'));
    expect(opened, 'google');
  });

  testWidgets('PA-04 explains production sign-in is not enabled', (tester) async {
    await tester.pumpWidget(MaterialApp(
      home: InOneProviderAdminScreen(
        isDebugBuild: false,
        onBack: () {},
        onOpenDetails: (_) {},
      ),
    ));

    expect(find.text('Production sign-in is not enabled'), findsOneWidget);
    expect(find.textContaining('native Google/Apple SDK callbacks'), findsOneWidget);
  });
}
