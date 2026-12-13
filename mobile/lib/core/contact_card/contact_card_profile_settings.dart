import 'package:inone_contact_card/inone_contact_card.dart';

Map<String, Object?> _object(Object? value, String name) {
  if (value is Map && value.keys.every((key) => key is String)) {
    return <String, Object?>{for (final entry in value.entries) entry.key as String: entry.value};
  }
  throw FormatException('$name must be an object');
}

String _requiredText(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is! String || value.isEmpty) throw FormatException('$key is missing');
  return value;
}

bool _requiredBool(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value is! bool) throw FormatException('$key must be boolean');
  return value;
}

T? _enumByName<T extends Enum>(List<T> values, Object? name) {
  for (final value in values) {
    if (value.name == name) return value;
  }
  return null;
}

DateTime? _optionalDate(Map<String, Object?> json, String key) {
  final raw = _optionalText(json, key);
  if (raw == null) return null;
  final value = DateTime.tryParse(raw);
  if (value == null) throw FormatException('$key must be an ISO date-time');
  return value;
}

String? _optionalText(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value == null) return null;
  if (value is! String) throw FormatException('$key must be text');
  return value;
}

DateTime _requiredDate(Map<String, Object?> json, String key) {
  final value = DateTime.tryParse(_requiredText(json, key));
  if (value == null) throw FormatException('$key must be an ISO date-time');
  return value;
}

enum ContactCardMethodType { phone, email, website, telegram, address }
enum ContactCardMethodLabel { work, general, personal }

class ContactCardProfileSettings {
  const ContactCardProfileSettings({
    required this.publicId,
    required this.subjectRef,
    required this.shareDisplayName,
    required this.shareInoneId,
    required this.shareHeadline,
    required this.shareOrganizationName,
    required this.shareDescription,
    required this.updatedAt,
    this.headline,
    this.organizationName,
    this.description,
  });

  final String publicId;
  final String subjectRef;
  final bool shareDisplayName;
  final bool shareInoneId;
  final String? headline;
  final bool shareHeadline;
  final String? organizationName;
  final bool shareOrganizationName;
  final String? description;
  final bool shareDescription;
  final DateTime updatedAt;

  factory ContactCardProfileSettings.fromJson(Object? value) {
    final json = _object(value, 'profile settings');
    return ContactCardProfileSettings(
      publicId: _requiredText(json, 'publicId'),
      subjectRef: _requiredText(json, 'subjectRef'),
      shareDisplayName: _requiredBool(json, 'shareDisplayName'),
      shareInoneId: _requiredBool(json, 'shareInoneId'),
      headline: _optionalText(json, 'headline'),
      shareHeadline: _requiredBool(json, 'shareHeadline'),
      organizationName: _optionalText(json, 'organizationName'),
      shareOrganizationName: _requiredBool(json, 'shareOrganizationName'),
      description: _optionalText(json, 'description'),
      shareDescription: _requiredBool(json, 'shareDescription'),
      updatedAt: _requiredDate(json, 'updatedAt'),
    );
  }
}

class ContactCardOrganizationSettings {
  const ContactCardOrganizationSettings({
    required this.publicId,
    required this.subjectRef,
    required this.isPublished,
    required this.updatedAt,
    this.headline,
    this.description,
    this.publishedAt,
  });

  final String publicId;
  final String subjectRef;
  final String? headline;
  final String? description;
  final bool isPublished;
  final DateTime? publishedAt;
  final DateTime updatedAt;

  factory ContactCardOrganizationSettings.fromJson(Object? value) {
    final json = _object(value, 'organization settings');
    final published = _optionalDate(json, 'publishedAt');
    return ContactCardOrganizationSettings(
      publicId: _requiredText(json, 'publicId'),
      subjectRef: _requiredText(json, 'subjectRef'),
      headline: _optionalText(json, 'headline'),
      description: _optionalText(json, 'description'),
      isPublished: _requiredBool(json, 'isPublished'),
      publishedAt: published,
      updatedAt: _requiredDate(json, 'updatedAt'),
    );
  }
}

