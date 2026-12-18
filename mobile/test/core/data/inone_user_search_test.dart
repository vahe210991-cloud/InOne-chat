import 'package:flutter_test/flutter_test.dart';

import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/network/api_exception.dart';
import 'package:inone_mobile/core/session/inone_session.dart';

void main() {
  late _RecordingSession session;
  late InOneRepositories repositories;

  setUp(() {
    session = _RecordingSession();
    repositories = InOneRepositories(session);
  });

  tearDown(() => session.dispose());

  test('searches by the approved nickname query and parses only public identity fields', () async {
    session.response = {
      'userId': '@mariam:inone.test',
      'nickname': 'mariam',
      'verificationLevel': 2,
    };

    final result = await repositories.searchUsers(' mariam ');

    expect(result.userId, '@mariam:inone.test');
    expect(result.nickname, 'mariam');
    expect(result.verificationLevel, 2);
    expect(session.requests.single, {
      'method': 'GET',
      'path': '/users/search?nickname=mariam',
      'body': null,
      'authenticated': true,
    });
  });

  test('rejects malformed nicknames before issuing a request', () async {
    for (final nickname in ['', 'ab', '1mariam', 'mariam..x', 'mariam_', 'mariam.']) {
      await expectLater(repositories.searchUsers(nickname), throwsArgumentError);
    }
    expect(session.requests, isEmpty);
  });

  test('rejects an invalid public search response', () async {
    session.response = {
      'userId': '@mariam:inone.test',
      'nickname': 'mariam',
      'verificationLevel': 3,
    };

    await expectLater(
      repositories.searchUsers('mariam'),
      throwsA(
        isA<ApiException>()
            .having((error) => error.code, 'code', 'invalid_response')
            .having((error) => error.statusCode, 'statusCode', 200),
      ),
    );
  });

  test('preserves the server rate-limit response', () async {
    session.failure = const ApiException(
      code: 'rate_limited',
      statusCode: 429,
      retryable: true,
    );

    await expectLater(
      repositories.searchUsers('mariam'),
      throwsA(
        isA<ApiException>()
            .having((error) => error.statusCode, 'statusCode', 429)
            .having((error) => error.retryable, 'retryable', true),
      ),
    );
  });
}

class _RecordingSession extends InOneSession {
  _RecordingSession() : super(baseUrl: 'https://api.inone.test');

  final requests = <Map<String, dynamic>>[];
  Map<String, dynamic> response = {
    'userId': '@mariam:inone.test',
    'nickname': 'mariam',
    'verificationLevel': 1,
  };
  Object? failure;

  @override
  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    requests.add({
      'method': method,
      'path': path,
      'body': body,
      'authenticated': authenticated,
    });
    if (failure != null) throw failure!;
    return response;
  }
}
