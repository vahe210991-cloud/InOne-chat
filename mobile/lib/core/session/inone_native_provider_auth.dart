import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../network/api_exception.dart';
import 'inone_session.dart';

/// Native Google Sign-In adapters for Android Credential Manager and iOS GIDSignIn.
///
/// The backend is the source of the one-use nonce and public OAuth client IDs.
/// Native code returns only a transient ID token. Verification and session
/// creation remain in InOneSession; this class never persists credentials.
class InOneNativeProviderAuthenticator {
  InOneNativeProviderAuthenticator(
    this._session, {
    MethodChannel? channel,
    bool? isAndroid,
    bool? isIOS,
  })  : _channel = channel ?? const MethodChannel('com.inone.app/provider_auth'),
        _isAndroid = isAndroid ?? (kIsWeb ? false : Platform.isAndroid),
        _isIOS = isIOS ?? (kIsWeb ? false : Platform.isIOS);

  final InOneSession _session;
  final MethodChannel _channel;
  final bool _isAndroid;
  final bool _isIOS;

  Future<Map<String, dynamic>> authenticateApple() async {
    if (!_isIOS) {
      throw const ApiException(
        code: 'native_apple_provider_unsupported',
        statusCode: 501,
        retryable: false,
      );
    }

    final config = await _session.providerClientIds('apple');
    final iosIds = config?['ios'];
    if (iosIds == null || iosIds.length != 1 || iosIds.single.isEmpty) {
      throw const ApiException(
        code: 'provider_not_enabled',
        statusCode: 409,
        retryable: false,
      );
    }

    // Apple receives SHA-256(raw nonce); the backend verifies the same raw nonce
    // against the signed token's nonce claim.
    final nonce = await _session.issueProviderNonce();
    final idToken = await _channel.invokeMethod<String>(
      'appleSignIn',
      <String, Object>{
        'nonce': nonce,
        'clientId': iosIds.single,
      },
    );
    if (idToken == null || idToken.isEmpty || idToken.length > 16 * 1024) {
      throw const ApiException(
        code: 'invalid_native_provider_token',
        statusCode: 502,
        retryable: false,
      );
    }

    return _session.verifyProviderIdentity(
      provider: 'apple',
      idToken: idToken,
      nonce: nonce,
    );
  }

  Future<Map<String, dynamic>> authenticateGoogle() async {
    if (!_isAndroid && !_isIOS) {
      throw const ApiException(
        code: 'native_google_provider_unsupported',
        statusCode: 501,
        retryable: false,
      );
    }

    final config = await _session.providerClientIds('google');
    final platformIds = _isAndroid ? config?['android'] : config?['ios'];
    final serverIds = config?['server'];
    if (platformIds == null ||
        platformIds.length != 1 ||
        platformIds.single.isEmpty ||
        serverIds == null ||
        serverIds.length != 1 ||
        serverIds.single.isEmpty) {
      throw const ApiException(
        code: 'provider_not_enabled',
        statusCode: 409,
        retryable: false,
      );
    }

    // Obtain a fresh backend nonce immediately before invoking the native SDK.
    final nonce = await _session.issueProviderNonce();
    final arguments = <String, Object>{
      'nonce': nonce,
      'serverClientId': serverIds.single,
    };
    if (_isIOS) arguments['clientId'] = platformIds.single;

    final idToken = await _channel.invokeMethod<String>(
      'googleSignIn',
      arguments,
    );
    if (idToken == null || idToken.isEmpty || idToken.length > 16 * 1024) {
      throw const ApiException(
        code: 'invalid_native_provider_token',
        statusCode: 502,
        retryable: false,
      );
    }

    return _session.verifyProviderIdentity(
      provider: 'google',
      idToken: idToken,
      nonce: nonce,
    );
  }
}