class ContactCardMethodSettings {
  const ContactCardMethodSettings({
    required this.id,
    required this.type,
    required this.value,
    required this.isPublished,
    required this.sortOrder,
    required this.updatedAt,
    this.label,
  });

  final String id;
  final ContactCardMethodType type;
  final String value;
  final ContactCardMethodLabel? label;
  final bool isPublished;
  final int sortOrder;
  final DateTime updatedAt;

  factory ContactCardMethodSettings.fromJson(Object? value) {
    final json = _object(value, 'contact method');
    final type = _enumByName(ContactCardMethodType.values, json['type']);
    if (type == null) throw const FormatException('Unknown contact method type');
    final rawLabel = json['label'];
    final label = rawLabel == null
        ? null
        : _enumByName(ContactCardMethodLabel.values, rawLabel);
    if (rawLabel != null && label == null) throw const FormatException('Unknown contact method label');
    final sortOrder = json['sortOrder'];
    if (sortOrder is! int) throw const FormatException('sortOrder must be an integer');
    return ContactCardMethodSettings(
      id: _requiredText(json, 'id'),
      type: type,
      value: _requiredText(json, 'value'),
      label: label,
      isPublished: _requiredBool(json, 'isPublished'),
      sortOrder: sortOrder,
      updatedAt: _requiredDate(json, 'updatedAt'),
    );
  }
}

class ContactCardSettingsFailure implements Exception {
  const ContactCardSettingsFailure(this.statusCode, this.code);
  final int statusCode;
  final String code;

  @override
  String toString() => 'ContactCardSettingsFailure($statusCode, $code)';
}

abstract interface class ContactCardProfileSettingsRepository {
  Future<ContactCardProfileSettings> getMySettings();
  Future<ContactCardProfileSettings> updateMySettings(Map<String, Object?> patch);
  Future<List<ContactCardMethodSettings>> listMyMethods();
  Future<ContactCardMethodSettings> createMyMethod(Map<String, Object?> method);
  Future<ContactCardMethodSettings> updateMyMethod(String methodId, Map<String, Object?> method);
  Future<void> deleteMyMethod(String methodId);
  Future<ContactCardOrganizationSettings> getOrganizationSettings(String organizationId);
  Future<ContactCardOrganizationSettings> updateOrganizationSettings(String organizationId, Map<String, Object?> patch);
  Future<List<ContactCardMethodSettings>> listOrganizationMethods(String organizationId);
  Future<ContactCardMethodSettings> createOrganizationMethod(String organizationId, Map<String, Object?> method);
  Future<ContactCardMethodSettings> updateOrganizationMethod(String organizationId, String methodId, Map<String, Object?> method);
  Future<void> deleteOrganizationMethod(String organizationId, String methodId);
}

class AppContactCardProfileSettingsRepository implements ContactCardProfileSettingsRepository {
  AppContactCardProfileSettingsRepository(this._transport);
  final ContactCardTransport _transport;

  Future<ContactCardResponse> _send(String method, String path, {Object? body}) =>
      _transport.send(ContactCardRequest(method: method, path: path, jsonBody: body));

  Future<Map<String, Object?>> _sendObject(String method, String path, {Object? body}) async {
    final response = await _send(method, path, body: body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final error = response.json is Map ? (response.json as Map)['error'] : null;
      throw ContactCardSettingsFailure(response.statusCode, error is String ? error : 'REQUEST_FAILED');
    }
    return _object(response.json, 'response');
  }

  Future<List<ContactCardMethodSettings>> _sendMethods(String method, String path, {Object? body}) async {
    final json = await _sendObject(method, path, body: body);
    final data = json['data'];
    if (data is! List) throw const FormatException('data must be an array');
    return List<ContactCardMethodSettings>.unmodifiable(
      data.map(ContactCardMethodSettings.fromJson),
    );
  }

