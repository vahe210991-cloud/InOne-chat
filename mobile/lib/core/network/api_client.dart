import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import 'api_exception.dart';

/// Supplies the current access token from the in-memory session.
///
/// This client deliberately does not refresh tokens. Once native MLS is open,
/// Rust is the single owner of refresh-token rotation.
typedef AccessTokenProvider = FutureOr<String?> Function();

/// HTTP response that preserves status and headers for feature transports.
/// HTTP error statuses are values, not exceptions; only transport failures throw.
class ApiHttpResponse {
  const ApiHttpResponse({
    required this.statusCode,
    required this.headers,
    this.json,
  });

  final int statusCode;
  final Map<String, String> headers;
  final Object? json;
}


class ApiClient {
  ApiClient({
    required String baseUrl,
    required AccessTokenProvider accessTokenProvider,
    http.Client? httpClient,
    this.timeout = const Duration(seconds: 20),
  })  : _baseUri = _parseBaseUri(baseUrl),
        _accessTokenProvider = accessTokenProvider,
        _http = httpClient ?? http.Client();

  static Uri _parseBaseUri(String baseUrl) {
    final uri = Uri.parse(baseUrl.trim());
    if (!uri.hasAuthority ||
        uri.host.isEmpty ||
        uri.userInfo.isNotEmpty ||
        uri.hasQuery ||
        uri.hasFragment) {
      throw ArgumentError.value(
        baseUrl,
        'baseUrl',
        'API origin must have a host and must not contain credentials, query, or fragment',
      );
    }
    if (uri.scheme == 'https') return uri;
    if (uri.scheme == 'http' && kDebugMode && _isLocalDevelopmentHost(uri.host)) {
      return uri;
    }
    throw ArgumentError.value(
      baseUrl,
      'baseUrl',
      'HTTPS is required; HTTP is allowed only for private/local debug endpoints',
    );
  }

  static bool _isLocalDevelopmentHost(String host) {
    if (host.toLowerCase() == 'localhost') return true;
    final address = InternetAddress.tryParse(host);
    if (address == null) return false;
    if (address.isLoopback || address.isLinkLocal) return true;
    final bytes = address.rawAddress;
    if (address.type == InternetAddressType.IPv4) {
      return bytes[0] == 10 ||
          (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31) ||
          (bytes[0] == 192 && bytes[1] == 168);
    }
    return bytes.length == 16 && (bytes[0] & 0xfe) == 0xfc;
  }

  final Uri _baseUri;
  final AccessTokenProvider _accessTokenProvider;
  final http.Client _http;
  final Duration timeout;

  Future<Map<String, dynamic>> get(
    String path, {
    bool authenticated = true,
  }) =>
      request('GET', path, authenticated: authenticated);

  Future<Map<String, dynamic>> post(
    String path, {
    Object? body,
    bool authenticated = true,
  }) =>
      request('POST', path, body: body, authenticated: authenticated);


