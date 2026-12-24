import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:inone_mobile/core/session/inone_session.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const secureStorageChannel =
      MethodChannel('plugins.it_nomads.com/flutter_secure_storage');
  final messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;

  setUp(() {
    messenger.setMockMethodCallHandler(secureStorageChannel, (call) async {
      switch (call.method) {
        case 'containsKey':
          return false;
        case 'readAll':
          return <String, String>{};
        default:
          return null;
      }
    });
  });

  tearDown(() =>
      messenger.setMockMethodCallHandler(secureStorageChannel, null));

  InOneSession createSession(http.Client client) => InOneSession(
        baseUrl: 'https://api.inone.test',
        httpClient: client,
        readPendingNativePurge: () async => null,
        writePendingNativePurge: (_) async {},
        deletePendingNativePurge: () async {},
        readDeviceId: () async => 'device-1',
        writeDeviceId: (_) async {},
        readMlsUserId: () async => null,
        writeMlsUserId: (_) async {},
        deleteMlsUserId: () async {},
        readLocale: () async => 'en',
        writeLocale: (_) async {},
        readLocaleSyncPending: () async => 'false',
        writeLocaleSyncPending: (_) async {},
      );

  test('public provider config selects separate Android and iOS client IDs without secrets', () async {
    final requests = <http.Request>[];
    final client = MockClient((request) async {
      requests.add(request);
      if (request.url.path == '/auth/provider/config') {
        return http.Response(jsonEncode({
          'providers': [
            {
              'provider': 'google',
              'clientIds': [
                'google-android.apps.googleusercontent.com',
                'google-ios.apps.googleusercontent.com',
              ],
              'clientIdsByPlatform': {
                'android': ['google-android.apps.googleusercontent.com'],
                'ios': ['google-ios.apps.googleusercontent.com'],
                'server': ['google-web.apps.googleusercontent.com'],
              },
            },
          ],
        }), 200);
      }
      return http.Response('{"error":"unexpected_route"}', 404);
    });
    final session = createSession(client);

    final ids = await session.providerClientIds('google');
    expect(ids, {
      'android': ['google-android.apps.googleusercontent.com'],
      'ios': ['google-ios.apps.googleusercontent.com'],
      'server': ['google-web.apps.googleusercontent.com'],
    });
    expect(requests, hasLength(1));
    expect(requests.single.url.path, '/auth/provider/config');
    expect(requests.single.headers.containsKey('authorization'), isFalse);
    expect(await session.providerClientIds('apple'), isNull);

    session.dispose();
    client.close();
  });

  test('linked provider proof logs in without exposing proof or tokens', () async {
    final requests = <http.Request>[];
    final client = MockClient((request) async {
      requests.add(request);
      switch (request.url.path) {
        case '/auth/nonce':
          return http.Response('{"nonce":"single-use-nonce"}', 200);
        case '/auth/provider/verify':
          return http.Response(
            '{"status":"linked","userId":"opaque-random-user-id","proof":"one-use-proof"}',
            200,
          );
        case '/login':
          return http.Response(
            '{"userId":"opaque-random-user-id","token":"access-secret","refreshToken":"refresh-secret"}',
            200,
          );
        case '/profile':
          return http.Response('{"locale":"en"}', 200);
        default:
          return http.Response('{"error":"unexpected_route"}', 404);
      }
    });
    final session = createSession(client);

    final nonce = await session.issueProviderNonce();
    final result = await session.verifyProviderIdentity(
      provider: 'google',
      idToken: 'provider-id-token-secret',
      nonce: nonce,
    );

    expect(result, {'status': 'linked', 'userId': 'opaque-random-user-id'});
    expect(session.isAuthenticated, isTrue);
    expect(jsonEncode(result), isNot(contains('one-use-proof')));
    expect(jsonEncode(result), isNot(contains('access-secret')));
    expect(requests.map((request) => request.url.path),
        ['/auth/nonce', '/auth/provider/verify', '/login', '/profile']);
    final verifyBody =
        jsonDecode(requests[1].body) as Map<String, dynamic>;
    expect(verifyBody['nonce'], 'single-use-nonce');
    expect(verifyBody['idToken'], 'provider-id-token-secret');
    final loginBody =
        jsonDecode(requests[2].body) as Map<String, dynamic>;
    expect(loginBody['userId'], 'opaque-random-user-id');
    expect(loginBody['proof'], 'one-use-proof');
    expect(loginBody.containsKey('password'), isFalse);
    expect(loginBody.containsKey('email'), isFalse);
    expect(requests.take(3).every((request) =>
        !request.headers.containsKey('authorization')), isTrue);

    session.dispose();
    client.close();
  });

  test('new provider account keeps registration ticket in host memory', () async {
    final requests = <http.Request>[];
    final client = MockClient((request) async {
      requests.add(request);
      switch (request.url.path) {
        case '/auth/nonce':
          return http.Response('{"nonce":"single-use-nonce"}', 200);
        case '/auth/provider/verify':
          return http.Response(
            '{"status":"new","ticket":"private-registration-ticket","email":"person@example.test","relay":false}',
            200,
          );
        case '/register/provider':
          return http.Response(
            '{"userId":"opaque-new-user-id","nickname":"Person","verificationLevel":2,"proof":"new-one-use-proof"}',
            200,
          );
        case '/login':
          return http.Response(
            '{"userId":"opaque-new-user-id","token":"access-secret","refreshToken":"refresh-secret"}',
            200,
          );
        case '/profile':
          return http.Response('{"locale":"en"}', 200);
        default:
          return http.Response('{"error":"unexpected_route"}', 404);
      }
    });
    final session = createSession(client);

    final nonce = await session.issueProviderNonce();
    final pending = await session.verifyProviderIdentity(
      provider: 'apple',
      idToken: 'apple-id-token-secret',
      nonce: nonce,
    );
    expect(pending, {
      'status': 'registration_required',
      'email': 'person@example.test',
      'relay': false,
    });
    expect(jsonEncode(pending), isNot(contains('private-registration-ticket')));

    final registered =
        await session.registerProviderAccount(nickname: 'Person');
    expect(registered, {
      'status': 'registered',
      'userId': 'opaque-new-user-id',
      'nickname': 'Person',
      'verificationLevel': 2,
    });
    expect(session.isAuthenticated, isTrue);
    final registrationBody =
        jsonDecode(requests[2].body) as Map<String, dynamic>;
    expect(registrationBody['ticket'], 'private-registration-ticket');
    expect(registrationBody['nickname'], 'Person');
    final loginBody =
        jsonDecode(requests[3].body) as Map<String, dynamic>;
    expect(loginBody['proof'], 'new-one-use-proof');
    expect(loginBody['userId'], 'opaque-new-user-id');
    expect(loginBody.containsKey('password'), isFalse);
    expect(jsonEncode(registered), isNot(contains('private-registration-ticket')));
    expect(jsonEncode(registered), isNot(contains('new-one-use-proof')));

    session.dispose();
    client.close();
  });

  test('TEST_STUB linked login stays visibly labelled and never accepts client identity input', () async {
    final requests = <http.Request>[];
    const warning =
        'TEST STUB — temporary test mode only. Replace with real Google/Apple credentials in the InOne Admin Panel before production.';
    final client = MockClient((request) async {
      requests.add(request);
      switch (request.url.path) {
        case '/auth/nonce':
          return http.Response('{"nonce":"stub-nonce"}', 200);
        case '/auth/provider/test-stub':
          return http.Response.bytes(utf8.encode(jsonEncode({
            'status': 'linked',
            'userId': 'opaque-stub-user',
            'proof': 'one-use-stub-proof',
            'mode': 'TEST_STUB',
            'warning': warning,
          })), 200, headers: {'content-type': 'application/json; charset=utf-8'});
        case '/login':
          return http.Response(
            '{"userId":"opaque-stub-user","token":"access-secret","refreshToken":"refresh-secret"}',
            200,
          );
        case '/profile':
          return http.Response('{"locale":"en"}', 200);
        default:
          return http.Response('{"error":"unexpected_route"}', 404);
      }
    });
    final session = createSession(client);
    final result = await session.verifyProviderTestStub(provider: 'google');

    expect(result, {
      'status': 'linked',
      'userId': 'opaque-stub-user',
      'mode': 'TEST_STUB',
      'warning': warning,
    });
    expect(requests.map((request) => request.url.path),
        ['/auth/nonce', '/auth/provider/test-stub', '/login', '/profile']);
    final stubBody = jsonDecode(requests[1].body) as Map<String, dynamic>;
    expect(stubBody, {'provider': 'google', 'nonce': 'stub-nonce'});
    expect(stubBody.containsKey('email'), isFalse);
    expect(stubBody.containsKey('sub'), isFalse);
    expect(session.isAuthenticated, isTrue);
    expect(jsonEncode(result), isNot(contains('one-use-stub-proof')));
    expect(jsonEncode(result), isNot(contains('access-secret')));

    session.dispose();
    client.close();
  });

  test('TEST_STUB new identity requires the reserved test domain and keeps ticket in memory', () async {
    final requests = <http.Request>[];
    const warning =
        'TEST STUB — temporary test mode only. Replace with real Google/Apple credentials in the InOne Admin Panel before production.';
    final client = MockClient((request) async {
      requests.add(request);
      switch (request.url.path) {
        case '/auth/nonce':
          return http.Response('{"nonce":"stub-nonce"}', 200);
        case '/auth/provider/test-stub':
          return http.Response.bytes(utf8.encode(jsonEncode({
            'status': 'new',
            'ticket': 'private-stub-ticket',
            'email': 'apple-12345678-1234-1234-1234-123456789abc@test.invalid',
            'relay': false,
            'mode': 'TEST_STUB',
            'warning': warning,
          })), 200, headers: {'content-type': 'application/json; charset=utf-8'});
        case '/register/provider':
          return http.Response(
            '{"userId":"stub-new-user","nickname":"Stub.User","verificationLevel":2,"proof":"stub-proof"}',
            200,
          );
        case '/login':
          return http.Response(
            '{"userId":"stub-new-user","token":"access-secret","refreshToken":"refresh-secret"}',
            200,
          );
        case '/profile':
          return http.Response('{"locale":"en"}', 200);
        default:
          return http.Response('{"error":"unexpected_route"}', 404);
      }
    });
    final session = createSession(client);
    final pending = await session.verifyProviderTestStub(provider: 'apple');
    expect(pending, {
      'status': 'registration_required',
      'email': 'apple-12345678-1234-1234-1234-123456789abc@test.invalid',
      'relay': false,
      'mode': 'TEST_STUB',
      'warning': warning,
    });
    expect(jsonEncode(pending), isNot(contains('private-stub-ticket')));

    final registered = await session.registerProviderAccount(nickname: 'Stub.User');
    expect(registered['status'], 'registered');
    expect(session.isAuthenticated, isTrue);
    final registrationBody = jsonDecode(requests[2].body) as Map<String, dynamic>;
    expect(registrationBody['ticket'], 'private-stub-ticket');
    expect(registrationBody['nickname'], 'Stub.User');

    session.dispose();
    client.close();
  });

  test('TEST_STUB rejects an unmarked response and a non-test email address', () async {
    final client = MockClient((request) async {
      switch (request.url.path) {
        case '/auth/nonce':
          return http.Response('{"nonce":"stub-nonce"}', 200);
        case '/auth/provider/test-stub':
          return http.Response(
            '{"status":"new","ticket":"ticket","email":"owner@inone.example","relay":false,"mode":"TEST_STUB","warning":"TEST STUB"}',
            200,
          );
        default:
          return http.Response('{"error":"unexpected_route"}', 404);
      }
    });
    final session = createSession(client);
    await expectLater(
      session.verifyProviderTestStub(provider: 'google'),
      throwsA(isA<Exception>()),
    );
    session.dispose();
    client.close();
  });

  test('TEST_STUB registration ticket is discarded when the user backs out', () async {
    final client = MockClient((request) async {
      switch (request.url.path) {
        case '/auth/nonce':
          return http.Response('{"nonce":"stub-nonce"}', 200);
        case '/auth/provider/test-stub':
          return http.Response(
            '{"status":"new","ticket":"private-stub-ticket","email":"google-12345678-1234-1234-1234-123456789abc@test.invalid","relay":false,"mode":"TEST_STUB","warning":"TEST STUB"}',
            200,
          );
        default:
          return http.Response('{"error":"unexpected_route"}', 404);
      }
    });
    final session = createSession(client);
    await session.verifyProviderTestStub(provider: 'google');
    session.cancelPendingProviderRegistration();
    await expectLater(
      session.registerProviderAccount(nickname: 'Should.Not.Work'),
      throwsA(isA<Exception>()),
    );
    session.dispose();
    client.close();
  });

}