  Map<String, Object?> _methodBody(Map<String, Object?> method) {
    const allowed = {'type', 'label', 'value', 'isPublished', 'sortOrder'};
    if (method.keys.any((key) => !allowed.contains(key))) {
      throw ArgumentError('Unknown contact method field');
    }
    return Map<String, Object?>.unmodifiable(method);
  }

  String _segment(String value) {
    if (value.isEmpty || value.length > 128) throw ArgumentError.value(value, 'id');
    return Uri.encodeComponent(value);
  }

  @override
  Future<ContactCardProfileSettings> getMySettings() async =>
      ContactCardProfileSettings.fromJson(await _sendObject('GET', '/contact-cards/me/settings'));

  @override
  Future<ContactCardProfileSettings> updateMySettings(Map<String, Object?> patch) async =>
      ContactCardProfileSettings.fromJson(await _sendObject('PATCH', '/contact-cards/me/settings', body: patch));

  @override
  Future<List<ContactCardMethodSettings>> listMyMethods() =>
      _sendMethods('GET', '/contact-cards/me/methods');

  @override
  Future<ContactCardMethodSettings> createMyMethod(Map<String, Object?> method) async =>
      ContactCardMethodSettings.fromJson(await _sendObject('POST', '/contact-cards/me/methods', body: _methodBody(method)));

  @override
  Future<ContactCardMethodSettings> updateMyMethod(String methodId, Map<String, Object?> method) async =>
      ContactCardMethodSettings.fromJson(await _sendObject('PUT', '/contact-cards/me/methods/${_segment(methodId)}', body: _methodBody(method)));

  @override
  Future<void> deleteMyMethod(String methodId) async {
    final response = await _send('DELETE', '/contact-cards/me/methods/${_segment(methodId)}');
    if (response.statusCode != 204) {
      final error = response.json is Map ? (response.json as Map)['error'] : null;
      throw ContactCardSettingsFailure(response.statusCode, error is String ? error : 'REQUEST_FAILED');
    }
  }

  @override
  Future<ContactCardOrganizationSettings> getOrganizationSettings(String organizationId) async =>
      ContactCardOrganizationSettings.fromJson(await _sendObject('GET', '/contact-cards/organizations/${_segment(organizationId)}/settings'));

  @override
  Future<ContactCardOrganizationSettings> updateOrganizationSettings(String organizationId, Map<String, Object?> patch) async =>
      ContactCardOrganizationSettings.fromJson(await _sendObject('PATCH', '/contact-cards/organizations/${_segment(organizationId)}/settings', body: patch));

  @override
  Future<List<ContactCardMethodSettings>> listOrganizationMethods(String organizationId) =>
      _sendMethods('GET', '/contact-cards/organizations/${_segment(organizationId)}/methods');

  @override
  Future<ContactCardMethodSettings> createOrganizationMethod(String organizationId, Map<String, Object?> method) async =>
      ContactCardMethodSettings.fromJson(await _sendObject('POST', '/contact-cards/organizations/${_segment(organizationId)}/methods', body: _methodBody(method)));

  @override
  Future<ContactCardMethodSettings> updateOrganizationMethod(String organizationId, String methodId, Map<String, Object?> method) async =>
      ContactCardMethodSettings.fromJson(await _sendObject('PUT', '/contact-cards/organizations/${_segment(organizationId)}/methods/${_segment(methodId)}', body: _methodBody(method)));

  @override
  Future<void> deleteOrganizationMethod(String organizationId, String methodId) async {
    final response = await _send('DELETE', '/contact-cards/organizations/${_segment(organizationId)}/methods/${_segment(methodId)}');
    if (response.statusCode != 204) {
      final error = response.json is Map ? (response.json as Map)['error'] : null;
      throw ContactCardSettingsFailure(response.statusCode, error is String ? error : 'REQUEST_FAILED');
    }
  }
}
