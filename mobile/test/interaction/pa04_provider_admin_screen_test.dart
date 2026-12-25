import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:inone_mobile/core/data/inone_provider_admin.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_mobile/ui_dart_source/screens/admin/pa04_provider_admin_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/admin/pa05_provider_config_screen.dart';

class _FakeSession extends InOneSession {
  _FakeSession({this.testStubEnabled = false}) : super(baseUrl: 'https://inone.test');

  final bool testStubEnabled;

  @override
  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    if (method == 'GET' && path == '/platform/providers') {
      return {
        'providers': [],
        'encryptionReady': true,
        'nativeCallbacksReady': false,
        'testStubEnabled': testStubEnabled,
      };
    }
    if (method == 'GET' && path == '/platform/providers/google') {
      return {'provider': null, 'encryptionReady': true, 'nativeCallbacksReady': false};
    }
    if (method == 'GET' && path == '/platform/providers/google/audit') {
      return {'events': []};
    }
    throw UnimplementedError('$method $path');
  }
}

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
    expect(find.textContaining('Replace it with real Google/Apple'), findsOneWidget);
    expect(find.textContaining('Secrets are entered on the detail screen'), findsOneWidget);

    await tester.tap(find.text('Google'));
    expect(opened, 'google');
  });

  testWidgets('PA-04 loads provider status from protected admin API', (tester) async {
    final repository = InOneProviderAdminRepository(_FakeSession());
    await tester.pumpWidget(MaterialApp(
      home: InOneProviderAdminScreen(
        isDebugBuild: false,
        repository: repository,
        onBack: () {},
        onOpenDetails: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Not configured'), findsNWidgets(2));
    expect(find.text('Production sign-in is not enabled'), findsOneWidget);
  });

  testWidgets('PA-04 shows TEST STUB warning from backend even in a release build', (tester) async {
    final repository = InOneProviderAdminRepository(_FakeSession(testStubEnabled: true));
    await tester.pumpWidget(MaterialApp(
      home: InOneProviderAdminScreen(
        isDebugBuild: false,
        repository: repository,
        onBack: () {},
        onOpenDetails: (_) {},
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.textContaining('TEST STUB'), findsOneWidget);
    expect(find.textContaining('Replace it with real Google/Apple'), findsOneWidget);
  });

  testWidgets('PA-05 shows write-only secret form and keeps provider activation blocked', (tester) async {
    final repository = InOneProviderAdminRepository(_FakeSession());
    await tester.pumpWidget(MaterialApp(
      home: InOneProviderConfigScreen(
        provider: 'google',
        repository: repository,
        isDebugBuild: true,
      ),
    ));
    await tester.pumpAndSettle();
    final scrollable = find.byType(Scrollable).first;

    // The warning is at the top of the page. Assert it before scrolling down;
    // ListView lazily builds off-screen children and scrollUntilVisible only
    // searches in the current scroll direction.
    expect(find.textContaining('TEST STUB'), findsOneWidget);

    // The admin form is intentionally taller than a phone viewport. Scroll
    // each field into view before asserting it rather than flinging past the
    // earlier fields and then expecting off-screen widgets to remain mounted.
    for (final label in [
      'Google Android OAuth client ID',
      'Google iOS OAuth client ID',
      'Google Web server client ID',
      'Google OAuth client secret',
      'Save encrypted configuration',
      'Validate provider metadata',
      'Disable provider',
    ]) {
      await tester.scrollUntilVisible(
        find.text(label),
        300,
        scrollable: scrollable,
      );
      expect(find.text(label), findsOneWidget);
      if (label == 'Google OAuth client secret') {
        // TextField helper text is lazy-built with its field. Assert it while
        // the secret field is mounted, rather than searching for an off-screen
        // descendant before ListView has built that child.
        expect(
          find.textContaining('Write-only. It is cleared from this form after a successful save.'),
          findsOneWidget,
        );
      }
    }
    await tester.scrollUntilVisible(
      find.textContaining('Enable is intentionally unavailable'),
      300,
      scrollable: scrollable,
    );
    expect(find.textContaining('Enable is intentionally unavailable'), findsOneWidget);
  });
}
