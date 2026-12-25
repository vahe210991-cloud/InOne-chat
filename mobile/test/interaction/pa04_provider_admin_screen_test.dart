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

    // Drive the real ListView with pointer gestures instead of
    // scrollUntilVisible. The latter re-resolves its Scrollable finder after
    // every drag; at the end of this long lazy list that finder can refer to a
    // child scrollable that has been unmounted. The ListView itself remains
    // the stable scroll surface.
    Future<void> scrollTo(Finder target) async {
      for (var attempt = 0; attempt < 20 && !tester.any(target); attempt++) {
        await tester.drag(find.byType(ListView), const Offset(0, -300));
        await tester.pumpAndSettle();
      }
      expect(target, findsOneWidget);
      await tester.ensureVisible(target);
      await tester.pumpAndSettle();
    }

    // Verify every credential field and administrative action, including
    // content below the fold, without removing any assertions.
    for (final label in [
      'Google Android OAuth client ID',
      'Google iOS OAuth client ID',
      'Google Web server client ID',
      'Google OAuth client secret',
      'Save encrypted configuration',
      'Validate provider metadata',
      'Disable provider',
    ]) {
      await scrollTo(find.text(label));
      expect(find.text(label), findsOneWidget);
      if (label == 'Google OAuth client secret') {
        expect(
          find.textContaining('Write-only. It is cleared from this form after a successful save.'),
          findsOneWidget,
        );
      }
    }
    final enableWarning = find.textContaining('Enable is intentionally unavailable');
    await scrollTo(enableWarning);
    expect(enableWarning, findsOneWidget);
  });
}
