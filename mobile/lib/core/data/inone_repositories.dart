import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;

import '../network/api_exception.dart';
import '../session/inone_session.dart';
import 'inone_beta1_flows.dart';
import 'inone_device.dart';
import 'inone_organization.dart';
import 'inone_profile.dart';
import 'inone_room.dart';

/// Typed read repositories shared by approved screens and the test-screen host.
class InOneRepositories {
  const InOneRepositories(this.session);

  final InOneSession session;

  Future<Map<String, dynamic>> health() =>
      session.request('GET', '/healthz', authenticated: false);
  Future<Map<String, dynamic>> readiness() =>
      session.request('GET', '/readyz', authenticated: false);
  Future<InOneProfile> profile() async =>
      InOneProfile.fromJson(await session.request('GET', '/profile'));
  Future<Map<String, dynamic>> updateLocale(String locale) async {
    await session.setLocale(locale);
    return {'locale': session.locale};
  }
  Future<String> _uploadProfileImage({
    required String kind,
    required Uint8List bytes,
    required String contentType,
    String? orgId,
  }) async {
    if (!const {'avatar', 'org_cover'}.contains(kind) ||
        !const {'image/jpeg', 'image/png', 'image/webp'}.contains(contentType) ||
        bytes.isEmpty || bytes.length > (kind == 'avatar' ? 5 : 20) * 1024 * 1024 ||
        kind == 'avatar' && orgId != null ||
        kind == 'org_cover' && (orgId == null || orgId.trim().isEmpty)) {
      throw ArgumentError('Invalid profile image upload');
    }
    final digest = sha256.convert(bytes).toString();
    final reservation = await session.request('POST', '/files', body: {
      'kind': kind,
      'size': bytes.length,
      'sha256': digest,
      'contentType': contentType,
      if (orgId != null) 'orgId': orgId,
    });
    final fileId = reservation['fileId'];
    final uploadUrl = reservation['uploadUrl'];
    if (fileId is! String || !RegExp(r'^[A-Fa-f0-9]{16,128}
  Future<List<InOneOrganizationMember>> organizationMembers(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/members',
    );
    final raw = response['members'];
    if (raw is! List || raw.any((member) => member is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationMember>.unmodifiable(raw.map((member) =>
        InOneOrganizationMember.fromJson(Map<String, dynamic>.from(member as Map))));
  }
  /// Starts the durable voluntary-leave workflow. HTTP 202 means pending MLS work,
  /// not completed membership removal or local data erasure.
  Future<InOneOrganizationPurgeOperation> leaveOrganization(
    String orgId, {
    String? operationId,
  }) async {
    if (orgId.trim().isEmpty) throw ArgumentError.value(orgId, 'orgId');
    if (operationId != null && !RegExp(r'^[A-Za-z0-9_-]{16,128}$').hasMatch(operationId)) {
      throw ArgumentError.value(operationId, 'operationId');
    }
    final response = await session.request(
      'POST',
      '/orgs/' + Uri.encodeComponent(orgId) + '/leave',
      body: operationId == null ? null : {'operationId': operationId},
    );
    try {
      return InOneOrganizationPurgeOperation.fromJson(response);
    } on ApiException {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
  }

  Future<List<InOneOrganizationPurgeOperation>> initiatedOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/initiated');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationPurgeOperation>> delegatedOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/delegated');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationPurgeOperation>> pendingOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/pending');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<Map<String, dynamic>> confirmOrganizationPurgeMls(String operationId) async {
    if (operationId.trim().isEmpty) throw ArgumentError.value(operationId, 'operationId');
    return session.request('POST', '/org-purges/' + Uri.encodeComponent(operationId) + '/mls-complete');
  }

  /// Call only after this device has completed its own scoped local purge.
  Future<void> acknowledgeOrganizationPurge(String operationId) async {
    if (operationId.trim().isEmpty) throw ArgumentError.value(operationId, 'operationId');
    await session.request('POST', '/org-purges/' + Uri.encodeComponent(operationId) + '/ack');
  }
  Future<InOneOrganizationSettings> organizationSettings(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/settings',
    );
    final raw = response['settings'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrganizationSettings.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<InOneOrganizationSettings> updateOrganizationSetting(
    String orgId, {
    required String field,
    required Object? value,
  }) async {
    final valid = switch (field) {
      'maxGroupMembers' => value == null || value is int && value >= 2,
      'channelsEnabled' => value is bool,
      'fileQuotaBytes' => value == null || value is int && value >= 1,
      _ => false,
    };
    if (!valid) throw ArgumentError('Invalid organization setting value');
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/settings',
      body: {'field': field, 'value': value},
    );
    final raw = response['settings'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrganizationSettings.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<List<InOneOrganizationAdminAction>> organizationAdminLog(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/admin-log',
    );
    final raw = response['actions'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationAdminAction>.unmodifiable(raw.map((entry) =>
        InOneOrganizationAdminAction.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationLink>> organizationLinks(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/links',
    );
    final raw = response['links'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationLink>.unmodifiable(raw.map((entry) =>
        InOneOrganizationLink.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<void> proposeOrganizationLink(String orgId, String targetOrgId) async {
    final target = targetOrgId.trim();
    if (target.isEmpty || target == orgId) {
      throw ArgumentError.value(targetOrgId, 'targetOrgId');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/links',
      body: {'targetOrgId': target},
    );
    if (response['status'] != 'proposed' || response['linkId'] is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> actOnOrganizationLink(
    String orgId,
    String linkId,
    String action,
  ) async {
    if (!const {'accept', 'revoke'}.contains(action)) {
      throw ArgumentError.value(action, 'action');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/links/${Uri.encodeComponent(linkId)}/$action',
    );
    final expected = action == 'accept' ? 'active' : 'revoked';
    if (response['status'] != expected) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<List<InOneOrganizationSettingLogEntry>> organizationSettingsLog(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/settings/log',
    );
    final raw = response['log'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationSettingLogEntry>.unmodifiable(raw.map((entry) =>
        InOneOrganizationSettingLogEntry.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<void> addOrganizationMember(
    String orgId, {
    required String userId,
    String role = 'member',
  }) async {
    if (userId.trim().isEmpty || !const {'owner', 'admin', 'member'}.contains(role)) {
      throw ArgumentError('A valid user ID and organization role are required');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/members',
      body: {'userId': userId.trim(), 'role': role},
    );
    if (response['userId'] != userId.trim() || response['role'] != role) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> updateOrganizationMemberRole(
    String orgId,
    String userId,
    String role,
  ) async {
    if (!const {'owner', 'admin', 'member'}.contains(role)) {
      throw ArgumentError.value(role, 'role');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/members/${Uri.encodeComponent(userId)}/role',
      body: {'role': role},
    );
    if (response['userId'] != userId || response['role'] != role) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<List<InOneDevice>> myDevices() async =>
      InOneDeviceList.fromJson(await session.request('GET', '/devices/mine')).devices;

  Future<void> revokeDevice(String deviceId) async {
    if (deviceId.trim().isEmpty) {
      throw ArgumentError.value(deviceId, 'deviceId');
    }
    final response = await session.request(
      'DELETE', '/devices/${Uri.encodeComponent(deviceId)}',
    );
    if (response['ok'] != true) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }
  /// Returns the validated room-list DTO for the authenticated account.
  Future<InOneRoomList> myRooms() async =>
      InOneRoomList.fromJson(await session.request('GET', '/rooms/mine'));
  /// Searches only public rooms; the backend enforces the 2–50 character range.
  Future<List<InOnePublicRoom>> searchPublicRooms(String query) async {
    final normalized = query.trim();
    if (normalized.length < 2 || normalized.length > 50) {
      throw ArgumentError.value(query, 'query', 'Search must contain 2 to 50 characters');
    }
    final response = await session.request(
      'GET', '/rooms/search?q=${Uri.encodeQueryComponent(normalized)}',
    );
    return InOnePublicRoomSearch.fromJson(response).rooms;
  }

  /// Joins an open public room or creates a join request for approval-only rooms.
  Future<String> joinPublicRoom(String roomId) async {
    final response = await session.request(
      'POST', '/rooms/${Uri.encodeComponent(roomId)}/join',
    );
    final status = response['status'];
    if (status != 'joined' && status != 'requested') {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return status as String;
  }
  
  Future<InOneRoomDetails> roomDetails(String roomId) async =>
      InOneRoomDetails.fromJson(await session.request(
        'GET', '/rooms/${Uri.encodeComponent(roomId)}/members',
      ));

  Future<void> updateRoomSettings(
    String roomId, {
    String? name,
    String? visibility,
    String? joinPolicy,
  }) async {
    final body = <String, dynamic>{};
    if (name != null) {
      final normalized = name.trim();
      if (normalized.isEmpty || normalized.length > 100) {
        throw ArgumentError.value(name, 'name', 'Room name must contain 1 to 100 characters');
      }
      body['name'] = normalized;
    }
    if (visibility != null) {
      if (!const {'public', 'private'}.contains(visibility)) {
        throw ArgumentError.value(visibility, 'visibility');
      }
      body['visibility'] = visibility;
    }
    if (joinPolicy != null) {
      if (!const {'open', 'approval'}.contains(joinPolicy)) {
        throw ArgumentError.value(joinPolicy, 'joinPolicy');
      }
      body['joinPolicy'] = joinPolicy;
    }
    if (body.isEmpty) throw ArgumentError('At least one room setting must change');
    await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/settings',
      body: body,
    );
  }
  /// Owner-only capability update. The server remains authoritative for membership and ownership.
  Future<List<String>> updateRoomMemberCapabilities(
    String roomId, {
    required String userId,
    required List<String> capabilities,
  }) async {
    const allowed = {
      'invite_members',
      'remove_members',
      'send_messages',
      'send_stickers_gifs',
      'forward_messages',
      'edit_own_messages',
      'delete_own_messages',
      'delete_any_messages',
      'edit_group_name',
      'edit_group_appearance',
      'edit_group_settings',
    };
    if (userId.trim().isEmpty ||
        capabilities.any((capability) => !allowed.contains(capability))) {
      throw ArgumentError('Invalid room member capability update');
    }
    final normalized = capabilities.toSet().toList()..sort();
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/capabilities',
      body: {'userId': userId, 'capabilities': normalized},
    );
    final raw = response['capabilities'];
    if (raw is! List || raw.any((value) => value is! String || !allowed.contains(value))) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<String>.unmodifiable(raw.cast<String>());
  }

  /// Owner-only room role update. The server rejects owner-role changes.
  Future<void> updateRoomMemberRole(
    String roomId, {
    required String userId,
    required String role,
  }) async {
    if (userId.trim().isEmpty || !const {'admin', 'member'}.contains(role)) {
      throw ArgumentError('Invalid room member role update');
    }
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/roles',
      body: {'userId': userId, 'role': role},
    );
    if (response['ok'] != true) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  /// Requests are readable only to members with invite_members.
  Future<List<InOneRoomJoinRequest>> roomJoinRequests(String roomId) async {
    final response = await session.request(
      'GET', '/rooms/${Uri.encodeComponent(roomId)}/requests',
    );
    final raw = response['requests'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneRoomJoinRequest>.unmodifiable(raw.map((entry) =>
      InOneRoomJoinRequest.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  /// Rejecting a request does not change MLS membership or epoch.
  Future<void> rejectRoomJoinRequest(String roomId, String userId) async {
    if (userId.trim().isEmpty) throw ArgumentError.value(userId, 'userId');
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/requests/${Uri.encodeComponent(userId)}/reject',
    );
    if (response['status'] != 'rejected') {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> markRoomRead(String roomId, String upToEventId) async {
    final prefix = String.fromCharCode(36);
    final sequence = upToEventId.startsWith(prefix) && upToEventId.length > 1
        ? int.tryParse(upToEventId.substring(1))
        : null;
    if (sequence == null || sequence < 0) {
      throw ArgumentError.value(upToEventId, 'upToEventId', 'Expected a server event ID');
    }
    await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/read',
      body: {'upTo': upToEventId},
    );
  }

  Future<Map<String, dynamic>> loginApprovals() =>
      session.request('GET', '/approvals');
  Future<Map<String, dynamic>> organizationRequests() =>
      session.request('GET', '/org-requests');
  Future<Map<String, dynamic>> organizationRequest(String requestId) =>
      session.request('GET', '/org-requests/${Uri.encodeComponent(requestId)}');
  Future<http.Response> downloadOrganizationRequestDocument(
    String requestId,
    String documentId,
  ) =>
      session.download(
        '/org-requests/${Uri.encodeComponent(requestId)}/documents/${Uri.encodeComponent(documentId)}',
      );
  Future<Map<String, dynamic>> decideOrganizationRequest(
    String requestId, {
    required String decision,
  }) =>
      session.request(
        'POST',
        '/org-requests/${Uri.encodeComponent(requestId)}/decision',
        body: {'decision': decision},
      );
  Future<Map<String, dynamic>> publicConfig() =>
      session.request('GET', '/config/public', authenticated: false);

  Future<Map<String, dynamic>> get(
    String path, {
    bool authenticated = true,
  }) =>
      session.request('GET', path, authenticated: authenticated);
}
).hasMatch(fileId) ||
        uploadUrl is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    final uri = Uri.tryParse(uploadUrl);
    if (uri == null || !const {'http', 'https'}.contains(uri.scheme) ||
        uri.host.isEmpty || uri.userInfo.isNotEmpty || uri.hasFragment) {
      throw const ApiException(code: 'invalid_upload_url', statusCode: 502, retryable: false);
    }
    final response = await http.put(
      uri,
      headers: {'content-length': bytes.length.toString()},
      body: bytes,
    ).timeout(const Duration(seconds: 90));
    if (response.statusCode != 200) {
      throw ApiException(
        code: 'upload_failed',
        statusCode: response.statusCode,
        retryable: response.statusCode >= 500 || response.statusCode == 429,
      );
    }
    await session.request('POST', '/files/${Uri.encodeComponent(fileId)}/complete');
    return fileId;
  }

  Future<InOneProfile> setProfileAvatar(Uint8List? bytes, {String? contentType}) async {
    String? assetId;
    if (bytes != null) {
      if (contentType == null) throw ArgumentError('contentType is required');
      assetId = await _uploadProfileImage(kind: 'avatar', bytes: bytes, contentType: contentType);
    }
    await session.request('PATCH', '/profile/avatar', body: {'avatarAssetId': assetId});
    return profile();
  }

  Future<void> setOrganizationCover(
    String orgId,
    Uint8List? bytes, {
    String? contentType,
  }) async {
    if (orgId.trim().isEmpty) throw ArgumentError.value(orgId, 'orgId');
    String? assetId;
    if (bytes != null) {
      if (contentType == null) throw ArgumentError('contentType is required');
      assetId = await _uploadProfileImage(
        kind: 'org_cover', bytes: bytes, contentType: contentType, orgId: orgId,
      );
    }
    await session.request(
      'PATCH', '/orgs/${Uri.encodeComponent(orgId)}/appearance',
      body: {'coverAssetId': assetId},
    );
  }

  Future<InOneWorkspacePreferences> workspacePreferences() async =>
      InOneWorkspacePreferences.fromJson(await session.request('GET', '/workspace/preferences'));

  Future<InOneWorkspacePreferences> updateWorkspacePreferences({
    required List<String> moduleOrder,
    required List<String> hiddenModuleIds,
  }) async {
    final response = await session.request('PATCH', '/workspace/preferences', body: {
      'moduleOrder': moduleOrder,
      'hiddenModuleIds': hiddenModuleIds,
    });
    return InOneWorkspacePreferences.fromJson(response);
  }

  Future<InOneProject> project(String projectId) async {
    if (projectId.trim().isEmpty) throw ArgumentError.value(projectId, 'projectId');
    final response = await session.request('GET', '/projects/${Uri.encodeComponent(projectId)}');
    final raw = response['project'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProject.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<InOneProject?> linkedProjectForRoom(String roomId) async {
    if (roomId.trim().isEmpty) throw ArgumentError.value(roomId, 'roomId');
    final response = await session.requestRaw(
      'GET', '/rooms/${Uri.encodeComponent(roomId)}/project',
    );
    if (response.statusCode == 404) return null;
    if (response.statusCode != 200 || response.json is! Map) {
      throw ApiException(
        code: 'project_load_failed',
        statusCode: response.statusCode,
        retryable: response.statusCode >= 500 || response.statusCode == 429,
      );
    }
    final raw = (response.json as Map)['project'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProject.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<List<InOneAudioCall>> incomingAudioCalls() async {
    final response = await session.request('GET', '/calls/incoming');
    final raw = response['calls'];
    if (raw is! List || raw.any((item) => item is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneAudioCall>.unmodifiable(raw.map((item) =>
      InOneAudioCall.fromJson(Map<String, dynamic>.from(item as Map))));
  }

  Future<InOneAudioCall> startAudioCall(String roomId, String clientCallId) async {
    if (roomId.trim().isEmpty ||
        !RegExp(r'^[A-Za-z0-9_-]{16,64}
    if (limit < 1 || limit > 50) throw ArgumentError.value(limit, 'limit');
    final query = <String, String>{'limit': limit.toString()};
    if (cursor != null) {
      if (cursor.isEmpty || cursor.length > 1024) throw ArgumentError.value(cursor, 'cursor');
      query['cursor'] = cursor;
    }
    final response = await session.requestRaw('GET', '/activity', query: query);
    if (response.statusCode != 200) {
      throw ApiException(
        code: 'activity_load_failed',
        statusCode: response.statusCode,
        retryable: response.statusCode >= 500 || response.statusCode == 429,
      );
    }
    final payload = response.json;
    if (payload is! Map<String, dynamic>) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneActivityPage.fromJson(payload);
  }

  Future<Map<String, dynamic>> myOrganizations() =>
      session.request('GET', '/orgs/mine');
  Future<List<InOneOrganizationMember>> organizationMembers(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/members',
    );
    final raw = response['members'];
    if (raw is! List || raw.any((member) => member is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationMember>.unmodifiable(raw.map((member) =>
        InOneOrganizationMember.fromJson(Map<String, dynamic>.from(member as Map))));
  }
  /// Starts the durable voluntary-leave workflow. HTTP 202 means pending MLS work,
  /// not completed membership removal or local data erasure.
  Future<InOneOrganizationPurgeOperation> leaveOrganization(
    String orgId, {
    String? operationId,
  }) async {
    if (orgId.trim().isEmpty) throw ArgumentError.value(orgId, 'orgId');
    if (operationId != null && !RegExp(r'^[A-Za-z0-9_-]{16,128}$').hasMatch(operationId)) {
      throw ArgumentError.value(operationId, 'operationId');
    }
    final response = await session.request(
      'POST',
      '/orgs/' + Uri.encodeComponent(orgId) + '/leave',
      body: operationId == null ? null : {'operationId': operationId},
    );
    try {
      return InOneOrganizationPurgeOperation.fromJson(response);
    } on ApiException {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
  }

  Future<List<InOneOrganizationPurgeOperation>> initiatedOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/initiated');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationPurgeOperation>> delegatedOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/delegated');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationPurgeOperation>> pendingOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/pending');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<Map<String, dynamic>> confirmOrganizationPurgeMls(String operationId) async {
    if (operationId.trim().isEmpty) throw ArgumentError.value(operationId, 'operationId');
    return session.request('POST', '/org-purges/' + Uri.encodeComponent(operationId) + '/mls-complete');
  }

  /// Call only after this device has completed its own scoped local purge.
  Future<void> acknowledgeOrganizationPurge(String operationId) async {
    if (operationId.trim().isEmpty) throw ArgumentError.value(operationId, 'operationId');
    await session.request('POST', '/org-purges/' + Uri.encodeComponent(operationId) + '/ack');
  }
  Future<InOneOrganizationSettings> organizationSettings(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/settings',
    );
    final raw = response['settings'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrganizationSettings.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<InOneOrganizationSettings> updateOrganizationSetting(
    String orgId, {
    required String field,
    required Object? value,
  }) async {
    final valid = switch (field) {
      'maxGroupMembers' => value == null || value is int && value >= 2,
      'channelsEnabled' => value is bool,
      'fileQuotaBytes' => value == null || value is int && value >= 1,
      _ => false,
    };
    if (!valid) throw ArgumentError('Invalid organization setting value');
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/settings',
      body: {'field': field, 'value': value},
    );
    final raw = response['settings'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrganizationSettings.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<List<InOneOrganizationAdminAction>> organizationAdminLog(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/admin-log',
    );
    final raw = response['actions'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationAdminAction>.unmodifiable(raw.map((entry) =>
        InOneOrganizationAdminAction.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationLink>> organizationLinks(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/links',
    );
    final raw = response['links'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationLink>.unmodifiable(raw.map((entry) =>
        InOneOrganizationLink.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<void> proposeOrganizationLink(String orgId, String targetOrgId) async {
    final target = targetOrgId.trim();
    if (target.isEmpty || target == orgId) {
      throw ArgumentError.value(targetOrgId, 'targetOrgId');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/links',
      body: {'targetOrgId': target},
    );
    if (response['status'] != 'proposed' || response['linkId'] is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> actOnOrganizationLink(
    String orgId,
    String linkId,
    String action,
  ) async {
    if (!const {'accept', 'revoke'}.contains(action)) {
      throw ArgumentError.value(action, 'action');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/links/${Uri.encodeComponent(linkId)}/$action',
    );
    final expected = action == 'accept' ? 'active' : 'revoked';
    if (response['status'] != expected) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<List<InOneOrganizationSettingLogEntry>> organizationSettingsLog(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/settings/log',
    );
    final raw = response['log'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationSettingLogEntry>.unmodifiable(raw.map((entry) =>
        InOneOrganizationSettingLogEntry.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<void> addOrganizationMember(
    String orgId, {
    required String userId,
    String role = 'member',
  }) async {
    if (userId.trim().isEmpty || !const {'owner', 'admin', 'member'}.contains(role)) {
      throw ArgumentError('A valid user ID and organization role are required');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/members',
      body: {'userId': userId.trim(), 'role': role},
    );
    if (response['userId'] != userId.trim() || response['role'] != role) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> updateOrganizationMemberRole(
    String orgId,
    String userId,
    String role,
  ) async {
    if (!const {'owner', 'admin', 'member'}.contains(role)) {
      throw ArgumentError.value(role, 'role');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/members/${Uri.encodeComponent(userId)}/role',
      body: {'role': role},
    );
    if (response['userId'] != userId || response['role'] != role) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<List<InOneDevice>> myDevices() async =>
      InOneDeviceList.fromJson(await session.request('GET', '/devices/mine')).devices;

  Future<void> revokeDevice(String deviceId) async {
    if (deviceId.trim().isEmpty) {
      throw ArgumentError.value(deviceId, 'deviceId');
    }
    final response = await session.request(
      'DELETE', '/devices/${Uri.encodeComponent(deviceId)}',
    );
    if (response['ok'] != true) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }
  /// Returns the validated room-list DTO for the authenticated account.
  Future<InOneRoomList> myRooms() async =>
      InOneRoomList.fromJson(await session.request('GET', '/rooms/mine'));
  /// Searches only public rooms; the backend enforces the 2–50 character range.
  Future<List<InOnePublicRoom>> searchPublicRooms(String query) async {
    final normalized = query.trim();
    if (normalized.length < 2 || normalized.length > 50) {
      throw ArgumentError.value(query, 'query', 'Search must contain 2 to 50 characters');
    }
    final response = await session.request(
      'GET', '/rooms/search?q=${Uri.encodeQueryComponent(normalized)}',
    );
    return InOnePublicRoomSearch.fromJson(response).rooms;
  }

  /// Joins an open public room or creates a join request for approval-only rooms.
  Future<String> joinPublicRoom(String roomId) async {
    final response = await session.request(
      'POST', '/rooms/${Uri.encodeComponent(roomId)}/join',
    );
    final status = response['status'];
    if (status != 'joined' && status != 'requested') {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return status as String;
  }
  
  Future<InOneRoomDetails> roomDetails(String roomId) async =>
      InOneRoomDetails.fromJson(await session.request(
        'GET', '/rooms/${Uri.encodeComponent(roomId)}/members',
      ));

  Future<void> updateRoomSettings(
    String roomId, {
    String? name,
    String? visibility,
    String? joinPolicy,
  }) async {
    final body = <String, dynamic>{};
    if (name != null) {
      final normalized = name.trim();
      if (normalized.isEmpty || normalized.length > 100) {
        throw ArgumentError.value(name, 'name', 'Room name must contain 1 to 100 characters');
      }
      body['name'] = normalized;
    }
    if (visibility != null) {
      if (!const {'public', 'private'}.contains(visibility)) {
        throw ArgumentError.value(visibility, 'visibility');
      }
      body['visibility'] = visibility;
    }
    if (joinPolicy != null) {
      if (!const {'open', 'approval'}.contains(joinPolicy)) {
        throw ArgumentError.value(joinPolicy, 'joinPolicy');
      }
      body['joinPolicy'] = joinPolicy;
    }
    if (body.isEmpty) throw ArgumentError('At least one room setting must change');
    await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/settings',
      body: body,
    );
  }
  /// Owner-only capability update. The server remains authoritative for membership and ownership.
  Future<List<String>> updateRoomMemberCapabilities(
    String roomId, {
    required String userId,
    required List<String> capabilities,
  }) async {
    const allowed = {
      'invite_members',
      'remove_members',
      'send_messages',
      'send_stickers_gifs',
      'forward_messages',
      'edit_own_messages',
      'delete_own_messages',
      'delete_any_messages',
      'edit_group_name',
      'edit_group_appearance',
      'edit_group_settings',
    };
    if (userId.trim().isEmpty ||
        capabilities.any((capability) => !allowed.contains(capability))) {
      throw ArgumentError('Invalid room member capability update');
    }
    final normalized = capabilities.toSet().toList()..sort();
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/capabilities',
      body: {'userId': userId, 'capabilities': normalized},
    );
    final raw = response['capabilities'];
    if (raw is! List || raw.any((value) => value is! String || !allowed.contains(value))) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<String>.unmodifiable(raw.cast<String>());
  }

  /// Owner-only room role update. The server rejects owner-role changes.
  Future<void> updateRoomMemberRole(
    String roomId, {
    required String userId,
    required String role,
  }) async {
    if (userId.trim().isEmpty || !const {'admin', 'member'}.contains(role)) {
      throw ArgumentError('Invalid room member role update');
    }
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/roles',
      body: {'userId': userId, 'role': role},
    );
    if (response['ok'] != true) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  /// Requests are readable only to members with invite_members.
  Future<List<InOneRoomJoinRequest>> roomJoinRequests(String roomId) async {
    final response = await session.request(
      'GET', '/rooms/${Uri.encodeComponent(roomId)}/requests',
    );
    final raw = response['requests'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneRoomJoinRequest>.unmodifiable(raw.map((entry) =>
      InOneRoomJoinRequest.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  /// Rejecting a request does not change MLS membership or epoch.
  Future<void> rejectRoomJoinRequest(String roomId, String userId) async {
    if (userId.trim().isEmpty) throw ArgumentError.value(userId, 'userId');
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/requests/${Uri.encodeComponent(userId)}/reject',
    );
    if (response['status'] != 'rejected') {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> markRoomRead(String roomId, String upToEventId) async {
    final prefix = String.fromCharCode(36);
    final sequence = upToEventId.startsWith(prefix) && upToEventId.length > 1
        ? int.tryParse(upToEventId.substring(1))
        : null;
    if (sequence == null || sequence < 0) {
      throw ArgumentError.value(upToEventId, 'upToEventId', 'Expected a server event ID');
    }
    await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/read',
      body: {'upTo': upToEventId},
    );
  }

  Future<Map<String, dynamic>> loginApprovals() =>
      session.request('GET', '/approvals');
  Future<Map<String, dynamic>> organizationRequests() =>
      session.request('GET', '/org-requests');
  Future<Map<String, dynamic>> organizationRequest(String requestId) =>
      session.request('GET', '/org-requests/${Uri.encodeComponent(requestId)}');
  Future<http.Response> downloadOrganizationRequestDocument(
    String requestId,
    String documentId,
  ) =>
      session.download(
        '/org-requests/${Uri.encodeComponent(requestId)}/documents/${Uri.encodeComponent(documentId)}',
      );
  Future<Map<String, dynamic>> decideOrganizationRequest(
    String requestId, {
    required String decision,
  }) =>
      session.request(
        'POST',
        '/org-requests/${Uri.encodeComponent(requestId)}/decision',
        body: {'decision': decision},
      );
  Future<Map<String, dynamic>> publicConfig() =>
      session.request('GET', '/config/public', authenticated: false);

  Future<Map<String, dynamic>> get(
    String path, {
    bool authenticated = true,
  }) =>
      session.request('GET', path, authenticated: authenticated);
}
).hasMatch(clientCallId)) {
      throw ArgumentError('Invalid audio call request');
    }
    final response = await session.request('POST', '/calls', body: {
      'roomId': roomId, 'media': 'audio', 'clientCallId': clientCallId,
    });
    return InOneAudioCall.fromJson(response);
  }

  Future<InOneAudioCall> audioCall(String callId) async {
    final response = await session.request('GET', '/calls/${Uri.encodeComponent(callId)}');
    final raw = response['call'];
    if (raw is! Map) throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    return InOneAudioCall.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<InOneAudioCall> transitionAudioCall(String callId, String action) async {
    if (!const {'answer', 'decline', 'end'}.contains(action)) {
      throw ArgumentError.value(action, 'action');
    }
    final response = await session.request(
      'POST', '/calls/${Uri.encodeComponent(callId)}/$action', body: const {},
    );
    final raw = response['call'];
    if (raw is! Map) throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    return InOneAudioCall.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<int> sendAudioCallSignal(String callId, Map<String, dynamic> signal) async {
    final response = await session.request(
      'POST', '/calls/${Uri.encodeComponent(callId)}/signals', body: {'signal': signal},
    );
    final sequence = response['sequence'];
    if (sequence is! int || sequence < 1) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return sequence;
  }

  Future<InOneCallSignalPage> audioCallSignals(String callId, {int after = 0}) async {
    if (after < 0) throw ArgumentError.value(after, 'after');
    final response = await session.requestRaw(
      'GET', '/calls/${Uri.encodeComponent(callId)}/signals',
      query: {'after': after.toString()},
    );
    if (response.statusCode != 200 || response.json is! Map) {
      throw ApiException(
        code: 'call_signals_load_failed',
        statusCode: response.statusCode,
        retryable: response.statusCode >= 500 || response.statusCode == 429,
      );
    }
    return InOneCallSignalPage.fromJson(Map<String, dynamic>.from(response.json as Map));
  }

  Future<InOneActivityPage> activity({String? cursor, int limit = 20}) async {
    if (limit < 1 || limit > 50) throw ArgumentError.value(limit, 'limit');
    final query = <String, String>{'limit': limit.toString()};
    if (cursor != null) {
      if (cursor.isEmpty || cursor.length > 1024) throw ArgumentError.value(cursor, 'cursor');
      query['cursor'] = cursor;
    }
    final response = await session.requestRaw('GET', '/activity', query: query);
    if (response.statusCode != 200) {
      throw ApiException(
        code: 'activity_load_failed',
        statusCode: response.statusCode,
        retryable: response.statusCode >= 500 || response.statusCode == 429,
      );
    }
    final payload = response.json;
    if (payload is! Map<String, dynamic>) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneActivityPage.fromJson(payload);
  }

  Future<Map<String, dynamic>> myOrganizations() =>
      session.request('GET', '/orgs/mine');
  Future<List<InOneOrganizationMember>> organizationMembers(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/members',
    );
    final raw = response['members'];
    if (raw is! List || raw.any((member) => member is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationMember>.unmodifiable(raw.map((member) =>
        InOneOrganizationMember.fromJson(Map<String, dynamic>.from(member as Map))));
  }
  /// Starts the durable voluntary-leave workflow. HTTP 202 means pending MLS work,
  /// not completed membership removal or local data erasure.
  Future<InOneOrganizationPurgeOperation> leaveOrganization(
    String orgId, {
    String? operationId,
  }) async {
    if (orgId.trim().isEmpty) throw ArgumentError.value(orgId, 'orgId');
    if (operationId != null && !RegExp(r'^[A-Za-z0-9_-]{16,128}$').hasMatch(operationId)) {
      throw ArgumentError.value(operationId, 'operationId');
    }
    final response = await session.request(
      'POST',
      '/orgs/' + Uri.encodeComponent(orgId) + '/leave',
      body: operationId == null ? null : {'operationId': operationId},
    );
    try {
      return InOneOrganizationPurgeOperation.fromJson(response);
    } on ApiException {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
  }

  Future<List<InOneOrganizationPurgeOperation>> initiatedOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/initiated');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationPurgeOperation>> delegatedOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/delegated');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationPurgeOperation>> pendingOrganizationPurges() async {
    final response = await session.request('GET', '/org-purges/pending');
    final raw = response['operations'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneOrganizationPurgeOperation>.unmodifiable(raw.map((entry) =>
        InOneOrganizationPurgeOperation.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<Map<String, dynamic>> confirmOrganizationPurgeMls(String operationId) async {
    if (operationId.trim().isEmpty) throw ArgumentError.value(operationId, 'operationId');
    return session.request('POST', '/org-purges/' + Uri.encodeComponent(operationId) + '/mls-complete');
  }

  /// Call only after this device has completed its own scoped local purge.
  Future<void> acknowledgeOrganizationPurge(String operationId) async {
    if (operationId.trim().isEmpty) throw ArgumentError.value(operationId, 'operationId');
    await session.request('POST', '/org-purges/' + Uri.encodeComponent(operationId) + '/ack');
  }
  Future<InOneOrganizationSettings> organizationSettings(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/settings',
    );
    final raw = response['settings'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrganizationSettings.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<InOneOrganizationSettings> updateOrganizationSetting(
    String orgId, {
    required String field,
    required Object? value,
  }) async {
    final valid = switch (field) {
      'maxGroupMembers' => value == null || value is int && value >= 2,
      'channelsEnabled' => value is bool,
      'fileQuotaBytes' => value == null || value is int && value >= 1,
      _ => false,
    };
    if (!valid) throw ArgumentError('Invalid organization setting value');
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/settings',
      body: {'field': field, 'value': value},
    );
    final raw = response['settings'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrganizationSettings.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<List<InOneOrganizationAdminAction>> organizationAdminLog(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/admin-log',
    );
    final raw = response['actions'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationAdminAction>.unmodifiable(raw.map((entry) =>
        InOneOrganizationAdminAction.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<List<InOneOrganizationLink>> organizationLinks(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/links',
    );
    final raw = response['links'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationLink>.unmodifiable(raw.map((entry) =>
        InOneOrganizationLink.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<void> proposeOrganizationLink(String orgId, String targetOrgId) async {
    final target = targetOrgId.trim();
    if (target.isEmpty || target == orgId) {
      throw ArgumentError.value(targetOrgId, 'targetOrgId');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/links',
      body: {'targetOrgId': target},
    );
    if (response['status'] != 'proposed' || response['linkId'] is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> actOnOrganizationLink(
    String orgId,
    String linkId,
    String action,
  ) async {
    if (!const {'accept', 'revoke'}.contains(action)) {
      throw ArgumentError.value(action, 'action');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/links/${Uri.encodeComponent(linkId)}/$action',
    );
    final expected = action == 'accept' ? 'active' : 'revoked';
    if (response['status'] != expected) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<List<InOneOrganizationSettingLogEntry>> organizationSettingsLog(String orgId) async {
    final response = await session.request(
      'GET', '/orgs/${Uri.encodeComponent(orgId)}/settings/log',
    );
    final raw = response['log'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneOrganizationSettingLogEntry>.unmodifiable(raw.map((entry) =>
        InOneOrganizationSettingLogEntry.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  Future<void> addOrganizationMember(
    String orgId, {
    required String userId,
    String role = 'member',
  }) async {
    if (userId.trim().isEmpty || !const {'owner', 'admin', 'member'}.contains(role)) {
      throw ArgumentError('A valid user ID and organization role are required');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/members',
      body: {'userId': userId.trim(), 'role': role},
    );
    if (response['userId'] != userId.trim() || response['role'] != role) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> updateOrganizationMemberRole(
    String orgId,
    String userId,
    String role,
  ) async {
    if (!const {'owner', 'admin', 'member'}.contains(role)) {
      throw ArgumentError.value(role, 'role');
    }
    final response = await session.request(
      'POST',
      '/orgs/${Uri.encodeComponent(orgId)}/members/${Uri.encodeComponent(userId)}/role',
      body: {'role': role},
    );
    if (response['userId'] != userId || response['role'] != role) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<List<InOneDevice>> myDevices() async =>
      InOneDeviceList.fromJson(await session.request('GET', '/devices/mine')).devices;

  Future<void> revokeDevice(String deviceId) async {
    if (deviceId.trim().isEmpty) {
      throw ArgumentError.value(deviceId, 'deviceId');
    }
    final response = await session.request(
      'DELETE', '/devices/${Uri.encodeComponent(deviceId)}',
    );
    if (response['ok'] != true) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }
  /// Returns the validated room-list DTO for the authenticated account.
  Future<InOneRoomList> myRooms() async =>
      InOneRoomList.fromJson(await session.request('GET', '/rooms/mine'));
  /// Searches only public rooms; the backend enforces the 2–50 character range.
  Future<List<InOnePublicRoom>> searchPublicRooms(String query) async {
    final normalized = query.trim();
    if (normalized.length < 2 || normalized.length > 50) {
      throw ArgumentError.value(query, 'query', 'Search must contain 2 to 50 characters');
    }
    final response = await session.request(
      'GET', '/rooms/search?q=${Uri.encodeQueryComponent(normalized)}',
    );
    return InOnePublicRoomSearch.fromJson(response).rooms;
  }

  /// Joins an open public room or creates a join request for approval-only rooms.
  Future<String> joinPublicRoom(String roomId) async {
    final response = await session.request(
      'POST', '/rooms/${Uri.encodeComponent(roomId)}/join',
    );
    final status = response['status'];
    if (status != 'joined' && status != 'requested') {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return status as String;
  }
  
  Future<InOneRoomDetails> roomDetails(String roomId) async =>
      InOneRoomDetails.fromJson(await session.request(
        'GET', '/rooms/${Uri.encodeComponent(roomId)}/members',
      ));

  Future<void> updateRoomSettings(
    String roomId, {
    String? name,
    String? visibility,
    String? joinPolicy,
  }) async {
    final body = <String, dynamic>{};
    if (name != null) {
      final normalized = name.trim();
      if (normalized.isEmpty || normalized.length > 100) {
        throw ArgumentError.value(name, 'name', 'Room name must contain 1 to 100 characters');
      }
      body['name'] = normalized;
    }
    if (visibility != null) {
      if (!const {'public', 'private'}.contains(visibility)) {
        throw ArgumentError.value(visibility, 'visibility');
      }
      body['visibility'] = visibility;
    }
    if (joinPolicy != null) {
      if (!const {'open', 'approval'}.contains(joinPolicy)) {
        throw ArgumentError.value(joinPolicy, 'joinPolicy');
      }
      body['joinPolicy'] = joinPolicy;
    }
    if (body.isEmpty) throw ArgumentError('At least one room setting must change');
    await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/settings',
      body: body,
    );
  }
  /// Owner-only capability update. The server remains authoritative for membership and ownership.
  Future<List<String>> updateRoomMemberCapabilities(
    String roomId, {
    required String userId,
    required List<String> capabilities,
  }) async {
    const allowed = {
      'invite_members',
      'remove_members',
      'send_messages',
      'send_stickers_gifs',
      'forward_messages',
      'edit_own_messages',
      'delete_own_messages',
      'delete_any_messages',
      'edit_group_name',
      'edit_group_appearance',
      'edit_group_settings',
    };
    if (userId.trim().isEmpty ||
        capabilities.any((capability) => !allowed.contains(capability))) {
      throw ArgumentError('Invalid room member capability update');
    }
    final normalized = capabilities.toSet().toList()..sort();
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/capabilities',
      body: {'userId': userId, 'capabilities': normalized},
    );
    final raw = response['capabilities'];
    if (raw is! List || raw.any((value) => value is! String || !allowed.contains(value))) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<String>.unmodifiable(raw.cast<String>());
  }

  /// Owner-only room role update. The server rejects owner-role changes.
  Future<void> updateRoomMemberRole(
    String roomId, {
    required String userId,
    required String role,
  }) async {
    if (userId.trim().isEmpty || !const {'admin', 'member'}.contains(role)) {
      throw ArgumentError('Invalid room member role update');
    }
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/roles',
      body: {'userId': userId, 'role': role},
    );
    if (response['ok'] != true) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  /// Requests are readable only to members with invite_members.
  Future<List<InOneRoomJoinRequest>> roomJoinRequests(String roomId) async {
    final response = await session.request(
      'GET', '/rooms/${Uri.encodeComponent(roomId)}/requests',
    );
    final raw = response['requests'];
    if (raw is! List || raw.any((entry) => entry is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return List<InOneRoomJoinRequest>.unmodifiable(raw.map((entry) =>
      InOneRoomJoinRequest.fromJson(Map<String, dynamic>.from(entry as Map))));
  }

  /// Rejecting a request does not change MLS membership or epoch.
  Future<void> rejectRoomJoinRequest(String roomId, String userId) async {
    if (userId.trim().isEmpty) throw ArgumentError.value(userId, 'userId');
    final response = await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/requests/${Uri.encodeComponent(userId)}/reject',
    );
    if (response['status'] != 'rejected') {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
  }

  Future<void> markRoomRead(String roomId, String upToEventId) async {
    final prefix = String.fromCharCode(36);
    final sequence = upToEventId.startsWith(prefix) && upToEventId.length > 1
        ? int.tryParse(upToEventId.substring(1))
        : null;
    if (sequence == null || sequence < 0) {
      throw ArgumentError.value(upToEventId, 'upToEventId', 'Expected a server event ID');
    }
    await session.request(
      'POST',
      '/rooms/${Uri.encodeComponent(roomId)}/read',
      body: {'upTo': upToEventId},
    );
  }

  Future<Map<String, dynamic>> loginApprovals() =>
      session.request('GET', '/approvals');
  Future<Map<String, dynamic>> organizationRequests() =>
      session.request('GET', '/org-requests');
  Future<Map<String, dynamic>> organizationRequest(String requestId) =>
      session.request('GET', '/org-requests/${Uri.encodeComponent(requestId)}');
  Future<http.Response> downloadOrganizationRequestDocument(
    String requestId,
    String documentId,
  ) =>
      session.download(
        '/org-requests/${Uri.encodeComponent(requestId)}/documents/${Uri.encodeComponent(documentId)}',
      );
  Future<Map<String, dynamic>> decideOrganizationRequest(
    String requestId, {
    required String decision,
  }) =>
      session.request(
        'POST',
        '/org-requests/${Uri.encodeComponent(requestId)}/decision',
        body: {'decision': decision},
      );
  Future<Map<String, dynamic>> publicConfig() =>
      session.request('GET', '/config/public', authenticated: false);

  Future<Map<String, dynamic>> get(
    String path, {
    bool authenticated = true,
  }) =>
      session.request('GET', path, authenticated: authenticated);
}
