import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/contact_card/app_contact_card_transport.dart';
import 'package:inone_mobile/core/network/api_client.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_contact_card/inone_contact_card.dart';

class _CapturedRequest {
  const _CapturedRequest({
    required this.method,
    required this.path,
    required this.query,
    required this.body,
    required this.headers,
    required this.authenticated,
  });

  final String method;
  final String path;
  final Map<String, String> query;
  final Object? body;
  final Map<String, String> headers;
  final bool authenticated;
}

class _FakeSession extends InOneSession {
  _FakeSession(this.response) : super(baseUrl: 'https://api.inone.test');

  final ApiHttpResponse response;
  final requests = <_CapturedRequest>[];

  @override
  Future<ApiHttpResponse> requestRaw(
    String method,
    String path, {
    Map<String, String> query = const <String, String>{},
    Object? body,
    Map<String, String> headers = const <String, String>{},
    bool authenticated = true,
  }) async {
    requests.add(_CapturedRequest(
      method: method,
      path: path,
      query: Map<String, String>.from(query),
      body: body,
      headers: Map<String, String>.from(headers),
      authenticated: authenticated,
    ));
    return response;
  }
}

void main() {
  test('public resolve omits authentication and preserves HTTP errors and headers', () async {
    final session = _FakeSession(const ApiHttpResponse(
      statusCode: 404,
      json: {'error': 'CONTACT_CARD_UNAVAILABLE'},
      headers: {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    ));
    final response = await AppContactCardTransport(session).send(
      const ContactCardRequest(
        method: 'POST',
        path: '/contact-cards/resolve',
        jsonBody: {'token': 'opaque-share-token'},
      ),
    );

    expect(session.requests, hasLength(1));
    final request = session.requests.single;
    expect(request.method, 'POST');
    expect(request.path, '/contact-cards/resolve');
    expect(request.authenticated, isFalse);
    expect(request.headers.keys.any((key) => key.toLowerCase() == 'authorization'), isFalse);
    expect(request.body, {'token': 'opaque-share-token'});
    expect(response.statusCode, 404);
    expect(response.json, {'error': 'CONTACT_CARD_UNAVAILABLE'});
    expect(response.headers['cache-control'], 'no-store');
  });

  test('authenticated share issuance uses the session and preserves Idempotency-Key', () async {
    final session = _FakeSession(const ApiHttpResponse(
      statusCode: 422,
      json: {'error': 'SHARE_LIMIT_REACHED'},
      headers: {'cache-control': 'private, no-store'},
    ));
    final response = await AppContactCardTransport(session).send(
      const ContactCardRequest(
        method: 'POST',
        path: '/contact-cards/shares',
        headers: {'Idempotency-Key': 'contact-card-key-0001'},
        jsonBody: {'context': 'personal', 'channel': 'qr'},
      ),
    );

    final request = session.requests.single;
    expect(request.authenticated, isTrue);
    expect(request.headers['Idempotency-Key'], 'contact-card-key-0001');
    expect(request.path, '/contact-cards/shares');
    expect(request.body, {'context': 'personal', 'channel': 'qr'});
    expect(response.statusCode, 422);
    expect(response.json, {'error': 'SHARE_LIMIT_REACHED'});
  });

  test('rejects a response that could be cached by an intermediary', () async {
    final session = _FakeSession(const ApiHttpResponse(
      statusCode: 200,
      json: {},
      headers: {},
    ));
    await expectLater(
      AppContactCardTransport(session).send(
        const ContactCardRequest(method: 'GET', path: '/contact-cards/me'),
      ),
      throwsA(isA<ContactCardMalformedResponse>()),
    );
  });

  test('rejects paths outside the feature and caller-supplied Authorization', () async {
    final session = _FakeSession(const ApiHttpResponse(
      statusCode: 200,
      json: {},
      headers: {'cache-control': 'no-store'},
    ));
    final transport = AppContactCardTransport(session);
    await expectLater(
      transport.send(const ContactCardRequest(method: 'GET', path: '/profile')),
      throwsArgumentError,
    );
    await expectLater(
      transport.send(const ContactCardRequest(
        method: 'GET',
        path: '/contact-cards/me',
        headers: {'Authorization': 'Bearer injected'},
      )),
      throwsArgumentError,
    );
    expect(session.requests, isEmpty);
  });

  test('allows only documented owner and organization settings resources', () async {
    final session = _FakeSession(const ApiHttpResponse(
      statusCode: 200,
      json: {},
      headers: {'cache-control': 'no-store'},
    ));
    final transport = AppContactCardTransport(session);
    for (final request in const [
      ContactCardRequest(method: 'GET', path: '/contact-cards/me/settings'),
      ContactCardRequest(method: 'GET', path: '/contact-cards/me/methods'),
      ContactCardRequest(method: 'GET', path: '/contact-cards/organizations/org-opaque/settings'),
      ContactCardRequest(method: 'GET', path: '/contact-cards/organizations/org-opaque/methods'),
      ContactCardRequest(method: 'DELETE', path: '/contact-cards/organizations/org-opaque/methods/method-opaque'),
    ]) {
      final response = await transport.send(request);
      expect(response.statusCode, 200);
    }
    expect(session.requests, hasLength(5));
    expect(session.requests.every((request) => request.authenticated), isTrue);
    await expectLater(
      transport.send(const ContactCardRequest(
        method: 'GET',
        path: '/contact-cards/organizations/org-opaque/secrets',
      )),
      throwsArgumentError,
    );
    expect(session.requests, hasLength(5));
  });
}
