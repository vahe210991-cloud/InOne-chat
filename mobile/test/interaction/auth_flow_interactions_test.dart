import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc02_register_email_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc03_email_code_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc04_create_account_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc06_provider_nickname_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc07_recovery_start_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc08_recovery_confirm_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc09_new_password_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc10_not_you_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc11_login_waiting_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/auth/sc12_logout_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

Widget _host(Widget child) => MaterialApp(
      theme: InOneTheme.light(),
      home: child,
    );

List<Finder> _fields(WidgetTester tester, int count) {
  final fields = find.byType(TextField);
  expect(fields, findsNWidgets(count));
  return List.generate(count, (index) => fields.at(index));
}

Future<void> _enter(WidgetTester tester, List<Finder> fields, List<String> values) async {
  for (var i = 0; i < fields.length; i++) {
    await tester.enterText(fields[i], values[i]);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('SC-02 validates email and submits normalized address', (tester) async {
    String? email;
    var done = 0;
    await tester.pumpWidget(_host(InOneRegisterEmailScreen(
      onSubmit: (value) async { email = value; return null; },
      onBack: () {},
      onHaveAccount: () {},
      onDone: () => done++,
    )));
    await tester.tap(find.text('Ուղարկել կոդը'));
    await tester.pumpAndSettle();
    expect(email, isNull);
    await _enter(tester, _fields(tester, 1), ['  new@example.com ']);
    await tester.tap(find.text('Ուղարկել կոդը'));
    await tester.pumpAndSettle();
    expect(email, 'new@example.com');
    expect(done, 1);
  });

  testWidgets('SC-02 back and existing-account links invoke host navigation', (tester) async {
    var back = 0, login = 0;
    await tester.pumpWidget(_host(InOneRegisterEmailScreen(
      onSubmit: (_) async => null,
      onBack: () => back++,
      onHaveAccount: () => login++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.text('Արդեն ունեմ հաշիվ'));
    expect(back, 1);
    expect(login, 1);
  });

  testWidgets('SC-03 confirms trimmed code and invokes completion', (tester) async {
    String? code;
    var done = 0;
    await tester.pumpWidget(_host(InOneEmailCodeScreen(
      onConfirm: (value) async { code = value; return null; },
      onResend: () async => null,
      onBack: () {},
      onDone: () => done++,
    )));
    await tester.tap(find.text('Հաստատել'));
    await tester.pumpAndSettle();
    expect(code, isNull);
    await _enter(tester, _fields(tester, 1), ['  123456  ']);
    await tester.tap(find.text('Հաստատել'));
    await tester.pumpAndSettle();
    expect(code, '123456');
    expect(done, 1);
  });

  testWidgets('SC-03 resend invokes resend operation and back navigation', (tester) async {
    var resend = 0, back = 0;
    await tester.pumpWidget(_host(InOneEmailCodeScreen(
      onConfirm: (_) async => null,
      onResend: () async { resend++; return null; },
      onBack: () => back++,
    )));
    await tester.tap(find.text('Կրկին ուղարկել կոդը'));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(resend, 1);
    expect(back, 1);
  });

  testWidgets('SC-04 submits nickname, password and phone with correct normalization', (tester) async {
    String? nickname, password, phone;
    var done = 0;
    await tester.pumpWidget(_host(InOneCreateAccountScreen(
      onSubmit: (n, p, ph) async { nickname = n; password = p; phone = ph; return null; },
      onBack: () {},
      onDone: () => done++,
    )));
    await _enter(tester, _fields(tester, 3), ['  Vahe  ', ' secret ', ' 091234567 ']);
    await tester.tap(find.text('Ստեղծել հաշիվ'));
    await tester.pumpAndSettle();
    expect(nickname, 'Vahe');
    expect(password, ' secret ');
    expect(phone, '091234567');
    expect(done, 1);
  });

  testWidgets('SC-04 back action invokes host navigation', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOneCreateAccountScreen(
      onSubmit: (_, __, ___) async => null,
      onBack: () => back++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('SC-06 validates and submits provider nickname', (tester) async {
    String? nickname;
    var done = 0;
    await tester.pumpWidget(_host(InOneProviderNicknameScreen(
      onSubmit: (value) async { nickname = value; return null; },
      onBack: () {},
      onDone: () => done++,
    )));
    await tester.tap(find.text('Ստեղծել հաշիվ'));
    await tester.pumpAndSettle();
    expect(nickname, isNull);
    await _enter(tester, _fields(tester, 1), ['  provider-user ']);
    await tester.tap(find.text('Ստեղծել հաշիվ'));
    await tester.pumpAndSettle();
    expect(nickname, 'provider-user');
    expect(done, 1);
  });

  testWidgets('SC-06 back action invokes host navigation', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOneProviderNicknameScreen(
      onSubmit: (_) async => null,
      onBack: () => back++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('SC-07 sends recovery request and reveals privacy-preserving next step', (tester) async {
    String? email;
    var enterCode = 0;
    await tester.pumpWidget(_host(InOneRecoveryStartScreen(
      onSubmit: (value) async { email = value; return null; },
      onBack: () {},
      onEnterCode: () => enterCode++,
    )));
    await tester.tap(find.text('Վերականգնել'));
    await tester.pumpAndSettle();
    expect(email, isNull);
    await _enter(tester, _fields(tester, 1), ['  account@example.com ']);
    await tester.tap(find.text('Վերականգնել'));
    await tester.pumpAndSettle();
    expect(email, 'account@example.com');
    expect(find.text('Եթե հաշիվ գոյություն ունի, նամակն ուղարկված է'), findsOneWidget);
    await tester.tap(find.text('Մուտքագրել նամակի կոդը'));
    expect(enterCode, 1);
  });

  testWidgets('SC-07 back action invokes host navigation', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOneRecoveryStartScreen(
      onSubmit: (_) async => null,
      onBack: () => back++,
      onEnterCode: () {},
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('SC-08 confirmation calls endpoint and advances only on success', (tester) async {
    var calls = 0, done = 0;
    await tester.pumpWidget(_host(InOneRecoveryConfirmScreen(
      onConfirm: () async { calls++; return null; },
      onDone: () => done++,
    )));
    await tester.tap(find.text('Շարունակել'));
    await tester.pumpAndSettle();
    expect(calls, 1);
    expect(done, 1);
  });

  testWidgets('SC-09 submits recovery code, password and optional PIN', (tester) async {
    String? code, password, pin;
    var done = 0;
    await tester.pumpWidget(_host(InOneNewPasswordScreen(
      onSubmit: (c, p, value) async { code = c; password = p; pin = value; return null; },
      onDone: () => done++,
    )));
    final saveButton = find.text('Պահպանել');
    await tester.ensureVisible(saveButton);
    await tester.tap(saveButton);
    await tester.pumpAndSettle();
    expect(code, isNull);
    await _enter(tester, [
      find.byKey(const ValueKey('inone-field-code')),
      find.byKey(const ValueKey('inone-field-newPassword')),
      find.byKey(const ValueKey('inone-field-pin')),
    ], ['  654321 ', ' new-secret ', ' 2468 ']);
    await tester.ensureVisible(saveButton);
    await tester.tap(saveButton);
    await tester.pumpAndSettle();
    expect(code, '654321');
    expect(password, ' new-secret ');
    expect(pin, ' 2468 ');
    expect(done, 1);
  });

  testWidgets('SC-10 submits email and code to cancel an unrecognized recovery', (tester) async {
    String? email, code;
    var done = 0;
    await tester.pumpWidget(_host(InOneNotYouScreen(
      onSubmit: (e, c) async { email = e; code = c; return null; },
      onBack: () {},
      onDone: () => done++,
    )));
    await _enter(tester, _fields(tester, 2), ['  user@example.com ', ' 112233 ']);
    await tester.tap(find.text('Չեղարկել'));
    await tester.pumpAndSettle();
    expect(email, 'user@example.com');
    expect(code, '112233');
    expect(done, 1);
  });

  testWidgets('SC-10 back action invokes host navigation', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(InOneNotYouScreen(
      onSubmit: (_, __) async => null,
      onBack: () => back++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('SC-11 rechecks login and invokes success transition', (tester) async {
    var rechecks = 0, done = 0;
    await tester.pumpWidget(_host(InOneLoginWaitingScreen(
      activateAt: '14:30',
      onRecheck: () async { rechecks++; return null; },
      onNotMe: () {},
      onDone: () => done++,
    )));
    await tester.tap(find.text('Նորից ստուգել'));
    await tester.pumpAndSettle();
    expect(rechecks, 1);
    expect(done, 1);
  });

  testWidgets('SC-11 not-me action opens recovery cancellation flow', (tester) async {
    var notMe = 0;
    await tester.pumpWidget(_host(InOneLoginWaitingScreen(
      activateAt: '14:30',
      onRecheck: () async => null,
      onNotMe: () => notMe++,
    )));
    await tester.tap(find.text('Սա ես չեմ'));
    expect(notMe, 1);
  });

  testWidgets('SC-12 logout invokes revocation and success transition', (tester) async {
    var logouts = 0, done = 0;
    await tester.pumpWidget(_host(InOneLogoutScreen(
      onLogout: () async { logouts++; return null; },
      onCancel: () {},
      onDone: () => done++,
    )));
    await tester.tap(find.text('Դուրս գալ'));
    await tester.pumpAndSettle();
    expect(logouts, 1);
    expect(done, 1);
  });

  testWidgets('SC-12 cancel preserves session and returns to previous screen', (tester) async {
    var cancels = 0, logouts = 0;
    await tester.pumpWidget(_host(InOneLogoutScreen(
      onLogout: () async { logouts++; return null; },
      onCancel: () => cancels++,
    )));
    await tester.tap(find.text('Չեղարկել'));
    expect(cancels, 1);
    expect(logouts, 0);
  });

  testWidgets('SC-02 email keyboard action submits registration request', (tester) async {
    String? email;
    await tester.pumpWidget(_host(InOneRegisterEmailScreen(
      onSubmit: (value) async { email = value; return null; },
      onBack: () {}, onHaveAccount: () {},
    )));
    await tester.enterText(_fields(tester, 1).single, 'keyboard@example.com');
    // Await the platform text-input action before pumping the resulting widget state.
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(email, 'keyboard@example.com');
  });

  testWidgets('SC-03 code keyboard action confirms code', (tester) async {
    String? code;
    await tester.pumpWidget(_host(InOneEmailCodeScreen(
      onConfirm: (value) async { code = value; return null; },
      onResend: () async => null, onBack: () {},
    )));
    await tester.enterText(_fields(tester, 1).single, '778899');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(code, '778899');
  });

  testWidgets('SC-04 phone keyboard action submits registration fields', (tester) async {
    String? nickname;
    await tester.pumpWidget(_host(InOneCreateAccountScreen(
      onSubmit: (n, _, __) async { nickname = n; return null; },
      onBack: () {},
    )));
    await _enter(tester, _fields(tester, 3), ['KeyboardUser', 'password', '090000000']);
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(nickname, 'KeyboardUser');
  });

  testWidgets('SC-06 nickname keyboard action submits provider registration', (tester) async {
    String? nickname;
    await tester.pumpWidget(_host(InOneProviderNicknameScreen(
      onSubmit: (value) async { nickname = value; return null; },
      onBack: () {},
    )));
    await tester.enterText(_fields(tester, 1).single, 'ProviderKeyboard');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(nickname, 'ProviderKeyboard');
  });

  testWidgets('SC-07 email keyboard action starts recovery', (tester) async {
    String? email;
    await tester.pumpWidget(_host(InOneRecoveryStartScreen(
      onSubmit: (value) async { email = value; return null; },
      onBack: () {}, onEnterCode: () {},
    )));
    await tester.enterText(_fields(tester, 1).single, 'recover@example.com');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(email, 'recover@example.com');
  });

  testWidgets('SC-09 PIN keyboard action completes password reset', (tester) async {
    String? code;
    await tester.pumpWidget(_host(InOneNewPasswordScreen(
      onSubmit: (c, _, __) async { code = c; return null; },
    )));
    await _enter(tester, _fields(tester, 3), ['909090', 'new-password', '1234']);
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(code, '909090');
  });

  testWidgets('SC-10 code keyboard action cancels recovery attempt', (tester) async {
    String? email;
    await tester.pumpWidget(_host(InOneNotYouScreen(
      onSubmit: (e, _) async { email = e; return null; },
      onBack: () {},
    )));
    await _enter(tester, _fields(tester, 2), ['cancel@example.com', '112244']);
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(email, 'cancel@example.com');
  });
}
