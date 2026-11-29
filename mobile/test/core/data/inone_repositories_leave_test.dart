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

  test('leaves through the authenticated organization leave endpoint', () async {
    session.response = {
      'operationId': 'operation-12345678',
      'state': 'awaiting_mls',
      'roomIds': <String>[],
      'deviceCount': 1,
    };

    final operation = await repositories.leaveOrganization('org / one');
    expect(operation.operationId, 'operation-12345678');
    expect(operation.state, 'awaiting_mls');

    expect(session.requests, [
      {
        'method': 'POST',
        'path': '/orgs/org%20%2F%20one/leave',
        'body': null,
        'authenticated': true,
      },
    ]);
  });

  test('rejects an invalid success payload', () async {
    session.response = {'left': false};

    await expectLater(
      repositories.leaveOrganization('org-1'),
      throwsA(
        isA<ApiException>()
            .having((error) => error.code, 'code', 'invalid_response')
            .having((error) => error.statusCode, 'statusCode', 502),
      ),
    );
  });

  test('preserves server policy conflicts', () async {
    session.failure = const ApiException(
      code: 'owns_rooms',
      statusCode: 409,
      retryable: false,
    );

    await expectLater(
      repositories.leaveOrganization('org-1'),
      throwsA(
        isA<ApiException>().having((error) => error.code, 'code', 'owns_rooms'),
      ),
    );
  });
}

class _RecordingSession extends InOneSession {
  _RecordingSession() : super(baseUrl: 'https://api.inone.test');

  final requests = <Map<String, dynamic>>[];
  Map<String, dynamic> response = {
    'operationId': 'operation-12345678',
    'orgId': 'org-1',
    'state': 'awaiting_mls',
    'roomIds': <String>[],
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
