import 'package:inone_contact_card/inone_contact_card.dart';

import '../network/api_client.dart';

/// Bridges the feature package to the app's one authenticated HTTP client.
///
/// Public token resolution deliberately omits Authorization. Every other
/// Contact Card operation uses the current in-memory session token supplied by
/// ApiClient. HTTP 4xx/5xx responses remain values for the package repository.
class AppContactCardTransport implements ContactCardTransport {
  AppContactCardTransport(this._apiClient);

  final ApiClient _apiClient;

  static const _resolvePath = '/contact-cards/resolve';

  @override
  Future<ContactCardResponse> send(ContactCardRequest request) async {
    final method = request.method.toUpperCase();
    if (!const {'GET', 'POST', 'PUT', 'DELETE'}.contains(method)) {
      throw ArgumentError.value(request.method, 'method', 'Unsupported Contact Card method');
    }
    if (request.path.isEmpty ||
        !request.path.startsWith('/') ||
        request.path.startsWith('//') ||
        request.path.contains('?') ||
        request.path.contains('#') ||
        request.path.contains('://')) {
      throw ArgumentError.value(request.path, 'path', 'A relative Contact Card API path is required');
    }
    final organizationSettingsPath = RegExp(
      r'^/contact-cards/organizations/[^/]+/(?:settings|methods)(?:/[^/]+)?
        request.path == '/contact-cards/shares' ||
        request.path.startsWith('/contact-cards/shares/') ||
        request.path == _resolvePath ||
        request.path.startsWith('/contact-cards/subjects/') ||
        request.path.startsWith('/contacts/');
    if (!allowedPath) {
      throw ArgumentError.value(request.path, 'path', 'Path is outside the Contact Card API');
    }
    if (request.headers.keys.any((key) => key.toLowerCase() == 'authorization')) {
      throw ArgumentError.value(request.headers.keys, 'headers', 'Authorization is owned by ApiClient');
    }
    final authenticated = !(method == 'POST' && request.path == _resolvePath);
    final response = await _apiClient.requestRaw(
      method,
      request.path,
      query: request.query,
      body: request.jsonBody,
      headers: request.headers,
      authenticated: authenticated,
    );
    String? cacheControl;
    for (final entry in response.headers.entries) {
      if (entry.key.toLowerCase() == 'cache-control') {
        cacheControl = entry.value;
        break;
      }
    }
    final hasNoStore = cacheControl?.split(',').any((directive) => directive.trim().toLowerCase() == 'no-store') ?? false;
    if (!hasNoStore) {
      throw const ContactCardMalformedResponse('Contact Card response is missing Cache-Control: no-store');
    }
    return ContactCardResponse(
      statusCode: response.statusCode,
      json: response.json,
      headers: response.headers,
    );
  }

  @override
  String toString() => 'AppContactCardTransport(<ApiClient>)';
}
,
    ).hasMatch(request.path);
    final allowedPath = request.path == '/contact-cards/me' ||
        request.path == '/contact-cards/me/settings' ||
        request.path == '/contact-cards/me/methods' ||
        request.path.startsWith('/contact-cards/me/methods/') ||
        organizationSettingsPath ||
        request.path == '/contact-cards/shares' ||
        request.path.startsWith('/contact-cards/shares/') ||
        request.path == _resolvePath ||
        request.path.startsWith('/contact-cards/subjects/') ||
        request.path.startsWith('/contacts/');
    if (!allowedPath) {
      throw ArgumentError.value(request.path, 'path', 'Path is outside the Contact Card API');
    }
    if (request.headers.keys.any((key) => key.toLowerCase() == 'authorization')) {
      throw ArgumentError.value(request.headers.keys, 'headers', 'Authorization is owned by ApiClient');
    }
    final authenticated = !(method == 'POST' && request.path == _resolvePath);
    final response = await _apiClient.requestRaw(
      method,
      request.path,
      query: request.query,
      body: request.jsonBody,
      headers: request.headers,
      authenticated: authenticated,
    );
    String? cacheControl;
    for (final entry in response.headers.entries) {
      if (entry.key.toLowerCase() == 'cache-control') {
        cacheControl = entry.value;
        break;
      }
    }
    final hasNoStore = cacheControl?.split(',').any((directive) => directive.trim().toLowerCase() == 'no-store') ?? false;
    if (!hasNoStore) {
      throw const ContactCardMalformedResponse('Contact Card response is missing Cache-Control: no-store');
    }
    return ContactCardResponse(
      statusCode: response.statusCode,
      json: response.json,
      headers: response.headers,
    );
  }

  @override
  String toString() => 'AppContactCardTransport(<ApiClient>)';
}
