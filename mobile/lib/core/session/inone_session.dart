import 'dart:async';
import 'dart:convert';
import 'dart:io' show Platform;
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import '../mls/mls_session_bridge.dart';
import '../network/api_client.dart';
import '../network/api_exception.dart';

/// Owns the authenticated app session. Before MLS adoption, Flutter owns the
/// refresh pair in memory. After adoption, Rust is the only refresh-token owner.
class InOneSession extends ChangeNotifier {
  InOneSession({
    required this.baseUrl,
    http.Client? httpClient,
    Future<String?> Function()? readDeviceId,
    Future<void> Function(String)? writeDeviceId,
    MlsSessionBridge? nativeMlsBridge,
    Future<String?> Function()? readMlsUserId,
    Future<void> Function(String)? writeMlsUserId,
    Future<void> Function()? deleteMlsUserId,
    Future<String?> Function()? readLocale,
    Future<void> Function(String)? writeLocale,
    Future<String?> Function()? readLocaleSyncPending,
    Future<void> Function(bool)? writeLocaleSyncPending,
    Future<String?> Function()? readPendingNativePurge,
    Future<void> Function(String)? writePendingNativePurge,
    Future<void> Function()? deletePendingNativePurge,
  })  : _httpClient = httpClient,
        _nativeMlsBridge = nativeMlsBridge,
        _readDeviceId = readDeviceId ?? (() => _storage.read(key: _deviceIdKey)),
        _writeDeviceId = writeDeviceId ??
            ((value) => _storage.write(key: _deviceIdKey, value: value)),
        _readMlsUserId = readMlsUserId ?? (() => _storage.read(key: _mlsUserIdKey)),
        _writeMlsUserId = writeMlsUserId ??
            ((value) => _storage.write(key: _mlsUserIdKey, value: value)),
        _deleteMlsUserId = deleteMlsUserId ??
            (() => _storage.delete(key: _mlsUserIdKey)),
        _readLocale = readLocale ?? (() => _storage.read(key: _localeKey)),
        _writeLocale = writeLocale ??
            ((value) => _storage.write(key: _localeKey, value: value)),
        _readLocaleSyncPending = readLocaleSyncPending ??
            (() => _storage.read(key: _localePendingKey)),
        _writeLocaleSyncPending = writeLocaleSyncPending ??
            ((value) => _storage.write(key: _localePendingKey, value: value ? 'true' : 'false')),
        _readPendingNativePurge = readPendingNativePurge ??
            (() => _storage.read(key: _pendingNativePurgeKey)),
        _writePendingNativePurge = writePendingNativePurge ??
            ((value) => _storage.write(key: _pendingNativePurgeKey, value: value)),
        _deletePendingNativePurge = deletePendingNativePurge ??
            (() => _storage.delete(key: _pendingNativePurgeKey));

  static const _deviceIdKey = 'inone.device_id';
  static const _mlsUserIdKey = 'inone.mls_user_id';
  static const _localeKey = 'inone.app_locale';
  static const _localePendingKey = 'inone.app_locale_pending';
  static const _pendingNativePurgeKey = 'inone.native_purge_pending.v1';
  static const _cleanupKeyRegistrationKey = 'inone.org_purge_cleanup_key.v1';
  static const _storage = FlutterSecureStorage();
  static final _secureRandom = Random.secure();

  final String baseUrl;
  final http.Client? _httpClient;
  final MlsSessionBridge? _nativeMlsBridge;
  final Future<String?> Function() _readDeviceId;
  final Future<void> Function(String) _writeDeviceId;
  final Future<String?> Function() _readMlsUserId;
  final Future<void> Function(String) _writeMlsUserId;
  final Future<void> Function() _deleteMlsUserId;
  final Future<String?> Function() _readLocale;
  final Future<void> Function(String) _writeLocale;
  final Future<String?> Function() _readLocaleSyncPending;
  final Future<void> Function(bool) _writeLocaleSyncPending;
  final Future<String?> Function() _readPendingNativePurge;
  final Future<void> Function(String) _writePendingNativePurge;
  final Future<void> Function() _deletePendingNativePurge;

  String? _accessToken;
  String? _refreshToken;
  String? _deviceId;
  String? _userId;
  String? _savedMlsUserId;
  String? _registrationToken;
  String? _providerRegistrationTicket;
  String _locale = 'hy';
  bool _localeSyncPending = false;
  bool _localeSyncInFlight = false;
  Future<void>? _initializing;
  Future<void>? _adoptionInFlight;
  Future<Map<String, dynamic>>? _loginInFlight;
  Future<void>? _logoutInFlight;
  bool _loggingOut = false;
  Future<void>? _refreshInFlight;
  Future<String>? _nativeRefreshInFlight;
  Completer<void>? _handoffGate;
  MlsSessionBridge? _mlsBridge;

  late final ApiClient _client = ApiClient(
    baseUrl: baseUrl,
    accessTokenProvider: () => _accessToken,
    httpClient: _httpClient,
  );

  String get locale => _locale;
  String? get deviceId => _deviceId;
  String? get userId => _userId;
  bool get isAuthenticated => _accessToken != null && _accessToken!.isNotEmpty;
  bool get isConfigured => baseUrl.trim().isNotEmpty;
  bool get hasNativeMlsSession => _mlsBridge != null;
  String? _mlsError;
  String? get mlsError => _mlsError;
  String? _cleanupKeyEnrollmentError;
  String? get cleanupKeyEnrollmentError => _cleanupKeyEnrollmentError;

