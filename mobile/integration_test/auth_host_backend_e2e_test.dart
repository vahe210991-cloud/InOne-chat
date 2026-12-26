import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:inone_mobile/app/inone_mobile_app.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:integration_test/integration_test.dart';

const apiUrl = String.fromEnvironment('INONE_AUTH_E2E_API_URL');
const controlUrl = String.fromEnvironment('INONE_AUTH_E2E_CONTROL_URL');
const controlToken = String.fromEnvironment('INONE_AUTH_E2E_CONTROL_TOKEN');
const email = 'flutter-auth-e2e@example.test';
const password = 'длинный-пароль-1';

Future<String> mailboxCode(String templateId) async {
  final uri = Uri.parse('$controlUrl/mailbox/code').replace(
    queryParameters: {'email': email, 'templateId': templateId},
  );
  final response = await http.get(uri, headers: {'authorization': 'Bearer $controlToken'});
  expect(response.statusCode, 200);
  final body = jsonDecode(response.body) as Map<String, dynamic>;
  final code = body['code'];
  expect(code, matches(RegExp(r'^\d{6})));
  return code as String;
}

Future<void> enterFields(WidgetTester tester, List<String> values) async {
  final fields = find.byType(TextField);
  expect(fields, findsNWidgets(values.length));
  for (var i = 0; i < values.length; i++) {
    await tester.enterText(fields.at(i), values[i]);
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('app host uses real Engine HTTP for registration, recovery and logout', (tester) async {
    expect(apiUrl, isNotEmpty);
    expect(controlUrl, isNotEmpty);
    expect(controlToken.length, greaterThanOrEqualTo(32));

    final session = InOneSession(baseUrl: apiUrl);
    await tester.pumpWidget(InOneMobileApp(session: session));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Գրանցում'));
    await tester.pumpAndSettle();
    await enterFields(tester, [email]);
    await tester.tap(find.text('Ուղարկել կոդը'));
    await tester.pumpAndSettle();

    final registrationCode = await mailboxCode('registration_code');
    await enterFields(tester, [registrationCode]);
    await tester.tap(find.text('Հաստատել'));
    await tester.pumpAndSettle();

    await enterFields(tester, ['FlutterE2E', password, '+37477000001']);
    await tester.tap(find.text('Ստեղծել հաշիվ'));
    await tester.pumpAndSettle();

    expect(session.isAuthenticated, isTrue);
    final profile = await session.request('GET', '/profile');
    expect(profile['userId'], session.userId);
    expect(profile['nickname'], 'FlutterE2E');

    final registeredDeviceId = session.deviceId;
    await tester.pumpWidget(const SizedBox.shrink());

    // Continue through the same typed host session API after an app-instance restart.
    final authSession = InOneSession(baseUrl: apiUrl);
    await authSession.startRecovery(email: email);
    final recoveryCode = await mailboxCode('recovery_code');
    await authSession.completeRecovery(
      email: email,
      code: recoveryCode,
      newPassword: 'новый-пароль-2026',
    );
    final cancellationCode = await mailboxCode('recovery_completed');
    await authSession.cancelRecoveryByCode(email: email, code: cancellationCode);

    final login = await authSession.login(email: email, password: password);
    expect(login['token'], isNull);
    expect(login['refreshToken'], isNull);
    expect(authSession.isAuthenticated, isTrue);
    expect(authSession.deviceId, registeredDeviceId);

    await authSession.logout();
    expect(authSession.isAuthenticated, isFalse);

    final restarted = InOneSession(baseUrl: apiUrl);
    await restarted.initialize();
    expect(restarted.isAuthenticated, isFalse);
    expect(restarted.deviceId, registeredDeviceId);
    await restarted.dispose();
    await authSession.dispose();

  });
}
)));
  return code as String;
}

Future<void> enterFields(WidgetTester tester, List<String> values) async {
  final fields = find.byType(TextField);
  expect(fields, findsNWidgets(values.length));
  for (var i = 0; i < values.length; i++) {
    await tester.enterText(fields.at(i), values[i]);
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('app host uses real Engine HTTP for registration, recovery and logout', (tester) async {
    expect(apiUrl, isNotEmpty);
    expect(controlUrl, isNotEmpty);
    expect(controlToken.length, greaterThanOrEqualTo(32));

    final session = InOneSession(baseUrl: apiUrl);
    await tester.pumpWidget(InOneMobileApp(session: session));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Գրանցում'));
    await tester.pumpAndSettle();
    await enterFields(tester, [email]);
    await tester.tap(find.text('Ուղարկել կոդը'));
    await tester.pumpAndSettle();

    final registrationCode = await mailboxCode('registration_code');
    await enterFields(tester, [registrationCode]);
    await tester.tap(find.text('Հաստատել'));
    await tester.pumpAndSettle();

    await enterFields(tester, ['FlutterE2E', password, '+37477000001']);
    await tester.tap(find.text('Ստեղծել հաշիվ'));
    await tester.pumpAndSettle();

    expect(session.isAuthenticated, isTrue);
    final profile = await session.request('GET', '/profile');
    expect(profile['userId'], session.userId);
    expect(profile['nickname'], 'FlutterE2E');

    await session.startRecovery(email: email);
    final recoveryCode = await mailboxCode('recovery_code');
    await session.completeRecovery(email: email, code: recoveryCode, newPassword: 'новый-пароль-2026');
    final cancellationCode = await mailboxCode('recovery_completed');
    await session.cancelRecoveryByCode(email: email, code: cancellationCode);

    final login = await session.login(email: email, password: password);
    expect(login['token'], isNull);
    expect(login['refreshToken'], isNull);
    expect(session.isAuthenticated, isTrue);

    final deviceId = session.deviceId;
    await session.logout();
    expect(session.isAuthenticated, isFalse);

    final restarted = InOneSession(baseUrl: apiUrl);
    await restarted.initialize();
    expect(restarted.isAuthenticated, isFalse);
    expect(restarted.deviceId, deviceId);
    await restarted.dispose();
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
