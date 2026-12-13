import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:inone_mobile/core/mls/mls_session_bridge.dart';
import 'package:inone_mobile/core/session/inone_session.dart';

class _FakeMlsSessionBridge implements MlsSessionBridge {
  int resumeCalls = 0;
  int purgeCalls = 0;
  int closeCalls = 0;
  bool failPurge = true;
  bool failRefresh = false;

  @override
  Future<void> open({
    required String baseUrl,
    required String userId,
    required String deviceId,
    required String accessToken,
    required String refreshToken,
  }) async {}

  @override
  Future<void> resume({
    required String baseUrl,
    required String userId,
    required String deviceId,
  }) async {
    resumeCalls++;
  }

  @override
  Future<String> accessTokenSnapshot() async => 'access-token';

  @override
  Future<String> cleanupSigningPublicKeyJson() async =>
      '{"kty":"EC","crv":"P-256","x":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","y":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"}';

  @override
  Future<String> signCleanupChallenge(String message) async => 'test-signature';

  @override
  Future<String> refreshSession() async {
    if (failRefresh) throw StateError('401 unauthorized');
    return 'access-token';
  }

  @override
  Future<void> logout() async {}

  @override
  Future<void> purgeLocalSession({
    required String userId,
    required String deviceId,
  }) async {
    purgeCalls++;
    if (failPurge) throw StateError('protected store unavailable');
  }