  /// Sends a request while preserving HTTP status, JSON body and response headers.
  ///
  /// This is intended for feature-specific transports that need to interpret
  /// documented 4xx responses (for example 404/409/429) themselves. It does not
  /// retry requests and never follows redirects. Extra headers must not include
  /// Authorization: authentication is controlled exclusively by [authenticated].
  Future<ApiHttpResponse> requestRaw(
    String method,
    String path, {
    Map<String, String> query = const <String, String>{},
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    if (headers.keys.any((key) => key.toLowerCase() == 'authorization')) {
      throw ArgumentError.value(headers.keys, 'headers',
          'Authorization is controlled by ApiClient');
    }
    final base = _resolve(path);
    final uri = query.isEmpty
        ? base
        : base.replace(queryParameters: <String, String>{
            ...base.queryParameters,
            ...query,
          });
    final requestHeaders = <String, String>{
      'accept': 'application/json',
      ...headers,
    };
    if (body != null) requestHeaders['content-type'] = 'application/json';

    if (extraHeaders != null) {
      for (final entry in extraHeaders.entries) {
        final name = entry.key.toLowerCase();
        if (!RegExp(r'^[a-z0-9-]+
      if (token == null || token.isEmpty) {
        throw const ApiException(
          code: 'unauthenticated',
          statusCode: 401,
          retryable: false,
        );
      }
      requestHeaders['authorization'] = 'Bearer $token';
    }

    final request = http.Request(method.toUpperCase(), uri)
      ..followRedirects = false
      ..headers.addAll(requestHeaders);
    if (body != null) request.body = _encodeBody(body);

    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed).timeout(timeout);
      final text = utf8.decode(response.bodyBytes);
      final payload = _decodePayload(text);
      return ApiHttpResponse(
        statusCode: response.statusCode,
        headers: Map<String, String>.unmodifiable(response.headers),
        json: payload,
      );
    } on TimeoutException {
      throw const ApiException(code: 'request_timeout', retryable: true);
    } on SocketException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on http.ClientException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on FormatException {
      throw const ApiException(code: 'invalid_response', retryable: false);
    } finally {
      _clearRequestSecrets(request, requestHeaders);
    }
  }

  /// Downloads an authenticated binary resource only when the server marks it as a
  /// private attachment and supplies the security headers required by the API contract.
  Future<http.Response> download(
    String path, {
    bool authenticated = true,
  }) async {
    final uri = _resolve(path);
    final headers = <String, String>{'accept': 'application/octet-stream'};
    if (authenticated) {
      final token = await _accessTokenProvider();
      if (token == null || token.isEmpty) {
        throw const ApiException(
          code: 'unauthenticated',
          statusCode: 401,
          retryable: false,
        );
      }
      headers['authorization'] = 'Bearer $token';
    }

    final request = http.Request('GET', uri)
      ..followRedirects = false
      ..headers.addAll(headers);
    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed).timeout(timeout);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        final payload = _decodePayload(utf8.decode(response.bodyBytes));
        throw ApiException(
          code: _errorCode(payload, response.statusCode),
          statusCode: response.statusCode,
          retryable: _isRetryable(response.statusCode),
        );
      }

      final contentType = response.headers['content-type']?.split(';').first.trim().toLowerCase();
      final disposition = response.headers['content-disposition']?.toLowerCase() ?? '';
      final options = response.headers['x-content-type-options']?.toLowerCase();
      final cacheControl = response.headers['cache-control']?.toLowerCase() ?? '';
      final expectedLength = int.tryParse(response.headers['content-length'] ?? '');
      if (response.bodyBytes.isEmpty ||
          !const ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'].contains(contentType) ||
          !disposition.startsWith('attachment;') ||
          options != 'nosniff' ||
          !cacheControl.split(',').map((value) => value.trim()).contains('no-store') ||
          (expectedLength != null && expectedLength != response.bodyBytes.length)) {
        throw const ApiException(
          code: 'invalid_download_response',
          statusCode: 502,
          retryable: false,
        );
      }
      return response;
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw const ApiException(code: 'request_timeout', retryable: true);
    } on SocketException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on http.ClientException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on FormatException {
      throw const ApiException(code: 'invalid_response', retryable: false);
    } finally {
      _clearRequestSecrets(request, headers);
    }
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
    Map<String, String>? extraHeaders,
  }) async {
    final uri = _resolve(path);
    final headers = <String, String>{'accept': 'application/json'};

    if (body != null) {
      headers['content-type'] = 'application/json';
    }

    if (authenticated) {
      final token = await _accessTokenProvider();
      if (token == null || token.isEmpty) {
        throw const ApiException(
          code: 'unauthenticated',
          statusCode: 401,
          retryable: false,
        );
      }
      headers['authorization'] = 'Bearer $token';
    }

    final request = http.Request(method.toUpperCase(), uri)
      ..followRedirects = false
      ..headers.addAll(headers);

    if (body != null) {
      request.body = _encodeBody(body);
    }

    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed).timeout(timeout);
      final payload = _decodePayload(response.body);

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(
          code: _errorCode(payload, response.statusCode),
          statusCode: response.statusCode,
          retryable: _isRetryable(response.statusCode),
        );
      }

      if (payload is Map<String, dynamic>) return payload;
      if (payload == null) return const <String, dynamic>{};

      throw ApiException(
        code: 'invalid_response',
        statusCode: response.statusCode,
        retryable: false,
      );
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw const ApiException(
        code: 'request_timeout',
        retryable: true,
      );
    } on SocketException {
      throw const ApiException(
        code: 'network_unavailable',
        retryable: true,
      );
    } on http.ClientException {
      throw const ApiException(
        code: 'network_unavailable',
        retryable: true,
      );
    } on FormatException {
      throw const ApiException(
        code: 'invalid_response',
        retryable: false,
      );
    } finally {
      _clearRequestSecrets(request, headers);
    }
  }

  void _clearRequestSecrets(
    http.Request request,
    Map<String, String> headers,
  ) {
    try {
      final bytes = request.bodyBytes;
      bytes.fillRange(0, bytes.length, 0);
    } catch (_) {
      // Request implementations may finalize their body buffer after send.
    }
    try {
      request.headers.remove('authorization');
    } catch (_) {
      // Keep cleanup best-effort for finalized request implementations.
    }
    headers.remove('authorization');
  }

  Uri _resolve(String path) {
    final relative = Uri.parse(path);
    if (relative.hasScheme || relative.hasAuthority) {
      throw ArgumentError.value(path, 'path', 'Absolute URLs are not allowed');
    }
    return _baseUri.resolveUri(relative);
  }

  String _encodeBody(Object body) {
    if (body is String) return body;
    return jsonEncode(body);
  }

  Object? _decodePayload(String body) {
    if (body.trim().isEmpty) return null;
    return jsonDecode(body);
  }

  String _errorCode(Object? payload, int statusCode) {
    if (payload is Map<String, dynamic>) {
      final value = payload['code'] ?? payload['error'];
      if (value is String && value.isNotEmpty) return value;
    }
    return switch (statusCode) {
      401 => 'unauthorized',
      403 => 'forbidden',
      404 => 'not_found',
      409 => 'conflict',
      429 => 'rate_limited',
      >= 500 => 'server_error',
      _ => 'http_error',
    };
  }

  bool _isRetryable(int statusCode) =>
      statusCode == 408 ||
      statusCode == 425 ||
      statusCode == 429 ||
      statusCode == 500 ||
      statusCode == 502 ||
      statusCode == 503 ||
      statusCode == 504;

  void close() => _http.close();
}
).hasMatch(name) ||
            const {'authorization', 'content-type', 'host', 'cookie'}.contains(name) ||
            entry.value.contains('\\r') || entry.value.contains('\\n')) {
          throw ArgumentError.value(entry.key, 'extraHeaders', 'Header is not permitted');
        }
        headers[name] = entry.value;
      }
    }

    if (authenticated) {
      final token = await _accessTokenProvider();
      if (token == null || token.isEmpty) {
        throw const ApiException(
          code: 'unauthenticated',
          statusCode: 401,
          retryable: false,
        );
      }
      requestHeaders['authorization'] = 'Bearer $token';
    }

    final request = http.Request(method.toUpperCase(), uri)
      ..followRedirects = false
      ..headers.addAll(requestHeaders);
    if (body != null) request.body = _encodeBody(body);

    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed).timeout(timeout);
      final text = utf8.decode(response.bodyBytes);
      final payload = _decodePayload(text);
      return ApiHttpResponse(
        statusCode: response.statusCode,
        headers: Map<String, String>.unmodifiable(response.headers),
        json: payload,
      );
    } on TimeoutException {
      throw const ApiException(code: 'request_timeout', retryable: true);
    } on SocketException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on http.ClientException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on FormatException {
      throw const ApiException(code: 'invalid_response', retryable: false);
    } finally {
      _clearRequestSecrets(request, requestHeaders);
    }
  }

  /// Downloads an authenticated binary resource only when the server marks it as a
  /// private attachment and supplies the security headers required by the API contract.
  Future<http.Response> download(
    String path, {
    bool authenticated = true,
  }) async {
    final uri = _resolve(path);
    final headers = <String, String>{'accept': 'application/octet-stream'};
    if (authenticated) {
      final token = await _accessTokenProvider();
      if (token == null || token.isEmpty) {
        throw const ApiException(
          code: 'unauthenticated',
          statusCode: 401,
          retryable: false,
        );
      }
      headers['authorization'] = 'Bearer $token';
    }

    final request = http.Request('GET', uri)
      ..followRedirects = false
      ..headers.addAll(headers);
    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed).timeout(timeout);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        final payload = _decodePayload(utf8.decode(response.bodyBytes));
        throw ApiException(
          code: _errorCode(payload, response.statusCode),
          statusCode: response.statusCode,
          retryable: _isRetryable(response.statusCode),
        );
      }

      final contentType = response.headers['content-type']?.split(';').first.trim().toLowerCase();
      final disposition = response.headers['content-disposition']?.toLowerCase() ?? '';
      final options = response.headers['x-content-type-options']?.toLowerCase();
      final cacheControl = response.headers['cache-control']?.toLowerCase() ?? '';
      final expectedLength = int.tryParse(response.headers['content-length'] ?? '');
      if (response.bodyBytes.isEmpty ||
          !const ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'].contains(contentType) ||
          !disposition.startsWith('attachment;') ||
          options != 'nosniff' ||
          !cacheControl.split(',').map((value) => value.trim()).contains('no-store') ||
          (expectedLength != null && expectedLength != response.bodyBytes.length)) {
        throw const ApiException(
          code: 'invalid_download_response',
          statusCode: 502,
          retryable: false,
        );
      }
      return response;
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw const ApiException(code: 'request_timeout', retryable: true);
    } on SocketException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on http.ClientException {
      throw const ApiException(code: 'network_unavailable', retryable: true);
    } on FormatException {
      throw const ApiException(code: 'invalid_response', retryable: false);
    } finally {
      _clearRequestSecrets(request, headers);
    }
  }

  Future<Map<String, dynamic>> request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
    Map<String, String>? extraHeaders,
  }) async {
    final uri = _resolve(path);
    final headers = <String, String>{'accept': 'application/json'};

    if (body != null) {
      headers['content-type'] = 'application/json';
    }

    if (authenticated) {
      final token = await _accessTokenProvider();
      if (token == null || token.isEmpty) {
        throw const ApiException(
          code: 'unauthenticated',
          statusCode: 401,
          retryable: false,
        );
      }
      headers['authorization'] = 'Bearer $token';
    }

    final request = http.Request(method.toUpperCase(), uri)
      ..followRedirects = false
      ..headers.addAll(headers);

    if (body != null) {
      request.body = _encodeBody(body);
    }

    try {
      final streamed = await _http.send(request).timeout(timeout);
      final response = await http.Response.fromStream(streamed).timeout(timeout);
      final payload = _decodePayload(response.body);

      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(
          code: _errorCode(payload, response.statusCode),
          statusCode: response.statusCode,
          retryable: _isRetryable(response.statusCode),
        );
      }

      if (payload is Map<String, dynamic>) return payload;
      if (payload == null) return const <String, dynamic>{};

      throw ApiException(
        code: 'invalid_response',
        statusCode: response.statusCode,
        retryable: false,
      );
    } on ApiException {
      rethrow;
    } on TimeoutException {
      throw const ApiException(
        code: 'request_timeout',
        retryable: true,
      );
    } on SocketException {
      throw const ApiException(
        code: 'network_unavailable',
        retryable: true,
      );
    } on http.ClientException {
      throw const ApiException(
        code: 'network_unavailable',
        retryable: true,
      );
    } on FormatException {
      throw const ApiException(
        code: 'invalid_response',
        retryable: false,
      );
    } finally {
      _clearRequestSecrets(request, headers);
    }
  }

  void _clearRequestSecrets(
    http.Request request,
    Map<String, String> headers,
  ) {
    try {
      final bytes = request.bodyBytes;
      bytes.fillRange(0, bytes.length, 0);
    } catch (_) {
      // Request implementations may finalize their body buffer after send.
    }
    try {
      request.headers.remove('authorization');
    } catch (_) {
      // Keep cleanup best-effort for finalized request implementations.
    }
    headers.remove('authorization');
  }

  Uri _resolve(String path) {
    final relative = Uri.parse(path);
    if (relative.hasScheme || relative.hasAuthority) {
      throw ArgumentError.value(path, 'path', 'Absolute URLs are not allowed');
    }
    return _baseUri.resolveUri(relative);
  }

  String _encodeBody(Object body) {
    if (body is String) return body;
    return jsonEncode(body);
  }

  Object? _decodePayload(String body) {
    if (body.trim().isEmpty) return null;
    return jsonDecode(body);
  }

  String _errorCode(Object? payload, int statusCode) {
    if (payload is Map<String, dynamic>) {
      final value = payload['code'] ?? payload['error'];
      if (value is String && value.isNotEmpty) return value;
    }
    return switch (statusCode) {
      401 => 'unauthorized',
      403 => 'forbidden',
      404 => 'not_found',
      409 => 'conflict',
      429 => 'rate_limited',
      >= 500 => 'server_error',
      _ => 'http_error',
    };
  }

  bool _isRetryable(int statusCode) =>
      statusCode == 408 ||
      statusCode == 425 ||
      statusCode == 429 ||
      statusCode == 500 ||
      statusCode == 502 ||
      statusCode == 503 ||
      statusCode == 504;

  void close() => _http.close();
}
