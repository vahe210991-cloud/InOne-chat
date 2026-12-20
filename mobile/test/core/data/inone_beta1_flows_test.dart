import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_beta1_flows.dart';
import 'package:inone_mobile/core/network/api_exception.dart';

void main() {
  group('Beta 1.0 flow DTOs', () {
    test('Workspace preferences accept the canonical order and optional visibility', () {
      final preferences = InOneWorkspacePreferences.fromJson({
        'moduleOrder': ['messages', 'organization', 'profile', 'system_status'],
        'hiddenModuleIds': ['system_status'],
        'updatedAt': 123,
      });

      expect(preferences.moduleOrder, beta1WorkspaceModuleIds);
      expect(preferences.hiddenModuleIds, ['system_status']);
      expect(preferences.updatedAt, 123);
    });

    test('Workspace preferences reject hiding mandatory modules and unknown IDs', () {
      expect(
        () => InOneWorkspacePreferences.fromJson({
          'moduleOrder': ['messages', 'organization', 'profile', 'system_status'],
          'hiddenModuleIds': ['messages'],
          'updatedAt': 123,
        }),
        throwsA(isA<ApiException>()),
      );
      expect(
        () => InOneWorkspacePreferences.fromJson({
          'moduleOrder': ['messages', 'organization', 'profile', 'crm'],
          'hiddenModuleIds': [],
          'updatedAt': 123,
        }),
        throwsA(isA<ApiException>()),
      );
    });

    test('project DTO rejects unknown lifecycle states', () {
      expect(
        () => InOneProject.fromJson({
          'projectId': 'project_1',
          'orgId': 'org_1',
          'title': 'Roadmap',
          'summary': '',
          'status': 'deleted',
          'startAt': null,
          'dueAt': null,
          'updatedAt': 123,
        }),
        throwsA(isA<ApiException>()),
      );
    });

    test('activity DTO validates target type and opaque target ID', () {
      final event = InOneActivityEvent.fromJson({
        'id': 'event_1',
        'type': 'project_created',
        'title': 'Project created',
        'summary': 'Roadmap',
        'target': {'type': 'project', 'id': 'project_1'},
        'createdAt': 123,
      });
      expect(event.targetType, 'project');
      expect(event.targetId, 'project_1');

      expect(
        () => InOneActivityEvent.fromJson({
          'id': 'event_2',
          'type': 'project_created',
          'title': 'Project created',
          'summary': '',
          'target': {'type': 'account', 'id': 'user_1'},
          'createdAt': 123,
        }),
        throwsA(isA<ApiException>()),
      );
    });

    test('audio call DTO permits audio only and rejects self-calls', () {
      expect(
        () => InOneAudioCall.fromJson({
          'callId': 'call_1',
          'roomId': 'room_1',
          'callerId': 'user_1',
          'calleeId': 'user_2',
          'media': 'video',
          'state': 'ringing',
          'createdAt': 123,
          'expiresAt': 456,
        }),
        throwsA(isA<ApiException>()),
      );
      expect(
        () => InOneAudioCall.fromJson({
          'callId': 'call_1',
          'roomId': 'room_1',
          'callerId': 'user_1',
          'calleeId': 'user_1',
          'media': 'audio',
          'state': 'ringing',
          'createdAt': 123,
          'expiresAt': 456,
        }),
        throwsA(isA<ApiException>()),
      );
    });
  });
}