  Future<void> initialize() {
    if (_loggingOut) {
      return Future<void>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    if (_deviceId != null) return Future<void>.value();
    final active = _initializing;
    if (active != null) return active;
    final operation = _initializeOnce();
    _initializing = operation;
    return operation.whenComplete(() {
      if (identical(_initializing, operation)) _initializing = null;
    });
  }

  Future<void> _initializeOnce() async {
    if (_deviceId != null) return;
    var id = await _readDeviceId();
    if (id == null || id.isEmpty) {
      // Never mint a replacement device identity while an MLS identity or purge
      // marker still refers to the original device. Doing so could resume or
      // orphan native state under an unrelated device identifier.
      final savedUserId = await _readMlsUserId();
      final pendingPurge = await _readPendingNativePurge();
      if ((savedUserId != null && savedUserId.isNotEmpty) ||
          (pendingPurge != null && pendingPurge.isNotEmpty)) {
        throw StateError(
          'Persisted MLS device identity is missing; refusing to regenerate it before cleanup',
        );
      }
      final bytes = List<int>.generate(32, (_) => _secureRandom.nextInt(256));
      id = base64UrlEncode(bytes).replaceAll('=', '');
      await _writeDeviceId(id);
    }
    _deviceId = id;
    final savedLocale = await _readLocale();
    _localeSyncPending = (await _readLocaleSyncPending()) == 'true';
    if (savedLocale != null && const ['hy', 'ru', 'en'].contains(savedLocale)) {
      _locale = savedLocale;
    }

    try {
      final pendingPurge = await _readPendingNativePurge();
      if (pendingPurge != null && pendingPurge.isNotEmpty) {
        final bridge = _nativeMlsBridge;
        if (bridge == null) {
          throw StateError('Native organization cleanup is pending but the native MLS runtime is unavailable');
        }
        final decoded = jsonDecode(pendingPurge);
        if (decoded is! Map<String, dynamic> ||
            decoded['userId'] is! String ||
            decoded['deviceId'] is! String ||
            (decoded['userId'] as String).isEmpty ||
            decoded['deviceId'] != id) {
          throw StateError('Pending native cleanup identity is invalid or belongs to another device');
        }
        // A revoked identity is never resumed. Complete its durable local purge first;
        // if cleanup fails, keep the marker and block login/session restoration.
        await bridge.purgeLocalSession(
          userId: decoded['userId'] as String,
          deviceId: id,
        );
        await _deleteMlsUserId();
        await _deletePendingNativePurge();
        _savedMlsUserId = null;
        notifyListeners();
        return;
      }
    } catch (_) {
      // initialize() must retry this cleanup on the next call instead of treating
      // the already-read device ID as a completed initialization.
      _deviceId = null;
      rethrow;
    }

    final savedUserId = await _readMlsUserId();
    _savedMlsUserId = savedUserId;
    if (savedUserId != null && savedUserId.isNotEmpty) {
      final bridge = _nativeMlsBridge;
      if (bridge == null) {
        _mlsError = 'Native MLS runtime is unavailable on this platform';
      } else {
        try {
          await bridge.resume(
            baseUrl: baseUrl,
            userId: savedUserId,
            deviceId: id,
          );
          final snapshot = await bridge.accessTokenSnapshot();
          if (snapshot.isEmpty) {
            throw const ApiException(
              code: 'mls_session_missing_access_token',
              statusCode: 502,
              retryable: false,
            );
          }
          _userId = savedUserId;
          _accessToken = snapshot;
          _mlsBridge = bridge;
          _mlsError = null;
        } catch (error) {
          _mlsError = 'Saved MLS session could not be restored: $error';
          final revoked = RegExp(
            r'(?:\b401\b|unauthori[sz]ed|refresh.?token.*revok|session.*revok)',
            caseSensitive: false,
          ).hasMatch(error.toString());
          if (revoked) {
            try {
              final marker = jsonEncode({
                'userId': savedUserId,
                'deviceId': id,
              });
              await _writePendingNativePurge(marker);
              if (await _readPendingNativePurge() != marker) {
                throw StateError('Pending revoked-device cleanup marker could not be verified');
              }
              await bridge.purgeLocalSession(userId: savedUserId, deviceId: id);
              await _deleteMlsUserId();
              await _deletePendingNativePurge();
              _savedMlsUserId = null;
              _mlsError = 'Revoked native session was locally purged';
            } catch (purgeError) {
              _mlsError = 'Revoked-device local cleanup remains pending: $purgeError';
              // Force later initialize/login calls to retry the secure marker before use.
              _deviceId = null;
            }
          }
          try {
            await bridge.close();
          } catch (_) {
            // Keep the original restore error for diagnostics.
          }
        }
      }
    }
    notifyListeners();
    if (isAuthenticated) await _syncLocaleAfterAuthentication();
  }

  Future<Map<String, dynamic>> login({
    required String email,
    required String password,
  }) {
    if (_loggingOut) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _loginInFlight;
    if (active != null) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'login_in_progress',
        statusCode: 409,
        retryable: false,
      ));
    }
    final operation = _loginOnce(email: email, password: password);
    _loginInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_loginInFlight, operation)) _loginInFlight = null;
    });
  }

  /// Obtains the one-use nonce that must be passed into the native provider SDK
  /// before it creates an ID token. The exact returned value is later verified by
  /// the backend against the signed token's nonce claim.
  Future<String> issueProviderNonce() async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    await initialize();
    final nonceResponse = await _client.post(
      '/auth/nonce',
      authenticated: false,
      body: const <String, dynamic>{},
    );
    final nonce = nonceResponse['nonce'];
    if (nonce is! String || nonce.isEmpty || nonce.length > 256) {
      throw const ApiException(code: 'invalid_provider_nonce', statusCode: 502, retryable: false);
    }
    return nonce;
  }

  /// Reads public provider client IDs from the server-managed PA-05 configuration.
  /// Only enabled and metadata-validated providers are returned by the backend.
  /// No OAuth client secret or signing key is ever sent to this client.
  Future<Map<String, List<String>>?> providerClientIds(String provider) async {
    if (!const {'google', 'apple'}.contains(provider)) {
      throw ArgumentError.value(provider, 'provider');
    }
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    await initialize();
    final response = await _client.get(
      '/auth/provider/config',
      authenticated: false,
    );
    final providers = response['providers'];
    if (providers is! List) {
      throw const ApiException(code: 'invalid_provider_config', statusCode: 502, retryable: false);
    }
    for (final item in providers) {
      if (item is! Map || item['provider'] != provider) continue;
      final raw = item['clientIdsByPlatform'];
      if (raw is! Map) {
        throw const ApiException(code: 'invalid_provider_config', statusCode: 502, retryable: false);
      }
      final result = <String, List<String>>{};
      for (final platform in const ['android', 'ios', 'server']) {
        if (platform == 'server' && raw[platform] == null) continue;
        final ids = raw[platform];
        if (ids is! List || ids.isEmpty || ids.any((id) => id is! String || id.isEmpty)) {
          throw const ApiException(code: 'invalid_provider_config', statusCode: 502, retryable: false);
        }
        result[platform] = List<String>.unmodifiable(ids.cast<String>());
      }
      return Map<String, List<String>>.unmodifiable(result);
    }
    return null;
  }

  /// Verifies a native Google/Apple ID token using the same server nonce that
  /// was supplied to the SDK before authentication. Never mint the nonce here,
  /// after the token has already been created.
  /// Provider ID tokens and registration tickets remain in this session only.
  Future<Map<String, dynamic>> verifyProviderIdentity({
    required String provider,
    required String idToken,
    required String nonce,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (!const {'google', 'apple'}.contains(provider) ||
        idToken.trim().isEmpty ||
        idToken.length > 16 * 1024 ||
        nonce.trim().isEmpty ||
        nonce.length > 256) {
      throw ArgumentError('Invalid provider identity response');
    }
    _providerRegistrationTicket = null;
    await initialize();
    final verified = await _client.post(
      '/auth/provider/verify',
      authenticated: false,
      body: {'provider': provider, 'idToken': idToken, 'nonce': nonce},
    );
    final status = verified['status'];
    if (status == 'linked') {
      final userId = verified['userId'];
      final proof = verified['proof'];
      if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
        throw const ApiException(code: 'invalid_provider_proof', statusCode: 502, retryable: false);
      }
      await _loginWithProviderProof(userId: userId, proof: proof);
      return {'status': 'linked', 'userId': userId};
    }
    if (status == 'new') {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      final ticket = verified['ticket'];
      final email = verified['email'];
      final relay = verified['relay'];
      if (ticket is! String || ticket.isEmpty || email is! String || email.isEmpty || relay is! bool) {
        throw const ApiException(code: 'invalid_provider_registration_ticket', statusCode: 502, retryable: false);
      }
      _providerRegistrationTicket = ticket;
      return {'status': 'registration_required', 'email': email, 'relay': relay};
    }
    throw const ApiException(code: 'invalid_provider_verification_response', statusCode: 502, retryable: false);
  }

  /// Starts the server-mediated Apple Services ID flow for Android.
  /// The app supplies an S256 challenge; only the matching verifier can redeem
  /// the short-lived callback ticket returned through the app deep link.
  Future<String> startAppleAndroidAuthorization({
    required String codeChallenge,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (!RegExp(r'^[A-Za-z0-9_-]{43,44}
  /// This is a TEST_STUB flow, not Google/Apple OAuth; the server owns all identity claims.
  Future<Map<String, dynamic>> verifyProviderTestStub({
    required String provider,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (!const {'google', 'apple'}.contains(provider)) {
      throw ArgumentError('Invalid test provider');
    }
    _providerRegistrationTicket = null;
    await initialize();
    final nonceResponse = await _client.post(
      '/auth/nonce',
      authenticated: false,
      body: const <String, dynamic>{},
    );
    final nonce = nonceResponse['nonce'];
    if (nonce is! String || nonce.isEmpty || nonce.length > 256) {
      throw const ApiException(code: 'invalid_provider_nonce', statusCode: 502, retryable: false);
    }
    final verified = await _client.post(
      '/auth/provider/test-stub',
      authenticated: false,
      body: {'provider': provider, 'nonce': nonce},
    );
    if (verified['mode'] != 'TEST_STUB' ||
        verified['warning'] is! String ||
        (verified['warning'] as String).isEmpty) {
      throw const ApiException(code: 'invalid_provider_test_stub_response', statusCode: 502, retryable: false);
    }
    final warning = verified['warning'] as String;
    final status = verified['status'];
    if (status == 'linked') {
      final userId = verified['userId'];
      final proof = verified['proof'];
      if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
        throw const ApiException(code: 'invalid_provider_proof', statusCode: 502, retryable: false);
      }
      await _loginWithProviderProof(userId: userId, proof: proof);
      return {'status': 'linked', 'userId': userId, 'mode': 'TEST_STUB', 'warning': warning};
    }
    if (status == 'new') {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      final ticket = verified['ticket'];
      final email = verified['email'];
      final relay = verified['relay'];
      if (ticket is! String || ticket.isEmpty || email is! String ||
          !email.endsWith('@test.invalid') || relay is! bool) {
        throw const ApiException(code: 'invalid_provider_registration_ticket', statusCode: 502, retryable: false);
      }
      _providerRegistrationTicket = ticket;
      return {
        'status': 'registration_required',
        'email': email,
        'relay': relay,
        'mode': 'TEST_STUB',
        'warning': warning,
      };
    }
    throw const ApiException(code: 'invalid_provider_test_stub_response', statusCode: 502, retryable: false);
  }

  /// Discards an unsubmitted provider registration ticket when the user backs out.
  void cancelPendingProviderRegistration() {
    _providerRegistrationTicket = null;
  }

  /// Completes the one-use provider registration ticket, then creates the
  /// authenticated session with the returned one-use provider proof.
  Future<Map<String, dynamic>> registerProviderAccount({required String nickname}) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    final ticket = _providerRegistrationTicket;
    if (ticket == null || ticket.isEmpty) {
      throw const ApiException(code: 'provider_registration_required', statusCode: 409, retryable: false);
    }
    final registered = await _client.post(
      '/register/provider',
      authenticated: false,
      body: {'ticket': ticket, 'nickname': nickname.trim(), 'locale': _locale},
    );
    final userId = registered['userId'];
    final proof = registered['proof'];
    if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
      throw const ApiException(code: 'invalid_provider_registration_response', statusCode: 502, retryable: false);
    }
    _providerRegistrationTicket = null;
    await _loginWithProviderProof(userId: userId, proof: proof);
    return {
      'status': 'registered',
      'userId': userId,
      'nickname': registered['nickname'],
      'verificationLevel': registered['verificationLevel'],
    };
  }

  Future<Map<String, dynamic>> _loginWithProviderProof({
    required String userId,
    required String proof,
  }) {
    if (_loggingOut) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _loginInFlight;
    if (active != null) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'login_in_progress',
        statusCode: 409,
        retryable: false,
      ));
    }
    final operation = _loginOnce(
      email: '',
      password: '',
      userId: userId,
      providerProof: proof,
    );
    _loginInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_loginInFlight, operation)) _loginInFlight = null;
    });
  }

  Future<Map<String, dynamic>> _loginOnce({
    required String email,
    required String password,
    String? userId,
    String? providerProof,
  }) async {
    await initialize();
    final platform = Platform.isIOS
        ? 'ios'
        : Platform.isAndroid
            ? 'android'
            : 'unknown';
    final result = await _client.post(
      '/login',
      authenticated: false,
      body: {
        if (email.trim().isNotEmpty) 'email': email.trim(),
        if (password.isNotEmpty) 'password': password,
        if (userId != null) 'userId': userId,
        if (providerProof != null) 'proof': providerProof,
        'deviceId': _deviceId,
        'label': 'InOne Flutter test client',
        'platform': platform,
        if (_localeSyncPending) 'locale': _locale,
      },
    );
    final safeResult = Map<String, dynamic>.from(result)
      ..remove('token')
      ..remove('refreshToken')
      ..remove('code')
      ..remove('pollSecret')
      ..remove('approvalId');
    _acceptSession(result);
    // The login endpoint applies a pending local language choice before it can queue
    // identity-check or new-device security mail. Clear the pending marker only when
    // the server actually issued an authenticated session.
    if (_localeSyncPending && isAuthenticated) {
      await _writeLocaleSyncPending(false);
      _localeSyncPending = false;
    }
    // Do not return or display access/refresh tokens or device-approval
    // secrets to callers such as the API test panel.
    result['token'] = null;
    result['refreshToken'] = null;
    result['code'] = null;
    result['pollSecret'] = null;
    result['approvalId'] = null;
    final native = _nativeMlsBridge;
    if (native != null) {
      try {
        await adoptMlsSession(native);
      } catch (error) {
        _mlsError = 'MLS runtime could not be opened: $error';
        notifyListeners();
        // A mobile login is not usable until Rust has accepted ownership of
        // the refresh token. Never continue with Dart-side token rotation.
        rethrow;
      }
    }
    // Password login is the step-up proof for enrolling the dedicated
    // revoked-device cleanup key. Enrollment failure must not undo login.
    if (password.isNotEmpty) {
      try {
        await _enrollCleanupSigningKey(password);
      } catch (error) {
        _cleanupKeyEnrollmentError =
            'Revoked-device cleanup key enrollment is pending: $error';
        notifyListeners();
      }
    }
    await _syncLocaleAfterAuthentication();
    return safeResult;
  }

  /// Returns a cleanup key ID only when its local account/device binding matches.
  Future<String?> cleanupSigningKeyIdForCurrentDevice() async {
    final expectedUserId = _savedMlsUserId ?? _userId;
    final expectedDeviceId = _deviceId;
    if (expectedUserId == null || expectedDeviceId == null) return null;

    final raw = await _storage.read(key: _cleanupKeyRegistrationKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic> ||
          decoded['userId'] != expectedUserId ||
          decoded['deviceId'] != expectedDeviceId) {
        return null;
      }
      final keyId = decoded['keyId'];
      if (keyId is! String ||
          !RegExp(r'^[A-Za-z0-9_-]{32,128}$').hasMatch(keyId)) {
        return null;
      }
      return keyId;
    } on FormatException {
      return null;
    }
  }

  Future<void> _enrollCleanupSigningKey(String password) async {
    final bridge = _mlsBridge;
    final userId = _userId;
    final deviceId = _deviceId;
    if (bridge == null || userId == null || deviceId == null || password.isEmpty) {
      return;
    }

    final publicKeyJson = await bridge.cleanupSigningPublicKeyJson();
    final decoded = jsonDecode(publicKeyJson);
    if (decoded is! Map<String, dynamic> ||
        decoded['kty'] != 'EC' ||
        decoded['crv'] != 'P-256' ||
        decoded['x'] is! String ||
        decoded['y'] is! String ||
        decoded.containsKey('d')) {
      throw StateError('Native cleanup signing key is not a public P-256 JWK');
    }

    final result = await _client.post(
      '/devices/cleanup-signing-key',
      body: {'publicKey': decoded, 'password': password},
    );
    final keyId = result['keyId'];
    if (keyId is! String ||
        !RegExp(r'^[A-Za-z0-9_-]{32,128}$').hasMatch(keyId)) {
      throw StateError('Server returned an invalid cleanup key identifier');
    }

    final registration = jsonEncode({
      'userId': userId,
      'deviceId': deviceId,
      'keyId': keyId,
    });
    await _storage.write(key: _cleanupKeyRegistrationKey, value: registration);
    if (await _storage.read(key: _cleanupKeyRegistrationKey) != registration) {
      throw StateError('Cleanup key registration marker could not be verified');
    }
    _cleanupKeyEnrollmentError = null;
  }

  Future<void> setLocale(String locale) async {
    if (!const ['hy', 'ru', 'en'].contains(locale)) {
      throw ArgumentError.value(locale, 'locale', 'Supported locales: hy, ru, en');
    }
    await initialize();
    // Serialize a language change after an in-flight login so its security emails
    // use the locale selected when that login request was sent, then persist the
    // newer choice for subsequent account events.
    final activeLogin = _loginInFlight;
    if (activeLogin != null) await activeLogin;
    if (isAuthenticated) {
      final result = await request('PATCH', '/profile/locale', body: {'locale': locale});
      if (result['locale'] != locale) {
        throw const ApiException(code: 'locale_update_failed', statusCode: 502, retryable: true);
      }
      await _writeLocale(locale);
      await _writeLocaleSyncPending(false);
      _localeSyncPending = false;
    } else {
      await _writeLocale(locale);
      await _writeLocaleSyncPending(true);
      _localeSyncPending = true;
    }
    _locale = locale;
    notifyListeners();
  }

  Future<void> _syncLocaleAfterAuthentication() async {
    if (!isAuthenticated || _localeSyncInFlight) return;
    _localeSyncInFlight = true;
    try {
      if (_localeSyncPending) {
        final updated = await request('PATCH', '/profile/locale', body: {'locale': _locale});
        if (updated['locale'] != _locale) {
          throw const ApiException(code: 'locale_update_failed', statusCode: 502, retryable: true);
        }
        await _writeLocaleSyncPending(false);
        _localeSyncPending = false;
      } else {
        final profile = await request('GET', '/profile');
        final saved = profile['locale'];
        if (saved is String && const ['hy', 'ru', 'en'].contains(saved)) {
          _locale = saved;
          await _writeLocale(saved);
          notifyListeners();
        }
      }
    } catch (_) {
      // A pending language change must be synchronized before authenticated actions
      // can trigger account emails. Keep the pending marker and fail closed.
      if (_localeSyncPending) rethrow;
      // A profile read failure does not invalidate an otherwise established session.
    } finally {
      _localeSyncInFlight = false;
    }
  }

  Future<Map<String, dynamic>> startEmailRegistration(String email) async {
    await initialize();
    _registrationToken = null;
    return _client.post(
      '/register/email',
      authenticated: false,
      body: {'email': email.trim(), 'locale': _locale},
    );
  }

  Future<Map<String, dynamic>> startRecovery({required String email}) async {
    await initialize();
    return request(
      'POST',
      '/recovery/start',
      authenticated: false,
      body: {'email': email.trim(), 'locale': _locale},
    );
  }

  /// Confirms the one-time recovery link after an explicit user tap in the app.
  /// The GET preview endpoint never mutates recovery state.
  Future<Map<String, dynamic>> confirmRecoveryLink({
    required String userId,
    required String token,
  }) async {
    final normalizedUserId = userId.trim();
    if (normalizedUserId.isEmpty || normalizedUserId.length > 256 ||
        token.isEmpty || token.length > 1024) {
      throw const ApiException(
        code: 'invalid_recovery_link',
        statusCode: 400,
        retryable: false,
      );
    }
    return _client.post(
      '/recovery/confirm',
      authenticated: false,
      body: {'user': normalizedUserId, 'token': token},
    );
  }

  Future<Map<String, dynamic>> cancelRecoveryByCode({
    required String email,
    required String code,
  }) async {
    await initialize();
    return request(
      'POST',
      '/recovery/cancel-by-code',
      authenticated: false,
      body: {'email': email.trim(), 'code': code.trim(), 'locale': _locale},
    );
  }

  Future<Map<String, dynamic>> completeRecovery({
    String email = '',
    String? userId,
    required String code,
    required String newPassword,
    String? pin,
  }) async {
    await initialize();
    final normalizedEmail = email.trim();
    final normalizedUserId = userId?.trim() ?? '';
    if (normalizedEmail.isEmpty && normalizedUserId.isEmpty) {
      throw const ApiException(
        code: 'recovery_identity_required',
        statusCode: 400,
        retryable: false,
      );
    }
    return request(
      'POST',
      '/recovery/complete',
      authenticated: false,
      body: {
        if (normalizedUserId.isNotEmpty)
          'userId': normalizedUserId
        else
          'email': normalizedEmail,
        'code': code.trim(),
        'newPassword': newPassword,
        if (pin != null && pin.isNotEmpty) 'pin': pin,
        'locale': _locale,
      },
    );
  }

  Future<Map<String, dynamic>> confirmEmailRegistration({
    required String email,
    required String code,
  }) async {
    final result = await _client.post(
      '/register/email/confirm',
      authenticated: false,
      body: {'email': email.trim(), 'code': code.trim()},
    );
    final token = result['registrationToken'];
    if (token is! String || token.isEmpty) {
      _registrationToken = null;
      throw const ApiException(
        code: 'invalid_registration_confirmation',
        statusCode: 502,
        retryable: false,
      );
    }
    // The one-time registration ticket is host-only and never returned to WebView.
    _registrationToken = token;
    return const <String, dynamic>{'ok': true};
  }

  Future<Map<String, dynamic>> registerAccount({
    required String email,
    required String password,
    required String nickname,
    String? phone,
  }) async {
    final token = _registrationToken;
    if (token == null || token.isEmpty) {
      throw const ApiException(
        code: 'registration_confirmation_required',
        statusCode: 409,
        retryable: false,
      );
    }
    try {
      final result = await _client.post(
        '/register',
        authenticated: false,
        body: {
          'email': email.trim(),
          'registrationToken': token,
          'password': password,
          'nickname': nickname.trim(),
          if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        },
      );
      _registrationToken = null;
      // Beta 1.0 owner decision D11: successful registration proceeds to an
      // authenticated session. The registration endpoint itself returns no
      // access token, so authenticate through the normal login flow.
      await login(email: email, password: password);
      return <String, dynamic>{
        'ok': true,
        'userId': result['userId'],
        'nickname': result['nickname'],
        'verificationLevel': result['verificationLevel'],
      };
    } catch (_) {
      // A failed registration POST leaves the ticket available for retry. Once
      // the server accepts registration, the ticket is consumed before login.
      rethrow;
    }
  }

  /// Transfers the active session to the persistent OpenMLS client.
  ///
  /// The authenticated profile supplies the canonical user ID. The refresh
  /// token is handed to Rust once and cleared from Dart only after Rust has
  /// accepted the session and returned a valid access-token snapshot.
  Future<void> adoptMlsSession([MlsSessionBridge? bridge]) {
    if (_loggingOut) {
      return Future<void>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _adoptionInFlight;
    if (active != null) return active;
    final operation = _adoptMlsSession(bridge);
    _adoptionInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_adoptionInFlight, operation)) _adoptionInFlight = null;
    });
  }

  Future<void> _adoptMlsSession([MlsSessionBridge? bridge]) async {
    final target = bridge ?? _nativeMlsBridge;
    if (target == null) {
      throw const ApiException(
        code: 'mls_session_bridge_unavailable',
        statusCode: 503,
        retryable: false,
      );
    }
    if (_mlsBridge != null) return;
    if (!isAuthenticated || _refreshToken == null || _deviceId == null) {
      throw const ApiException(
        code: 'session_required_for_mls',
        statusCode: 401,
        retryable: false,
      );
    }

    final gate = Completer<void>();
    _handoffGate = gate;
    var nativeOpened = false;
    try {
      final refreshing = _refreshInFlight;
      if (refreshing != null) await refreshing;

      final profile = await _client.get('/profile');
      final userId = profile['userId'];
      if (userId is! String || userId.trim().isEmpty) {
        throw const ApiException(
          code: 'profile_missing_user_id',
          statusCode: 502,
          retryable: false,
        );
      }

      _savedMlsUserId = userId;
      await _writeMlsUserId(userId);
      await target.open(
        baseUrl: baseUrl,
        userId: userId,
        deviceId: _deviceId!,
        accessToken: _accessToken!,
        refreshToken: _refreshToken!,
      );
      nativeOpened = true;
      // Rust now owns refresh-token rotation. Clear the Dart copy immediately
      // after open succeeds, before requesting the access-token snapshot.
      _mlsBridge = target;
      _refreshToken = null;
      final snapshot = await target.accessTokenSnapshot();
      if (snapshot.isEmpty) {
        throw const ApiException(
          code: 'mls_session_missing_access_token',
          statusCode: 502,
          retryable: false,
        );
      }
      _userId = userId;
      _savedMlsUserId = userId;
      _accessToken = snapshot;
      _mlsError = null;
      notifyListeners();
    } catch (_) {
      if (nativeOpened) {
        try {
          await target.logout();
        } catch (_) {
          // Fall back to the ordinary API logout below if Rust could not confirm it.
          try {
            if (isAuthenticated) await _client.post('/logout');
          } catch (_) {
            // Credentials are still cleared locally below.
          }
        }
      } else {
        try {
          await target.close();
        } catch (_) {
          // Preserve the original handoff error.
        }
        try {
          if (isAuthenticated) await _client.post('/logout');
        } catch (_) {
          // Credentials are still cleared locally below.
        }
      }
      _mlsBridge = null;
      _savedMlsUserId = null;
      try {
        await _deleteMlsUserId();
      } catch (_) {
        // Never keep a resumable identity after an incomplete handoff.
      }
      _clearSession();
      rethrow;
    } finally {
      _handoffGate = null;
      if (!gate.isCompleted) gate.complete();
    }
  }

  Future<http.Response> download(
    String path, {
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(code: 'locale_sync_pending', statusCode: 503, retryable: true);
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.download(path, authenticated: authenticated);
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      if (!authenticated || error.statusCode != 401) rethrow;
      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.download(path, authenticated: true);
      }
      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.download(path, authenticated: true);
    }
  }

  /// Sends a response-preserving request with the same session refresh semantics
  /// as [request]. Feature transports use this when status and headers are part
  /// of their protocol contract.
  Future<ApiHttpResponse> requestRaw(
    String method,
    String path, {
    Map<String, String> query = const <String, String>{},
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(
          code: 'locale_sync_pending',
          statusCode: 503,
          retryable: true,
        );
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;

    Future<ApiHttpResponse> send() => _client.requestRaw(
          method,
          path,
          query: query,
          body: body,
          headers: headers,
          authenticated: authenticated,
        );

    final response = await send();
    if (!authenticated || response.statusCode != 401) return response;
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }

    final native = _mlsBridge;
    if (native != null) {
      final token = await _refreshNativeOrInvalidate(native);
      _accessToken = token;
      notifyListeners();
      return _client.requestRaw(
        method,
        path,
        query: query,
        body: body,
        headers: headers,
        authenticated: true,
      );
    }
    if (_refreshToken == null) return response;
    await _refreshOnce();
    return _client.requestRaw(
      method,
      path,
      query: query,
      body: body,
      headers: headers,
      authenticated: true,
    );
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(
          code: 'locale_sync_pending',
          statusCode: 503,
          retryable: true,
        );
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.request(
        method,
        path,
        body: body,
        authenticated: authenticated,
      );
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(
          code: 'session_logging_out',
          statusCode: 409,
          retryable: false,
        );
      }
      if (!authenticated || error.statusCode != 401) rethrow;

      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.request(method, path, body: body, authenticated: true);
      }

      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.request(method, path, body: body, authenticated: true);
    }
  }

  Future<Map<String, dynamic>> requestWithHeaders(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(code: 'locale_sync_pending', statusCode: 503, retryable: true);
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.request(
        method, path, body: body, authenticated: authenticated, extraHeaders: headers,
      );
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      if (!authenticated || error.statusCode != 401) rethrow;
      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.request(method, path, body: body, authenticated: true, extraHeaders: headers);
      }
      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.request(method, path, body: body, authenticated: true, extraHeaders: headers);
    }
  }

  Future<String> _refreshNativeOrInvalidate(MlsSessionBridge bridge) async {
    try {
      final token = await _refreshNativeOnce(bridge);
      if (token.isEmpty) {
        await _invalidateNativeSession(bridge);
        throw const ApiException(
          code: 'mls_session_missing_access_token',
          statusCode: 502,
          retryable: false,
        );
      }
      return token;
    } catch (error) {
      final revoked = RegExp(
        r'(?:\b401\b|unauthori[sz]ed|refresh.?token.*revok|session.*revok)',
        caseSensitive: false,
      ).hasMatch(error.toString());
      if (revoked) await _invalidateNativeSession(bridge);
      rethrow;
    }
  }

  Future<void> _invalidateNativeSession(MlsSessionBridge bridge) async {
    final userId = _savedMlsUserId ?? _userId;
    final deviceId = _deviceId;
    var purgeCompleted = userId == null;

    // A saved MLS identity without its original device locator is not a completed
    // purge. Keep the identity intact, close the rejected runtime, and fail closed.
    // initialize() must not generate a replacement device ID while this identity exists.
    if (userId != null && (deviceId == null || deviceId.isEmpty)) {
      try {
        await bridge.close();
      } catch (_) {}
      _mlsBridge = null;
      _savedMlsUserId = userId;
      _deviceId = null;
      _clearSession();
      throw StateError(
        'Native MLS cleanup requires the persisted device identity; refusing to discard the saved identity',
      );
    }

    // Persist the exact account/device cleanup target before invoking destructive native
    // operations. A failed purge is retried before any future session can be restored.
    if (userId != null && deviceId != null) {
      try {
        final marker = jsonEncode({
          'userId': userId,
          'deviceId': deviceId,
        });
        await _writePendingNativePurge(marker);
        if (await _readPendingNativePurge() != marker) {
          throw StateError('Pending revoked-device cleanup marker could not be verified');
        }
      } catch (_) {
        // If secure storage is temporarily unavailable, do not keep using the rejected
        // native session. Retain the saved identity so a rejected restore can retry purge.
        try {
          await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _savedMlsUserId = userId;
        _clearSession();
        _deviceId = null;
        rethrow;
      }
    }

    try {
      await bridge.logout();
    } catch (_) {
      // Continue with the explicit local purge even if remote logout failed.
    }
    try {
      if (userId != null && deviceId != null) {
        await bridge.purgeLocalSession(userId: userId, deviceId: deviceId);
        purgeCompleted = true;
      }
    } catch (error) {
      _mlsError = 'Revoked-device local cleanup is pending and will be retried: $error';
    } finally {
      try {
        await bridge.close();
      } catch (_) {
        // Preserve the original unauthorized refresh failure.
      }
      _mlsBridge = null;
      if (purgeCompleted) {
        _savedMlsUserId = null;
        try {
          await _deleteMlsUserId();
          await _deletePendingNativePurge();
        } catch (_) {
          // A completed purge is safe, but an undeleted marker must be retried before
          // initialize() can short-circuit on the in-memory device ID.
          _deviceId = null;
        }
      } else {
        // Keep the rejected identity only as a local cleanup locator. Force
        // initialize() to re-read the durable marker before any later login.
        _savedMlsUserId = userId;
        _deviceId = null;
      }
      _clearSession();
    }
  }

  Future<String> _refreshNativeOnce(MlsSessionBridge bridge) {
    final active = _nativeRefreshInFlight;
    if (active != null) return active;
    final operation = bridge.refreshSession();
    _nativeRefreshInFlight = operation;
    return operation.whenComplete(() => _nativeRefreshInFlight = null);
  }

  Future<void> _refreshOnce() {
    final active = _refreshInFlight;
    if (active != null) return active;
    final operation = _rotateRefreshToken();
    _refreshInFlight = operation;
    return operation.whenComplete(() => _refreshInFlight = null);
  }

  Future<void> _rotateRefreshToken() async {
    final current = _refreshToken;
    if (current == null || current.isEmpty) {
      _clearSession();
      throw const ApiException(
        code: 'session_expired',
        statusCode: 401,
        retryable: false,
      );
    }
    try {
      final result = await _client.post(
        '/token/refresh',
        authenticated: false,
        body: {'refreshToken': current},
      );
      try {
        _acceptSession(result);
      } finally {
        result['token'] = null;
        result['refreshToken'] = null;
      }
    } on ApiException {
      _clearSession();
      rethrow;
    }
  }

  void _acceptSession(Map<String, dynamic> result) {
    final access = result['token'];
    final refresh = result['refreshToken'];
    if (access is String &&
        access.isNotEmpty &&
        refresh is String &&
        refresh.isNotEmpty) {
      _accessToken = access;
      _refreshToken = refresh;
      notifyListeners();
    }
  }

  /// Returns the durable room recovery state reported by the native MLS client.
  Future<String?> mlsRoomRecoveryStatus(String roomId) async {
    final bridge = _mlsBridge;
    if (bridge == null) return null;
    return bridge.roomRecoveryStatus(roomId);
  }

  /// Synchronizes encrypted room events and processes them through the active native MLS client.
  Future<List<MlsIncomingMessage>> syncMlsMessages() async {
    final bridge = _mlsBridge;
    if (bridge == null) throw StateError('Native MLS session is not open');
    return bridge.sync();
  }

  /// Returns only messages already processed/decrypted by the native MLS client.
  Future<List<MlsIncomingMessage>> mlsMessagesForRoom(String roomId) async {
    final bridge = _mlsBridge;
    if (bridge == null) throw StateError('Native MLS session is not open');
    return bridge.messagesForRoom(roomId);
  }

  /// Reads durable SQLCipher history before acknowledging readable inbox items.
  Future<List<MlsIncomingMessage>> loadMlsRoomHistory(String roomId) async {
    _validateMlsRoomId(roomId);
    final bridge = _requireNativeMlsBridge();
    final messages = await bridge.messagesForRoom(roomId);
    final persistedEventIds = messages.map((message) => message.eventId).toSet();
    final pending = await bridge.pendingIncoming();
    final acceptedEventIds = pending
        .where((message) =>
            message.roomId == roomId &&
            message.isReadable &&
            persistedEventIds.contains(message.eventId))
        .map((message) => message.eventId)
        .toSet()
        .toList(growable: false);
    if (acceptedEventIds.isNotEmpty) {
      await bridge.acknowledgeIncoming(acceptedEventIds);
    }
    return messages;
  }

  /// Returns room IDs from the persistent SQLCipher-backed OpenMLS client.
  Future<List<String>> localMlsRoomIds() =>
      _requireNativeMlsBridge().localRoomIds();

  /// Returns persisted diagnostics for MLS events that could not be decrypted.
  Future<List<MlsUndecryptableEvent>> mlsUndecryptableEvents() async {
    final bridge = _mlsBridge;
    if (bridge == null) return const [];
    return bridge.undecryptable();
  }

  /// Resolves only an adopted persistent Rust bridge; there is no plaintext fallback.
  MlsSessionBridge _requireNativeMlsBridge() {
    final bridge = _mlsBridge;
    if (bridge == null) {
      throw const ApiException(
        code: 'native_mls_session_unavailable',
        statusCode: 503,
        retryable: false,
      );
    }
    return bridge;
  }

  void _validateMlsRoomId(String roomId) {
    if (roomId.trim().isEmpty || roomId.length > 255) {
      throw ArgumentError.value(roomId, 'roomId', 'A valid MLS room ID is required');
    }
  }

  /// Creates the server room and local OpenMLS group through the persistent Rust client.
  Future<void> createMlsRoom(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().createRoom(roomId);
  }

  Future<void> ensureMlsKeyPackages(int target) {
    if (target < 1 || target > 100) {
      throw RangeError.range(target, 1, 100, 'target');
    }
    return _requireNativeMlsBridge().ensureKeyPackages(target);
  }

  Future<void> inviteMlsMember(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().invite(roomId, userId);
  }

  /// Approves a pending join request only after native MLS Commit/Welcome ACK and sync.
  Future<void> approveMlsJoinRequest(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().approveJoinRequest(roomId, userId);
  }

  /// Sends immediately through OpenMLS. For offline-safe UI submission use
  /// enqueueMlsText followed by flushMlsOutbox instead.
  Future<String> sendMlsText(String roomId, String plaintext) {
    _validateMlsRoomId(roomId);
    if (plaintext.trim().isEmpty) {
      throw ArgumentError.value(plaintext, 'plaintext', 'Message text cannot be empty');
    }
    return _requireNativeMlsBridge().sendText(roomId, plaintext);
  }

  /// Durably queues plaintext inside SQLCipher before attempting network delivery.
  Future<String> enqueueMlsText(String roomId, String plaintext) {
    _validateMlsRoomId(roomId);
    if (plaintext.trim().isEmpty) {
      throw ArgumentError.value(plaintext, 'plaintext', 'Message text cannot be empty');
    }
    return _requireNativeMlsBridge().enqueueText(roomId, plaintext);
  }

  Future<String> sendMlsAttachment(
    String roomId,
    String name,
    String mimeType,
    Uint8List plaintext,
    String clientMessageId,
  ) {
    _validateMlsRoomId(roomId);
    if (name.trim().isEmpty || mimeType.trim().isEmpty || plaintext.isEmpty) {
      throw ArgumentError('Attachment name, MIME type and bytes are required');
    }
    final validId = clientMessageId.isNotEmpty &&
        clientMessageId.length <= 60 &&
        clientMessageId.codeUnits.every((unit) =>
            (unit >= 48 && unit <= 57) ||
            (unit >= 65 && unit <= 90) ||
            (unit >= 97 && unit <= 122) ||
            unit == 45 ||
            unit == 95);
    if (!validId) {
      throw ArgumentError.value(
        clientMessageId,
        'clientMessageId',
        'A stable 1-60 character idempotency key is required',
      );
    }
    return _requireNativeMlsBridge().sendAttachmentWithId(
      roomId: roomId,
      name: name,
      mimeType: mimeType,
      plaintext: plaintext,
      clientMessageId: clientMessageId,
    );
  }

  Future<Uint8List> downloadMlsAttachment(String fileId) {
    if (fileId.trim().isEmpty || fileId.length > 128) {
      throw ArgumentError.value(fileId, 'fileId', 'A valid attachment ID is required');
    }
    return _requireNativeMlsBridge().downloadAttachment(fileId);
  }

  Future<List<MlsIncomingMessage>> pendingMlsMessages() =>
      _requireNativeMlsBridge().pendingIncoming();

  Future<List<MlsPendingOutboxItem>> pendingMlsOutbox(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().pendingOutbox(roomId);
  }

  /// Call only after the app has accepted the already SQLCipher-persisted messages.
  Future<void> acknowledgeMlsMessages(List<String> eventIds) {
    if (eventIds.any((id) => id.trim().isEmpty || id.length > 128)) {
      throw ArgumentError.value(eventIds, 'eventIds', 'Invalid MLS event ID');
    }
    return _requireNativeMlsBridge().acknowledgeIncoming(eventIds);
  }

  Future<int> flushMlsOutbox() => _requireNativeMlsBridge().flushOutbox();

  Future<int> mlsOutboxLength() => _requireNativeMlsBridge().outboxLength();

  Future<int?> mlsLocalEpoch(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().localEpoch(roomId);
  }

  Future<List<String>> mlsMembersOf(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().membersOf(roomId);
  }

  /// Removes every device of an account from the MLS room via a native Commit.
  Future<void> removeMlsMember(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().removeMember(roomId, userId);
  }

  /// Persists authenticated server purge tombstones before local deletion.
  /// ACK is sent only after native verification of room rows, databases, sidecars and keys.
  Future<List<String>> stagePendingOrganizationPurges() async {
    return _requireNativeMlsBridge().stagePendingOrganizationPurges();
  }

  Future<List<String>> acknowledgeOrganizationPurges(List<String> operationIds) async {
    return _requireNativeMlsBridge().acknowledgeOrganizationPurges(operationIds);
  }

  Future<List<String>> stageRevokedDeviceOrganizationPurges(String keyId) async {
    return _requireNativeMlsBridge().stageRevokedDeviceOrganizationPurges(keyId);
  }

  Future<List<String>> acknowledgeRevokedDeviceOrganizationPurges(
    List<String> operationIds,
    String keyId,
  ) async {
    return _requireNativeMlsBridge().acknowledgeRevokedDeviceOrganizationPurges(
      operationIds,
      keyId,
    );
  }

  Future<void> revokeMlsDevice(String deviceId) {
    if (deviceId.trim().isEmpty || deviceId.length > 255) {
      throw ArgumentError.value(deviceId, 'deviceId', 'A valid device ID is required');
    }
    return _requireNativeMlsBridge().revokeDevice(deviceId);
  }

  Future<int> removeRevokedMlsDevices() =>
      _requireNativeMlsBridge().removeRevokedDevices();

  /// Returns the quarantined Commit reason for a room epoch, when present.
  Future<String?> mlsQuarantinedCommitReason(String roomId, int epoch) async {
    final bridge = _mlsBridge;
    if (bridge == null) return null;
    return bridge.quarantinedCommitReason(roomId, epoch);
  }

  /// Cancels an invite only when the native client can safely release its claim.
  Future<void> cancelMlsInvite(String roomId, String userId) async {
    final bridge = _mlsBridge;
    if (bridge == null) {
      throw StateError('Native MLS session is not open');
    }
    await bridge.cancelInvite(roomId, userId);
  }

  Future<void> logout() {
    final active = _logoutInFlight;
    if (active != null) return active;
    _loggingOut = true;
    final operation = _logoutOnce();
    _logoutInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_logoutInFlight, operation)) _logoutInFlight = null;
      _loggingOut = false;
    });
  }

  Future<void> _logoutOnce() async {
    _registrationToken = null;
    _providerRegistrationTicket = null;
    final login = _loginInFlight;
    if (login != null) {
      try {
        await login;
      } catch (_) {
        // Continue with local cleanup even if authentication failed.
      }
    }
    final initialization = _initializing;
    if (initialization != null) {
      try {
        await initialization;
      } catch (_) {
        // Continue with local cleanup even if session restoration failed.
      }
    }
    final adoption = _adoptionInFlight;
    if (adoption != null) {
      try {
        await adoption;
      } catch (_) {
        // The handoff may fail; the saved identity is still cleared below.
      }
    }
    final handoff = _handoffGate;
    if (handoff != null) await handoff.future;
    final refresh = _refreshInFlight;
    if (refresh != null) {
      try {
        await refresh;
      } catch (_) {
        // Logout must not be blocked by a failed token rotation.
      }
    }
    final nativeRefresh = _nativeRefreshInFlight;
    if (nativeRefresh != null) {
      try {
        await nativeRefresh;
      } catch (_) {
        // Local native cleanup remains mandatory.
      }
    }

    String? pendingPurge;
    var pendingMarkerReadFailed = false;
    try {
      pendingPurge = await _readPendingNativePurge();
    } catch (_) {
      pendingMarkerReadFailed = true;
    }
    var hasPendingPurge = pendingMarkerReadFailed ||
        (pendingPurge != null && pendingPurge.isNotEmpty);
    var deviceIdForPurge = _deviceId;
    if (hasPendingPurge && (deviceIdForPurge == null || deviceIdForPurge.isEmpty)) {
      try {
        deviceIdForPurge = await _readDeviceId();
        _deviceId = deviceIdForPurge;
      } catch (_) {
        // Keep the marker and fail closed below if the device identity is unavailable.
      }
    }
    String? pendingUserId;
    var pendingIdentityInvalid = false;
    if (pendingPurge != null && pendingPurge.isNotEmpty) {
      try {
        final decoded = jsonDecode(pendingPurge);
        if (decoded is Map<String, dynamic> &&
            decoded['userId'] is String &&
            decoded['deviceId'] == deviceIdForPurge) {
          pendingUserId = decoded['userId'] as String;
        } else {
          pendingIdentityInvalid = true;
        }
      } catch (_) {
        // Keep the marker and fail closed below if no saved identity is available.
      }
    }

    final bridge = _mlsBridge;
    final savedUserId = _savedMlsUserId ?? pendingUserId;
    var pendingPurgeCompleted = !hasPendingPurge && savedUserId == null;

    // A normal logout is destructive too. Persist and verify its exact retry
    // identity before deleting the native database or protected keys.
    if (savedUserId != null &&
        (pendingPurge == null || pendingPurge.isEmpty || pendingMarkerReadFailed)) {
      final deviceId = deviceIdForPurge;
      if (deviceId == null || deviceId.isEmpty) {
        _savedMlsUserId = savedUserId;
        _deviceId = null;
        try {
          if (bridge != null) await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _clearSession();
        throw StateError(
          'Native MLS cleanup requires the persisted device identity; refusing to discard the saved identity',
        );
      }
      final marker = jsonEncode({
        'userId': savedUserId,
        'deviceId': deviceId,
      });
      try {
        await _writePendingNativePurge(marker);
        if (await _readPendingNativePurge() != marker) {
          throw StateError('Pending native cleanup marker could not be verified');
        }
        pendingPurge = marker;
        hasPendingPurge = true;
        pendingMarkerReadFailed = false;
      } catch (_) {
        // Do not destroy native state without a durable retry locator. Retain
        // the saved identity, close the rejected runtime, and clear credentials.
        _savedMlsUserId = savedUserId;
        _deviceId = null;
        try {
          if (bridge != null) await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _clearSession();
        rethrow;
      }
    }
    try {
      if (hasPendingPurge && (savedUserId == null || pendingIdentityInvalid)) {
        throw StateError('Pending revoked-device cleanup has no valid account/device identity');
      }
      if (bridge != null) {
        try {
          await bridge.logout();
        } finally {
          if (savedUserId != null) {
            final deviceId = deviceIdForPurge;
            if (deviceId == null) {
              throw StateError(
                'Native MLS cleanup requires the persisted device identity',
              );
            }
            await bridge.purgeLocalSession(
              userId: savedUserId,
              deviceId: deviceId,
            );
            pendingPurgeCompleted = true;
          }
        }
      } else if (savedUserId != null) {
        final native = _nativeMlsBridge;
        final deviceId = deviceIdForPurge;
        if (native == null || deviceId == null) {
          throw StateError(
            'Native MLS cleanup unavailable; saved identity will not be resumed',
          );
        }
        await native.purgeLocalSession(
          userId: savedUserId,
          deviceId: deviceId,
        );
        pendingPurgeCompleted = true;
      } else if (isAuthenticated) {
        await _client.post('/logout');
      }
    } finally {
      _mlsBridge = null;
      try {
        if (bridge != null) await bridge.close();
      } finally {
        try {
          if (savedUserId != null) {
            if (pendingPurgeCompleted) {
              _savedMlsUserId = null;
              await _deleteMlsUserId();
            } else {
              // Keep the revoked identity as a retry locator. The durable marker
              // blocks restoration until native database/key deletion succeeds.
              _savedMlsUserId = savedUserId;
              _deviceId = null;
            }
          }
          if (hasPendingPurge) {
            if (pendingPurgeCompleted) {
              await _deletePendingNativePurge();
            } else {
              // initialize() must re-read the marker instead of short-circuiting
              // because a device ID was already loaded earlier in this process.
              _deviceId = null;
            }
          }
        } catch (_) {
          if (hasPendingPurge) _deviceId = null;
          rethrow;
        } finally {
          try {
            await _writeLocaleSyncPending(false);
          } catch (_) {
            // Locale preference remains local; logout must still clear credentials.
          }
          _localeSyncPending = false;
          _clearSession();
        }
      }
    }
  }

  void _clearSession() {
    _mlsError = null;
    _accessToken = null;
    _refreshToken = null;
    _userId = null;
    notifyListeners();
  }

  @override
  void dispose() {
    final bridge = _mlsBridge;
    if (bridge != null) unawaited(bridge.close());
    _client.close();
    super.dispose();
  }
}
).hasMatch(codeChallenge)) {
      throw ArgumentError('Invalid Apple PKCE challenge');
    }
    await initialize();
    final response = await _client.post(
      '/auth/provider/apple/start',
      authenticated: false,
      body: {'codeChallenge': codeChallenge},
    );
    final authorizationUrl = response['authorizationUrl'];
    if (authorizationUrl is! String ||
        !authorizationUrl.startsWith('https://appleid.apple.com/auth/authorize?') ||
        authorizationUrl.length > 4096) {
      throw const ApiException(code: 'invalid_apple_authorization_url', statusCode: 502, retryable: false);
    }
    return authorizationUrl;
  }

  /// Redeems the callback ticket only after proving possession of the
  /// in-memory PKCE verifier created before opening the system browser.
  Future<Map<String, dynamic>> completeAppleAndroidAuthorization({
    required String ticket,
    required String codeVerifier,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (ticket.isEmpty ||
        ticket.length > 256 ||
        !RegExp(r'^[A-Za-z0-9_-]{43,128}
  /// This is a TEST_STUB flow, not Google/Apple OAuth; the server owns all identity claims.
  Future<Map<String, dynamic>> verifyProviderTestStub({
    required String provider,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (!const {'google', 'apple'}.contains(provider)) {
      throw ArgumentError('Invalid test provider');
    }
    _providerRegistrationTicket = null;
    await initialize();
    final nonceResponse = await _client.post(
      '/auth/nonce',
      authenticated: false,
      body: const <String, dynamic>{},
    );
    final nonce = nonceResponse['nonce'];
    if (nonce is! String || nonce.isEmpty || nonce.length > 256) {
      throw const ApiException(code: 'invalid_provider_nonce', statusCode: 502, retryable: false);
    }
    final verified = await _client.post(
      '/auth/provider/test-stub',
      authenticated: false,
      body: {'provider': provider, 'nonce': nonce},
    );
    if (verified['mode'] != 'TEST_STUB' ||
        verified['warning'] is! String ||
        (verified['warning'] as String).isEmpty) {
      throw const ApiException(code: 'invalid_provider_test_stub_response', statusCode: 502, retryable: false);
    }
    final warning = verified['warning'] as String;
    final status = verified['status'];
    if (status == 'linked') {
      final userId = verified['userId'];
      final proof = verified['proof'];
      if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
        throw const ApiException(code: 'invalid_provider_proof', statusCode: 502, retryable: false);
      }
      await _loginWithProviderProof(userId: userId, proof: proof);
      return {'status': 'linked', 'userId': userId, 'mode': 'TEST_STUB', 'warning': warning};
    }
    if (status == 'new') {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      final ticket = verified['ticket'];
      final email = verified['email'];
      final relay = verified['relay'];
      if (ticket is! String || ticket.isEmpty || email is! String ||
          !email.endsWith('@test.invalid') || relay is! bool) {
        throw const ApiException(code: 'invalid_provider_registration_ticket', statusCode: 502, retryable: false);
      }
      _providerRegistrationTicket = ticket;
      return {
        'status': 'registration_required',
        'email': email,
        'relay': relay,
        'mode': 'TEST_STUB',
        'warning': warning,
      };
    }
    throw const ApiException(code: 'invalid_provider_test_stub_response', statusCode: 502, retryable: false);
  }

  /// Discards an unsubmitted provider registration ticket when the user backs out.
  void cancelPendingProviderRegistration() {
    _providerRegistrationTicket = null;
  }

  /// Completes the one-use provider registration ticket, then creates the
  /// authenticated session with the returned one-use provider proof.
  Future<Map<String, dynamic>> registerProviderAccount({required String nickname}) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    final ticket = _providerRegistrationTicket;
    if (ticket == null || ticket.isEmpty) {
      throw const ApiException(code: 'provider_registration_required', statusCode: 409, retryable: false);
    }
    final registered = await _client.post(
      '/register/provider',
      authenticated: false,
      body: {'ticket': ticket, 'nickname': nickname.trim(), 'locale': _locale},
    );
    final userId = registered['userId'];
    final proof = registered['proof'];
    if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
      throw const ApiException(code: 'invalid_provider_registration_response', statusCode: 502, retryable: false);
    }
    _providerRegistrationTicket = null;
    await _loginWithProviderProof(userId: userId, proof: proof);
    return {
      'status': 'registered',
      'userId': userId,
      'nickname': registered['nickname'],
      'verificationLevel': registered['verificationLevel'],
    };
  }

  Future<Map<String, dynamic>> _loginWithProviderProof({
    required String userId,
    required String proof,
  }) {
    if (_loggingOut) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _loginInFlight;
    if (active != null) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'login_in_progress',
        statusCode: 409,
        retryable: false,
      ));
    }
    final operation = _loginOnce(
      email: '',
      password: '',
      userId: userId,
      providerProof: proof,
    );
    _loginInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_loginInFlight, operation)) _loginInFlight = null;
    });
  }

  Future<Map<String, dynamic>> _loginOnce({
    required String email,
    required String password,
    String? userId,
    String? providerProof,
  }) async {
    await initialize();
    final platform = Platform.isIOS
        ? 'ios'
        : Platform.isAndroid
            ? 'android'
            : 'unknown';
    final result = await _client.post(
      '/login',
      authenticated: false,
      body: {
        if (email.trim().isNotEmpty) 'email': email.trim(),
        if (password.isNotEmpty) 'password': password,
        if (userId != null) 'userId': userId,
        if (providerProof != null) 'proof': providerProof,
        'deviceId': _deviceId,
        'label': 'InOne Flutter test client',
        'platform': platform,
        if (_localeSyncPending) 'locale': _locale,
      },
    );
    final safeResult = Map<String, dynamic>.from(result)
      ..remove('token')
      ..remove('refreshToken')
      ..remove('code')
      ..remove('pollSecret')
      ..remove('approvalId');
    _acceptSession(result);
    // The login endpoint applies a pending local language choice before it can queue
    // identity-check or new-device security mail. Clear the pending marker only when
    // the server actually issued an authenticated session.
    if (_localeSyncPending && isAuthenticated) {
      await _writeLocaleSyncPending(false);
      _localeSyncPending = false;
    }
    // Do not return or display access/refresh tokens or device-approval
    // secrets to callers such as the API test panel.
    result['token'] = null;
    result['refreshToken'] = null;
    result['code'] = null;
    result['pollSecret'] = null;
    result['approvalId'] = null;
    final native = _nativeMlsBridge;
    if (native != null) {
      try {
        await adoptMlsSession(native);
      } catch (error) {
        _mlsError = 'MLS runtime could not be opened: $error';
        notifyListeners();
        // A mobile login is not usable until Rust has accepted ownership of
        // the refresh token. Never continue with Dart-side token rotation.
        rethrow;
      }
    }
    // Password login is the step-up proof for enrolling the dedicated
    // revoked-device cleanup key. Enrollment failure must not undo login.
    if (password.isNotEmpty) {
      try {
        await _enrollCleanupSigningKey(password);
      } catch (error) {
        _cleanupKeyEnrollmentError =
            'Revoked-device cleanup key enrollment is pending: $error';
        notifyListeners();
      }
    }
    await _syncLocaleAfterAuthentication();
    return safeResult;
  }

  /// Returns a cleanup key ID only when its local account/device binding matches.
  Future<String?> cleanupSigningKeyIdForCurrentDevice() async {
    final expectedUserId = _savedMlsUserId ?? _userId;
    final expectedDeviceId = _deviceId;
    if (expectedUserId == null || expectedDeviceId == null) return null;

    final raw = await _storage.read(key: _cleanupKeyRegistrationKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic> ||
          decoded['userId'] != expectedUserId ||
          decoded['deviceId'] != expectedDeviceId) {
        return null;
      }
      final keyId = decoded['keyId'];
      if (keyId is! String ||
          !RegExp(r'^[A-Za-z0-9_-]{32,128}$').hasMatch(keyId)) {
        return null;
      }
      return keyId;
    } on FormatException {
      return null;
    }
  }

  Future<void> _enrollCleanupSigningKey(String password) async {
    final bridge = _mlsBridge;
    final userId = _userId;
    final deviceId = _deviceId;
    if (bridge == null || userId == null || deviceId == null || password.isEmpty) {
      return;
    }

    final publicKeyJson = await bridge.cleanupSigningPublicKeyJson();
    final decoded = jsonDecode(publicKeyJson);
    if (decoded is! Map<String, dynamic> ||
        decoded['kty'] != 'EC' ||
        decoded['crv'] != 'P-256' ||
        decoded['x'] is! String ||
        decoded['y'] is! String ||
        decoded.containsKey('d')) {
      throw StateError('Native cleanup signing key is not a public P-256 JWK');
    }

    final result = await _client.post(
      '/devices/cleanup-signing-key',
      body: {'publicKey': decoded, 'password': password},
    );
    final keyId = result['keyId'];
    if (keyId is! String ||
        !RegExp(r'^[A-Za-z0-9_-]{32,128}$').hasMatch(keyId)) {
      throw StateError('Server returned an invalid cleanup key identifier');
    }

    final registration = jsonEncode({
      'userId': userId,
      'deviceId': deviceId,
      'keyId': keyId,
    });
    await _storage.write(key: _cleanupKeyRegistrationKey, value: registration);
    if (await _storage.read(key: _cleanupKeyRegistrationKey) != registration) {
      throw StateError('Cleanup key registration marker could not be verified');
    }
    _cleanupKeyEnrollmentError = null;
  }

  Future<void> setLocale(String locale) async {
    if (!const ['hy', 'ru', 'en'].contains(locale)) {
      throw ArgumentError.value(locale, 'locale', 'Supported locales: hy, ru, en');
    }
    await initialize();
    // Serialize a language change after an in-flight login so its security emails
    // use the locale selected when that login request was sent, then persist the
    // newer choice for subsequent account events.
    final activeLogin = _loginInFlight;
    if (activeLogin != null) await activeLogin;
    if (isAuthenticated) {
      final result = await request('PATCH', '/profile/locale', body: {'locale': locale});
      if (result['locale'] != locale) {
        throw const ApiException(code: 'locale_update_failed', statusCode: 502, retryable: true);
      }
      await _writeLocale(locale);
      await _writeLocaleSyncPending(false);
      _localeSyncPending = false;
    } else {
      await _writeLocale(locale);
      await _writeLocaleSyncPending(true);
      _localeSyncPending = true;
    }
    _locale = locale;
    notifyListeners();
  }

  Future<void> _syncLocaleAfterAuthentication() async {
    if (!isAuthenticated || _localeSyncInFlight) return;
    _localeSyncInFlight = true;
    try {
      if (_localeSyncPending) {
        final updated = await request('PATCH', '/profile/locale', body: {'locale': _locale});
        if (updated['locale'] != _locale) {
          throw const ApiException(code: 'locale_update_failed', statusCode: 502, retryable: true);
        }
        await _writeLocaleSyncPending(false);
        _localeSyncPending = false;
      } else {
        final profile = await request('GET', '/profile');
        final saved = profile['locale'];
        if (saved is String && const ['hy', 'ru', 'en'].contains(saved)) {
          _locale = saved;
          await _writeLocale(saved);
          notifyListeners();
        }
      }
    } catch (_) {
      // A pending language change must be synchronized before authenticated actions
      // can trigger account emails. Keep the pending marker and fail closed.
      if (_localeSyncPending) rethrow;
      // A profile read failure does not invalidate an otherwise established session.
    } finally {
      _localeSyncInFlight = false;
    }
  }

  Future<Map<String, dynamic>> startEmailRegistration(String email) async {
    await initialize();
    _registrationToken = null;
    return _client.post(
      '/register/email',
      authenticated: false,
      body: {'email': email.trim(), 'locale': _locale},
    );
  }

  Future<Map<String, dynamic>> startRecovery({required String email}) async {
    await initialize();
    return request(
      'POST',
      '/recovery/start',
      authenticated: false,
      body: {'email': email.trim(), 'locale': _locale},
    );
  }

  /// Confirms the one-time recovery link after an explicit user tap in the app.
  /// The GET preview endpoint never mutates recovery state.
  Future<Map<String, dynamic>> confirmRecoveryLink({
    required String userId,
    required String token,
  }) async {
    final normalizedUserId = userId.trim();
    if (normalizedUserId.isEmpty || normalizedUserId.length > 256 ||
        token.isEmpty || token.length > 1024) {
      throw const ApiException(
        code: 'invalid_recovery_link',
        statusCode: 400,
        retryable: false,
      );
    }
    return _client.post(
      '/recovery/confirm',
      authenticated: false,
      body: {'user': normalizedUserId, 'token': token},
    );
  }

  Future<Map<String, dynamic>> cancelRecoveryByCode({
    required String email,
    required String code,
  }) async {
    await initialize();
    return request(
      'POST',
      '/recovery/cancel-by-code',
      authenticated: false,
      body: {'email': email.trim(), 'code': code.trim(), 'locale': _locale},
    );
  }

  Future<Map<String, dynamic>> completeRecovery({
    String email = '',
    String? userId,
    required String code,
    required String newPassword,
    String? pin,
  }) async {
    await initialize();
    final normalizedEmail = email.trim();
    final normalizedUserId = userId?.trim() ?? '';
    if (normalizedEmail.isEmpty && normalizedUserId.isEmpty) {
      throw const ApiException(
        code: 'recovery_identity_required',
        statusCode: 400,
        retryable: false,
      );
    }
    return request(
      'POST',
      '/recovery/complete',
      authenticated: false,
      body: {
        if (normalizedUserId.isNotEmpty)
          'userId': normalizedUserId
        else
          'email': normalizedEmail,
        'code': code.trim(),
        'newPassword': newPassword,
        if (pin != null && pin.isNotEmpty) 'pin': pin,
        'locale': _locale,
      },
    );
  }

  Future<Map<String, dynamic>> confirmEmailRegistration({
    required String email,
    required String code,
  }) async {
    final result = await _client.post(
      '/register/email/confirm',
      authenticated: false,
      body: {'email': email.trim(), 'code': code.trim()},
    );
    final token = result['registrationToken'];
    if (token is! String || token.isEmpty) {
      _registrationToken = null;
      throw const ApiException(
        code: 'invalid_registration_confirmation',
        statusCode: 502,
        retryable: false,
      );
    }
    // The one-time registration ticket is host-only and never returned to WebView.
    _registrationToken = token;
    return const <String, dynamic>{'ok': true};
  }

  Future<Map<String, dynamic>> registerAccount({
    required String email,
    required String password,
    required String nickname,
    String? phone,
  }) async {
    final token = _registrationToken;
    if (token == null || token.isEmpty) {
      throw const ApiException(
        code: 'registration_confirmation_required',
        statusCode: 409,
        retryable: false,
      );
    }
    try {
      final result = await _client.post(
        '/register',
        authenticated: false,
        body: {
          'email': email.trim(),
          'registrationToken': token,
          'password': password,
          'nickname': nickname.trim(),
          if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        },
      );
      _registrationToken = null;
      // Beta 1.0 owner decision D11: successful registration proceeds to an
      // authenticated session. The registration endpoint itself returns no
      // access token, so authenticate through the normal login flow.
      await login(email: email, password: password);
      return <String, dynamic>{
        'ok': true,
        'userId': result['userId'],
        'nickname': result['nickname'],
        'verificationLevel': result['verificationLevel'],
      };
    } catch (_) {
      // A failed registration POST leaves the ticket available for retry. Once
      // the server accepts registration, the ticket is consumed before login.
      rethrow;
    }
  }

  /// Transfers the active session to the persistent OpenMLS client.
  ///
  /// The authenticated profile supplies the canonical user ID. The refresh
  /// token is handed to Rust once and cleared from Dart only after Rust has
  /// accepted the session and returned a valid access-token snapshot.
  Future<void> adoptMlsSession([MlsSessionBridge? bridge]) {
    if (_loggingOut) {
      return Future<void>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _adoptionInFlight;
    if (active != null) return active;
    final operation = _adoptMlsSession(bridge);
    _adoptionInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_adoptionInFlight, operation)) _adoptionInFlight = null;
    });
  }

  Future<void> _adoptMlsSession([MlsSessionBridge? bridge]) async {
    final target = bridge ?? _nativeMlsBridge;
    if (target == null) {
      throw const ApiException(
        code: 'mls_session_bridge_unavailable',
        statusCode: 503,
        retryable: false,
      );
    }
    if (_mlsBridge != null) return;
    if (!isAuthenticated || _refreshToken == null || _deviceId == null) {
      throw const ApiException(
        code: 'session_required_for_mls',
        statusCode: 401,
        retryable: false,
      );
    }

    final gate = Completer<void>();
    _handoffGate = gate;
    var nativeOpened = false;
    try {
      final refreshing = _refreshInFlight;
      if (refreshing != null) await refreshing;

      final profile = await _client.get('/profile');
      final userId = profile['userId'];
      if (userId is! String || userId.trim().isEmpty) {
        throw const ApiException(
          code: 'profile_missing_user_id',
          statusCode: 502,
          retryable: false,
        );
      }

      _savedMlsUserId = userId;
      await _writeMlsUserId(userId);
      await target.open(
        baseUrl: baseUrl,
        userId: userId,
        deviceId: _deviceId!,
        accessToken: _accessToken!,
        refreshToken: _refreshToken!,
      );
      nativeOpened = true;
      // Rust now owns refresh-token rotation. Clear the Dart copy immediately
      // after open succeeds, before requesting the access-token snapshot.
      _mlsBridge = target;
      _refreshToken = null;
      final snapshot = await target.accessTokenSnapshot();
      if (snapshot.isEmpty) {
        throw const ApiException(
          code: 'mls_session_missing_access_token',
          statusCode: 502,
          retryable: false,
        );
      }
      _userId = userId;
      _savedMlsUserId = userId;
      _accessToken = snapshot;
      _mlsError = null;
      notifyListeners();
    } catch (_) {
      if (nativeOpened) {
        try {
          await target.logout();
        } catch (_) {
          // Fall back to the ordinary API logout below if Rust could not confirm it.
          try {
            if (isAuthenticated) await _client.post('/logout');
          } catch (_) {
            // Credentials are still cleared locally below.
          }
        }
      } else {
        try {
          await target.close();
        } catch (_) {
          // Preserve the original handoff error.
        }
        try {
          if (isAuthenticated) await _client.post('/logout');
        } catch (_) {
          // Credentials are still cleared locally below.
        }
      }
      _mlsBridge = null;
      _savedMlsUserId = null;
      try {
        await _deleteMlsUserId();
      } catch (_) {
        // Never keep a resumable identity after an incomplete handoff.
      }
      _clearSession();
      rethrow;
    } finally {
      _handoffGate = null;
      if (!gate.isCompleted) gate.complete();
    }
  }

  Future<http.Response> download(
    String path, {
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(code: 'locale_sync_pending', statusCode: 503, retryable: true);
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.download(path, authenticated: authenticated);
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      if (!authenticated || error.statusCode != 401) rethrow;
      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.download(path, authenticated: true);
      }
      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.download(path, authenticated: true);
    }
  }

  /// Sends a response-preserving request with the same session refresh semantics
  /// as [request]. Feature transports use this when status and headers are part
  /// of their protocol contract.
  Future<ApiHttpResponse> requestRaw(
    String method,
    String path, {
    Map<String, String> query = const <String, String>{},
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(
          code: 'locale_sync_pending',
          statusCode: 503,
          retryable: true,
        );
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;

    Future<ApiHttpResponse> send() => _client.requestRaw(
          method,
          path,
          query: query,
          body: body,
          headers: headers,
          authenticated: authenticated,
        );

    final response = await send();
    if (!authenticated || response.statusCode != 401) return response;
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }

    final native = _mlsBridge;
    if (native != null) {
      final token = await _refreshNativeOrInvalidate(native);
      _accessToken = token;
      notifyListeners();
      return _client.requestRaw(
        method,
        path,
        query: query,
        body: body,
        headers: headers,
        authenticated: true,
      );
    }
    if (_refreshToken == null) return response;
    await _refreshOnce();
    return _client.requestRaw(
      method,
      path,
      query: query,
      body: body,
      headers: headers,
      authenticated: true,
    );
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(
          code: 'locale_sync_pending',
          statusCode: 503,
          retryable: true,
        );
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.request(
        method,
        path,
        body: body,
        authenticated: authenticated,
      );
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(
          code: 'session_logging_out',
          statusCode: 409,
          retryable: false,
        );
      }
      if (!authenticated || error.statusCode != 401) rethrow;

      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.request(method, path, body: body, authenticated: true);
      }

      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.request(method, path, body: body, authenticated: true);
    }
  }

  Future<Map<String, dynamic>> requestWithHeaders(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(code: 'locale_sync_pending', statusCode: 503, retryable: true);
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.request(
        method, path, body: body, authenticated: authenticated, extraHeaders: headers,
      );
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      if (!authenticated || error.statusCode != 401) rethrow;
      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.request(method, path, body: body, authenticated: true, extraHeaders: headers);
      }
      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.request(method, path, body: body, authenticated: true, extraHeaders: headers);
    }
  }

  Future<String> _refreshNativeOrInvalidate(MlsSessionBridge bridge) async {
    try {
      final token = await _refreshNativeOnce(bridge);
      if (token.isEmpty) {
        await _invalidateNativeSession(bridge);
        throw const ApiException(
          code: 'mls_session_missing_access_token',
          statusCode: 502,
          retryable: false,
        );
      }
      return token;
    } catch (error) {
      final revoked = RegExp(
        r'(?:\b401\b|unauthori[sz]ed|refresh.?token.*revok|session.*revok)',
        caseSensitive: false,
      ).hasMatch(error.toString());
      if (revoked) await _invalidateNativeSession(bridge);
      rethrow;
    }
  }

  Future<void> _invalidateNativeSession(MlsSessionBridge bridge) async {
    final userId = _savedMlsUserId ?? _userId;
    final deviceId = _deviceId;
    var purgeCompleted = userId == null;

    // A saved MLS identity without its original device locator is not a completed
    // purge. Keep the identity intact, close the rejected runtime, and fail closed.
    // initialize() must not generate a replacement device ID while this identity exists.
    if (userId != null && (deviceId == null || deviceId.isEmpty)) {
      try {
        await bridge.close();
      } catch (_) {}
      _mlsBridge = null;
      _savedMlsUserId = userId;
      _deviceId = null;
      _clearSession();
      throw StateError(
        'Native MLS cleanup requires the persisted device identity; refusing to discard the saved identity',
      );
    }

    // Persist the exact account/device cleanup target before invoking destructive native
    // operations. A failed purge is retried before any future session can be restored.
    if (userId != null && deviceId != null) {
      try {
        final marker = jsonEncode({
          'userId': userId,
          'deviceId': deviceId,
        });
        await _writePendingNativePurge(marker);
        if (await _readPendingNativePurge() != marker) {
          throw StateError('Pending revoked-device cleanup marker could not be verified');
        }
      } catch (_) {
        // If secure storage is temporarily unavailable, do not keep using the rejected
        // native session. Retain the saved identity so a rejected restore can retry purge.
        try {
          await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _savedMlsUserId = userId;
        _clearSession();
        _deviceId = null;
        rethrow;
      }
    }

    try {
      await bridge.logout();
    } catch (_) {
      // Continue with the explicit local purge even if remote logout failed.
    }
    try {
      if (userId != null && deviceId != null) {
        await bridge.purgeLocalSession(userId: userId, deviceId: deviceId);
        purgeCompleted = true;
      }
    } catch (error) {
      _mlsError = 'Revoked-device local cleanup is pending and will be retried: $error';
    } finally {
      try {
        await bridge.close();
      } catch (_) {
        // Preserve the original unauthorized refresh failure.
      }
      _mlsBridge = null;
      if (purgeCompleted) {
        _savedMlsUserId = null;
        try {
          await _deleteMlsUserId();
          await _deletePendingNativePurge();
        } catch (_) {
          // A completed purge is safe, but an undeleted marker must be retried before
          // initialize() can short-circuit on the in-memory device ID.
          _deviceId = null;
        }
      } else {
        // Keep the rejected identity only as a local cleanup locator. Force
        // initialize() to re-read the durable marker before any later login.
        _savedMlsUserId = userId;
        _deviceId = null;
      }
      _clearSession();
    }
  }

  Future<String> _refreshNativeOnce(MlsSessionBridge bridge) {
    final active = _nativeRefreshInFlight;
    if (active != null) return active;
    final operation = bridge.refreshSession();
    _nativeRefreshInFlight = operation;
    return operation.whenComplete(() => _nativeRefreshInFlight = null);
  }

  Future<void> _refreshOnce() {
    final active = _refreshInFlight;
    if (active != null) return active;
    final operation = _rotateRefreshToken();
    _refreshInFlight = operation;
    return operation.whenComplete(() => _refreshInFlight = null);
  }

  Future<void> _rotateRefreshToken() async {
    final current = _refreshToken;
    if (current == null || current.isEmpty) {
      _clearSession();
      throw const ApiException(
        code: 'session_expired',
        statusCode: 401,
        retryable: false,
      );
    }
    try {
      final result = await _client.post(
        '/token/refresh',
        authenticated: false,
        body: {'refreshToken': current},
      );
      try {
        _acceptSession(result);
      } finally {
        result['token'] = null;
        result['refreshToken'] = null;
      }
    } on ApiException {
      _clearSession();
      rethrow;
    }
  }

  void _acceptSession(Map<String, dynamic> result) {
    final access = result['token'];
    final refresh = result['refreshToken'];
    if (access is String &&
        access.isNotEmpty &&
        refresh is String &&
        refresh.isNotEmpty) {
      _accessToken = access;
      _refreshToken = refresh;
      notifyListeners();
    }
  }

  /// Returns the durable room recovery state reported by the native MLS client.
  Future<String?> mlsRoomRecoveryStatus(String roomId) async {
    final bridge = _mlsBridge;
    if (bridge == null) return null;
    return bridge.roomRecoveryStatus(roomId);
  }

  /// Synchronizes encrypted room events and processes them through the active native MLS client.
  Future<List<MlsIncomingMessage>> syncMlsMessages() async {
    final bridge = _mlsBridge;
    if (bridge == null) throw StateError('Native MLS session is not open');
    return bridge.sync();
  }

  /// Returns only messages already processed/decrypted by the native MLS client.
  Future<List<MlsIncomingMessage>> mlsMessagesForRoom(String roomId) async {
    final bridge = _mlsBridge;
    if (bridge == null) throw StateError('Native MLS session is not open');
    return bridge.messagesForRoom(roomId);
  }

  /// Reads durable SQLCipher history before acknowledging readable inbox items.
  Future<List<MlsIncomingMessage>> loadMlsRoomHistory(String roomId) async {
    _validateMlsRoomId(roomId);
    final bridge = _requireNativeMlsBridge();
    final messages = await bridge.messagesForRoom(roomId);
    final persistedEventIds = messages.map((message) => message.eventId).toSet();
    final pending = await bridge.pendingIncoming();
    final acceptedEventIds = pending
        .where((message) =>
            message.roomId == roomId &&
            message.isReadable &&
            persistedEventIds.contains(message.eventId))
        .map((message) => message.eventId)
        .toSet()
        .toList(growable: false);
    if (acceptedEventIds.isNotEmpty) {
      await bridge.acknowledgeIncoming(acceptedEventIds);
    }
    return messages;
  }

  /// Returns room IDs from the persistent SQLCipher-backed OpenMLS client.
  Future<List<String>> localMlsRoomIds() =>
      _requireNativeMlsBridge().localRoomIds();

  /// Returns persisted diagnostics for MLS events that could not be decrypted.
  Future<List<MlsUndecryptableEvent>> mlsUndecryptableEvents() async {
    final bridge = _mlsBridge;
    if (bridge == null) return const [];
    return bridge.undecryptable();
  }

  /// Resolves only an adopted persistent Rust bridge; there is no plaintext fallback.
  MlsSessionBridge _requireNativeMlsBridge() {
    final bridge = _mlsBridge;
    if (bridge == null) {
      throw const ApiException(
        code: 'native_mls_session_unavailable',
        statusCode: 503,
        retryable: false,
      );
    }
    return bridge;
  }

  void _validateMlsRoomId(String roomId) {
    if (roomId.trim().isEmpty || roomId.length > 255) {
      throw ArgumentError.value(roomId, 'roomId', 'A valid MLS room ID is required');
    }
  }

  /// Creates the server room and local OpenMLS group through the persistent Rust client.
  Future<void> createMlsRoom(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().createRoom(roomId);
  }

  Future<void> ensureMlsKeyPackages(int target) {
    if (target < 1 || target > 100) {
      throw RangeError.range(target, 1, 100, 'target');
    }
    return _requireNativeMlsBridge().ensureKeyPackages(target);
  }

  Future<void> inviteMlsMember(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().invite(roomId, userId);
  }

  /// Approves a pending join request only after native MLS Commit/Welcome ACK and sync.
  Future<void> approveMlsJoinRequest(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().approveJoinRequest(roomId, userId);
  }

  /// Sends immediately through OpenMLS. For offline-safe UI submission use
  /// enqueueMlsText followed by flushMlsOutbox instead.
  Future<String> sendMlsText(String roomId, String plaintext) {
    _validateMlsRoomId(roomId);
    if (plaintext.trim().isEmpty) {
      throw ArgumentError.value(plaintext, 'plaintext', 'Message text cannot be empty');
    }
    return _requireNativeMlsBridge().sendText(roomId, plaintext);
  }

  /// Durably queues plaintext inside SQLCipher before attempting network delivery.
  Future<String> enqueueMlsText(String roomId, String plaintext) {
    _validateMlsRoomId(roomId);
    if (plaintext.trim().isEmpty) {
      throw ArgumentError.value(plaintext, 'plaintext', 'Message text cannot be empty');
    }
    return _requireNativeMlsBridge().enqueueText(roomId, plaintext);
  }

  Future<String> sendMlsAttachment(
    String roomId,
    String name,
    String mimeType,
    Uint8List plaintext,
    String clientMessageId,
  ) {
    _validateMlsRoomId(roomId);
    if (name.trim().isEmpty || mimeType.trim().isEmpty || plaintext.isEmpty) {
      throw ArgumentError('Attachment name, MIME type and bytes are required');
    }
    final validId = clientMessageId.isNotEmpty &&
        clientMessageId.length <= 60 &&
        clientMessageId.codeUnits.every((unit) =>
            (unit >= 48 && unit <= 57) ||
            (unit >= 65 && unit <= 90) ||
            (unit >= 97 && unit <= 122) ||
            unit == 45 ||
            unit == 95);
    if (!validId) {
      throw ArgumentError.value(
        clientMessageId,
        'clientMessageId',
        'A stable 1-60 character idempotency key is required',
      );
    }
    return _requireNativeMlsBridge().sendAttachmentWithId(
      roomId: roomId,
      name: name,
      mimeType: mimeType,
      plaintext: plaintext,
      clientMessageId: clientMessageId,
    );
  }

  Future<Uint8List> downloadMlsAttachment(String fileId) {
    if (fileId.trim().isEmpty || fileId.length > 128) {
      throw ArgumentError.value(fileId, 'fileId', 'A valid attachment ID is required');
    }
    return _requireNativeMlsBridge().downloadAttachment(fileId);
  }

  Future<List<MlsIncomingMessage>> pendingMlsMessages() =>
      _requireNativeMlsBridge().pendingIncoming();

  Future<List<MlsPendingOutboxItem>> pendingMlsOutbox(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().pendingOutbox(roomId);
  }

  /// Call only after the app has accepted the already SQLCipher-persisted messages.
  Future<void> acknowledgeMlsMessages(List<String> eventIds) {
    if (eventIds.any((id) => id.trim().isEmpty || id.length > 128)) {
      throw ArgumentError.value(eventIds, 'eventIds', 'Invalid MLS event ID');
    }
    return _requireNativeMlsBridge().acknowledgeIncoming(eventIds);
  }

  Future<int> flushMlsOutbox() => _requireNativeMlsBridge().flushOutbox();

  Future<int> mlsOutboxLength() => _requireNativeMlsBridge().outboxLength();

  Future<int?> mlsLocalEpoch(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().localEpoch(roomId);
  }

  Future<List<String>> mlsMembersOf(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().membersOf(roomId);
  }

  /// Removes every device of an account from the MLS room via a native Commit.
  Future<void> removeMlsMember(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().removeMember(roomId, userId);
  }

  /// Persists authenticated server purge tombstones before local deletion.
  /// ACK is sent only after native verification of room rows, databases, sidecars and keys.
  Future<List<String>> stagePendingOrganizationPurges() async {
    return _requireNativeMlsBridge().stagePendingOrganizationPurges();
  }

  Future<List<String>> acknowledgeOrganizationPurges(List<String> operationIds) async {
    return _requireNativeMlsBridge().acknowledgeOrganizationPurges(operationIds);
  }

  Future<List<String>> stageRevokedDeviceOrganizationPurges(String keyId) async {
    return _requireNativeMlsBridge().stageRevokedDeviceOrganizationPurges(keyId);
  }

  Future<List<String>> acknowledgeRevokedDeviceOrganizationPurges(
    List<String> operationIds,
    String keyId,
  ) async {
    return _requireNativeMlsBridge().acknowledgeRevokedDeviceOrganizationPurges(
      operationIds,
      keyId,
    );
  }

  Future<void> revokeMlsDevice(String deviceId) {
    if (deviceId.trim().isEmpty || deviceId.length > 255) {
      throw ArgumentError.value(deviceId, 'deviceId', 'A valid device ID is required');
    }
    return _requireNativeMlsBridge().revokeDevice(deviceId);
  }

  Future<int> removeRevokedMlsDevices() =>
      _requireNativeMlsBridge().removeRevokedDevices();

  /// Returns the quarantined Commit reason for a room epoch, when present.
  Future<String?> mlsQuarantinedCommitReason(String roomId, int epoch) async {
    final bridge = _mlsBridge;
    if (bridge == null) return null;
    return bridge.quarantinedCommitReason(roomId, epoch);
  }

  /// Cancels an invite only when the native client can safely release its claim.
  Future<void> cancelMlsInvite(String roomId, String userId) async {
    final bridge = _mlsBridge;
    if (bridge == null) {
      throw StateError('Native MLS session is not open');
    }
    await bridge.cancelInvite(roomId, userId);
  }

  Future<void> logout() {
    final active = _logoutInFlight;
    if (active != null) return active;
    _loggingOut = true;
    final operation = _logoutOnce();
    _logoutInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_logoutInFlight, operation)) _logoutInFlight = null;
      _loggingOut = false;
    });
  }

  Future<void> _logoutOnce() async {
    _registrationToken = null;
    _providerRegistrationTicket = null;
    final login = _loginInFlight;
    if (login != null) {
      try {
        await login;
      } catch (_) {
        // Continue with local cleanup even if authentication failed.
      }
    }
    final initialization = _initializing;
    if (initialization != null) {
      try {
        await initialization;
      } catch (_) {
        // Continue with local cleanup even if session restoration failed.
      }
    }
    final adoption = _adoptionInFlight;
    if (adoption != null) {
      try {
        await adoption;
      } catch (_) {
        // The handoff may fail; the saved identity is still cleared below.
      }
    }
    final handoff = _handoffGate;
    if (handoff != null) await handoff.future;
    final refresh = _refreshInFlight;
    if (refresh != null) {
      try {
        await refresh;
      } catch (_) {
        // Logout must not be blocked by a failed token rotation.
      }
    }
    final nativeRefresh = _nativeRefreshInFlight;
    if (nativeRefresh != null) {
      try {
        await nativeRefresh;
      } catch (_) {
        // Local native cleanup remains mandatory.
      }
    }

    String? pendingPurge;
    var pendingMarkerReadFailed = false;
    try {
      pendingPurge = await _readPendingNativePurge();
    } catch (_) {
      pendingMarkerReadFailed = true;
    }
    var hasPendingPurge = pendingMarkerReadFailed ||
        (pendingPurge != null && pendingPurge.isNotEmpty);
    var deviceIdForPurge = _deviceId;
    if (hasPendingPurge && (deviceIdForPurge == null || deviceIdForPurge.isEmpty)) {
      try {
        deviceIdForPurge = await _readDeviceId();
        _deviceId = deviceIdForPurge;
      } catch (_) {
        // Keep the marker and fail closed below if the device identity is unavailable.
      }
    }
    String? pendingUserId;
    var pendingIdentityInvalid = false;
    if (pendingPurge != null && pendingPurge.isNotEmpty) {
      try {
        final decoded = jsonDecode(pendingPurge);
        if (decoded is Map<String, dynamic> &&
            decoded['userId'] is String &&
            decoded['deviceId'] == deviceIdForPurge) {
          pendingUserId = decoded['userId'] as String;
        } else {
          pendingIdentityInvalid = true;
        }
      } catch (_) {
        // Keep the marker and fail closed below if no saved identity is available.
      }
    }

    final bridge = _mlsBridge;
    final savedUserId = _savedMlsUserId ?? pendingUserId;
    var pendingPurgeCompleted = !hasPendingPurge && savedUserId == null;

    // A normal logout is destructive too. Persist and verify its exact retry
    // identity before deleting the native database or protected keys.
    if (savedUserId != null &&
        (pendingPurge == null || pendingPurge.isEmpty || pendingMarkerReadFailed)) {
      final deviceId = deviceIdForPurge;
      if (deviceId == null || deviceId.isEmpty) {
        _savedMlsUserId = savedUserId;
        _deviceId = null;
        try {
          if (bridge != null) await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _clearSession();
        throw StateError(
          'Native MLS cleanup requires the persisted device identity; refusing to discard the saved identity',
        );
      }
      final marker = jsonEncode({
        'userId': savedUserId,
        'deviceId': deviceId,
      });
      try {
        await _writePendingNativePurge(marker);
        if (await _readPendingNativePurge() != marker) {
          throw StateError('Pending native cleanup marker could not be verified');
        }
        pendingPurge = marker;
        hasPendingPurge = true;
        pendingMarkerReadFailed = false;
      } catch (_) {
        // Do not destroy native state without a durable retry locator. Retain
        // the saved identity, close the rejected runtime, and clear credentials.
        _savedMlsUserId = savedUserId;
        _deviceId = null;
        try {
          if (bridge != null) await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _clearSession();
        rethrow;
      }
    }
    try {
      if (hasPendingPurge && (savedUserId == null || pendingIdentityInvalid)) {
        throw StateError('Pending revoked-device cleanup has no valid account/device identity');
      }
      if (bridge != null) {
        try {
          await bridge.logout();
        } finally {
          if (savedUserId != null) {
            final deviceId = deviceIdForPurge;
            if (deviceId == null) {
              throw StateError(
                'Native MLS cleanup requires the persisted device identity',
              );
            }
            await bridge.purgeLocalSession(
              userId: savedUserId,
              deviceId: deviceId,
            );
            pendingPurgeCompleted = true;
          }
        }
      } else if (savedUserId != null) {
        final native = _nativeMlsBridge;
        final deviceId = deviceIdForPurge;
        if (native == null || deviceId == null) {
          throw StateError(
            'Native MLS cleanup unavailable; saved identity will not be resumed',
          );
        }
        await native.purgeLocalSession(
          userId: savedUserId,
          deviceId: deviceId,
        );
        pendingPurgeCompleted = true;
      } else if (isAuthenticated) {
        await _client.post('/logout');
      }
    } finally {
      _mlsBridge = null;
      try {
        if (bridge != null) await bridge.close();
      } finally {
        try {
          if (savedUserId != null) {
            if (pendingPurgeCompleted) {
              _savedMlsUserId = null;
              await _deleteMlsUserId();
            } else {
              // Keep the revoked identity as a retry locator. The durable marker
              // blocks restoration until native database/key deletion succeeds.
              _savedMlsUserId = savedUserId;
              _deviceId = null;
            }
          }
          if (hasPendingPurge) {
            if (pendingPurgeCompleted) {
              await _deletePendingNativePurge();
            } else {
              // initialize() must re-read the marker instead of short-circuiting
              // because a device ID was already loaded earlier in this process.
              _deviceId = null;
            }
          }
        } catch (_) {
          if (hasPendingPurge) _deviceId = null;
          rethrow;
        } finally {
          try {
            await _writeLocaleSyncPending(false);
          } catch (_) {
            // Locale preference remains local; logout must still clear credentials.
          }
          _localeSyncPending = false;
          _clearSession();
        }
      }
    }
  }

  void _clearSession() {
    _mlsError = null;
    _accessToken = null;
    _refreshToken = null;
    _userId = null;
    notifyListeners();
  }

  @override
  void dispose() {
    final bridge = _mlsBridge;
    if (bridge != null) unawaited(bridge.close());
    _client.close();
    super.dispose();
  }
}
).hasMatch(codeVerifier)) {
      throw ArgumentError('Invalid Apple callback credentials');
    }
    await initialize();
    final verified = await _client.post(
      '/auth/provider/apple/complete',
      authenticated: false,
      body: {'ticket': ticket, 'codeVerifier': codeVerifier},
    );
    final status = verified['status'];
    if (status == 'linked') {
      final userId = verified['userId'];
      final proof = verified['proof'];
      if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
        throw const ApiException(code: 'invalid_provider_proof', statusCode: 502, retryable: false);
      }
      await _loginWithProviderProof(userId: userId, proof: proof);
      return {'status': 'linked', 'userId': userId};
    }
    if (status == 'new') {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      final registrationTicket = verified['ticket'];
      final email = verified['email'];
      final relay = verified['relay'];
      if (registrationTicket is! String ||
          registrationTicket.isEmpty ||
          email is! String ||
          email.isEmpty ||
          relay is! bool) {
        throw const ApiException(code: 'invalid_provider_registration_ticket', statusCode: 502, retryable: false);
      }
      _providerRegistrationTicket = registrationTicket;
      return {'status': 'registration_required', 'email': email, 'relay': relay};
    }
    throw const ApiException(code: 'invalid_provider_verification_response', statusCode: 502, retryable: false);
  }

  /// Uses the backend's explicitly non-production synthetic provider identity.
  /// This is a TEST_STUB flow, not Google/Apple OAuth; the server owns all identity claims.
  Future<Map<String, dynamic>> verifyProviderTestStub({
    required String provider,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (!const {'google', 'apple'}.contains(provider)) {
      throw ArgumentError('Invalid test provider');
    }
    _providerRegistrationTicket = null;
    await initialize();
    final nonceResponse = await _client.post(
      '/auth/nonce',
      authenticated: false,
      body: const <String, dynamic>{},
    );
    final nonce = nonceResponse['nonce'];
    if (nonce is! String || nonce.isEmpty || nonce.length > 256) {
      throw const ApiException(code: 'invalid_provider_nonce', statusCode: 502, retryable: false);
    }
    final verified = await _client.post(
      '/auth/provider/test-stub',
      authenticated: false,
      body: {'provider': provider, 'nonce': nonce},
    );
    if (verified['mode'] != 'TEST_STUB' ||
        verified['warning'] is! String ||
        (verified['warning'] as String).isEmpty) {
      throw const ApiException(code: 'invalid_provider_test_stub_response', statusCode: 502, retryable: false);
    }
    final warning = verified['warning'] as String;
    final status = verified['status'];
    if (status == 'linked') {
      final userId = verified['userId'];
      final proof = verified['proof'];
      if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
        throw const ApiException(code: 'invalid_provider_proof', statusCode: 502, retryable: false);
      }
      await _loginWithProviderProof(userId: userId, proof: proof);
      return {'status': 'linked', 'userId': userId, 'mode': 'TEST_STUB', 'warning': warning};
    }
    if (status == 'new') {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      final ticket = verified['ticket'];
      final email = verified['email'];
      final relay = verified['relay'];
      if (ticket is! String || ticket.isEmpty || email is! String ||
          !email.endsWith('@test.invalid') || relay is! bool) {
        throw const ApiException(code: 'invalid_provider_registration_ticket', statusCode: 502, retryable: false);
      }
      _providerRegistrationTicket = ticket;
      return {
        'status': 'registration_required',
        'email': email,
        'relay': relay,
        'mode': 'TEST_STUB',
        'warning': warning,
      };
    }
    throw const ApiException(code: 'invalid_provider_test_stub_response', statusCode: 502, retryable: false);
  }

  /// Discards an unsubmitted provider registration ticket when the user backs out.
  void cancelPendingProviderRegistration() {
    _providerRegistrationTicket = null;
  }

  /// Completes the one-use provider registration ticket, then creates the
  /// authenticated session with the returned one-use provider proof.
  Future<Map<String, dynamic>> registerProviderAccount({required String nickname}) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    final ticket = _providerRegistrationTicket;
    if (ticket == null || ticket.isEmpty) {
      throw const ApiException(code: 'provider_registration_required', statusCode: 409, retryable: false);
    }
    final registered = await _client.post(
      '/register/provider',
      authenticated: false,
      body: {'ticket': ticket, 'nickname': nickname.trim(), 'locale': _locale},
    );
    final userId = registered['userId'];
    final proof = registered['proof'];
    if (userId is! String || userId.isEmpty || proof is! String || proof.isEmpty) {
      throw const ApiException(code: 'invalid_provider_registration_response', statusCode: 502, retryable: false);
    }
    _providerRegistrationTicket = null;
    await _loginWithProviderProof(userId: userId, proof: proof);
    return {
      'status': 'registered',
      'userId': userId,
      'nickname': registered['nickname'],
      'verificationLevel': registered['verificationLevel'],
    };
  }

  Future<Map<String, dynamic>> _loginWithProviderProof({
    required String userId,
    required String proof,
  }) {
    if (_loggingOut) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _loginInFlight;
    if (active != null) {
      return Future<Map<String, dynamic>>.error(const ApiException(
        code: 'login_in_progress',
        statusCode: 409,
        retryable: false,
      ));
    }
    final operation = _loginOnce(
      email: '',
      password: '',
      userId: userId,
      providerProof: proof,
    );
    _loginInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_loginInFlight, operation)) _loginInFlight = null;
    });
  }

  Future<Map<String, dynamic>> _loginOnce({
    required String email,
    required String password,
    String? userId,
    String? providerProof,
  }) async {
    await initialize();
    final platform = Platform.isIOS
        ? 'ios'
        : Platform.isAndroid
            ? 'android'
            : 'unknown';
    final result = await _client.post(
      '/login',
      authenticated: false,
      body: {
        if (email.trim().isNotEmpty) 'email': email.trim(),
        if (password.isNotEmpty) 'password': password,
        if (userId != null) 'userId': userId,
        if (providerProof != null) 'proof': providerProof,
        'deviceId': _deviceId,
        'label': 'InOne Flutter test client',
        'platform': platform,
        if (_localeSyncPending) 'locale': _locale,
      },
    );
    final safeResult = Map<String, dynamic>.from(result)
      ..remove('token')
      ..remove('refreshToken')
      ..remove('code')
      ..remove('pollSecret')
      ..remove('approvalId');
    _acceptSession(result);
    // The login endpoint applies a pending local language choice before it can queue
    // identity-check or new-device security mail. Clear the pending marker only when
    // the server actually issued an authenticated session.
    if (_localeSyncPending && isAuthenticated) {
      await _writeLocaleSyncPending(false);
      _localeSyncPending = false;
    }
    // Do not return or display access/refresh tokens or device-approval
    // secrets to callers such as the API test panel.
    result['token'] = null;
    result['refreshToken'] = null;
    result['code'] = null;
    result['pollSecret'] = null;
    result['approvalId'] = null;
    final native = _nativeMlsBridge;
    if (native != null) {
      try {
        await adoptMlsSession(native);
      } catch (error) {
        _mlsError = 'MLS runtime could not be opened: $error';
        notifyListeners();
        // A mobile login is not usable until Rust has accepted ownership of
        // the refresh token. Never continue with Dart-side token rotation.
        rethrow;
      }
    }
    // Password login is the step-up proof for enrolling the dedicated
    // revoked-device cleanup key. Enrollment failure must not undo login.
    if (password.isNotEmpty) {
      try {
        await _enrollCleanupSigningKey(password);
      } catch (error) {
        _cleanupKeyEnrollmentError =
            'Revoked-device cleanup key enrollment is pending: $error';
        notifyListeners();
      }
    }
    await _syncLocaleAfterAuthentication();
    return safeResult;
  }

  /// Returns a cleanup key ID only when its local account/device binding matches.
  Future<String?> cleanupSigningKeyIdForCurrentDevice() async {
    final expectedUserId = _savedMlsUserId ?? _userId;
    final expectedDeviceId = _deviceId;
    if (expectedUserId == null || expectedDeviceId == null) return null;

    final raw = await _storage.read(key: _cleanupKeyRegistrationKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic> ||
          decoded['userId'] != expectedUserId ||
          decoded['deviceId'] != expectedDeviceId) {
        return null;
      }
      final keyId = decoded['keyId'];
      if (keyId is! String ||
          !RegExp(r'^[A-Za-z0-9_-]{32,128}$').hasMatch(keyId)) {
        return null;
      }
      return keyId;
    } on FormatException {
      return null;
    }
  }

  Future<void> _enrollCleanupSigningKey(String password) async {
    final bridge = _mlsBridge;
    final userId = _userId;
    final deviceId = _deviceId;
    if (bridge == null || userId == null || deviceId == null || password.isEmpty) {
      return;
    }

    final publicKeyJson = await bridge.cleanupSigningPublicKeyJson();
    final decoded = jsonDecode(publicKeyJson);
    if (decoded is! Map<String, dynamic> ||
        decoded['kty'] != 'EC' ||
        decoded['crv'] != 'P-256' ||
        decoded['x'] is! String ||
        decoded['y'] is! String ||
        decoded.containsKey('d')) {
      throw StateError('Native cleanup signing key is not a public P-256 JWK');
    }

    final result = await _client.post(
      '/devices/cleanup-signing-key',
      body: {'publicKey': decoded, 'password': password},
    );
    final keyId = result['keyId'];
    if (keyId is! String ||
        !RegExp(r'^[A-Za-z0-9_-]{32,128}$').hasMatch(keyId)) {
      throw StateError('Server returned an invalid cleanup key identifier');
    }

    final registration = jsonEncode({
      'userId': userId,
      'deviceId': deviceId,
      'keyId': keyId,
    });
    await _storage.write(key: _cleanupKeyRegistrationKey, value: registration);
    if (await _storage.read(key: _cleanupKeyRegistrationKey) != registration) {
      throw StateError('Cleanup key registration marker could not be verified');
    }
    _cleanupKeyEnrollmentError = null;
  }

  Future<void> setLocale(String locale) async {
    if (!const ['hy', 'ru', 'en'].contains(locale)) {
      throw ArgumentError.value(locale, 'locale', 'Supported locales: hy, ru, en');
    }
    await initialize();
    // Serialize a language change after an in-flight login so its security emails
    // use the locale selected when that login request was sent, then persist the
    // newer choice for subsequent account events.
    final activeLogin = _loginInFlight;
    if (activeLogin != null) await activeLogin;
    if (isAuthenticated) {
      final result = await request('PATCH', '/profile/locale', body: {'locale': locale});
      if (result['locale'] != locale) {
        throw const ApiException(code: 'locale_update_failed', statusCode: 502, retryable: true);
      }
      await _writeLocale(locale);
      await _writeLocaleSyncPending(false);
      _localeSyncPending = false;
    } else {
      await _writeLocale(locale);
      await _writeLocaleSyncPending(true);
      _localeSyncPending = true;
    }
    _locale = locale;
    notifyListeners();
  }

  Future<void> _syncLocaleAfterAuthentication() async {
    if (!isAuthenticated || _localeSyncInFlight) return;
    _localeSyncInFlight = true;
    try {
      if (_localeSyncPending) {
        final updated = await request('PATCH', '/profile/locale', body: {'locale': _locale});
        if (updated['locale'] != _locale) {
          throw const ApiException(code: 'locale_update_failed', statusCode: 502, retryable: true);
        }
        await _writeLocaleSyncPending(false);
        _localeSyncPending = false;
      } else {
        final profile = await request('GET', '/profile');
        final saved = profile['locale'];
        if (saved is String && const ['hy', 'ru', 'en'].contains(saved)) {
          _locale = saved;
          await _writeLocale(saved);
          notifyListeners();
        }
      }
    } catch (_) {
      // A pending language change must be synchronized before authenticated actions
      // can trigger account emails. Keep the pending marker and fail closed.
      if (_localeSyncPending) rethrow;
      // A profile read failure does not invalidate an otherwise established session.
    } finally {
      _localeSyncInFlight = false;
    }
  }

  Future<Map<String, dynamic>> startEmailRegistration(String email) async {
    await initialize();
    _registrationToken = null;
    return _client.post(
      '/register/email',
      authenticated: false,
      body: {'email': email.trim(), 'locale': _locale},
    );
  }

  Future<Map<String, dynamic>> startRecovery({required String email}) async {
    await initialize();
    return request(
      'POST',
      '/recovery/start',
      authenticated: false,
      body: {'email': email.trim(), 'locale': _locale},
    );
  }

  /// Confirms the one-time recovery link after an explicit user tap in the app.
  /// The GET preview endpoint never mutates recovery state.
  Future<Map<String, dynamic>> confirmRecoveryLink({
    required String userId,
    required String token,
  }) async {
    final normalizedUserId = userId.trim();
    if (normalizedUserId.isEmpty || normalizedUserId.length > 256 ||
        token.isEmpty || token.length > 1024) {
      throw const ApiException(
        code: 'invalid_recovery_link',
        statusCode: 400,
        retryable: false,
      );
    }
    return _client.post(
      '/recovery/confirm',
      authenticated: false,
      body: {'user': normalizedUserId, 'token': token},
    );
  }

  Future<Map<String, dynamic>> cancelRecoveryByCode({
    required String email,
    required String code,
  }) async {
    await initialize();
    return request(
      'POST',
      '/recovery/cancel-by-code',
      authenticated: false,
      body: {'email': email.trim(), 'code': code.trim(), 'locale': _locale},
    );
  }

  Future<Map<String, dynamic>> completeRecovery({
    String email = '',
    String? userId,
    required String code,
    required String newPassword,
    String? pin,
  }) async {
    await initialize();
    final normalizedEmail = email.trim();
    final normalizedUserId = userId?.trim() ?? '';
    if (normalizedEmail.isEmpty && normalizedUserId.isEmpty) {
      throw const ApiException(
        code: 'recovery_identity_required',
        statusCode: 400,
        retryable: false,
      );
    }
    return request(
      'POST',
      '/recovery/complete',
      authenticated: false,
      body: {
        if (normalizedUserId.isNotEmpty)
          'userId': normalizedUserId
        else
          'email': normalizedEmail,
        'code': code.trim(),
        'newPassword': newPassword,
        if (pin != null && pin.isNotEmpty) 'pin': pin,
        'locale': _locale,
      },
    );
  }

  Future<Map<String, dynamic>> confirmEmailRegistration({
    required String email,
    required String code,
  }) async {
    final result = await _client.post(
      '/register/email/confirm',
      authenticated: false,
      body: {'email': email.trim(), 'code': code.trim()},
    );
    final token = result['registrationToken'];
    if (token is! String || token.isEmpty) {
      _registrationToken = null;
      throw const ApiException(
        code: 'invalid_registration_confirmation',
        statusCode: 502,
        retryable: false,
      );
    }
    // The one-time registration ticket is host-only and never returned to WebView.
    _registrationToken = token;
    return const <String, dynamic>{'ok': true};
  }

  Future<Map<String, dynamic>> registerAccount({
    required String email,
    required String password,
    required String nickname,
    String? phone,
  }) async {
    final token = _registrationToken;
    if (token == null || token.isEmpty) {
      throw const ApiException(
        code: 'registration_confirmation_required',
        statusCode: 409,
        retryable: false,
      );
    }
    try {
      final result = await _client.post(
        '/register',
        authenticated: false,
        body: {
          'email': email.trim(),
          'registrationToken': token,
          'password': password,
          'nickname': nickname.trim(),
          if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
        },
      );
      _registrationToken = null;
      // Beta 1.0 owner decision D11: successful registration proceeds to an
      // authenticated session. The registration endpoint itself returns no
      // access token, so authenticate through the normal login flow.
      await login(email: email, password: password);
      return <String, dynamic>{
        'ok': true,
        'userId': result['userId'],
        'nickname': result['nickname'],
        'verificationLevel': result['verificationLevel'],
      };
    } catch (_) {
      // A failed registration POST leaves the ticket available for retry. Once
      // the server accepts registration, the ticket is consumed before login.
      rethrow;
    }
  }

  /// Transfers the active session to the persistent OpenMLS client.
  ///
  /// The authenticated profile supplies the canonical user ID. The refresh
  /// token is handed to Rust once and cleared from Dart only after Rust has
  /// accepted the session and returned a valid access-token snapshot.
  Future<void> adoptMlsSession([MlsSessionBridge? bridge]) {
    if (_loggingOut) {
      return Future<void>.error(const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      ));
    }
    final active = _adoptionInFlight;
    if (active != null) return active;
    final operation = _adoptMlsSession(bridge);
    _adoptionInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_adoptionInFlight, operation)) _adoptionInFlight = null;
    });
  }

  Future<void> _adoptMlsSession([MlsSessionBridge? bridge]) async {
    final target = bridge ?? _nativeMlsBridge;
    if (target == null) {
      throw const ApiException(
        code: 'mls_session_bridge_unavailable',
        statusCode: 503,
        retryable: false,
      );
    }
    if (_mlsBridge != null) return;
    if (!isAuthenticated || _refreshToken == null || _deviceId == null) {
      throw const ApiException(
        code: 'session_required_for_mls',
        statusCode: 401,
        retryable: false,
      );
    }

    final gate = Completer<void>();
    _handoffGate = gate;
    var nativeOpened = false;
    try {
      final refreshing = _refreshInFlight;
      if (refreshing != null) await refreshing;

      final profile = await _client.get('/profile');
      final userId = profile['userId'];
      if (userId is! String || userId.trim().isEmpty) {
        throw const ApiException(
          code: 'profile_missing_user_id',
          statusCode: 502,
          retryable: false,
        );
      }

      _savedMlsUserId = userId;
      await _writeMlsUserId(userId);
      await target.open(
        baseUrl: baseUrl,
        userId: userId,
        deviceId: _deviceId!,
        accessToken: _accessToken!,
        refreshToken: _refreshToken!,
      );
      nativeOpened = true;
      // Rust now owns refresh-token rotation. Clear the Dart copy immediately
      // after open succeeds, before requesting the access-token snapshot.
      _mlsBridge = target;
      _refreshToken = null;
      final snapshot = await target.accessTokenSnapshot();
      if (snapshot.isEmpty) {
        throw const ApiException(
          code: 'mls_session_missing_access_token',
          statusCode: 502,
          retryable: false,
        );
      }
      _userId = userId;
      _savedMlsUserId = userId;
      _accessToken = snapshot;
      _mlsError = null;
      notifyListeners();
    } catch (_) {
      if (nativeOpened) {
        try {
          await target.logout();
        } catch (_) {
          // Fall back to the ordinary API logout below if Rust could not confirm it.
          try {
            if (isAuthenticated) await _client.post('/logout');
          } catch (_) {
            // Credentials are still cleared locally below.
          }
        }
      } else {
        try {
          await target.close();
        } catch (_) {
          // Preserve the original handoff error.
        }
        try {
          if (isAuthenticated) await _client.post('/logout');
        } catch (_) {
          // Credentials are still cleared locally below.
        }
      }
      _mlsBridge = null;
      _savedMlsUserId = null;
      try {
        await _deleteMlsUserId();
      } catch (_) {
        // Never keep a resumable identity after an incomplete handoff.
      }
      _clearSession();
      rethrow;
    } finally {
      _handoffGate = null;
      if (!gate.isCompleted) gate.complete();
    }
  }

  Future<http.Response> download(
    String path, {
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(code: 'locale_sync_pending', statusCode: 503, retryable: true);
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.download(path, authenticated: authenticated);
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      if (!authenticated || error.statusCode != 401) rethrow;
      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.download(path, authenticated: true);
      }
      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.download(path, authenticated: true);
    }
  }

  /// Sends a response-preserving request with the same session refresh semantics
  /// as [request]. Feature transports use this when status and headers are part
  /// of their protocol contract.
  Future<ApiHttpResponse> requestRaw(
    String method,
    String path, {
    Map<String, String> query = const <String, String>{},
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(
          code: 'locale_sync_pending',
          statusCode: 503,
          retryable: true,
        );
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;

    Future<ApiHttpResponse> send() => _client.requestRaw(
          method,
          path,
          query: query,
          body: body,
          headers: headers,
          authenticated: authenticated,
        );

    final response = await send();
    if (!authenticated || response.statusCode != 401) return response;
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }

    final native = _mlsBridge;
    if (native != null) {
      final token = await _refreshNativeOrInvalidate(native);
      _accessToken = token;
      notifyListeners();
      return _client.requestRaw(
        method,
        path,
        query: query,
        body: body,
        headers: headers,
        authenticated: true,
      );
    }
    if (_refreshToken == null) return response;
    await _refreshOnce();
    return _client.requestRaw(
      method,
      path,
      query: query,
      body: body,
      headers: headers,
      authenticated: true,
    );
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(
        code: 'session_logging_out',
        statusCode: 409,
        retryable: false,
      );
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(
          code: 'locale_sync_pending',
          statusCode: 503,
          retryable: true,
        );
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.request(
        method,
        path,
        body: body,
        authenticated: authenticated,
      );
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(
          code: 'session_logging_out',
          statusCode: 409,
          retryable: false,
        );
      }
      if (!authenticated || error.statusCode != 401) rethrow;

      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.request(method, path, body: body, authenticated: true);
      }

      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.request(method, path, body: body, authenticated: true);
    }
  }

  Future<Map<String, dynamic>> requestWithHeaders(
    String method,
    String path, {
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (_loggingOut) {
      throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
    }
    if (authenticated && _localeSyncPending && path != '/profile/locale') {
      await _syncLocaleAfterAuthentication();
      if (_localeSyncPending) {
        throw const ApiException(code: 'locale_sync_pending', statusCode: 503, retryable: true);
      }
    }
    final gate = _handoffGate;
    if (gate != null) await gate.future;
    try {
      return await _client.request(
        method, path, body: body, authenticated: authenticated, extraHeaders: headers,
      );
    } on ApiException catch (error) {
      if (_loggingOut) {
        throw const ApiException(code: 'session_logging_out', statusCode: 409, retryable: false);
      }
      if (!authenticated || error.statusCode != 401) rethrow;
      final native = _mlsBridge;
      if (native != null) {
        final token = await _refreshNativeOrInvalidate(native);
        _accessToken = token;
        notifyListeners();
        return _client.request(method, path, body: body, authenticated: true, extraHeaders: headers);
      }
      if (_refreshToken == null) rethrow;
      await _refreshOnce();
      return _client.request(method, path, body: body, authenticated: true, extraHeaders: headers);
    }
  }

  Future<String> _refreshNativeOrInvalidate(MlsSessionBridge bridge) async {
    try {
      final token = await _refreshNativeOnce(bridge);
      if (token.isEmpty) {
        await _invalidateNativeSession(bridge);
        throw const ApiException(
          code: 'mls_session_missing_access_token',
          statusCode: 502,
          retryable: false,
        );
      }
      return token;
    } catch (error) {
      final revoked = RegExp(
        r'(?:\b401\b|unauthori[sz]ed|refresh.?token.*revok|session.*revok)',
        caseSensitive: false,
      ).hasMatch(error.toString());
      if (revoked) await _invalidateNativeSession(bridge);
      rethrow;
    }
  }

  Future<void> _invalidateNativeSession(MlsSessionBridge bridge) async {
    final userId = _savedMlsUserId ?? _userId;
    final deviceId = _deviceId;
    var purgeCompleted = userId == null;

    // A saved MLS identity without its original device locator is not a completed
    // purge. Keep the identity intact, close the rejected runtime, and fail closed.
    // initialize() must not generate a replacement device ID while this identity exists.
    if (userId != null && (deviceId == null || deviceId.isEmpty)) {
      try {
        await bridge.close();
      } catch (_) {}
      _mlsBridge = null;
      _savedMlsUserId = userId;
      _deviceId = null;
      _clearSession();
      throw StateError(
        'Native MLS cleanup requires the persisted device identity; refusing to discard the saved identity',
      );
    }

    // Persist the exact account/device cleanup target before invoking destructive native
    // operations. A failed purge is retried before any future session can be restored.
    if (userId != null && deviceId != null) {
      try {
        final marker = jsonEncode({
          'userId': userId,
          'deviceId': deviceId,
        });
        await _writePendingNativePurge(marker);
        if (await _readPendingNativePurge() != marker) {
          throw StateError('Pending revoked-device cleanup marker could not be verified');
        }
      } catch (_) {
        // If secure storage is temporarily unavailable, do not keep using the rejected
        // native session. Retain the saved identity so a rejected restore can retry purge.
        try {
          await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _savedMlsUserId = userId;
        _clearSession();
        _deviceId = null;
        rethrow;
      }
    }

    try {
      await bridge.logout();
    } catch (_) {
      // Continue with the explicit local purge even if remote logout failed.
    }
    try {
      if (userId != null && deviceId != null) {
        await bridge.purgeLocalSession(userId: userId, deviceId: deviceId);
        purgeCompleted = true;
      }
    } catch (error) {
      _mlsError = 'Revoked-device local cleanup is pending and will be retried: $error';
    } finally {
      try {
        await bridge.close();
      } catch (_) {
        // Preserve the original unauthorized refresh failure.
      }
      _mlsBridge = null;
      if (purgeCompleted) {
        _savedMlsUserId = null;
        try {
          await _deleteMlsUserId();
          await _deletePendingNativePurge();
        } catch (_) {
          // A completed purge is safe, but an undeleted marker must be retried before
          // initialize() can short-circuit on the in-memory device ID.
          _deviceId = null;
        }
      } else {
        // Keep the rejected identity only as a local cleanup locator. Force
        // initialize() to re-read the durable marker before any later login.
        _savedMlsUserId = userId;
        _deviceId = null;
      }
      _clearSession();
    }
  }

  Future<String> _refreshNativeOnce(MlsSessionBridge bridge) {
    final active = _nativeRefreshInFlight;
    if (active != null) return active;
    final operation = bridge.refreshSession();
    _nativeRefreshInFlight = operation;
    return operation.whenComplete(() => _nativeRefreshInFlight = null);
  }

  Future<void> _refreshOnce() {
    final active = _refreshInFlight;
    if (active != null) return active;
    final operation = _rotateRefreshToken();
    _refreshInFlight = operation;
    return operation.whenComplete(() => _refreshInFlight = null);
  }

  Future<void> _rotateRefreshToken() async {
    final current = _refreshToken;
    if (current == null || current.isEmpty) {
      _clearSession();
      throw const ApiException(
        code: 'session_expired',
        statusCode: 401,
        retryable: false,
      );
    }
    try {
      final result = await _client.post(
        '/token/refresh',
        authenticated: false,
        body: {'refreshToken': current},
      );
      try {
        _acceptSession(result);
      } finally {
        result['token'] = null;
        result['refreshToken'] = null;
      }
    } on ApiException {
      _clearSession();
      rethrow;
    }
  }

  void _acceptSession(Map<String, dynamic> result) {
    final access = result['token'];
    final refresh = result['refreshToken'];
    if (access is String &&
        access.isNotEmpty &&
        refresh is String &&
        refresh.isNotEmpty) {
      _accessToken = access;
      _refreshToken = refresh;
      notifyListeners();
    }
  }

  /// Returns the durable room recovery state reported by the native MLS client.
  Future<String?> mlsRoomRecoveryStatus(String roomId) async {
    final bridge = _mlsBridge;
    if (bridge == null) return null;
    return bridge.roomRecoveryStatus(roomId);
  }

  /// Synchronizes encrypted room events and processes them through the active native MLS client.
  Future<List<MlsIncomingMessage>> syncMlsMessages() async {
    final bridge = _mlsBridge;
    if (bridge == null) throw StateError('Native MLS session is not open');
    return bridge.sync();
  }

  /// Returns only messages already processed/decrypted by the native MLS client.
  Future<List<MlsIncomingMessage>> mlsMessagesForRoom(String roomId) async {
    final bridge = _mlsBridge;
    if (bridge == null) throw StateError('Native MLS session is not open');
    return bridge.messagesForRoom(roomId);
  }

  /// Reads durable SQLCipher history before acknowledging readable inbox items.
  Future<List<MlsIncomingMessage>> loadMlsRoomHistory(String roomId) async {
    _validateMlsRoomId(roomId);
    final bridge = _requireNativeMlsBridge();
    final messages = await bridge.messagesForRoom(roomId);
    final persistedEventIds = messages.map((message) => message.eventId).toSet();
    final pending = await bridge.pendingIncoming();
    final acceptedEventIds = pending
        .where((message) =>
            message.roomId == roomId &&
            message.isReadable &&
            persistedEventIds.contains(message.eventId))
        .map((message) => message.eventId)
        .toSet()
        .toList(growable: false);
    if (acceptedEventIds.isNotEmpty) {
      await bridge.acknowledgeIncoming(acceptedEventIds);
    }
    return messages;
  }

  /// Returns room IDs from the persistent SQLCipher-backed OpenMLS client.
  Future<List<String>> localMlsRoomIds() =>
      _requireNativeMlsBridge().localRoomIds();

  /// Returns persisted diagnostics for MLS events that could not be decrypted.
  Future<List<MlsUndecryptableEvent>> mlsUndecryptableEvents() async {
    final bridge = _mlsBridge;
    if (bridge == null) return const [];
    return bridge.undecryptable();
  }

  /// Resolves only an adopted persistent Rust bridge; there is no plaintext fallback.
  MlsSessionBridge _requireNativeMlsBridge() {
    final bridge = _mlsBridge;
    if (bridge == null) {
      throw const ApiException(
        code: 'native_mls_session_unavailable',
        statusCode: 503,
        retryable: false,
      );
    }
    return bridge;
  }

  void _validateMlsRoomId(String roomId) {
    if (roomId.trim().isEmpty || roomId.length > 255) {
      throw ArgumentError.value(roomId, 'roomId', 'A valid MLS room ID is required');
    }
  }

  /// Creates the server room and local OpenMLS group through the persistent Rust client.
  Future<void> createMlsRoom(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().createRoom(roomId);
  }

  Future<void> ensureMlsKeyPackages(int target) {
    if (target < 1 || target > 100) {
      throw RangeError.range(target, 1, 100, 'target');
    }
    return _requireNativeMlsBridge().ensureKeyPackages(target);
  }

  Future<void> inviteMlsMember(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().invite(roomId, userId);
  }

  /// Approves a pending join request only after native MLS Commit/Welcome ACK and sync.
  Future<void> approveMlsJoinRequest(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().approveJoinRequest(roomId, userId);
  }

  /// Sends immediately through OpenMLS. For offline-safe UI submission use
  /// enqueueMlsText followed by flushMlsOutbox instead.
  Future<String> sendMlsText(String roomId, String plaintext) {
    _validateMlsRoomId(roomId);
    if (plaintext.trim().isEmpty) {
      throw ArgumentError.value(plaintext, 'plaintext', 'Message text cannot be empty');
    }
    return _requireNativeMlsBridge().sendText(roomId, plaintext);
  }

  /// Durably queues plaintext inside SQLCipher before attempting network delivery.
  Future<String> enqueueMlsText(String roomId, String plaintext) {
    _validateMlsRoomId(roomId);
    if (plaintext.trim().isEmpty) {
      throw ArgumentError.value(plaintext, 'plaintext', 'Message text cannot be empty');
    }
    return _requireNativeMlsBridge().enqueueText(roomId, plaintext);
  }

  Future<String> sendMlsAttachment(
    String roomId,
    String name,
    String mimeType,
    Uint8List plaintext,
    String clientMessageId,
  ) {
    _validateMlsRoomId(roomId);
    if (name.trim().isEmpty || mimeType.trim().isEmpty || plaintext.isEmpty) {
      throw ArgumentError('Attachment name, MIME type and bytes are required');
    }
    final validId = clientMessageId.isNotEmpty &&
        clientMessageId.length <= 60 &&
        clientMessageId.codeUnits.every((unit) =>
            (unit >= 48 && unit <= 57) ||
            (unit >= 65 && unit <= 90) ||
            (unit >= 97 && unit <= 122) ||
            unit == 45 ||
            unit == 95);
    if (!validId) {
      throw ArgumentError.value(
        clientMessageId,
        'clientMessageId',
        'A stable 1-60 character idempotency key is required',
      );
    }
    return _requireNativeMlsBridge().sendAttachmentWithId(
      roomId: roomId,
      name: name,
      mimeType: mimeType,
      plaintext: plaintext,
      clientMessageId: clientMessageId,
    );
  }

  Future<Uint8List> downloadMlsAttachment(String fileId) {
    if (fileId.trim().isEmpty || fileId.length > 128) {
      throw ArgumentError.value(fileId, 'fileId', 'A valid attachment ID is required');
    }
    return _requireNativeMlsBridge().downloadAttachment(fileId);
  }

  Future<List<MlsIncomingMessage>> pendingMlsMessages() =>
      _requireNativeMlsBridge().pendingIncoming();

  Future<List<MlsPendingOutboxItem>> pendingMlsOutbox(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().pendingOutbox(roomId);
  }

  /// Call only after the app has accepted the already SQLCipher-persisted messages.
  Future<void> acknowledgeMlsMessages(List<String> eventIds) {
    if (eventIds.any((id) => id.trim().isEmpty || id.length > 128)) {
      throw ArgumentError.value(eventIds, 'eventIds', 'Invalid MLS event ID');
    }
    return _requireNativeMlsBridge().acknowledgeIncoming(eventIds);
  }

  Future<int> flushMlsOutbox() => _requireNativeMlsBridge().flushOutbox();

  Future<int> mlsOutboxLength() => _requireNativeMlsBridge().outboxLength();

  Future<int?> mlsLocalEpoch(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().localEpoch(roomId);
  }

  Future<List<String>> mlsMembersOf(String roomId) {
    _validateMlsRoomId(roomId);
    return _requireNativeMlsBridge().membersOf(roomId);
  }

  /// Removes every device of an account from the MLS room via a native Commit.
  Future<void> removeMlsMember(String roomId, String userId) {
    _validateMlsRoomId(roomId);
    if (userId.trim().isEmpty || userId.length > 255) {
      throw ArgumentError.value(userId, 'userId', 'A valid user ID is required');
    }
    return _requireNativeMlsBridge().removeMember(roomId, userId);
  }

  /// Persists authenticated server purge tombstones before local deletion.
  /// ACK is sent only after native verification of room rows, databases, sidecars and keys.
  Future<List<String>> stagePendingOrganizationPurges() async {
    return _requireNativeMlsBridge().stagePendingOrganizationPurges();
  }

  Future<List<String>> acknowledgeOrganizationPurges(List<String> operationIds) async {
    return _requireNativeMlsBridge().acknowledgeOrganizationPurges(operationIds);
  }

  Future<List<String>> stageRevokedDeviceOrganizationPurges(String keyId) async {
    return _requireNativeMlsBridge().stageRevokedDeviceOrganizationPurges(keyId);
  }

  Future<List<String>> acknowledgeRevokedDeviceOrganizationPurges(
    List<String> operationIds,
    String keyId,
  ) async {
    return _requireNativeMlsBridge().acknowledgeRevokedDeviceOrganizationPurges(
      operationIds,
      keyId,
    );
  }

  Future<void> revokeMlsDevice(String deviceId) {
    if (deviceId.trim().isEmpty || deviceId.length > 255) {
      throw ArgumentError.value(deviceId, 'deviceId', 'A valid device ID is required');
    }
    return _requireNativeMlsBridge().revokeDevice(deviceId);
  }

  Future<int> removeRevokedMlsDevices() =>
      _requireNativeMlsBridge().removeRevokedDevices();

  /// Returns the quarantined Commit reason for a room epoch, when present.
  Future<String?> mlsQuarantinedCommitReason(String roomId, int epoch) async {
    final bridge = _mlsBridge;
    if (bridge == null) return null;
    return bridge.quarantinedCommitReason(roomId, epoch);
  }

  /// Cancels an invite only when the native client can safely release its claim.
  Future<void> cancelMlsInvite(String roomId, String userId) async {
    final bridge = _mlsBridge;
    if (bridge == null) {
      throw StateError('Native MLS session is not open');
    }
    await bridge.cancelInvite(roomId, userId);
  }

  Future<void> logout() {
    final active = _logoutInFlight;
    if (active != null) return active;
    _loggingOut = true;
    final operation = _logoutOnce();
    _logoutInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_logoutInFlight, operation)) _logoutInFlight = null;
      _loggingOut = false;
    });
  }

  Future<void> _logoutOnce() async {
    _registrationToken = null;
    _providerRegistrationTicket = null;
    final login = _loginInFlight;
    if (login != null) {
      try {
        await login;
      } catch (_) {
        // Continue with local cleanup even if authentication failed.
      }
    }
    final initialization = _initializing;
    if (initialization != null) {
      try {
        await initialization;
      } catch (_) {
        // Continue with local cleanup even if session restoration failed.
      }
    }
    final adoption = _adoptionInFlight;
    if (adoption != null) {
      try {
        await adoption;
      } catch (_) {
        // The handoff may fail; the saved identity is still cleared below.
      }
    }
    final handoff = _handoffGate;
    if (handoff != null) await handoff.future;
    final refresh = _refreshInFlight;
    if (refresh != null) {
      try {
        await refresh;
      } catch (_) {
        // Logout must not be blocked by a failed token rotation.
      }
    }
    final nativeRefresh = _nativeRefreshInFlight;
    if (nativeRefresh != null) {
      try {
        await nativeRefresh;
      } catch (_) {
        // Local native cleanup remains mandatory.
      }
    }

    String? pendingPurge;
    var pendingMarkerReadFailed = false;
    try {
      pendingPurge = await _readPendingNativePurge();
    } catch (_) {
      pendingMarkerReadFailed = true;
    }
    var hasPendingPurge = pendingMarkerReadFailed ||
        (pendingPurge != null && pendingPurge.isNotEmpty);
    var deviceIdForPurge = _deviceId;
    if (hasPendingPurge && (deviceIdForPurge == null || deviceIdForPurge.isEmpty)) {
      try {
        deviceIdForPurge = await _readDeviceId();
        _deviceId = deviceIdForPurge;
      } catch (_) {
        // Keep the marker and fail closed below if the device identity is unavailable.
      }
    }
    String? pendingUserId;
    var pendingIdentityInvalid = false;
    if (pendingPurge != null && pendingPurge.isNotEmpty) {
      try {
        final decoded = jsonDecode(pendingPurge);
        if (decoded is Map<String, dynamic> &&
            decoded['userId'] is String &&
            decoded['deviceId'] == deviceIdForPurge) {
          pendingUserId = decoded['userId'] as String;
        } else {
          pendingIdentityInvalid = true;
        }
      } catch (_) {
        // Keep the marker and fail closed below if no saved identity is available.
      }
    }

    final bridge = _mlsBridge;
    final savedUserId = _savedMlsUserId ?? pendingUserId;
    var pendingPurgeCompleted = !hasPendingPurge && savedUserId == null;

    // A normal logout is destructive too. Persist and verify its exact retry
    // identity before deleting the native database or protected keys.
    if (savedUserId != null &&
        (pendingPurge == null || pendingPurge.isEmpty || pendingMarkerReadFailed)) {
      final deviceId = deviceIdForPurge;
      if (deviceId == null || deviceId.isEmpty) {
        _savedMlsUserId = savedUserId;
        _deviceId = null;
        try {
          if (bridge != null) await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _clearSession();
        throw StateError(
          'Native MLS cleanup requires the persisted device identity; refusing to discard the saved identity',
        );
      }
      final marker = jsonEncode({
        'userId': savedUserId,
        'deviceId': deviceId,
      });
      try {
        await _writePendingNativePurge(marker);
        if (await _readPendingNativePurge() != marker) {
          throw StateError('Pending native cleanup marker could not be verified');
        }
        pendingPurge = marker;
        hasPendingPurge = true;
        pendingMarkerReadFailed = false;
      } catch (_) {
        // Do not destroy native state without a durable retry locator. Retain
        // the saved identity, close the rejected runtime, and clear credentials.
        _savedMlsUserId = savedUserId;
        _deviceId = null;
        try {
          if (bridge != null) await bridge.close();
        } catch (_) {}
        _mlsBridge = null;
        _clearSession();
        rethrow;
      }
    }
    try {
      if (hasPendingPurge && (savedUserId == null || pendingIdentityInvalid)) {
        throw StateError('Pending revoked-device cleanup has no valid account/device identity');
      }
      if (bridge != null) {
        try {
          await bridge.logout();
        } finally {
          if (savedUserId != null) {
            final deviceId = deviceIdForPurge;
            if (deviceId == null) {
              throw StateError(
                'Native MLS cleanup requires the persisted device identity',
              );
            }
            await bridge.purgeLocalSession(
              userId: savedUserId,
              deviceId: deviceId,
            );
            pendingPurgeCompleted = true;
          }
        }
      } else if (savedUserId != null) {
        final native = _nativeMlsBridge;
        final deviceId = deviceIdForPurge;
        if (native == null || deviceId == null) {
          throw StateError(
            'Native MLS cleanup unavailable; saved identity will not be resumed',
          );
        }
        await native.purgeLocalSession(
          userId: savedUserId,
          deviceId: deviceId,
        );
        pendingPurgeCompleted = true;
      } else if (isAuthenticated) {
        await _client.post('/logout');
      }
    } finally {
      _mlsBridge = null;
      try {
        if (bridge != null) await bridge.close();
      } finally {
        try {
          if (savedUserId != null) {
            if (pendingPurgeCompleted) {
              _savedMlsUserId = null;
              await _deleteMlsUserId();
            } else {
              // Keep the revoked identity as a retry locator. The durable marker
              // blocks restoration until native database/key deletion succeeds.
              _savedMlsUserId = savedUserId;
              _deviceId = null;
            }
          }
          if (hasPendingPurge) {
            if (pendingPurgeCompleted) {
              await _deletePendingNativePurge();
            } else {
              // initialize() must re-read the marker instead of short-circuiting
              // because a device ID was already loaded earlier in this process.
              _deviceId = null;
            }
          }
        } catch (_) {
          if (hasPendingPurge) _deviceId = null;
          rethrow;
        } finally {
          try {
            await _writeLocaleSyncPending(false);
          } catch (_) {
            // Locale preference remains local; logout must still clear credentials.
          }
          _localeSyncPending = false;
          _clearSession();
        }
      }
    }
  }

  void _clearSession() {
    _mlsError = null;
    _accessToken = null;
    _refreshToken = null;
    _userId = null;
    notifyListeners();
  }

  @override
  void dispose() {
    final bridge = _mlsBridge;
    if (bridge != null) unawaited(bridge.close());
    _client.close();
    super.dispose();
  }
}
