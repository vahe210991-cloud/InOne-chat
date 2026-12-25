import '../network/api_exception.dart';
import '../session/inone_session.dart';

class InOneProviderAdminProvider {
  const InOneProviderAdminProvider({
    required this.provider,
    required this.clientIds,
    required this.clientIdsByPlatform,
    required this.status,
    required this.enabled,
    required this.savedAt,
    required this.validatedAt,
    required this.validationResult,
    required this.validationScope,
    required this.keyId,
  });

  final String provider;
  final List<String> clientIds;
  final Map<String, List<String>> clientIdsByPlatform;
  final String status;
  final bool enabled;
  final int savedAt;
  final int? validatedAt;
  final String? validationResult;
  final String? validationScope;
  final String? keyId;

  factory InOneProviderAdminProvider.fromJson(Map<String, dynamic> json) {
    final provider = json['provider'];
    final ids = json['clientIds'];
    final rawPlatformIds = json['clientIdsByPlatform'];
    final status = json['status'];
    final enabled = json['enabled'];
    final savedAt = json['savedAt'];
    if (!const {'google', 'apple'}.contains(provider) ||
        ids is! List || ids.any((id) => id is! String) ||
        status is! String || enabled is! bool || savedAt is! int ||
        (rawPlatformIds != null && (rawPlatformIds is! Map || rawPlatformIds.entries.any((entry) =>
          !(const {'android', 'ios', 'server'}.contains(entry.key)) || entry.value is! List ||
          (entry.value as List).any((id) => id is! String))))) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProviderAdminProvider(
      provider: provider as String,
      clientIds: List<String>.unmodifiable(ids.cast<String>()),
      clientIdsByPlatform: rawPlatformIds is Map
          ? Map<String, List<String>>.unmodifiable(rawPlatformIds.map((key, value) => MapEntry(key as String, List<String>.unmodifiable((value as List).cast<String>()))))
          : Map<String, List<String>>.unmodifiable({'android': List<String>.unmodifiable(ids.cast<String>()), 'ios': List<String>.unmodifiable(ids.cast<String>())}),
      status: status,
      enabled: enabled,
      savedAt: savedAt,
      validatedAt: json['validatedAt'] is int ? json['validatedAt'] as int : null,
      validationResult: json['validationResult'] as String?,
      validationScope: json['validationScope'] as String?,
      keyId: json['keyId'] as String?,
    );
  }
}

class InOneProviderAdminOverview {
  const InOneProviderAdminOverview({
    required this.providers,
    required this.encryptionReady,
    required this.nativeCallbacksReady,
    required this.testStubEnabled,
  });

  final List<InOneProviderAdminProvider> providers;
  final bool encryptionReady;
  final bool nativeCallbacksReady;
  final bool testStubEnabled;

  factory InOneProviderAdminOverview.fromJson(Map<String, dynamic> json) {
    final raw = json['providers'];
    if (raw is! List || raw.any((item) => item is! Map) ||
        json['encryptionReady'] is! bool || json['nativeCallbacksReady'] is! bool || json['testStubEnabled'] is! bool) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProviderAdminOverview(
      providers: List<InOneProviderAdminProvider>.unmodifiable(raw.map((item) =>
          InOneProviderAdminProvider.fromJson(Map<String, dynamic>.from(item as Map)))),
      encryptionReady: json['encryptionReady'] as bool,
      nativeCallbacksReady: json['nativeCallbacksReady'] as bool,
      testStubEnabled: json['testStubEnabled'] as bool,
    );
  }
}

class InOneProviderAdminAuditEvent {
  const InOneProviderAdminAuditEvent({
    required this.actor,
    required this.action,
    required this.outcome,
    required this.detail,
    required this.at,
  });

  final String actor;
  final String action;
  final String outcome;
  final String detail;
  final int at;

  factory InOneProviderAdminAuditEvent.fromJson(Map<String, dynamic> json) {
    if (json['actor'] is! String || json['action'] is! String ||
        json['outcome'] is! String || json['detail'] is! String || json['at'] is! int) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProviderAdminAuditEvent(
      actor: json['actor'] as String,
      action: json['action'] as String,
      outcome: json['outcome'] as String,
      detail: json['detail'] as String,
      at: json['at'] as int,
    );
  }
}

/// Typed, session-authenticated client for PA-04/PA-05.
/// Secret fields are passed only in the request body and are never cached here.
class InOneProviderAdminRepository {
  const InOneProviderAdminRepository(this.session);

  final InOneSession session;

  Future<InOneProviderAdminOverview> overview() async =>
      InOneProviderAdminOverview.fromJson(await session.request('GET', '/platform/providers'));

  Future<InOneProviderAdminProvider?> provider(String provider) async {
    _checkProvider(provider);
    final response = await session.request('GET', '/platform/providers/$provider');
    final raw = response['provider'];
    if (raw == null) return null;
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProviderAdminProvider.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<InOneProviderAdminProvider> save({
    required String provider,
    required Map<String, List<String>> clientIdsByPlatform,
    required Map<String, String> secrets,
    String? password,
    String? stepupToken,
  }) async {
    _checkProvider(provider);
    final response = await session.request('PUT', '/platform/providers/$provider', body: {
      'clientIdsByPlatform': clientIdsByPlatform,
      'secrets': secrets,
      if (password != null && password.isNotEmpty) 'password': password,
      if (stepupToken != null && stepupToken.isNotEmpty) 'stepupToken': stepupToken,
    });
    final raw = response['provider'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProviderAdminProvider.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<Map<String, dynamic>> validate({
    required String provider,
    String? password,
    String? stepupToken,
  }) async {
    _checkProvider(provider);
    return session.request('POST', '/platform/providers/$provider/validate', body: {
      if (password != null && password.isNotEmpty) 'password': password,
      if (stepupToken != null && stepupToken.isNotEmpty) 'stepupToken': stepupToken,
    });
  }

  Future<InOneProviderAdminProvider> disable({
    required String provider,
    String? password,
    String? stepupToken,
  }) async {
    _checkProvider(provider);
    final response = await session.request('POST', '/platform/providers/$provider/disable', body: {
      if (password != null && password.isNotEmpty) 'password': password,
      if (stepupToken != null && stepupToken.isNotEmpty) 'stepupToken': stepupToken,
    });
    final raw = response['provider'];
    if (raw is! Map) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneProviderAdminProvider.fromJson(Map<String, dynamic>.from(raw));
  }

  Future<List<InOneProviderAdminAuditEvent>> audit(String provider) async {
    _checkProvider(provider);
    final response = await session.request('GET', '/platform/providers/$provider/audit');
    final raw = response['events'];
    if (raw is! List || raw.any((item) => item is! Map)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return List<InOneProviderAdminAuditEvent>.unmodifiable(raw.map((item) =>
        InOneProviderAdminAuditEvent.fromJson(Map<String, dynamic>.from(item as Map))));
  }

  Future<void> startEmailStepUp() async {
    await session.request('POST', '/stepup/email/start', body: {'action': 'manage-platform-providers'});
  }

  Future<String> confirmEmailStepUp(String code) async {
    final response = await session.request('POST', '/stepup/email/confirm', body: {
      'action': 'manage-platform-providers',
      'code': code,
    });
    final token = response['stepupToken'];
    if (token is! String || token.isEmpty) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return token;
  }

  void _checkProvider(String provider) {
    if (!const {'google', 'apple'}.contains(provider)) {
      throw ArgumentError.value(provider, 'provider');
    }
  }
}
