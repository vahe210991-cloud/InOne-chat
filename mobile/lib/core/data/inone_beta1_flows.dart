import '../network/api_exception.dart';

const beta1WorkspaceModuleIds = <String>[
  'messages', 'organization', 'profile', 'system_status',
];

class InOneWorkspacePreferences {
  const InOneWorkspacePreferences({
    required this.moduleOrder,
    required this.hiddenModuleIds,
    required this.updatedAt,
  });

  final List<String> moduleOrder;
  final List<String> hiddenModuleIds;
  final int updatedAt;

  factory InOneWorkspacePreferences.fromJson(Map<String, dynamic> json) {
    final order = json['moduleOrder'];
    final hidden = json['hiddenModuleIds'];
    final updatedAt = json['updatedAt'];
    if (order is! List || order.any((v) => v is! String) ||
        order.length != beta1WorkspaceModuleIds.length ||
        order.toSet().length != order.length ||
        order.any((v) => !beta1WorkspaceModuleIds.contains(v)) ||
        !order.toSet().containsAll(beta1WorkspaceModuleIds) ||
        hidden is! List || hidden.any((v) => v is! String) ||
        hidden.toSet().length != hidden.length ||
        hidden.any((v) => !beta1WorkspaceModuleIds.contains(v) || v == 'messages' || v == 'profile') ||
        updatedAt is! num || !updatedAt.isFinite || updatedAt < 0) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneWorkspacePreferences(
      moduleOrder: List<String>.unmodifiable(order.cast<String>()),
      hiddenModuleIds: List<String>.unmodifiable(hidden.cast<String>()),
      updatedAt: updatedAt.toInt(),
    );
  }
}

class InOneProject {
  const InOneProject({
    required this.projectId,
    required this.orgId,
    required this.title,
    required this.summary,
    required this.status,
    required this.startAt,
    required this.dueAt,
    required this.updatedAt,
  });

  final String projectId;
  final String orgId;
  final String title;
  final String summary;
  final String status;
  final int? startAt;
  final int? dueAt;
  final int updatedAt;

  factory InOneProject.fromJson(Map<String, dynamic> json) {
    final projectId = json['projectId'];
    final orgId = json['orgId'];
    final title = json['title'];
    final summary = json['summary'];
    final status = json['status'];
    final startAt = json['startAt'];
    final dueAt = json['dueAt'];
    final updatedAt = json['updatedAt'];
    if (projectId is! String || projectId.isEmpty ||
        orgId is! String || orgId.isEmpty ||
        title is! String || title.isEmpty || title.length > 160 ||
        summary is! String || summary.length > 2000 ||
        status is! String || !const {'planned', 'active', 'on_hold', 'completed', 'cancelled'}.contains(status) ||
        startAt != null && (startAt is! num || !startAt.isFinite || startAt < 0) ||
        dueAt != null && (dueAt is! num || !dueAt.isFinite || dueAt < 0) ||
        updatedAt is! num || !updatedAt.isFinite || updatedAt < 0) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProject(
      projectId: projectId, orgId: orgId, title: title, summary: summary,
      status: status, startAt: startAt is num ? startAt.toInt() : null,
      dueAt: dueAt is num ? dueAt.toInt() : null, updatedAt: updatedAt.toInt(),
    );
  }
}

class InOneActivityEvent {
  const InOneActivityEvent({
    required this.id,
    required this.type,
    required this.title,
    required this.summary,
    required this.targetType,
    required this.targetId,
    required this.createdAt,
  });

  final String id;
  final String type;
  final String title;
  final String summary;
  final String? targetType;
  final String? targetId;
  final int createdAt;

