import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc01_login_screen.dart';
import 'package:inone_mobile/ui_dart_source/state/inone_state.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

Widget _host({
  required Future<InOneFailure?> Function(String email, String password) onSubmit,
  required Future<InOneFailure?> Function(InOneAuthProvider provider) onProvider,
  VoidCallback? onRegister,
  VoidCallback? onForgotPassword,
  VoidCallback? onSuccess,
  VoidCallback? onProviderSuccess,
  String? providerModeLabel,
}) =>
    MaterialApp(
      theme: InOneTheme.light(),
      home: InOneLoginScreen(
        onSubmit: onSubmit,
        onProvider: onProvider,
        onRegister: onRegister ?? () {},
        onForgotPassword: onForgotPassword ?? () {},
        onSuccess: onSuccess,
        onProviderSuccess: onProviderSuccess,
        providerModeLabel: providerModeLabel,
      ),
    );

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('SC-01 blocks empty submission before calling the repository',
      (tester) async {
    var submitCalls = 0;
    await tester.pumpWidget(_host(
      onSubmit: (_, __) async {
        submitCalls++;
        return null;
      },
      onProvider: (_) async => null,
    ));

    await tester.tap(find.text('Մուտք գործել'));
    await tester.pumpAndSettle();

    expect(submitCalls, 0);
    expect(find.text('Մուտք'), findsOneWidget);
  });

  testWidgets('SC-01 submits validated credentials and reports success',
      (tester) async {
    String? submittedEmail;
    String? submittedPassword;
    var successCalls = 0;
    await tester.pumpWidget(_host(
      onSubmit: (email, password) async {
        submittedEmail = email;
        submittedPassword = password;
        return null;
      },
      onProvider: (_) async => null,
      onSuccess: () => successCalls++,
    ));

    final fields = find.byType(TextField);
    expect(fields, findsNWidgets(2));
    await tester.enterText(fields.at(0), '  user@example.com  ');
    await tester.enterText(fields.at(1), 'secret-pass');
    await tester.tap(find.text('Մուտք գործել'));
    await tester.pumpAndSettle();

    expect(submittedEmail, 'user@example.com');
    expect(submittedPassword, 'secret-pass');
    expect(successCalls, 1);
  });

  testWidgets('SC-01 dispatches Google provider selection', (tester) async {
    final providers = <InOneAuthProvider>[];
    var successCalls = 0;
    await tester.pumpWidget(_host(
      onSubmit: (_, __) async => null,
      onProvider: (provider) async {
        providers.add(provider);
        return null;
      },
      onProviderSuccess: () => successCalls++,
    ));

    await tester.tap(find.text('Google'));
    await tester.pumpAndSettle();

    expect(providers, [InOneAuthProvider.google]);
    expect(successCalls, 1);
  });

  testWidgets('SC-01 dispatches Apple provider selection', (tester) async {
    final providers = <InOneAuthProvider>[];
    var successCalls = 0;
    await tester.pumpWidget(_host(
      onSubmit: (_, __) async => null,
      onProvider: (provider) async {
        providers.add(provider);
        return null;
      },
      onProviderSuccess: () => successCalls++,
    ));

    await tester.tap(find.text('Apple'));
    await tester.pumpAndSettle();

    expect(providers, [InOneAuthProvider.apple]);
    expect(successCalls, 1);
  });

  testWidgets('SC-01 registration link invokes registration navigation',
      (tester) async {
    var navigations = 0;
    await tester.pumpWidget(_host(
      onSubmit: (_, __) async => null,
      onProvider: (_) async => null,
      onRegister: () => navigations++,
    ));

    await tester.tap(find.text('Գրանցում'));
    await tester.pump();

    expect(navigations, 1);
  });

  testWidgets('SC-01 recovery link invokes recovery navigation',
      (tester) async {
    var navigations = 0;
    await tester.pumpWidget(_host(
      onSubmit: (_, __) async => null,
      onProvider: (_) async => null,
      onForgotPassword: () => navigations++,
    ));

    await tester.tap(find.text('Մոռացել եմ գաղտնաբառը'));
    await tester.pump();

    expect(navigations, 1);
  });

  testWidgets('SC-01 password keyboard action submits the login form',
      (tester) async {
    String? submittedEmail;
    await tester.pumpWidget(_host(
      onSubmit: (email, _) async {
        submittedEmail = email;
        return null;
      },
      onProvider: (_) async => null,
    ));

    final fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'keyboard@example.com');
    await tester.enterText(fields.at(1), 'password');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();

    expect(submittedEmail, 'keyboard@example.com');
  });

  testWidgets('SC-01 clearly labels non-production provider buttons and replacement warning', (tester) async {
    await tester.pumpWidget(_host(
      onSubmit: (_, __) async => null,
      onProvider: (_) async => null,
      providerModeLabel: 'TEST STUB',
    ));

    expect(find.text('Google · TEST STUB'), findsOneWidget);
    expect(find.text('Apple · TEST STUB'), findsOneWidget);
    expect(
      find.text('TEST STUB — temporary test mode only. Replace with real Google/Apple credentials in the InOne Admin Panel before production.'),
      findsOneWidget,
    );
  });

}
