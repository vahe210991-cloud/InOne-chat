// The ONLY seam to the network. Pure Dart.
//
// The host app implements [ContactCardTransport] with its existing API client
// (base URL, Authorization header, token refresh, TLS settings, timeouts).
// Contract for the adapter:
//  * attach the access token; never put it in the URL;
//  * never log request bodies or headers (they can hold share tokens);
//  * return the decoded JSON body (or null for 204) with the status code;
//  * for 4xx/5xx still return the response, do not throw;
//  * throw only when no response came back (the repository maps it to a
//    ContactCardNetworkFailure).

class ContactCardRequest {
  const ContactCardRequest({
    required this.method,
    required this.path,
    this.query = const <String, String>{},
    this.jsonBody,
    this.headers = const <String, String>{},
  });

  /// GET, POST, PUT or DELETE.
  final String method;

  /// Path relative to the API base URL, for example /contact-cards/me.
  final String path;
  final Map<String, String> query;
  final Object? jsonBody;
  final Map<String, String> headers;

  // Body and headers can hold secrets: only method and path are printed.
  @override
  String toString() => 'ContactCardRequest($method $path)';
}

class ContactCardResponse {
  const ContactCardResponse({
    required this.statusCode,
    this.json,
    this.headers = const <String, String>{},
  });

  final int statusCode;
  final Object? json;
  final Map<String, String> headers;
}

abstract interface class ContactCardTransport {
  Future<ContactCardResponse> send(ContactCardRequest request);
}
