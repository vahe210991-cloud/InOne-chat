import 'dart:convert';
import 'dart:io' show Platform;
import 'dart:math';

import 'package:crypto/crypto.dart';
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
    if (!_isIOS && !_isAndroid) {
      throw const ApiException(
        code: 'native_apple_provider_unsupported',
        statusCode: 501,
        retryable: false,
      );
    }

    if (_isAndroid) {
      // Keep the PKCE verifier only in this method's memory while the system
      // browser is open. The callback ticket alone is not sufficient to redeem.
      final random = Random.secure();
      final verifierBytes = List<int>.generate(32, (_) => random.nextInt(256));
      final codeVerifier = base64Url.encode(verifierBytes).replaceAll('=', '');
      final codeChallenge = base64Url
          .encode(sha256.convert(utf8.encode(codeVerifier)).bytes)
          .replaceAll('=', '');
      final authorizationUrl = await _session.startAppleAndroidAuthorization(
        codeChallenge: codeChallenge,
      );
      final callback = await _channel.invokeMapMethod<String, dynamic>(
        'appleSignIn',
        <String, Object>{
          'authorizationUrl': authorizationUrl,
          'codeVerifier': codeVerifier,
        },
      );
      final ticket = callback?['ticket'];
      final returnedVerifier = callback?['codeVerifier'];
      if (ticket is! String || ticket.isEmpty ||
          returnedVerifier is! String || returnedVerifier != codeVerifier) {
        throw const ApiException(
          code: 'invalid_apple_redirect',
          statusCode: 502,
          retryable: false,
        );
      }
      return _session.completeAppleAndroidAuthorization(
        ticket: ticket,
        codeVerifier: codeVerifier,
      );
    }

    final config = await _session.providerClientIds('apple');
    final iosIds = config?['ios'];
    if (iosIds == null || iosIds.isEmpty || iosIds.any((id) => id.isEmpty)) {
      throw const ApiException(
        code: 'provider_not_enabled',
        statusCode: 409,
        retryable: false,
      );
    }

    // Apple receives SHA-256(raw server nonce); the backend verifies the same raw nonce
    // against the signed token's nonce claim.
    final nonce = await _session.issueProviderNonce();
    final idToken = await _channel.invokeMethod<String>(
      'appleSignIn',
      <String, Object>{
        'nonce': nonce,
        'clientIds': iosIds,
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
    final platformIds = config == null ? null : config[_isAndroid ? 'android' : 'ios'];
    final serverIds = config?['server'];
    if (platformIds == null ||
        platformIds.isEmpty ||
        platformIds.any((id) => id.isEmpty) ||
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
    if (_isIOS) arguments['clientIds'] = platformIds;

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
