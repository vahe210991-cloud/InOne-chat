import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

import '../network/api_exception.dart';
import 'inone_session.dart';

/// Android Google Credential Manager adapter.
///
/// The backend remains the source of the nonce and Web client ID. The native
/// layer returns only the ID token; token verification and session creation
/// remain in InOneSession. No credential is persisted by this adapter.
class InOneNativeProviderAuthenticator {
  InOneNativeProviderAuthenticator(
    this._session, {
    MethodChannel? channel,
    bool? isAndroid,
  })  : _channel = channel ?? const MethodChannel('com.inone.app/provider_auth'),
        _isAndroid = isAndroid ?? (kIsWeb ? false : Platform.isAndroid);

  final InOneSession _session;
  final MethodChannel _channel;
  final bool _isAndroid;

  Future<Map<String, dynamic>> authenticateGoogle() async {
    if (!_isAndroid) {
      throw const ApiException(
        code: 'native_google_provider_unsupported',
        statusCode: 501,
        retryable: false,
      );
    }

    final config = await _session.providerClientIds('google');
    final androidIds = config?['android'];
    final serverIds = config?['server'];
    if (androidIds == null ||
        androidIds.isEmpty ||
        serverIds == null ||
        serverIds.length != 1 ||
        serverIds.single.isEmpty) {
      throw const ApiException(
        code: 'provider_not_enabled',
        statusCode: 409,
        retryable: false,
      );
    }

    // Fetch a fresh backend nonce immediately before invoking Credential Manager.
    final nonce = await _session.issueProviderNonce();
    final idToken = await _channel.invokeMethod<String>(
      'googleSignIn',
      <String, Object>{
        'nonce': nonce,
        'serverClientId': serverIds.single,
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
      provider: 'google',
      idToken: idToken,
      nonce: nonce,
    );
  }
}
