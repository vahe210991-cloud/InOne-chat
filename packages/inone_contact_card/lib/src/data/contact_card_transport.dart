// The ONLY seam to the network. The host app supplies its existing ApiClient.
class ContactCardRequest {
  const ContactCardRequest({required this.method, required this.path, this.query = const <String, String>{}, this.jsonBody, this.headers = const <String, String>{}});
  final String method;
  final String path;
  final Map<String, String> query;
  final Object? jsonBody;
  final Map<String, String> headers;
  @override
  String toString() => 'ContactCardRequest($method $path)';
}

class ContactCardResponse {
  const ContactCardResponse({required this.statusCode, this.json, this.headers = const <String, String>{}});
  final int statusCode;
  final Object? json;
  final Map<String, String> headers;
}

abstract interface class ContactCardTransport {
  Future<ContactCardResponse> send(ContactCardRequest request);
}
