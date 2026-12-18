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
      'orgId': 'org / one',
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

  test('loads initiator-owned purge target identity for native MLS coordination', () async {
    session.response = {
      'operations': [
        {
          'operationId': 'operation-12345678',
          'orgId': 'org-1',
          'targetUserId': 'user-1',
          'action': 'member_leave',
          'state': 'awaiting_mls',
          'roomIds': ['room-1'],
          'createdAt': 123,
        },
      ],
    };

    final operations = await repositories.initiatedOrganizationPurges();
    expect(operations, hasLength(1));
    expect(operations.single.targetUserId, 'user-1');
    expect(operations.single.action, 'member_leave');
    expect(session.requests.single['path'], '/org-purges/initiated');
  });

  test('removes an organization member through the durable multi-device purge endpoint', () async {
    session.response = {
      'operationId': 'operation-12345678',
      'orgId': 'org-1',
      'state': 'awaiting_mls',
      'roomIds': ['room-1'],
      'deviceCount': 2,
      'removed': false,
    };

    final operation = await repositories.removeOrganizationMember('org-1', 'user-2');

    expect(operation.operationId, 'operation-12345678');
    expect(operation.targetUserId, isNull);
    expect(operation.state, 'awaiting_mls');
    expect(operation.roomIds, ['room-1']);
    expect(session.requests.single, {
      'method': 'DELETE',
      'path': '/orgs/org-1/members/user-2',
      'body': null,
      'authenticated': true,
    });
  });

  test('rejects empty organization or member IDs before issuing a request', () async {
    await expectLater(
      repositories.removeOrganizationMember('', 'user-2'),
      throwsArgumentError,
    );
    await expectLater(
      repositories.removeOrganizationMember('org-1', ' '),
      throwsArgumentError,
    );
    expect(session.requests, isEmpty);
  });

  test('advances MLS proof only through the explicit operation endpoint', () async {
    session.response = {
      'operationId': 'operation-12345678',
      'state': 'awaiting_device_purge',
      'pendingDevices': 1,
      'mlsVerified': true,
    };

    final result = await repositories.confirmOrganizationPurgeMls('operation-12345678');
    expect(result['mlsVerified'], isTrue);
    expect(session.requests.single, {
      'method': 'POST',
      'path': '/org-purges/operation-12345678/mls-complete',
      'body': null,
      'authenticated': true,
    });
  });

  test('acknowledges device purge only through the explicit operation endpoint', () async {
    await repositories.acknowledgeOrganizationPurge('operation-12345678');
    expect(session.requests.single, {
      'method': 'POST',
      'path': '/org-purges/operation-12345678/ack',
      'body': null,
      'authenticated': true,
    });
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