  @override
  Future<void> close() async { closeCalls++; }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const secureStorageChannel =
      MethodChannel('plugins.it_nomads.com/flutter_secure_storage');
  final binaryMessenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  setUp(() {
    binaryMessenger.setMockMethodCallHandler(secureStorageChannel, (call) async {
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
      binaryMessenger.setMockMethodCallHandler(secureStorageChannel, null));

  test('pending revoked-device cleanup retries before restoring any saved identity', () async {
    const deviceId = 'device-pending';
    String? pending = '{"userId":"user-revoked","deviceId":"device-pending"}';
    String? savedUserId = 'user-revoked';
    final bridge = _FakeMlsSessionBridge();
    final session = InOneSession(
      baseUrl: 'https://api.inone.test',
      nativeMlsBridge: bridge,
      readDeviceId: () async => deviceId,
      writeDeviceId: (_) async {},
      readMlsUserId: () async => savedUserId,
      writeMlsUserId: (value) async { savedUserId = value; },
      deleteMlsUserId: () async { savedUserId = null; },
      readPendingNativePurge: () async => pending,
      writePendingNativePurge: (value) async { pending = value; },
      deletePendingNativePurge: () async { pending = null; },
    );

    await expectLater(session.initialize(), throwsA(isA<StateError>()));
    expect(bridge.purgeCalls, 1);
    expect(bridge.resumeCalls, 0);
    expect(pending, isNotNull);

    await expectLater(
      session.login(email: 'revoked@example.test', password: 'not-used'),
      throwsA(isA<StateError>()),
      reason: 'login must not proceed while revoked-device local cleanup is pending',
    );
    expect(bridge.purgeCalls, 2);
    expect(bridge.resumeCalls, 0);
    expect(pending, isNotNull);

    await expectLater(
      session.logout(),
      throwsA(isA<StateError>()),
      reason: 'logout must retain the revoked cleanup marker when native deletion fails',
    );
    expect(bridge.purgeCalls, 3);
    expect(pending, isNotNull);

    bridge.failPurge = false;
    await session.initialize();
    expect(bridge.purgeCalls, 4);
    expect(bridge.resumeCalls, 0);
    expect(pending, isNull);
    expect(savedUserId, isNull);
    expect(session.isAuthenticated, isFalse);
    session.dispose();
  });

  test('logout fails closed when secure retry marker cannot be persisted', () async {
    String? savedUserId = 'user-marker-failure';
    final bridge = _FakeMlsSessionBridge();
    final session = InOneSession(
      baseUrl: 'https://api.inone.test',
      nativeMlsBridge: bridge,
      readDeviceId: () async => 'device-marker-failure',
      writeDeviceId: (_) async {},
      readMlsUserId: () async => savedUserId,
      writeMlsUserId: (_) async {},
      deleteMlsUserId: () async { savedUserId = null; },
      readPendingNativePurge: () async => null,
      writePendingNativePurge: (_) async {
        throw StateError('secure storage unavailable');
      },
      deletePendingNativePurge: () async {},
    );

    await session.initialize();
    expect(session.isAuthenticated, isTrue);

    await expectLater(session.logout(), throwsA(isA<StateError>()));

    expect(bridge.purgeCalls, 0);
    expect(bridge.closeCalls, 1);
    expect(savedUserId, 'user-marker-failure');
    expect(session.isAuthenticated, isFalse);
    session.dispose();
  });

  test('revoked refresh with incomplete purge rechecks marker before another login', () async {
    const deviceId = 'device-refresh-revoked';
    String? savedUserId = 'user-refresh-revoked';
    String? pending;
    final bridge = _FakeMlsSessionBridge()
      ..failRefresh = true
      ..failPurge = true;
    final session = InOneSession(
      baseUrl: 'https://api.inone.test',
      httpClient: MockClient((request) async {
        if (request.url.path == '/profile') {
          return http.Response(jsonEncode({'userId': 'user-refresh-revoked'}), 200);
        }
        if (request.url.path == '/protected') {
          return http.Response('{"error":"token_expired"}', 401);
        }
        return http.Response('{}', 404);
      }),
      nativeMlsBridge: bridge,
      readDeviceId: () async => deviceId,
      writeDeviceId: (_) async {},
      readMlsUserId: () async => savedUserId,
      writeMlsUserId: (value) async { savedUserId = value; },
      deleteMlsUserId: () async { savedUserId = null; },
      readPendingNativePurge: () async => pending,
      writePendingNativePurge: (value) async { pending = value; },
      deletePendingNativePurge: () async { pending = null; },
    );

    await session.initialize();
    expect(bridge.resumeCalls, 1);

    await expectLater(
      session.request('GET', '/protected'),
      throwsA(isA<StateError>()),
    );
    expect(pending, contains('user-refresh-revoked'));
    expect(session.deviceId, isNull);
    expect(savedUserId, 'user-refresh-revoked');
    expect(bridge.purgeCalls, 1);

    await expectLater(
      session.login(email: 'revoked@example.test', password: 'not-used'),
      throwsA(isA<StateError>()),
      reason: 'an incomplete revocation purge must be retried before another login',
    );
    expect(bridge.purgeCalls, 2);
    expect(bridge.resumeCalls, 1);
    expect(pending, isNotNull);
    expect(session.isAuthenticated, isFalse);
    session.dispose();
  });

  test('missing persisted device identity blocks MLS restore and is not regenerated', () async {
    var generatedDeviceId = false;
    String? savedUserId = 'user-with-missing-device';
    final bridge = _FakeMlsSessionBridge();
    final session = InOneSession(
      baseUrl: 'https://api.inone.test',
      nativeMlsBridge: bridge,
      readDeviceId: () async => null,
      writeDeviceId: (_) async { generatedDeviceId = true; },
      readMlsUserId: () async => savedUserId,
      writeMlsUserId: (value) async { savedUserId = value; },
      deleteMlsUserId: () async { savedUserId = null; },
      readPendingNativePurge: () async => null,
      writePendingNativePurge: (_) async {},
      deletePendingNativePurge: () async {},
    );

    await expectLater(
      session.initialize(),
      throwsA(isA<StateError>()),
      reason: 'a missing device locator must not be replaced while an MLS identity remains',
    );

    expect(generatedDeviceId, isFalse);
    expect(savedUserId, 'user-with-missing-device');
    expect(bridge.resumeCalls, 0);
    expect(bridge.purgeCalls, 0);
    expect(session.isAuthenticated, isFalse);
    session.dispose();
  });

  test('normal logout persists retry marker when native purge fails', () async {
    String? savedDeviceId = 'device-1';
    String? savedUserId = 'user-1';
    String? pending;
    var deleteCalls = 0;
    final bridge = _FakeMlsSessionBridge();

    InOneSession createSession() => InOneSession(
          baseUrl: 'https://api.inone.test',
          nativeMlsBridge: bridge,
          readPendingNativePurge: () async => pending,
          writePendingNativePurge: (value) async { pending = value; },
          deletePendingNativePurge: () async { pending = null; },
          readDeviceId: () async => savedDeviceId,
          writeDeviceId: (value) async {
            savedDeviceId = value;
          },
          readMlsUserId: () async => savedUserId,
          writeMlsUserId: (value) async {
            savedUserId = value;
          },
          deleteMlsUserId: () async {
            deleteCalls++;
            savedUserId = null;
          },
        );

    final session = createSession();
    await session.initialize();
    expect(session.isAuthenticated, isTrue);
    expect(bridge.resumeCalls, 1);

    await expectLater(session.logout(), throwsA(isA<StateError>()));

    expect(deleteCalls, 0);
    expect(savedUserId, 'user-1');
    expect(pending, contains('user-1'));
    expect(session.isAuthenticated, isFalse);

    bridge.failPurge = false;
    final nextLaunch = createSession();
    await nextLaunch.initialize();
    expect(bridge.resumeCalls, 1, reason: 'pending cleanup must run before resume');
    expect(bridge.purgeCalls, 2);
    expect(savedUserId, isNull);
    expect(deleteCalls, 1);
    expect(pending, isNull);
    expect(nextLaunch.isAuthenticated, isFalse);

    session.dispose();
    nextLaunch.dispose();
  });

  test(
    'logout retains durable cleanup target when native runtime is unavailable',
    () async {
      String? savedDeviceId = 'device-2';
      String? savedUserId = 'user-2';
      String? pending;
      var deleteCalls = 0;

      InOneSession createSession({MlsSessionBridge? bridge}) => InOneSession(
            baseUrl: 'https://api.inone.test',
            nativeMlsBridge: bridge,
            readPendingNativePurge: () async => pending,
            writePendingNativePurge: (value) async { pending = value; },
            deletePendingNativePurge: () async { pending = null; },
            readDeviceId: () async => savedDeviceId,
            writeDeviceId: (value) async {
              savedDeviceId = value;
            },
            readMlsUserId: () async => savedUserId,
            writeMlsUserId: (value) async {
              savedUserId = value;
            },
            deleteMlsUserId: () async {
              deleteCalls++;
              savedUserId = null;
            },
          );

      final session = createSession();
      await session.initialize();
      expect(session.isAuthenticated, isFalse);

      await expectLater(session.logout(), throwsA(isA<StateError>()));

      expect(deleteCalls, 0);
      expect(savedUserId, 'user-2');
      expect(pending, contains('user-2'));

      final bridge = _FakeMlsSessionBridge()..failPurge = false;
      final nextLaunch = createSession(bridge: bridge);
      await nextLaunch.initialize();
      expect(bridge.resumeCalls, 0);
      expect(bridge.purgeCalls, 1);
      expect(savedUserId, isNull);
      expect(deleteCalls, 1);
      expect(pending, isNull);
      expect(nextLaunch.isAuthenticated, isFalse);

      session.dispose();
      nextLaunch.dispose();
    },
  );
}
