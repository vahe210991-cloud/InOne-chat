import '../data/inone_organization.dart';
import '../data/inone_repositories.dart';
import '../session/inone_session.dart';

/// Drives initiator-owned organization purge operations through durable MLS
/// membership Commits and asks the server to verify the complete room snapshot.
///
/// The app invokes this before authenticated organization data is loaded and
/// before native MLS room refresh on resume. Device-side local erasure remains a
/// separate pending-work phase and must not be acknowledged by this coordinator.
class InOneOrganizationPurgeCoordinator {
  InOneOrganizationPurgeCoordinator({
    required InOneRepositories repositories,
    required InOneSession session,
  })  : _repositories = repositories,
        _session = session;

  final InOneRepositories _repositories;
  final InOneSession _session;
  Future<List<InOneOrganizationPurgeOperation>>? _inFlight;

  Future<List<InOneOrganizationPurgeOperation>> processInitiated({
    required String actorUserId,
  }) {
    if (actorUserId.trim().isEmpty) {
      throw ArgumentError.value(actorUserId, 'actorUserId');
    }
    final active = _inFlight;
    if (active != null) return active;

    final operation = _processInitiated(actorUserId);
    _inFlight = operation;
    return operation.whenComplete(() {
      if (identical(_inFlight, operation)) _inFlight = null;
    });
  }

  Future<List<InOneOrganizationPurgeOperation>> _processInitiated(
    String actorUserId,
  ) async {
    final operations = await _repositories.initiatedOrganizationPurges();
      final advanced = <InOneOrganizationPurgeOperation>[];

      for (final operation in operations) {
        if (operation.state != 'awaiting_mls') continue;
        final targetUserId = operation.targetUserId;
        if (targetUserId == null || targetUserId.trim().isEmpty) {
          throw const FormatException(
            'Initiated organization purge omitted its target user identity',
          );
        }
        if (operation.action == 'member_leave' && targetUserId != actorUserId) {
          throw StateError(
            'A member-leave purge must be initiated by the account being removed',
          );
        }

        for (final roomId in operation.roomIds) {
          final members = await _session.mlsMembersOf(roomId);
          final targetPrefix = '$targetUserId/';
          final targetPresent = members.any((identity) =>
              identity.startsWith(targetPrefix));
          if (!targetPresent) {
            // The local durable membership journal may already have been settled
            // after the server accepted the Commit before a previous process died.
            continue;
          }
          await _session.removeMlsMember(roomId, targetUserId);
        }

        final result = await _repositories.confirmOrganizationPurgeMls(
          operation.operationId,
        );
        if (result['mlsVerified'] != true ||
            !const {'awaiting_device_purge', 'completed'}
                .contains(result['state'])) {
          throw const FormatException(
            'Server did not confirm the complete MLS purge proof',
          );
        }
        advanced.add(operation);
      }

    return List<InOneOrganizationPurgeOperation>.unmodifiable(advanced);
  }
}