  factory InOneActivityEvent.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    final type = json['type'];
    final title = json['title'];
    final summary = json['summary'];
    final target = json['target'];
    final createdAt = json['createdAt'];
    const types = {
      'room_message', 'organization_member_changed', 'organization_role_changed',
      'organization_profile_changed', 'project_created', 'project_updated',
      'project_status_changed', 'call_missed', 'call_ended',
    };
    const targets = {'room', 'organization', 'project'};
    String? targetType;
    String? targetId;
    if (target != null) {
      if (target is! Map || !targets.contains(target['type']) ||
          target['id'] is! String || (target['id'] as String).isEmpty) {
        throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
      }
      targetType = target['type'] as String;
      targetId = target['id'] as String;
    }
    if (id is! String || id.isEmpty || type is! String || !types.contains(type) ||
        title is! String || title.isEmpty || title.length > 160 ||
        summary is! String || summary.length > 240 ||
        createdAt is! num || !createdAt.isFinite || createdAt < 0) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneActivityEvent(
      id: id, type: type, title: title, summary: summary,
      targetType: targetType, targetId: targetId, createdAt: createdAt.toInt(),
    );
  }
}

class InOneActivityPage {
  const InOneActivityPage({required this.items, required this.nextCursor});
  final List<InOneActivityEvent> items;
  final String? nextCursor;

  factory InOneActivityPage.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    final cursor = json['nextCursor'];
    if (raw is! List || raw.any((item) => item is! Map) ||
        cursor != null && (cursor is! String || cursor.isEmpty || cursor.length > 1024)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneActivityPage(
      items: List<InOneActivityEvent>.unmodifiable(raw.map((item) =>
        InOneActivityEvent.fromJson(Map<String, dynamic>.from(item as Map)))),
      nextCursor: cursor as String?,
    );
  }
}

class InOneAudioCall {
  const InOneAudioCall({
    required this.callId,
    required this.roomId,
    required this.callerId,
    required this.calleeId,
    required this.media,
    required this.state,
    required this.createdAt,
    required this.expiresAt,
    this.iceServers = const [],
  });
  final String callId;
  final String roomId;
  final String callerId;
  final String calleeId;
  final String media;
  final String state;
  final int createdAt;
  final int expiresAt;
  final List<Map<String, dynamic>> iceServers;

  factory InOneAudioCall.fromJson(Map<String, dynamic> json) {
    final callId = json['callId'];
    final roomId = json['roomId'];
    final callerId = json['callerId'];
    final calleeId = json['calleeId'];
    final media = json['media'] ?? 'audio';
    final state = json['state'];
    final createdAt = json['createdAt'];
    final expiresAt = json['expiresAt'];
    final rawIceServers = json['iceServers'];
    if (callId is! String || callId.isEmpty ||
        roomId is! String || roomId.isEmpty ||
        callerId is! String || callerId.isEmpty ||
        calleeId is! String || calleeId.isEmpty || callerId == calleeId ||
        media != 'audio' ||
        state is! String || !const {'ringing', 'connecting', 'ended', 'declined', 'expired'}.contains(state) ||
        createdAt is! num || !createdAt.isFinite || createdAt < 0 ||
        expiresAt is! num || !expiresAt.isFinite || expiresAt < 0 ||
        rawIceServers != null && (rawIceServers is! List || rawIceServers.any((item) => item is! Map || item['urls'] == null))) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneAudioCall(
      callId: callId, roomId: roomId, callerId: callerId, calleeId: calleeId,
      media: media, state: state, createdAt: createdAt.toInt(), expiresAt: expiresAt.toInt(),
      iceServers: rawIceServers is List ? List<Map<String, dynamic>>.unmodifiable(rawIceServers.map((item) => Map<String, dynamic>.from(item as Map))) : const [],
    );
  }
}

class InOneCallSignalPage {
  const InOneCallSignalPage({required this.call, required this.signals});
  final InOneAudioCall call;
  final List<Map<String, dynamic>> signals;

  factory InOneCallSignalPage.fromJson(Map<String, dynamic> json) {
    final rawCall = json['call'];
    final rawSignals = json['signals'];
    if (rawCall is! Map || rawSignals is! List || rawSignals.any((item) =>
        item is! Map || item['sequence'] is! num || item['signal'] is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneCallSignalPage(
      call: InOneAudioCall.fromJson(Map<String, dynamic>.from(rawCall)),
      signals: List<Map<String, dynamic>>.unmodifiable(rawSignals.map((item) =>
        Map<String, dynamic>.from(item as Map))),
    );
  }
}
