import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_organization.dart';
import 'package:inone_mobile/core/network/api_exception.dart';

void main() {
  test('parses organization membership response from the backend', () {
    final orgs = InOneOrganizationList.fromJson({
      'orgs': [
        {
          'orgId': 'org-opaque-1',
          'name': 'North Workspace',
          'status': 'approved',
          'role': 'admin',
        },
      ],
    }).orgs;

    expect(orgs, hasLength(1));
    expect(orgs.single.orgId, 'org-opaque-1');
    expect(orgs.single.name, 'North Workspace');
    expect(orgs.single.status, 'approved');
    expect(orgs.single.role, 'admin');
  });

  test('accepts an empty organization list', () {
    expect(InOneOrganizationList.fromJson({'orgs': []}).orgs, isEmpty);
  });

  test('parses only server-assigned rooms for initiated MLS purge coordination', () {
    final operation = InOneOrganizationPurgeOperation.fromJson({
      'operationId': 'purge-operation-0001',
      'orgId': 'org-opaque-1',
      'state': 'awaiting_mls',
      'action': 'member_remove',
      'targetUserId': '@removed:inone.test',
      'roomIds': ['!room-a:inone.test', '!room-b:inone.test'],
      'coordinatorRoomIds': ['!room-b:inone.test'],
    });

    expect(operation.roomIds, hasLength(2));
    expect(operation.coordinatorRoomIds, ['!room-b:inone.test']);
  });

  test('missing coordinator assignment fails closed and invalid assignments are rejected', () {
    final legacy = InOneOrganizationPurgeOperation.fromJson({
      'operationId': 'purge-operation-0002',
      'orgId': 'org-opaque-1',
      'state': 'awaiting_mls',
      'action': 'member_remove',
      'targetUserId': '@removed:inone.test',
      'roomIds': ['!room-a:inone.test'],
    });
    expect(legacy.coordinatorRoomIds, isEmpty);

    expect(
      () => InOneOrganizationPurgeOperation.fromJson({
        'operationId': 'purge-operation-0003',
        'orgId': 'org-opaque-1',
        'state': 'awaiting_mls',
        'action': 'member_remove',
        'targetUserId': '@removed:inone.test',
        'roomIds': ['!room-a:inone.test'],
        'coordinatorRoomIds': ['!room-outside-snapshot:inone.test'],
      }),
      throwsA(isA<ApiException>().having(
        (error) => error.code,
        'code',
        'invalid_response',
      )),
    );
  });

  test('rejects an invalid organization envelope', () {
    expect(
      () => InOneOrganizationList.fromJson({'items': []}),
      throwsA(isA<ApiException>().having(
        (error) => error.code,
        'code',
        'invalid_response',
      )),
    );
  });

  test('rejects missing or invalid membership fields', () {
    expect(
      () => InOneOrganization.fromJson({
        'orgId': '',
        'name': 'Broken',
        'status': 'approved',
        'role': 'member',
      }),
      throwsA(isA<ApiException>()),
    );
    expect(
      () => InOneOrganization.fromJson({
        'orgId': 'org-1',
        'name': 'Broken',
        'status': 'approved',
      }),
      throwsA(isA<ApiException>()),
    );
  });
}
