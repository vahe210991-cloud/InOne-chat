import 'package:flutter_test/flutter_test.dart';

import 'package:inone_mobile/core/data/inone_organization.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/network/api_exception.dart';
import 'package:inone_mobile/core/organization/inone_organization_purge_coordinator.dart';
import 'package:inone_mobile/core/session/inone_session.dart';

void main() {
  test('self-leave removes the account from every snapshotted MLS room before confirmation', () async {
    final repositories = _FakeRepositories(
      initiated: [
        _operation(
          action: 'member_leave',
          targetUserId: 'user-1',
          roomIds: const ['room-1', 'room-2'],
        ),
      ],
    );
    final session = _FakeSession(
      localRooms: const {'room-1', 'room-2'},
      members: {
        'room-1': ['user-1/device-a', 'user-2/device-b'],
        'room-2': ['user-1/device-c'],
      },
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    final advanced = await coordinator.processInitiated(actorUserId: 'user-1');

    expect(session.removals, [
      ('room-1', 'user-1'),
      ('room-2', 'user-1'),
    ]);
    expect(repositories.confirmedOperationIds, ['operation-12345678']);
    expect(advanced.map((item) => item.operationId), ['operation-12345678']);
  });

  test('self-leave fails closed when any snapshotted room is missing locally', () async {
    final repositories = _FakeRepositories(
      initiated: [
        _operation(
          action: 'member_leave',
          targetUserId: 'user-1',
          roomIds: const ['room-1', 'room-2'],
        ),
      ],
    );
    final session = _FakeSession(
      localRooms: const {'room-1'},
      members: {'room-1': ['user-1/device-a']},
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    await expectLater(
      coordinator.processInitiated(actorUserId: 'user-1'),
      throwsA(isA<StateError>()),
    );
    expect(repositories.confirmedOperationIds, isEmpty);
  });

  test('self-leave rejects an operation initiated for another account', () async {
    final repositories = _FakeRepositories(
      initiated: [
        _operation(
          action: 'member_leave',
          targetUserId: 'user-2',
          roomIds: const ['room-1'],
        ),
      ],
    );
    final session = _FakeSession(
      localRooms: const {'room-1'},
      members: {'room-1': ['user-2/device-a']},
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    await expectLater(
      coordinator.processInitiated(actorUserId: 'user-1'),
      throwsA(isA<StateError>()),
    );
    expect(session.removals, isEmpty);
    expect(repositories.confirmedOperationIds, isEmpty);
  });

  test('delegated purge processes only the server-assigned subset of the snapshot', () async {
    final repositories = _FakeRepositories(
      delegated: [
        _operation(
          action: 'member_remove',
          targetUserId: 'user-2',
          roomIds: const ['room-1', 'room-2'],
          coordinatorRoomIds: const ['room-1'],
        ),
      ],
    );
    final session = _FakeSession(
      localRooms: const {'room-1', 'room-2'},
      members: {
        'room-1': ['user-2/device-a'],
        'room-2': ['user-2/device-b'],
      },
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    final advanced = await coordinator.processDelegated();

    expect(session.removals, [('room-1', 'user-2')]);
    expect(repositories.confirmedOperationIds, ['operation-12345678']);
    expect(advanced, hasLength(1));
  });

  test('delegated purge rejects duplicate coordinator assignments', () async {
    final repositories = _FakeRepositories(
      delegated: [
        _operation(
          action: 'member_remove',
          targetUserId: 'user-2',
          roomIds: const ['room-1'],
          coordinatorRoomIds: const ['room-1', 'room-1'],
        ),
      ],
    );
    final session = _FakeSession(
      localRooms: const {'room-1'},
      members: {'room-1': ['user-2/device-a']},
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    await expectLater(coordinator.processDelegated(), throwsA(isA<StateError>()));
    expect(session.removals, isEmpty);
    expect(repositories.confirmedOperationIds, isEmpty);
  });

  test('delegated purge rejects coordinator rooms outside the immutable snapshot', () async {
    final repositories = _FakeRepositories(
      delegated: [
        _operation(
          action: 'member_remove',
          targetUserId: 'user-2',
          roomIds: const ['room-1'],
          coordinatorRoomIds: const ['room-2'],
        ),
      ],
    );
    final session = _FakeSession(
      localRooms: const {'room-1', 'room-2'},
      members: {'room-2': ['user-2/device-a']},
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    await expectLater(coordinator.processDelegated(), throwsA(isA<StateError>()));
    expect(session.removals, isEmpty);
    expect(repositories.confirmedOperationIds, isEmpty);
  });

  test('incomplete server MLS proof remains pending rather than reporting success', () async {
    final repositories = _FakeRepositories(
      initiated: [
        _operation(
          action: 'member_leave',
          targetUserId: 'user-1',
          roomIds: const ['room-1'],
        ),
      ],
      confirmationFailure: const ApiException(
        code: 'mls_commits_incomplete',
        statusCode: 409,
        retryable: false,
      ),
    );
    final session = _FakeSession(
      localRooms: const {'room-1'},
      members: {'room-1': ['user-1/device-a']},
    );
    final coordinator = InOneOrganizationPurgeCoordinator(
      repositories: repositories,
      session: session,
    );

    final advanced = await coordinator.processInitiated(actorUserId: 'user-1');

    expect(session.removals, [('room-1', 'user-1')]);
    expect(repositories.confirmedOperationIds, ['operation-12345678']);
    expect(advanced, isEmpty);
  });
}

InOneOrganizationPurgeOperation _operation({
  required String action,
  required String targetUserId,
  required List<String> roomIds,
  List<String> coordinatorRoomIds = const [],
}) =>
    InOneOrganizationPurgeOperation(
      operationId: 'operation-12345678',
      orgId: 'org-1',
      state: 'awaiting_mls',
      action: action,
      targetUserId: targetUserId,
      roomIds: roomIds,
      coordinatorRoomIds: coordinatorRoomIds,
    );

class _FakeRepositories implements InOneRepositories {
  _FakeRepositories({
    this.initiated = const [],
    this.delegated = const [],
    this.confirmationFailure,
  });

  final List<InOneOrganizationPurgeOperation> initiated;
  final List<InOneOrganizationPurgeOperation> delegated;
  final Object? confirmationFailure;
  final List<String> confirmedOperationIds = [];

  @override
  Future<List<InOneOrganizationPurgeOperation>> initiatedOrganizationPurges() async => initiated;

  @override
  Future<List<InOneOrganizationPurgeOperation>> delegatedOrganizationPurges() async => delegated;

  @override
  Future<Map<String, dynamic>> confirmOrganizationPurgeMls(String operationId) async {
    confirmedOperationIds.add(operationId);
    if (confirmationFailure != null) throw confirmationFailure!;
    return const {'mlsVerified': true, 'state': 'awaiting_device_purge'};
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeSession implements InOneSession {
  _FakeSession({
    required this.localRooms,
    required this.members,
  });

  final Set<String> localRooms;
  final Map<String, List<String>> members;
  final List<(String, String)> removals = [];

  @override
  Future<List<String>> localMlsRoomIds() async => localRooms.toList(growable: false);

  @override
  Future<List<String>> mlsMembersOf(String roomId) async => members[roomId] ?? const [];

  @override
  Future<void> removeMlsMember(String roomId, String userId) async {
    removals.add((roomId, userId));
    final current = members[roomId] ?? const <String>[];
    members[roomId] = current.where((identity) => !identity.startsWith('$userId/')).toList();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
