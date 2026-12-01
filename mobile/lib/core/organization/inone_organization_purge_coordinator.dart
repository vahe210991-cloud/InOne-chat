import '../data/inone_organization.dart';
import '../data/inone_repositories.dart';
import '../network/api_exception.dart';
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
    final localRoomIds = (await _session.localMlsRoomIds()).toSet();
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

      // A self-leave coordinator must remove itself from every snapshotted room.
      // For admin-initiated removal, the server supplies only rooms this account
      // may coordinate (owner or remove_members); all others belong to delegates.
      final assignedRoomIds = operation.action == 'member_leave'
          ? operation.roomIds
          : operation.coordinatorRoomIds;
      for (final roomId in assignedRoomIds) {
        if (!localRoomIds.contains(roomId)) {
          if (operation.action == 'member_leave') {
            throw StateError('Self-leave purge room is missing from the local MLS store: $roomId');
          }
          // An assigned room without local MLS state remains unverified. The server
          // will keep the operation pending until a valid coordinator submits its Commit.
          continue;
        }
        final members = await _session.mlsMembersOf(roomId);
        final targetPrefix = '$targetUserId/';
        final targetPresent = members.any(
          (identity) => identity.startsWith(targetPrefix),
        );
        if (!targetPresent) {
          // The local durable membership journal may already have been settled
          // after the server accepted the Commit before a previous process died.
          continue;
        }
        await _session.removeMlsMember(roomId, targetUserId);
      }

      try {
        final result = await _repositories.confirmOrganizationPurgeMls(
          operation.operationId,
        );
        if (result['mlsVerified'] == true &&
            const {'awaiting_device_purge', 'completed'}
                .contains(result['state'])) {
          advanced.add(operation);
        }
      } on ApiException catch (error) {
        if (error.statusCode == 409 &&
            error.code == 'mls_commits_incomplete') {
          continue;
        }
        rethrow;
      }
    }

    return List<InOneOrganizationPurgeOperation>.unmodifiable(advanced);
  }

  /// Processes room-scoped tasks delegated to this account by the server.
  /// Each room Commit is submitted through the canonical OpenMLS client; the
  /// server advances only after every room in the immutable snapshot is proven.
  Future<List<InOneOrganizationPurgeOperation>> processDelegated() {
    final active = _inFlight;
    if (active != null) return active;

    final operation = _processDelegated();
    _inFlight = operation;
    return operation.whenComplete(() {
      if (identical(_inFlight, operation)) _inFlight = null;
    });
  }

  Future<List<InOneOrganizationPurgeOperation>> _processDelegated() async {
    final operations = await _repositories.delegatedOrganizationPurges();
    final localRoomIds = (await _session.localMlsRoomIds()).toSet();
    final advanced = <InOneOrganizationPurgeOperation>[];

    for (final operation in operations) {
      if (operation.state != 'awaiting_mls') continue;
      final targetUserId = operation.targetUserId;
      if (targetUserId == null || targetUserId.trim().isEmpty) {
        throw const FormatException(
          'Delegated organization purge omitted its target user identity',
        );
      }

      // The immutable roomIds snapshot describes the complete operation.
      // coordinatorRoomIds is the server-assigned subset this device is
      // authorized to coordinate. Never process the full snapshot here:
      // doing so would let a delegate attempt MLS Commits for rooms assigned
      // to another coordinator.
      final assignedRoomIds = operation.coordinatorRoomIds;
      final snapshotRoomIds = operation.roomIds.toSet();
      if (assignedRoomIds.toSet().length != assignedRoomIds.length ||
          assignedRoomIds.any((roomId) => !snapshotRoomIds.contains(roomId))) {
        throw StateError(
          'Delegated MLS coordinator assignment is not a valid subset of the purge snapshot',
        );
      }
      if (assignedRoomIds.isEmpty) continue;

      for (final roomId in assignedRoomIds) {
        if (!localRoomIds.contains(roomId)) {
          throw StateError(
            'Server-assigned MLS coordinator room is missing from the local MLS store: $roomId',
          );
        }
        final members = await _session.mlsMembersOf(roomId);
        final targetPrefix = '$targetUserId/';
        if (!members.any((identity) => identity.startsWith(targetPrefix))) {
          continue;
        }
        await _session.removeMlsMember(roomId, targetUserId);
      }

      try {
        final result = await _repositories.confirmOrganizationPurgeMls(
          operation.operationId,
        );
        if (result['mlsVerified'] == true &&
            const {'awaiting_device_purge', 'completed'}
                .contains(result['state'])) {
          advanced.add(operation);
        }
      } on ApiException catch (error) {
        // Another room coordinator may still be processing the same immutable
        // snapshot. A 409/incomplete proof is pending work, not success or failure.
        if (error.statusCode == 409 &&
            error.code == 'mls_commits_incomplete') {
          continue;
        }
        rethrow;
      }
    }

    return List<InOneOrganizationPurgeOperation>.unmodifiable(advanced);
  }
}
